import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    const payload = await req.json();

    // Smartlead sends different event types
    const eventType = payload.event_type || payload.event || "unknown";
    const leadEmail = payload.to_email || payload.lead_email || payload.email || null;
    const smartleadCampaignId = payload.campaign_id || payload.seq_id || null;

    // Store raw webhook event
    const { error: webhookError } = await supabase
      .from("webhook_events")
      .insert({
        event_type: eventType,
        smartlead_campaign_id: smartleadCampaignId,
        payload: payload,
        processed: false,
      });

    if (webhookError) {
      console.error("Failed to store webhook:", webhookError);
    }

    // Process event - update campaign_leads based on event type
    if (leadEmail && smartleadCampaignId) {
      // Find the campaign in our DB
      const { data: campaign } = await supabase
        .from("campaigns")
        .select("id")
        .eq("smartlead_campaign_id", smartleadCampaignId)
        .single();

      if (campaign) {
        // Find the lead
        const { data: lead } = await supabase
          .from("leads")
          .select("id")
          .eq("email", leadEmail.toLowerCase())
          .single();

        if (lead) {
          const eventUpper = eventType.toUpperCase();
          const updates: Record<string, unknown> = {};

          switch (eventUpper) {
            case "EMAIL_SENT":
              updates.last_email_sent_at = new Date().toISOString();
              updates.smartlead_status = "inprogress";
              break;
            case "EMAIL_OPEN":
            case "EMAIL_OPENED":
              // Increment open_count
              const { data: currentOpen } = await supabase
                .from("campaign_leads")
                .select("open_count")
                .eq("campaign_id", campaign.id)
                .eq("lead_id", lead.id)
                .single();
              updates.open_count = (currentOpen?.open_count || 0) + 1;
              break;
            case "EMAIL_REPLY":
            case "EMAIL_REPLIED":
              const { data: currentReply } = await supabase
                .from("campaign_leads")
                .select("reply_count")
                .eq("campaign_id", campaign.id)
                .eq("lead_id", lead.id)
                .single();
              updates.reply_count = (currentReply?.reply_count || 0) + 1;
              break;
            case "EMAIL_LINK_CLICK":
            case "EMAIL_CLICKED":
              const { data: currentClick } = await supabase
                .from("campaign_leads")
                .select("click_count")
                .eq("campaign_id", campaign.id)
                .eq("lead_id", lead.id)
                .single();
              updates.click_count = (currentClick?.click_count || 0) + 1;
              break;
            case "LEAD_CATEGORY_UPDATED":
              updates.category = payload.new_category || payload.category || null;
              break;
            case "LEAD_UNSUBSCRIBED":
              updates.category = "Unsubscribed";
              updates.smartlead_status = "completed";
              break;
          }

          if (Object.keys(updates).length > 0) {
            await supabase
              .from("campaign_leads")
              .update(updates)
              .eq("campaign_id", campaign.id)
              .eq("lead_id", lead.id);
          }
        }
      }
    }

    // Mark webhook as processed
    // (We use the most recently inserted webhook event)
    // In production, you'd use the returned ID
    return new Response(
      JSON.stringify({ success: true, event_type: eventType }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    console.error("Webhook handler error:", err);
    // Still return 200 to Smartlead so it doesn't retry endlessly
    return new Response(
      JSON.stringify({ success: false, error: String(err) }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
