// SmartLead Hub — Supabase Client
// Uses the anon key from the project API keys

const SUPABASE_URL = 'https://sxopvknkzruwvdzwtewc.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN4b3B2a25renJ1d3Zkend0ZXdjIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzMyNDc0MzQsImV4cCI6MjA4ODgyMzQzNH0.TK__c6-Ar6NQT1IFHnWZZ87nAsRCAY7igTQeBtahNbc';

// Simple Supabase REST client (no SDK needed for basic queries)
const supabase = {
  url: SUPABASE_URL,
  key: SUPABASE_ANON_KEY,

  headers() {
    return {
      'apikey': this.key,
      'Authorization': `Bearer ${this.key}`,
      'Content-Type': 'application/json',
      'Prefer': 'return=representation'
    };
  },

  async from(table) {
    return new SupabaseQuery(this, table);
  }
};

class SupabaseQuery {
  constructor(client, table) {
    this.client = client;
    this.table = table;
    this.baseUrl = `${client.url}/rest/v1/${table}`;
    this._filters = [];
    this._select = '*';
    this._order = '';
    this._limit = '';
    this._single = false;
  }

  select(columns = '*') {
    this._select = columns;
    return this;
  }

  eq(column, value) {
    this._filters.push(`${column}=eq.${encodeURIComponent(value)}`);
    return this;
  }

  in(column, values) {
    this._filters.push(`${column}=in.(${values.map(v => encodeURIComponent(v)).join(',')})`);
    return this;
  }

  ilike(column, value) {
    this._filters.push(`${column}=ilike.${encodeURIComponent(value)}`);
    return this;
  }

  gte(column, value) {
    this._filters.push(`${column}=gte.${encodeURIComponent(value)}`);
    return this;
  }

  lte(column, value) {
    this._filters.push(`${column}=lte.${encodeURIComponent(value)}`);
    return this;
  }

  order(column, { ascending = true } = {}) {
    this._order = `order=${column}.${ascending ? 'asc' : 'desc'}`;
    return this;
  }

  limit(count) {
    this._limit = `limit=${count}`;
    return this;
  }

  single() {
    this._single = true;
    return this;
  }

  async execute() {
    const params = [];
    params.push(`select=${encodeURIComponent(this._select)}`);
    if (this._filters.length) params.push(...this._filters);
    if (this._order) params.push(this._order);
    if (this._limit) params.push(this._limit);

    const url = `${this.baseUrl}?${params.join('&')}`;

    try {
      const headers = this.client.headers();
      if (this._single) {
        headers['Accept'] = 'application/vnd.pgrst.object+json';
      }

      const response = await fetch(url, { headers });

      if (!response.ok) {
        const errorText = await response.text();
        return { data: null, error: { message: errorText, status: response.status } };
      }

      const data = await response.json();
      return { data, error: null };
    } catch (err) {
      return { data: null, error: { message: err.message } };
    }
  }

  async insert(records) {
    try {
      const response = await fetch(this.baseUrl, {
        method: 'POST',
        headers: this.client.headers(),
        body: JSON.stringify(Array.isArray(records) ? records : [records])
      });

      if (!response.ok) {
        const errorText = await response.text();
        return { data: null, error: { message: errorText, status: response.status } };
      }

      const data = await response.json();
      return { data, error: null };
    } catch (err) {
      return { data: null, error: { message: err.message } };
    }
  }

  async update(updates) {
    const params = this._filters.length ? `?${this._filters.join('&')}` : '';
    try {
      const response = await fetch(`${this.baseUrl}${params}`, {
        method: 'PATCH',
        headers: this.client.headers(),
        body: JSON.stringify(updates)
      });

      if (!response.ok) {
        const errorText = await response.text();
        return { data: null, error: { message: errorText, status: response.status } };
      }

      const data = await response.json();
      return { data, error: null };
    } catch (err) {
      return { data: null, error: { message: err.message } };
    }
  }

  async delete() {
    const params = this._filters.length ? `?${this._filters.join('&')}` : '';
    try {
      const response = await fetch(`${this.baseUrl}${params}`, {
        method: 'DELETE',
        headers: this.client.headers()
      });

      if (!response.ok) {
        const errorText = await response.text();
        return { data: null, error: { message: errorText, status: response.status } };
      }

      return { data: true, error: null };
    } catch (err) {
      return { data: null, error: { message: err.message } };
    }
  }
}

// Helper to create query
function db(table) {
  return new SupabaseQuery(supabase, table);
}

// Edge function caller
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
    return { data, error: response.ok ? null : (data.error ? { message: data.error } : data) };
  } catch (err) {
    return { data: null, error: { message: err.message } };
  }
}

// File upload to edge function
async function uploadFile(name, file) {
  const url = `${SUPABASE_URL}/functions/v1/${name}`;
  const formData = new FormData();
  formData.append('file', file);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`
      },
      body: formData
    });
    const data = await response.json();
    return { data, error: response.ok ? null : data };
  } catch (err) {
    return { data: null, error: { message: err.message } };
  }
}
