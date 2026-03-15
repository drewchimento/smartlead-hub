create table if not exists public.scraping_runs (
    id uuid default gen_random_uuid() primary key,
    apify_run_id text not null,
    search_query jsonb not null,
    status text not null default 'started',
    total_leads_found integer default 0,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- set up RLS
alter table public.scraping_runs enable row level security;

create policy "Allow public read access to scraping_runs"
    on public.scraping_runs
    for select
    to public
    using (true);

create policy "Allow insert to scraping_runs"
    on public.scraping_runs
    for insert
    to public
    with check (true);

create policy "Allow edge functions to update scraping_runs"
    on public.scraping_runs
    for update
    to public
    using (true);

-- realtime
alter publication supabase_realtime add table public.scraping_runs;
