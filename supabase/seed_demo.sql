-- Demo data for several accounts per role (teacher feedback, 1 Dec).
-- 1. First create the accounts in the app with "Sign up", for example
--    3 Buyers, 2 Sellers and 2 Agents.
-- 2. Then run this file once in the Supabase SQL Editor (after schema_06).
-- It gives every seller listings (sale + rent, with photos), allocates agents
-- to some of them (others stay unassigned for "Assign to me"), and makes every
-- buyer send competing offers, rental applications and questions.
-- Running it again does not duplicate anything.

-- 1. Two listings for every seller who has none yet --------------------------
with sellers as (
  select id, row_number() over (order by created_at) as n
  from public.profiles where role = 'seller'
),
samples(k, title, description, price, transaction_type, property_type, location, photo) as (values
  (1, 'Canal-side flat', 'One-bedroom flat with a balcony over the canal, 5 minutes from the station.', 425000, 'sale', 'Apartment', 'London W9', 'photo-1502672260266-1c1ef2d93688'),
  (1, 'Furnished studio near Marylebone', 'Bright furnished studio, bills included, close to the campus.', 1350, 'rent', 'Studio', 'London NW1', 'photo-1522708323590-d24dbb6b0267'),
  (2, 'Victorian terrace house', 'Three bedrooms, garden and period features on a quiet street.', 720000, 'sale', 'House', 'London N1', 'photo-1568605114967-8130f3a36994'),
  (2, 'Two-bedroom flat with terrace', 'Top-floor flat with a private terrace and a lift.', 2100, 'rent', 'Apartment', 'London E8', 'photo-1560448204-e02f11c3d0e2'),
  (3, 'Family house with garden', 'Four-bedroom house with a large garden and a garage.', 890000, 'sale', 'House', 'Richmond', 'photo-1512917774080-9991f1c4c750'),
  (3, 'Loft with city view', 'Open-plan loft with large windows and a mezzanine bedroom.', 1800, 'rent', 'Apartment', 'London E1', 'photo-1493809842364-78817add7ffb')
),
created as (
  insert into public.properties (seller_id, title, description, price, transaction_type, property_type, location, status)
  select s.id, v.title, v.description, v.price, v.transaction_type, v.property_type, v.location, 'active'
  from sellers s
  join samples v on v.k = ((s.n - 1) % 3) + 1
  where not exists (select 1 from public.properties p where p.seller_id = s.id)
  returning property_id, title
)
insert into public.property_images (property_id, url)
select c.property_id, 'https://images.unsplash.com/' || v.photo || '?w=800&q=80'
from created c join samples v on v.title = c.title;

-- 2. Allocate the agents, round robin, to every other unassigned listing ----
with agents as (
  select id, row_number() over (order by created_at) - 1 as n, count(*) over () as total
  from public.profiles where role = 'agent'
),
listings as (
  select property_id, row_number() over (order by property_id) - 1 as n
  from public.properties where agent_id is null and status = 'active'
)
update public.properties p set agent_id = a.id
from listings l join agents a on a.n = (l.n / 2) % a.total
where p.property_id = l.property_id and l.n % 2 = 0
  and not exists (select 1 from public.properties x where x.agent_id is not null);

-- 3. Competing offers: every buyer offers 85-95% of the price ----------------
with buyers as (
  select id, row_number() over (order by created_at) as n from public.profiles where role = 'buyer'
)
insert into public.offers (property_id, buyer_id, amount)
select p.property_id, b.id, round(p.price * (0.95 - 0.05 * ((b.n - 1) % 3)))
from public.properties p cross join buyers b
where p.status = 'active' and p.transaction_type = 'sale'
  and not exists (select 1 from public.offers o where o.property_id = p.property_id and o.buyer_id = b.id);

-- 4. Rental applications from every buyer ------------------------------------
with buyers as (
  select id, row_number() over (order by created_at) as n from public.profiles where role = 'buyer'
)
insert into public.rental_applications (property_id, buyer_id, move_in_date, notes)
select p.property_id, b.id, current_date + (14 * b.n)::int,
       (array['Student, no pets', 'Working nearby, references available', 'Couple, non-smokers'])[((b.n - 1) % 3) + 1]
from public.properties p cross join buyers b
where p.status = 'active' and p.transaction_type = 'rent'
  and not exists (select 1 from public.rental_applications r where r.property_id = p.property_id and r.buyer_id = b.id);

-- 5. One question from the first buyer on each active listing ----------------
insert into public.enquiries (property_id, buyer_id, message)
select p.property_id, b.id, 'Hello, is the property still available for a viewing this week?'
from public.properties p
cross join (select id from public.profiles where role = 'buyer' order by created_at limit 1) b
where p.status = 'active'
  and not exists (select 1 from public.enquiries e where e.property_id = p.property_id and e.buyer_id = b.id);

-- 6. Start the seller <-> agent discussion on the best offer of each listing --
insert into public.request_messages (offer_id, sender_id, body, channel)
select distinct on (o.property_id) o.offer_id, p.agent_id,
       'This is the best offer so far. Do you want me to accept it or wait for the other buyers?', 'team'
from public.offers o join public.properties p on p.property_id = o.property_id
where p.agent_id is not null and o.status = 'pending'
  and not exists (select 1 from public.request_messages m join public.offers x on x.offer_id = m.offer_id
                  where x.property_id = o.property_id)
order by o.property_id, o.amount desc;
