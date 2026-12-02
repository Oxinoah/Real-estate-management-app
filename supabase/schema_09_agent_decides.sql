-- Run once in the Supabase SQL Editor, AFTER schema_08_rules.sql. Safe to re-run.
-- When a seller allocated an agent to a listing, only the agent accepts or
-- rejects the offers and rental applications on it. The agent informs the seller
-- through the messages and the seller answers what to do. Without an agent, the
-- seller decides. (A viewing request is not covered by this rule.)
create or replace function public.check_request_decision()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_agent uuid;
begin
  if old.status = 'pending' and new.status in ('accepted', 'rejected') and auth.uid() is not null then
    select agent_id into v_agent from public.properties where property_id = new.property_id;
    if v_agent is not null and auth.uid() <> v_agent then
      raise exception 'The agent allocated to this listing decides on offers and applications. Use the messages to tell the agent what you want.';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists offers_agent_decides on public.offers;
create trigger offers_agent_decides
  before update of status on public.offers
  for each row execute procedure public.check_request_decision();

drop trigger if exists applications_agent_decides on public.rental_applications;
create trigger applications_agent_decides
  before update of status on public.rental_applications
  for each row execute procedure public.check_request_decision();
