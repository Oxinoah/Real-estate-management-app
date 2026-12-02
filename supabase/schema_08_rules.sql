-- Run once in the Supabase SQL Editor, AFTER schema_07_message_channels.sql. Safe to re-run.
--   1. A buyer cannot have two pending offers (or two pending rental applications)
--      on the same property: wait for the answer or withdraw the old one.
--   2. Enquiries: when a seller allocated an agent, only that agent answers them
--      (without agent, the seller answers).

-- 1. One pending request per buyer and property -----------------------------
create or replace function public.check_one_pending_request()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_table_name = 'offers' and exists (
    select 1 from public.offers
    where property_id = new.property_id and buyer_id = new.buyer_id and status = 'pending'
  ) then
    raise exception 'You already have an offer in progress on this property. Wait for the answer or withdraw it first.';
  end if;
  if tg_table_name = 'rental_applications' and exists (
    select 1 from public.rental_applications
    where property_id = new.property_id and buyer_id = new.buyer_id and status = 'pending'
  ) then
    raise exception 'You already have a rental application in progress on this property. Wait for the answer or withdraw it first.';
  end if;
  return new;
end;
$$;

drop trigger if exists offers_one_pending on public.offers;
create trigger offers_one_pending
  before insert on public.offers
  for each row execute procedure public.check_one_pending_request();

drop trigger if exists applications_one_pending on public.rental_applications;
create trigger applications_one_pending
  before insert on public.rental_applications
  for each row execute procedure public.check_one_pending_request();

-- 2. Only the allocated agent answers the enquiries --------------------------
drop policy if exists "Respond to enquiries" on public.enquiries;
create policy "Respond to enquiries"
  on public.enquiries for update
  to authenticated
  using (exists (
    select 1 from public.properties p
    where p.property_id = enquiries.property_id
      and (p.agent_id = auth.uid() or (p.agent_id is null and p.seller_id = auth.uid()))
  ));
