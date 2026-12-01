-- Teacher feedback (1 Dec): run once in the Supabase SQL Editor, after
-- schema_05_withdraw.sql. Safe to re-run.
--   1. An offer cannot be below 60% of the asking price (sales).
--   2. Only the SELLER allocates an agent to a listing (an agent cannot assign
--      themselves) and only an agent account can be allocated. An agent manages
--      only the listings allocated to them.
--   3. Buyer, seller and agent discuss each offer / rental application
--      (request_messages).

-- ---------------------------------------------------------------------------
-- 1. Offers: at least 60% of the asking price
-- ---------------------------------------------------------------------------
create or replace function public.check_offer_amount()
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
    raise exception 'An offer cannot be below 60%% of the asking price (minimum %).', round(p.price * 0.6);
  end if;
  return new;
end;
$$;

drop trigger if exists offers_check_amount on public.offers;
create trigger offers_check_amount
  before insert or update of amount on public.offers
  for each row execute procedure public.check_offer_amount();

-- ---------------------------------------------------------------------------
-- 2. Only the seller allocates an agent
-- ---------------------------------------------------------------------------
-- A seller manages their own listings; an agent manages the listings that a
-- seller allocated to them (before, any agent managed every listing).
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

-- agent_id can only be changed by the seller of the listing, and only to an
-- agent account. (auth.uid() is null in the SQL Editor, so manual tests work.)
create or replace function public.check_property_agent()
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

  if new.agent_id is not null
     and (select role from public.profiles where id = new.agent_id) is distinct from 'agent' then
    raise exception 'Only an agent account can be allocated to a listing';
  end if;

  return new;
end;
$$;

drop trigger if exists properties_check_agent on public.properties;
create trigger properties_check_agent
  before insert or update on public.properties
  for each row execute procedure public.check_property_agent();

-- ---------------------------------------------------------------------------
-- 3. Discussion about an offer or a rental application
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

-- Who can take part: the buyer who made the offer / application, the seller of
-- the property and the agent allocated to it.
create or replace function public.can_access_request(p_offer_id bigint, p_application_id bigint)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.can_manage_property(public.request_property(p_offer_id, p_application_id))
    or exists (select 1 from public.offers where offer_id = p_offer_id and buyer_id = auth.uid())
    or exists (select 1 from public.rental_applications where application_id = p_application_id and buyer_id = auth.uid())
$$;

alter table public.request_messages enable row level security;

drop policy if exists "Read request messages" on public.request_messages;
create policy "Read request messages"
  on public.request_messages for select
  to authenticated
  using (public.can_access_request(offer_id, application_id));

drop policy if exists "Write request messages" on public.request_messages;
create policy "Write request messages"
  on public.request_messages for insert
  to authenticated
  with check (sender_id = auth.uid() and public.can_access_request(offer_id, application_id));
