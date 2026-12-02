-- More sample listings for the demo (all Active, 3 photos each).
-- Run once in the Supabase SQL Editor AFTER the accounts exist (it spreads the
-- listings over the seller accounts). Running it again does not duplicate anything.
-- Photos are the 6 Unsplash pictures already used by the project, combined
-- differently on each listing: replace the urls with your own whenever you like.

with sellers as (
  select id, row_number() over (order by created_at) - 1 as n, count(*) over () as total
  from public.profiles where role = 'seller'
),
samples(k, title, description, price, transaction_type, property_type, location) as (values
  (1,  'Haussmann flat near Bastille',    'Two-bedroom flat with high ceilings, parquet floors and a quiet courtyard view. Metro 3 minutes away.', 612000, 'sale', 'Apartment', 'Paris 11e'),
  (2,  'Sunny studio in Montmartre',      'Bright renovated studio with a mezzanine bed and a view over the rooftops.', 1150, 'rent', 'Studio', 'Paris 18e'),
  (3,  'Townhouse with roof terrace',     'Four-floor townhouse with a roof terrace, a modern kitchen and a small patio.', 1250000, 'sale', 'House', 'London N7'),
  (4,  'Riverside one-bedroom flat',      'One-bedroom flat with a balcony facing the Thames, concierge and gym in the building.', 2300, 'rent', 'Apartment', 'London SE1'),
  (5,  'Family apartment near the park',  'Three-bedroom apartment on the second floor, two bathrooms, parking space included.', 735000, 'sale', 'Apartment', 'Paris 15e'),
  (6,  'Charming cottage with garden',    'Three-bedroom cottage with a mature garden, a fireplace and a home office in the garage.', 925000, 'sale', 'House', 'Richmond'),
  (7,  'Furnished flat near the Sorbonne','Furnished one-bedroom flat, bills included, five minutes from the university.', 1450, 'rent', 'Apartment', 'Paris 5e'),
  (8,  'Modern loft in Shoreditch',       'Open-plan loft with exposed brick, large windows and a mezzanine bedroom.', 2750, 'rent', 'Apartment', 'London E2'),
  (9,  'Garden flat with private entrance','Two-bedroom ground-floor flat with a private garden and its own entrance.', 540000, 'sale', 'Apartment', 'London W12'),
  (10, 'Spacious house near the station', 'Five-bedroom house with a double garage, a large kitchen and a south-facing garden.', 1080000, 'sale', 'House', 'Versailles'),
  (11, 'Bright studio in the Marais',     'Fully equipped studio in the historic Marais, ideal for a student or a short contract.', 1050, 'rent', 'Studio', 'Paris 3e'),
  (12, 'Penthouse with city views',       'Top-floor penthouse with two terraces, a lift and a private cellar.', 1480000, 'sale', 'Apartment', 'Paris 16e')
),
pool(i, url) as (values
  (0, 'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=800&q=80'),
  (1, 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=800&q=80'),
  (2, 'https://images.unsplash.com/photo-1568605114967-8130f3a36994?w=800&q=80'),
  (3, 'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=800&q=80'),
  (4, 'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=800&q=80'),
  (5, 'https://images.unsplash.com/photo-1493809842364-78817add7ffb?w=800&q=80')
),
created as (
  insert into public.properties (seller_id, title, description, price, transaction_type, property_type, location, status)
  select s.id, v.title, v.description, v.price, v.transaction_type, v.property_type, v.location, 'active'
  from samples v
  join sellers s on s.n = (v.k - 1) % s.total
  where not exists (select 1 from public.properties p where p.title = v.title)
  returning property_id, title
)
insert into public.property_images (property_id, url)
select c.property_id, pl.url
from created c
join samples v on v.title = c.title
cross join generate_series(0, 2) as j
join pool pl on pl.i = (v.k + j * 2) % 6;
