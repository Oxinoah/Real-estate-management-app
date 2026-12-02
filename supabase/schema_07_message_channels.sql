-- Who talks to whom on an offer / rental application (teacher feedback).
-- Run once in the Supabase SQL Editor, AFTER schema_06_feedback.sql. Safe to re-run.
--
--   channel 'buyer': the buyer talks to the AGENT when a seller allocated one,
--                    otherwise directly to the SELLER.
--   channel 'team' : the agent keeps the SELLER informed (agent <-> seller);
--                    the buyer does not see it.

alter table public.request_messages
  add column if not exists channel text not null default 'team'
  check (channel in ('buyer', 'team'));
-- messages written before this change were seller <-> agent: they stay 'team';
-- new messages are buyer messages unless the app says 'team'.
alter table public.request_messages alter column channel set default 'buyer';

create or replace function public.can_access_request(p_offer_id bigint, p_application_id bigint, p_channel text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  with req as (
    select p.seller_id, p.agent_id,
           coalesce(
             (select buyer_id from public.offers where offer_id = p_offer_id),
             (select buyer_id from public.rental_applications where application_id = p_application_id)
           ) as buyer_id
    from public.properties p
    where p.property_id = public.request_property(p_offer_id, p_application_id)
  )
  select exists (
    select 1 from req
    where case p_channel
      -- agent <-> seller
      when 'team'  then auth.uid() in (req.seller_id, req.agent_id)
      -- buyer <-> agent, or buyer <-> seller when no agent is allocated
      else auth.uid() = req.buyer_id or auth.uid() = coalesce(req.agent_id, req.seller_id)
    end
  )
$$;

drop policy if exists "Read request messages" on public.request_messages;
create policy "Read request messages"
  on public.request_messages for select
  to authenticated
  using (public.can_access_request(offer_id, application_id, channel));

drop policy if exists "Write request messages" on public.request_messages;
create policy "Write request messages"
  on public.request_messages for insert
  to authenticated
  with check (sender_id = auth.uid() and public.can_access_request(offer_id, application_id, channel));
