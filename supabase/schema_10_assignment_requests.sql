-- Run once in the Supabase SQL Editor (after schema_09). Safe to re-run.
-- An agent can ask to manage a listing that has no agent; the seller accepts
-- (which allocates the agent) or declines. Only the seller allocates an agent.
create table if not exists public.agent_requests (
  request_id uuid primary key default gen_random_uuid(),
  property_id bigint not null references public.properties(property_id) on delete cascade,
  agent_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','accepted','declined')),
  created_at timestamptz not null default now()
);
create unique index if not exists agent_requests_one_pending
  on public.agent_requests (property_id, agent_id) where status = 'pending';
alter table public.agent_requests enable row level security;

drop policy if exists "Agent requests read" on public.agent_requests;
create policy "Agent requests read" on public.agent_requests for select to authenticated
  using (agent_id = auth.uid()
    or exists (select 1 from public.properties p where p.property_id = agent_requests.property_id and p.seller_id = auth.uid()));

drop policy if exists "Agent requests insert" on public.agent_requests;
create policy "Agent requests insert" on public.agent_requests for insert to authenticated
  with check (agent_id = auth.uid() and status = 'pending'
    and exists (select 1 from public.properties p where p.property_id = agent_requests.property_id and p.agent_id is null)
    and exists (select 1 from public.profiles pr where pr.id = auth.uid() and pr.role = 'agent'));

drop policy if exists "Agent requests seller decides" on public.agent_requests;
create policy "Agent requests seller decides" on public.agent_requests for update to authenticated
  using (exists (select 1 from public.properties p where p.property_id = agent_requests.property_id and p.seller_id = auth.uid()))
  with check (status in ('accepted','declined'));

drop policy if exists "Agent requests withdraw" on public.agent_requests;
create policy "Agent requests withdraw" on public.agent_requests for delete to authenticated
  using (agent_id = auth.uid() and status = 'pending');
