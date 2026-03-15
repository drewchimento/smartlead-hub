import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

serve(async (req) => {
  try {
    const payload = await req.json()
    console.log('Received Apify webhook:', payload)

    const eventType = payload.eventType
    const runId = payload.resource?.id
    const datasetId = payload.resource?.defaultDatasetId

    if (!runId) {
      throw new Error('No run ID in payload')
    }

    const supabaseAdmin = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    );

    if (eventType === 'ACTOR.RUN.FAILED' || eventType === 'ACTOR.RUN.ABORTED') {
      await supabaseAdmin
        .from('scraping_runs')
        .update({ status: 'failed' })
        .eq('apify_run_id', runId);
      return new Response('ok', { status: 200 })
    }

    if (eventType !== 'ACTOR.RUN.SUCCEEDED' || !datasetId) {
      return new Response('ok', { status: 200 })
    }

    // Now fetch the dataset
    const apifyToken = Deno.env.get('APIFY_API_TOKEN')
    if (!apifyToken) throw new Error('Apify API token missing')

    const datasetRes = await fetch(`https://api.apify.com/v2/datasets/${datasetId}/items?clean=true&format=json&token=${apifyToken}`)
    if (!datasetRes.ok) throw new Error('Failed to fetch dataset')
    
    const items = await datasetRes.json()

    console.log(`Fetched ${items.length} items from Apify dataset`)

    // Extract leads
    const leadsToInsert = []
    for (const item of items) {
      let email = null
      if (item.email) email = item.email;
      else if (item.emails && item.emails.length > 0) email = item.emails[0];
      
      // Secondary fallback
      if (!email || email.includes('sentry') || email.includes('wix')) {
          continue; // skip garbage/missing emails
      }

      // Handle both Google Maps and Apollo data models dynamically
      let fName = item.first_name || item.firstName || '';
      let lName = item.last_name || item.lastName || '';
      let company = item.organizationName || item.company_name || item.company || '';
      let title = item.title || item.jobTitle || '';

      // Google Maps sets company as title, usually no first/last name
      if (!fName && !lName) {
        if (title && !company) {
          company = title;
          title = 'Owner';
          // Extract a pseudo name from the company if possible? Nah, just set as Owner
          fName = 'Owner';
          lName = '';
        } else if (!fName) {
          fName = 'Owner';
        }
      }

      // Apollo sets title as 'CEO', and personName as 'First Last'
      if (item.personName && !fName) {
        fName = item.personName.split(' ')[0] || 'Owner';
        lName = item.personName.substring(item.personName.indexOf(' ') + 1) || '';
      }

      leadsToInsert.push({
        email: email,
        first_name: fName,
        last_name: lName,
        company_name: company,
        phone_number: item.phoneUnformatted || item.phone || '',
        location: item.state || item.city || item.address || item.location || '',
        industry: item.categoryName || item.industry || '',
        job_title: title,
        linkedin_profile: item.website || item.linkedinUrl || item.linkedIn || ''
      })
    }

    console.log(`Found ${leadsToInsert.length} valid leads to insert`)

    // Insert leads
    if (leadsToInsert.length > 0) {
      // Upsert so if email exists we just update
      const { error: insertError } = await supabaseAdmin
        .from('leads')
        .upsert(leadsToInsert, { onConflict: 'email', ignoreDuplicates: true })

      if (insertError) {
        console.error('Lead insert error:', insertError)
      }
    }

    // Mark run as completed
    await supabaseAdmin
      .from('scraping_runs')
      .update({ 
        status: 'completed',
        total_leads_found: leadsToInsert.length 
      })
      .eq('apify_run_id', runId);

    return new Response('success', { headers: { 'Content-Type': 'application/json' } })
  } catch (error) {
    console.error('Webhook error:', error)
    return new Response(error.message, { status: 400 })
  }
})
