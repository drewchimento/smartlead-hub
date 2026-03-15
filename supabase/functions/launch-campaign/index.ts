import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const SMARTLEAD_BASE = "https://server.smartlead.ai/api/v1";

async function smartleadRequest(
  endpoint: string,
  method: string = "GET",
  body?: Record<string, unknown>
): Promise<unknown> {
  const apiKey = Deno.env.get("SMARTLEAD_API_KEY")!;
  const url = `${SMARTLEAD_BASE}${endpoint}?api_key=${apiKey}`;

  const options: RequestInit = {
    method,
    headers: { "Content-Type": "application/json" },
  };

  if (body && (method === "POST" || method === "PATCH")) {
    options.body = JSON.stringify(body);
  }

  const response = await fetch(url, options);
  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Smartlead API error ${response.status}: ${errorText}`);
  }
  return response.json();
}

// Rate limiter: max 10 requests per 2 seconds
let requestCount = 0;
let windowStart = Date.now();

async function rateLimitedRequest(
  endpoint: string,
  method: string = "GET",
  body?: Record<string, unknown>
): Promise<unknown> {
  const now = Date.now();
  if (now - windowStart > 2000) {
    requestCount = 0;
    windowStart = now;
  }

  if (requestCount >= 10) {
    const waitTime = 2000 - (now - windowStart);
    await new Promise((resolve) => setTimeout(resolve, waitTime + 100));
    requestCount = 0;
    windowStart = Date.now();
  }

  requestCount++;
  return smartleadRequest(endpoint, method, body);
}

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

    const { name, lead_ids, settings } = await req.json();

    if (!name || !lead_ids || !Array.isArray(lead_ids) || lead_ids.length === 0) {
      return new Response(
        JSON.stringify({ error: "name and lead_ids[] are required" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Step 1: Create campaign in Smartlead
    const campaignData = await rateLimitedRequest("/campaigns/create", "POST", {
      name: name,
    }) as { id: number };

    const smartleadCampaignId = campaignData.id;

    // Step 2: Store campaign in our DB
    const { data: campaign, error: campaignError } = await supabase
      .from("campaigns")
      .insert({
        name,
        smartlead_campaign_id: smartleadCampaignId,
        status: "draft",
        settings: settings || {},
      })
      .select()
      .single();

    if (campaignError) {
      return new Response(
        JSON.stringify({ error: "Failed to store campaign", details: campaignError }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Step 3: Fetch lead details from our DB
    const { data: leads, error: leadsError } = await supabase
      .from("leads")
      .select("*")
      .in("id", lead_ids);

    if (leadsError || !leads || leads.length === 0) {
      return new Response(
        JSON.stringify({ error: "No leads found for given IDs" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    // Step 4: Push leads to Smartlead in batches of 100
    const batchSize = 100;
    let totalPushed = 0;

    for (let i = 0; i < leads.length; i += batchSize) {
      const batch = leads.slice(i, i + batchSize);

      const leadList = batch.map((lead) => ({
        email: lead.email,
        first_name: lead.first_name || "",
        last_name: lead.last_name || "",
        company_name: lead.company_name || "",
        phone_number: lead.phone_number || "",
        website: lead.website || "",
        location: lead.location || "",
        linkedin_profile: lead.linkedin_profile || "",
        custom_fields: {
          job_title: lead.job_title || "",
          headline: lead.headline || "",
          industry: lead.industry || "",
          company_size: lead.company_size || "",
          company_revenue: lead.company_revenue || "",
        },
      }));

      await rateLimitedRequest(
        `/campaigns/${smartleadCampaignId}/leads`,
        "POST",
        { lead_list: leadList }
      );

      totalPushed += batch.length;
    }

    // Step 5: Create campaign_leads junction records
    const campaignLeadRecords = leads.map((lead) => ({
      campaign_id: campaign.id,
      lead_id: lead.id,
      smartlead_status: "started",
    }));

    const { error: clError } = await supabase
      .from("campaign_leads")
      .insert(campaignLeadRecords);

    if (clError) {
      console.error("Failed to create campaign_leads:", clError);
    }

    // Step 6: Activate campaign
    await rateLimitedRequest(
      `/campaigns/${smartleadCampaignId}/status`,
      "POST",
      { status: "START" }
    );

    // Update campaign status
    await supabase
      .from("campaigns")
      .update({ status: "active" })
      .eq("id", campaign.id);

    return new Response(
      JSON.stringify({
        success: true,
        campaign_id: campaign.id,
        smartlead_campaign_id: smartleadCampaignId,
        leads_pushed: totalPushed,
        status: "active",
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
