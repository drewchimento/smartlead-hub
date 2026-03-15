import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: req.headers.get('Authorization')! } } }
    )
    
    // Parse request body
    const { scraperType, payload } = await req.json()

    if (!scraperType || !payload) {
      throw new Error('Missing scraperType or payload')
    }

    const apifyToken = Deno.env.get('APIFY_API_TOKEN')
    if (!apifyToken) {
      throw new Error('Apify API token missing')
    }

    let ACTOR_ID = '';
    let apifyInput = {};
    let displayQuery = '';
    let chargeLimit = 0;

    if (scraperType === 'google_maps') {
       ACTOR_ID = 'nwua9Gu5YrADL7ZDj'; // compass/crawler-google-places
       apifyInput = {
          "searchStringsArray": [payload.searchQuery],
          "maxCrawledPlacesPerSearch": payload.maxPlaces || 50, 
          "language": payload.language || "en",
          "region": "us",
          "categories": payload.categories ? [payload.categories] : undefined,
          "hasWebsite": payload.websiteFilter === 'withWebsite' ? true : (payload.websiteFilter === 'withoutWebsite' ? false : undefined),
          "isClosed": payload.skipClosed ? false : undefined,
       };
       // Apify expects numeric limits, handle it properly
       if (payload.minRating) apifyInput.minRating = payload.minRating;
       displayQuery = `Maps: ${payload.searchQuery}`;
       chargeLimit = payload.maxPlaces || 50;
    } else if (scraperType === 'apollo') {
       ACTOR_ID = 'LurATYM4hkEo78GVj'; // Leads-Scraper-apollo-zoominfo
       apifyInput = payload;
       displayQuery = `Apollo: Funded ${payload.funding_start_date || 'All'}`;
       chargeLimit = payload.max_results || 10000;
    } else {
       throw new Error('Invalid scraper type');
    }
    
    // The webhook URL
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const webhookUrl = `${supabaseUrl}/functions/v1/apify-webhook`

    // Call Apify API to run the actor
    const apifyUrl = `https://api.apify.com/v2/acts/${ACTOR_ID}/runs?token=${apifyToken}&chargeLimit=${chargeLimit}&maxItems=${chargeLimit}`;
    const apifyRes = await fetch(apifyUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(apifyInput)
    });

    if (!apifyRes.ok) {
      const errText = await apifyRes.text();
      console.error('Apify API Error:', errText);
      throw new Error(`Failed to start Apify run: ${apifyRes.statusText}. Details: ${errText}`);
    }

    const { data: runData } = await apifyRes.json();
    const runId = runData.id;

    // Save run to the database via service role key
    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    const { data: dbRun, error: dbError } = await supabaseAdmin
      .from('scraping_runs')
      .insert({
        apify_run_id: runId,
        search_query: { query: displayQuery, type: scraperType },
        status: 'started'
      })
      .select()
      .single()

    if (dbError) throw dbError

    // Manually register a webhook for this specific run
    await fetch(`https://api.apify.com/v2/actor-runs/${runId}/webhooks?token=${apifyToken}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            eventTypes: ["ACTOR.RUN.SUCCEEDED", "ACTOR.RUN.FAILED", "ACTOR.RUN.ABORTED"],
            requestUrl: webhookUrl
        })
    }).catch(console.error);

    return new Response(
      JSON.stringify(dbRun),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
    )
  } catch (error) {
    return new Response(
      JSON.stringify({ error: error.message }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 400 }
    )
  }
})
