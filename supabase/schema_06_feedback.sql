-- Teacher feedback (1 Dec): run once in the Supabase SQL Editor, after
-- schema_05_withdraw.sql. Safe to re-run.
--   1. An offer cannot be below 50% of the asking price.
--   2. A seller can allocate an agent to a listing: only an agent account can be allocated.
--   3. Seller and agent can discuss each offer / rental application (request_messages).

-- ---------------------------------------------------------------------------
-- 1. Offers: at least 50% of the asking price
-- ---------------------------------------------------------------------------
create or replace function public.check_offer_amount()
returns trigger
language plpgsql
as $$
declare
  v_price numeric;
begin
  select price into v_price from public.properties where property_id = new.property_id;
  if v_price is not null and new.amount < v_price * 0.5 then
    raise exception 'An offer cannot be below 50%% of the asking price (minimum %).', round(v_price * 0.5);
  end if;
  return new;
end;
$$;

drop trigger if exists offers_check_amount on public.offers;
create trigger offers_check_amount
  before insert or update of amount on public.offers
  for each row execute procedure public.check_offer_amount();

-- ---------------------------------------------------------------------------
-- 2. Allocate an agent: properties.agent_id must be an agent account
-- ---------------------------------------------------------------------------
create or replace function public.check_property_agent()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.agent_id is not null
     and new.agent_id is distinct from old.agent_id
     and (select role from public.profiles where id = new.agent_id) is distinct from 'agent' then
    raise exception 'Only an agent account can be allocated to a listing';
  end if;
  return new;
end;
$$;

drop trigger if exists properties_check_agent on public.properties;
create trigger properties_check_agent
  before update of agent_id on public.properties
  for each row execute procedure public.check_property_agent();

-- ---------------------------------------------------------------------------
-- 3. Seller <-> agent discussion about an offer or a rental application
-- ---------------------------------------------------------------------------
create table if not exists public.request_messages (
  message_id bigint generated always as identity primary key,
  offer_id bigint references public.offers (offer_id) on delete cascade,
  application_id bigint references public.rental_applications (application_id) on delete cascade,
  sender_id uuid not null default auth.uid() references public.profiles (id),
  body text not null check (length(trim(body)) between 1 and 1000),
  created_at timestamptz not null default now(),
  -- a message belongs to exactly one offer or one application
  check ((offer_id is null) <> (application_id is null))
);

create index if not exists request_messages_offer_idx on public.request_messages (offer_id);
create index if not exists request_messages_application_idx on public.request_messages (application_id);

-- The property an offer / application (and so a message) is about.
create or replace function public.request_property(p_offer_id bigint, p_application_id bigint)
returns bigint
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select property_id from public.offers where offer_id = p_offer_id),
    (select property_id from public.rental_applications where application_id = p_application_id)
  )
$$;

alter table public.request_messages enable row level security;

-- Only the people managing the property (its seller and the agents) see and
-- write the discussion; the buyer does not.
drop policy if exists "Read request messages" on public.request_messages;
create policy "Read request messages"
  on public.request_messages for select
  to authenticated
  using (public.can_manage_property(public.request_property(offer_id, application_id)));

drop policy if exists "Write request messages" on public.request_messages;
create policy "Write request messages"
  on public.request_messages for insert
  to authenticated
  with check (
    sender_id = auth.uid()
    and public.can_manage_property(public.request_property(offer_id, application_id))
  );
