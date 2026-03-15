// SmartLead Hub — API Helpers
// Centralized data fetching functions

const API = {
  // ============ Dashboard ============
  async getDashboardStats() {
    const [leads, campaigns, campaignLeads, batches] = await Promise.all([
      db('leads').select('id').execute(),
      db('campaigns').select('id,status').execute(),
      db('campaign_leads').select('id,category,open_count,reply_count,last_email_sent_at').execute(),
      db('upload_batches').select('id,valid_leads,created_at').order('created_at', { ascending: false }).limit(5).execute()
    ]);

    const totalLeads = leads.data ? leads.data.length : 0;
    const activeCampaigns = campaigns.data ? campaigns.data.filter(c => c.status === 'active').length : 0;

    const cl = campaignLeads.data || [];
    const today = new Date().toISOString().split('T')[0];
    const todaySent = cl.filter(c => c.last_email_sent_at && c.last_email_sent_at.startsWith(today)).length;
    const totalReplies = cl.reduce((sum, c) => sum + (c.reply_count || 0), 0);
    const totalOpens = cl.reduce((sum, c) => sum + (c.open_count || 0), 0);

    // Hot leads - Interested or Meeting Request
    const hotLeads = cl.filter(c =>
      c.category && (
        c.category.toLowerCase().includes('interested') ||
        c.category.toLowerCase().includes('meeting')
      )
    );

    return {
      totalLeads,
      activeCampaigns,
      todaySent,
      totalReplies,
      totalOpens,
      hotLeadsCount: hotLeads.length,
      recentBatches: batches.data || []
    };
  },

  async getHotLeads() {
    const { data } = await db('campaign_leads')
      .select('id,category,reply_count,open_count,lead_id,campaign_id,created_at')
      .order('created_at', { ascending: false })
      .limit(50)
      .execute();

    if (!data || data.length === 0) return [];

    // Get leads with "interested" or "meeting" category
    const hot = data.filter(cl =>
      cl.category && (
        cl.category.toLowerCase().includes('interested') ||
        cl.category.toLowerCase().includes('meeting')
      )
    );

    // Get lead details for hot leads
    if (hot.length === 0) return [];

    const leadIds = [...new Set(hot.map(h => h.lead_id))];
    const { data: leads } = await db('leads')
      .select('id,email,first_name,last_name,company_name,job_title')
      .in('id', leadIds)
      .execute();

    const leadMap = {};
    (leads || []).forEach(l => leadMap[l.id] = l);

    return hot.map(h => ({
      ...h,
      lead: leadMap[h.lead_id] || {}
    })).slice(0, 10);
  },

  // ============ Upload ============
  async uploadCSV(file) {
    return uploadFile('upload-leads', file);
  },

  async getUploadHistory() {
    return db('upload_batches')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(20)
      .execute();
  },

  // ============ Scraping ============
  async startScrape(scraperType, payload) {
    return callFunction('scrape-leads', { scraperType, payload });
  },

  async getScrapeHistory() {
    return db('scraping_runs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(20)
      .execute();
  },

  // ============ Campaigns ============
  async getCampaigns() {
    return db('campaigns')
      .select('*')
      .order('created_at', { ascending: false })
      .execute();
  },

  async getCampaignWithLeads(campaignId) {
    const [campaign, campaignLeads] = await Promise.all([
      db('campaigns').select('*').eq('id', campaignId).single().execute(),
      db('campaign_leads').select('*').eq('campaign_id', campaignId).execute()
    ]);

    // Get lead details
    const leadIds = (campaignLeads.data || []).map(cl => cl.lead_id);
    let leads = [];
    if (leadIds.length > 0) {
      const result = await db('leads')
        .select('id,email,first_name,last_name,company_name,job_title')
        .in('id', leadIds)
        .execute();
      leads = result.data || [];
    }

    const leadMap = {};
    leads.forEach(l => leadMap[l.id] = l);

    const enrichedLeads = (campaignLeads.data || []).map(cl => ({
      ...cl,
      lead: leadMap[cl.lead_id] || {}
    }));

    return {
      campaign: campaign.data,
      leads: enrichedLeads
    };
  },

  async launchCampaign(name, leadIds) {
    return callFunction('launch-campaign', { name, lead_ids: leadIds });
  },

  // ============ Leads ============
  async getLeads(search = '', filters = {}) {
    let query = db('leads').select('*').order('created_at', { ascending: false }).limit(100);

    if (search) {
      // PostgREST doesn't have OR easily, so search by email
      query = query.ilike('email', `%${search}%`);
    }

    if (filters.industry) {
      query = query.eq('industry', filters.industry);
    }

    if (filters.upload_batch_id) {
      query = query.eq('upload_batch_id', filters.upload_batch_id);
    }

    return query.execute();
  },

  async getLeadDetail(leadId) {
    const [lead, campaignLeads] = await Promise.all([
      db('leads').select('*').eq('id', leadId).single().execute(),
      db('campaign_leads').select('*').eq('lead_id', leadId).execute()
    ]);

    // Get campaign names
    const campaignIds = (campaignLeads.data || []).map(cl => cl.campaign_id);
    let campaigns = [];
    if (campaignIds.length > 0) {
      const result = await db('campaigns').select('id,name,status').in('id', campaignIds).execute();
      campaigns = result.data || [];
    }

    const campaignMap = {};
    campaigns.forEach(c => campaignMap[c.id] = c);

    return {
      lead: lead.data,
      campaigns: (campaignLeads.data || []).map(cl => ({
        ...cl,
        campaign: campaignMap[cl.campaign_id] || {}
      }))
    };
  },

  // ============ Analytics ============
  async getAnalytics() {
    const [campaigns, analytics] = await Promise.all([
      db('campaigns').select('id,name,smartlead_campaign_id,status').execute(),
      db('campaign_analytics').select('*').order('date', { ascending: true }).execute()
    ]);

    // Calculate totals per campaign
    const campaignMap = {};
    (campaigns.data || []).forEach(c => campaignMap[c.id] = { ...c, totals: { sent: 0, opens: 0, clicks: 0, replies: 0, bounces: 0 } });

    (analytics.data || []).forEach(a => {
      if (campaignMap[a.campaign_id]) {
        campaignMap[a.campaign_id].totals.sent += a.sent_count || 0;
        campaignMap[a.campaign_id].totals.opens += a.open_count || 0;
        campaignMap[a.campaign_id].totals.clicks += a.click_count || 0;
        campaignMap[a.campaign_id].totals.replies += a.reply_count || 0;
        campaignMap[a.campaign_id].totals.bounces += a.bounce_count || 0;
      }
    });

    // Overall funnel from campaign_leads
    const { data: allCL } = await db('campaign_leads').select('smartlead_status,category,open_count,reply_count').execute();
    const cl = allCL || [];

    const funnel = {
      total: cl.length,
      reached: cl.filter(c => c.smartlead_status !== 'started').length,
      opened: cl.filter(c => c.open_count > 0).length,
      replied: cl.filter(c => c.reply_count > 0).length,
      interested: cl.filter(c => c.category && c.category.toLowerCase().includes('interested')).length,
      meeting: cl.filter(c => c.category && c.category.toLowerCase().includes('meeting')).length,
    };

    return {
      campaigns: Object.values(campaignMap),
      analytics: analytics.data || [],
      funnel
    };
  }
};
