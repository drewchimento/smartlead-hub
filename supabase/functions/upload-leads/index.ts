import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// CSV parser - handles quoted fields, commas inside quotes, newlines
function parseCSV(text: string): { headers: string[]; rows: Record<string, string>[] } {
  const lines: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '"') {
      if (inQuotes && text[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if ((char === "\n" || char === "\r") && !inQuotes) {
      if (current.trim()) lines.push(current);
      current = "";
      if (char === "\r" && text[i + 1] === "\n") i++;
    } else {
      current += char;
    }
  }
  if (current.trim()) lines.push(current);

  if (lines.length === 0) return { headers: [], rows: [] };

  // Parse header row
  const headers = parseCSVLine(lines[0]);

  // Parse data rows
  const rows = lines.slice(1).map((line) => {
    const values = parseCSVLine(line);
    const row: Record<string, string> = {};
    headers.forEach((h, i) => {
      row[h.trim()] = (values[i] || "").trim();
    });
    return row;
  });

  return { headers, rows };
}

function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = "";
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === "," && !inQuotes) {
      result.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  result.push(current);
  return result;
}

// Email validation
function isValidEmail(email: string): boolean {
  const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return re.test(email);
}

// Map CSV columns to lead fields
function mapCSVToLead(row: Record<string, string>): Record<string, string | null> {
  const city = row["city"] || "";
  const state = row["state"] || "";
  const country = row["country"] || "";
  const locationParts = [city, state, country].filter(Boolean);

  return {
    email: (row["email"] || "").toLowerCase().trim(),
    first_name: row["first_name"] || null,
    last_name: row["last_name"] || null,
    phone_number: row["mobile_number"] || null,
    company_name: row["company_name"] || null,
    website: row["company_website"] || null,
    location: locationParts.length > 0 ? locationParts.join(", ") : null,
    linkedin_profile: row["linkedin"] || null,
    company_url: row["company_domain"] || null,
    job_title: row["job_title"] || null,
    headline: row["headline"] || null,
    industry: row["industry"] || null,
    seniority_level: row["seniority_level"] || null,
    functional_level: row["functional_level"] || null,
    company_size: row["company_size"] || null,
    company_revenue: row["company_annual_revenue_clean"] || row["company_annual_revenue"] || null,
    company_description: row["company_description"] || null,
    personal_email: row["personal_email"] || null,
    company_linkedin: row["company_linkedin"] || null,
    keywords: row["keywords"] || null,
    company_technologies: row["company_technologies"] || null,
    company_founded_year: row["company_founded_year"] || null,
    company_phone: row["company_phone"] || null,
    company_address: row["company_full_address"] || row["company_street_address"] || null,
  };
}

Deno.serve(async (req: Request) => {
  // Handle CORS preflight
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
    // Initialize Supabase client with service role
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Parse request body
    const contentType = req.headers.get("content-type") || "";
    let csvText = "";
    let fileName = "unknown.csv";

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file") as File;
      if (!file) {
        return new Response(JSON.stringify({ error: "No file provided" }), {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
      csvText = await file.text();
      fileName = file.name;
    } else if (contentType.includes("application/json")) {
      const body = await req.json();
      csvText = body.csv_text || "";
      fileName = body.file_name || "uploaded.csv";
    } else {
      csvText = await req.text();
    }

    if (!csvText.trim()) {
      return new Response(JSON.stringify({ error: "Empty CSV" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Parse CSV
    const { headers, rows } = parseCSV(csvText);
    const totalRows = rows.length;

    if (totalRows === 0) {
      return new Response(JSON.stringify({ error: "No data rows found in CSV" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Create upload batch record
    const { data: batch, error: batchError } = await supabase
      .from("upload_batches")
      .insert({ file_name: fileName, total_rows: totalRows, status: "processing" })
      .select()
      .single();

    if (batchError) {
      return new Response(JSON.stringify({ error: "Failed to create batch", details: batchError }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let validCount = 0;
    let invalidCount = 0;
    let duplicateCount = 0;
    const errors: { row: number; reason: string }[] = [];
    const leadsToInsert: Record<string, unknown>[] = [];

    // Get existing emails for dedup
    const { data: existingLeads } = await supabase
      .from("leads")
      .select("email");
    const existingEmails = new Set((existingLeads || []).map((l: { email: string }) => l.email.toLowerCase()));

    // Also track emails within this batch for intra-batch dedup
    const batchEmails = new Set<string>();

    for (let i = 0; i < rows.length; i++) {
      const mapped = mapCSVToLead(rows[i]);
      const email = mapped.email as string;

      // Validate email
      if (!email || !isValidEmail(email)) {
        invalidCount++;
        errors.push({ row: i + 2, reason: `Invalid or missing email: "${email}"` });
        continue;
      }

      // Check duplicates against existing DB
      if (existingEmails.has(email)) {
        duplicateCount++;
        continue;
      }

      // Check duplicates within this batch
      if (batchEmails.has(email)) {
        duplicateCount++;
        continue;
      }

      batchEmails.add(email);
      leadsToInsert.push({ ...mapped, upload_batch_id: batch.id });
      validCount++;
    }

    // Insert leads in chunks of 500
    const chunkSize = 500;
    for (let i = 0; i < leadsToInsert.length; i += chunkSize) {
      const chunk = leadsToInsert.slice(i, i + chunkSize);
      const { error: insertError } = await supabase.from("leads").insert(chunk);
      if (insertError) {
        // Try individual inserts for this chunk (some might be dupes that appeared between check and insert)
        for (const lead of chunk) {
          const { error: singleError } = await supabase.from("leads").insert(lead);
          if (singleError) {
            validCount--;
            duplicateCount++;
          }
        }
      }
    }

    // Update batch record
    await supabase
      .from("upload_batches")
      .update({
        valid_leads: validCount,
        invalid_leads: invalidCount,
        duplicate_leads: duplicateCount,
        status: "completed",
        error_details: errors.length > 0 ? errors : null,
      })
      .eq("id", batch.id);

    return new Response(
      JSON.stringify({
        success: true,
        batch_id: batch.id,
        file_name: fileName,
        total_rows: totalRows,
        valid_leads: validCount,
        invalid_leads: invalidCount,
        duplicate_leads: duplicateCount,
        errors: errors.slice(0, 10), // Return first 10 errors
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: "Internal server error", details: String(err) }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
