-- ============================================
-- SmartLead Hub: Core Database Schema
-- Migration 001: Create Core Tables
-- Run this in: Supabase SQL Editor
-- ============================================

-- 1. Upload Batches - tracks each CSV upload
CREATE TABLE IF NOT EXISTS public.upload_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  file_name TEXT NOT NULL,
  total_rows INTEGER NOT NULL DEFAULT 0,
  valid_leads INTEGER NOT NULL DEFAULT 0,
  invalid_leads INTEGER NOT NULL DEFAULT 0,
  duplicate_leads INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'completed', 'failed')),
  error_details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Leads - central lead store (36 columns mapped from CSV)
CREATE TABLE IF NOT EXISTS public.leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  first_name TEXT,
  last_name TEXT,
  phone_number TEXT,
  company_name TEXT,
  website TEXT,
  location TEXT,
  linkedin_profile TEXT,
  company_url TEXT,
  job_title TEXT,
  headline TEXT,
  industry TEXT,
  seniority_level TEXT,
  functional_level TEXT,
  company_size TEXT,
  company_revenue TEXT,
  company_description TEXT,
  personal_email TEXT,
  company_linkedin TEXT,
  keywords TEXT,
  company_technologies TEXT,
  company_founded_year TEXT,
  company_phone TEXT,
  company_address TEXT,
  smartlead_lead_id INTEGER,
  upload_batch_id UUID REFERENCES public.upload_batches(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Campaigns - campaign configurations
CREATE TABLE IF NOT EXISTS public.campaigns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  smartlead_campaign_id INTEGER,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'active', 'paused', 'completed', 'stopped')),
  settings JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Campaign Leads - junction table with per-lead status
CREATE TABLE IF NOT EXISTS public.campaign_leads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  lead_id UUID NOT NULL REFERENCES public.leads(id) ON DELETE CASCADE,
  smartlead_status TEXT DEFAULT 'started' CHECK (smartlead_status IN ('started', 'inprogress', 'completed', 'blocked')),
  category TEXT,
  open_count INTEGER NOT NULL DEFAULT 0,
  click_count INTEGER NOT NULL DEFAULT 0,
  reply_count INTEGER NOT NULL DEFAULT 0,
  last_email_sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(campaign_id, lead_id)
);

-- 5. Webhook Events - raw events from Smartlead
CREATE TABLE IF NOT EXISTS public.webhook_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL,
  smartlead_campaign_id INTEGER,
  smartlead_lead_id INTEGER,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  processed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Campaign Analytics - daily stats snapshots
CREATE TABLE IF NOT EXISTS public.campaign_analytics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id UUID NOT NULL REFERENCES public.campaigns(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  sent_count INTEGER NOT NULL DEFAULT 0,
  open_count INTEGER NOT NULL DEFAULT 0,
  click_count INTEGER NOT NULL DEFAULT 0,
  reply_count INTEGER NOT NULL DEFAULT 0,
  bounce_count INTEGER NOT NULL DEFAULT 0,
  unsubscribed_count INTEGER NOT NULL DEFAULT 0,
  synced_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(campaign_id, date)
);

-- ============================================
-- Indexes for performance
-- ============================================
CREATE INDEX IF NOT EXISTS idx_leads_email ON public.leads(email);
CREATE INDEX IF NOT EXISTS idx_leads_upload_batch ON public.leads(upload_batch_id);
CREATE INDEX IF NOT EXISTS idx_leads_company ON public.leads(company_name);
CREATE INDEX IF NOT EXISTS idx_leads_industry ON public.leads(industry);
CREATE INDEX IF NOT EXISTS idx_campaign_leads_campaign ON public.campaign_leads(campaign_id);
CREATE INDEX IF NOT EXISTS idx_campaign_leads_lead ON public.campaign_leads(lead_id);
CREATE INDEX IF NOT EXISTS idx_campaign_leads_category ON public.campaign_leads(category);
CREATE INDEX IF NOT EXISTS idx_webhook_events_created ON public.webhook_events(created_at);
CREATE INDEX IF NOT EXISTS idx_webhook_events_campaign ON public.webhook_events(smartlead_campaign_id);
CREATE INDEX IF NOT EXISTS idx_campaign_analytics_campaign ON public.campaign_analytics(campaign_id);
CREATE INDEX IF NOT EXISTS idx_campaign_analytics_date ON public.campaign_analytics(date);

-- ============================================
-- Enable Row Level Security
-- ============================================
ALTER TABLE public.upload_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.campaign_analytics ENABLE ROW LEVEL SECURITY;

-- ============================================
-- RLS Policies
-- ============================================

-- Authenticated users get full access
CREATE POLICY "authenticated_full_access_upload_batches" ON public.upload_batches FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "authenticated_full_access_leads" ON public.leads FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "authenticated_full_access_campaigns" ON public.campaigns FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "authenticated_full_access_campaign_leads" ON public.campaign_leads FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "authenticated_full_access_webhook_events" ON public.webhook_events FOR ALL USING (auth.role() = 'authenticated');
CREATE POLICY "authenticated_full_access_campaign_analytics" ON public.campaign_analytics FOR ALL USING (auth.role() = 'authenticated');

-- Anon access for webhook handler (Smartlead doesn't send JWT)
CREATE POLICY "anon_webhook_insert" ON public.webhook_events FOR INSERT WITH CHECK (TRUE);

-- Service role full access (for Edge Functions)
CREATE POLICY "service_role_upload_batches" ON public.upload_batches FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_role_leads" ON public.leads FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_role_campaigns" ON public.campaigns FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_role_campaign_leads" ON public.campaign_leads FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_role_webhook_events" ON public.webhook_events FOR ALL USING (auth.role() = 'service_role');
CREATE POLICY "service_role_campaign_analytics" ON public.campaign_analytics FOR ALL USING (auth.role() = 'service_role');

-- ============================================
-- Updated_at trigger
-- ============================================
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_updated_at_leads
  BEFORE UPDATE ON public.leads
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE TRIGGER set_updated_at_campaigns
  BEFORE UPDATE ON public.campaigns
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();
