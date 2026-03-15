import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SMARTLEAD_BASE = "https://server.smartlead.ai/api/v1";

async function smartleadRequest(endpoint: string): Promise<unknown> {
  const apiKey = Deno.env.get("SMARTLEAD_API_KEY")!;
  const url = `${SMARTLEAD_BASE}${endpoint}?api_key=${apiKey}`;
  const response = await fetch(url, {
    method: "GET",
    headers: { "Content-Type": "application/json" },
  });
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Smartlead API error ${response.status}: ${errorText}`);
  }
  return response.json();
}

// Rate limiter
async function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Get all active campaigns from our DB
    const { data: campaigns, error: campError } = await supabase
      .from("campaigns")
      .select("id, smartlead_campaign_id")
      .eq("status", "active");

    if (campError || !campaigns || campaigns.length === 0) {
      return new Response(
        JSON.stringify({ message: "No active campaigns to sync", synced: 0 }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const today = new Date().toISOString().split("T")[0];
    let syncedCount = 0;

    for (const campaign of campaigns) {
      if (!campaign.smartlead_campaign_id) continue;

      try {
        // Fetch analytics from Smartlead
        const analytics = await smartleadRequest(
          `/campaigns/${campaign.smartlead_campaign_id}/analytics`
        ) as Record<string, unknown>;

        await delay(250); // Rate limiting: ~4 req/sec to stay safe

        // Upsert daily analytics record
        const analyticsRecord = {
          campaign_id: campaign.id,
          date: today,
          sent_count: Number(analytics.sent_count || analytics.total_emails_sent || 0),
          open_count: Number(analytics.open_count || analytics.emails_opened || 0),
          click_count: Number(analytics.click_count || analytics.emails_clicked || 0),
          reply_count: Number(analytics.reply_count || analytics.emails_replied || 0),
          bounce_count: Number(analytics.bounce_count || analytics.emails_bounced || 0),
          unsubscribed_count: Number(analytics.unsubscribed_count || analytics.emails_unsubscribed || 0),
          synced_at: new Date().toISOString(),
        };

        await supabase
          .from("campaign_analytics")
          .upsert(analyticsRecord, {
            onConflict: "campaign_id,date",
          });

        // Also try to fetch per-lead stats
        try {
          const statsData = await smartleadRequest(
            `/campaigns/${campaign.smartlead_campaign_id}/statistics`
          ) as { data?: Array<Record<string, unknown>> };

          await delay(250);

          if (statsData && Array.isArray(statsData.data)) {
            for (const stat of statsData.data) {
              const leadEmail = (stat.lead_email || stat.email || "").toString().toLowerCase();
              if (!leadEmail) continue;

              // Find lead in our DB
              const { data: lead } = await supabase
                .from("leads")
                .select("id")
                .eq("email", leadEmail)
                .single();

              if (lead) {
                await supabase
                  .from("campaign_leads")
                  .update({
                    open_count: Number(stat.open_count || 0),
                    click_count: Number(stat.click_count || 0),
                    reply_count: Number(stat.reply_count || 0),
                    category: stat.lead_category || null,
                    smartlead_status: stat.status || "inprogress",
                  })
                  .eq("campaign_id", campaign.id)
                  .eq("lead_id", lead.id);
              }
            }
          }
        } catch (statsErr) {
          console.error(`Failed to fetch per-lead stats for campaign ${campaign.smartlead_campaign_id}:`, statsErr);
        }

        syncedCount++;
      } catch (err) {
        console.error(`Failed to sync campaign ${campaign.smartlead_campaign_id}:`, err);
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        synced_campaigns: syncedCount,
        total_campaigns: campaigns.length,
        date: today,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: "Internal server error", details: String(err) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});
