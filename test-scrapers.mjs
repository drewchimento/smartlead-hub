const SUPABASE_URL = 'https://sxopvknkzruwvdzwtewc.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN4b3B2a25renJ1d3Zkend0ZXdjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMyNDc0MzQsImV4cCI6MjA4ODgyMzQzNH0.TK__c6-Ar6NQT1IFHnWZZ87nAsRCAY7igTQeBtahNbc';

async function callFunction(name, body = {}) {
  const url = `${SUPABASE_URL}/functions/v1/${name}`;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(body)
    });
    const data = await response.json();
    return { data, error: response.ok ? null : data };
  } catch (err) {
    return { data: null, error: { message: err.message } };
  }
}

async function testScrapers() {
  console.log("Testing Google Maps Scraper...");
  const mapsPayload = {
    scraperType: 'google_maps',
    payload: {
      searchQuery: 'web design agency in austin',
      maxPlaces: 1,
      language: 'en'
    }
  };
  const res1 = await callFunction('scrape-leads', mapsPayload);
  console.log("Maps Scraper Result:", res1);

  console.log("\nTesting Apollo Scraper...");
  const apolloPayload = {
    scraperType: 'apollo',
    payload: {
      max_results: 1,
      funding_start_date: '2024-01-01',
      funding_end_date: '2024-12-31',
      email_status: "all",
      include_emails: true,
      include_phones: false,
      job_titles: ["CEO"]
    }
  };
  
  const res2 = await callFunction('scrape-leads', apolloPayload);
  console.log("Apollo Scraper Result:", res2);
}

testScrapers();
