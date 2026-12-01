-- Week 5 rules asked by the professor. Run once in the Supabase SQL Editor,
-- AFTER schema_05_withdraw.sql. Safe to re-run.
--
--   1. A sale offer cannot be below 60% of the asking price.
--   2. Only the Seller can allocate an agent to a listing (agents cannot
--      assign themselves); an agent only manages the listings allocated to them.
--   3. Buyer, Seller and Agent can exchange messages on an offer.

-- ---------------------------------------------------------------------------
-- 1. Minimum offer: 60% of the asking price (sales only)
-- ---------------------------------------------------------------------------
create or replace function public.check_offer_minimum()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  p public.properties%rowtype;
begin
  select * into p from public.properties where property_id = new.property_id;
  if p.transaction_type = 'sale' and new.amount < p.price * 0.6 then
    raise exception 'An offer cannot be below 60%% of the asking price (minimum: %)', round(p.price * 0.6);
  end if;
  return new;
end;
$$;

drop trigger if exists offers_check_minimum on public.offers;
create trigger offers_check_minimum
  before insert on public.offers
  for each row execute procedure public.check_offer_minimum();

-- ---------------------------------------------------------------------------
-- 2. Only the seller allocates an agent
-- ---------------------------------------------------------------------------
-- An agent now manages (edits, answers offers/enquiries/viewings) only the
-- listings that a seller allocated to them.
create or replace function public.can_manage_property(p_property_id bigint)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.properties
    where property_id = p_property_id
      and (seller_id = auth.uid() or agent_id = auth.uid())
  )
$$;

-- agent_id can only be changed by the listing's seller, and only to an agent.
-- (auth.uid() is null in the SQL Editor, so manual tests are still possible.)
create or replace function public.check_agent_allocation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'UPDATE' and new.agent_id is not distinct from old.agent_id then
    return new;
  end if;

  if auth.uid() is not null and auth.uid() is distinct from new.seller_id then
    raise exception 'Only the seller can allocate an agent to this listing';
  end if;

  if new.agent_id is not null and not exists (
    select 1 from public.profiles where id = new.agent_id and role = 'agent'
  ) then
    raise exception 'The allocated user must be an agent';
  end if;

  return new;
end;
$$;

drop trigger if exists properties_check_agent on public.properties;
create trigger properties_check_agent
  before insert or update on public.properties
  for each row execute procedure public.check_agent_allocation();

-- ---------------------------------------------------------------------------
-- 3. Messages on an offer (buyer <-> seller <-> agent)
-- ---------------------------------------------------------------------------
create table if not exists public.offer_messages (
  message_id bigint generated always as identity primary key,
  offer_id bigint not null references public.offers (offer_id) on delete cascade,
  sender_id uuid not null references public.profiles (id),
  body text not null check (length(trim(body)) > 0),
  created_at timestamptz not null default now()
);

create index if not exists offer_messages_offer_idx on public.offer_messages (offer_id, created_at);

-- Who can read / write the thread: the buyer who made the offer, the seller
-- and the agent allocated to the listing.
create or replace function public.can_access_offer(p_offer_id bigint)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.offers o
    where o.offer_id = p_offer_id
      and (o.buyer_id = auth.uid() or public.can_manage_property(o.property_id))
  )
$$;

alter table public.offer_messages enable row level security;

drop policy if exists "Read offer messages" on public.offer_messages;
create policy "Read offer messages"
  on public.offer_messages for select
  to authenticated
  using (public.can_access_offer(offer_id));

drop policy if exists "Send offer messages" on public.offer_messages;
create policy "Send offer messages"
  on public.offer_messages for insert
  to authenticated
  with check (sender_id = auth.uid() and public.can_access_offer(offer_id));
