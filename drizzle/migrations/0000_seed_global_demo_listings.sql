-- Seed ~12,600 demo listings across all nine live markets so search,
-- market landing pages and the sitemap have real depth for SEO.
-- Deterministic: derived from generate_series, no randomness.

with cty(rn, country, city, region) as (
  select row_number() over (), * from (values
    ('AU','Sydney','NSW'),('AU','Melbourne','VIC'),('AU','Brisbane','QLD'),('AU','Perth','WA'),
    ('AU','Adelaide','SA'),('AU','Gold Coast','QLD'),('AU','Canberra','ACT'),('AU','Hobart','TAS'),
    ('AU','Newcastle','NSW'),('AU','Geelong','VIC'),('AU','Sunshine Coast','QLD'),('AU','Darwin','NT'),
    ('NZ','Auckland','Auckland'),('NZ','Wellington','Wellington'),('NZ','Christchurch','Canterbury'),
    ('NZ','Hamilton','Waikato'),('NZ','Tauranga','Bay of Plenty'),('NZ','Dunedin','Otago'),
    ('NZ','Queenstown','Otago'),('NZ','Napier','Hawke''s Bay'),
    ('US','New York','NY'),('US','Los Angeles','CA'),('US','Chicago','IL'),('US','Houston','TX'),
    ('US','Phoenix','AZ'),('US','Miami','FL'),('US','Seattle','WA'),('US','Denver','CO'),
    ('US','Atlanta','GA'),('US','Boston','MA'),('US','Austin','TX'),('US','San Diego','CA'),
    ('US','Nashville','TN'),('US','Portland','OR'),('US','Las Vegas','NV'),('US','Philadelphia','PA'),
    ('GB','London','England'),('GB','Manchester','England'),('GB','Birmingham','England'),
    ('GB','Leeds','England'),('GB','Bristol','England'),('GB','Glasgow','Scotland'),
    ('GB','Edinburgh','Scotland'),('GB','Cardiff','Wales'),('GB','Belfast','Northern Ireland'),
    ('GB','Liverpool','England'),('GB','Brighton','England'),('GB','Newcastle upon Tyne','England'),
    ('CA','Toronto','ON'),('CA','Vancouver','BC'),('CA','Montreal','QC'),('CA','Calgary','AB'),
    ('CA','Ottawa','ON'),('CA','Edmonton','AB'),('CA','Winnipeg','MB'),('CA','Halifax','NS'),
    ('CA','Victoria','BC'),('CA','Quebec City','QC'),
    ('IE','Dublin','Leinster'),('IE','Cork','Munster'),('IE','Galway','Connacht'),
    ('IE','Limerick','Munster'),('IE','Waterford','Munster'),('IE','Kilkenny','Leinster'),
    ('SG','Central','Central'),('SG','Jurong','West'),('SG','Tampines','East'),
    ('SG','Woodlands','North'),('SG','Punggol','North-East'),('SG','Bukit Timah','Central'),
    ('ZA','Johannesburg','Gauteng'),('ZA','Cape Town','Western Cape'),('ZA','Durban','KwaZulu-Natal'),
    ('ZA','Pretoria','Gauteng'),('ZA','Port Elizabeth','Eastern Cape'),('ZA','Bloemfontein','Free State'),
    ('ZA','Stellenbosch','Western Cape'),('ZA','Nelspruit','Mpumalanga'),
    ('ID','Jakarta','DKI Jakarta'),('ID','Surabaya','East Java'),('ID','Bandung','West Java'),
    ('ID','Denpasar','Bali'),('ID','Canggu','Bali'),('ID','Ubud','Bali'),('ID','Medan','North Sumatra'),
    ('ID','Yogyakarta','Yogyakarta'),('ID','Semarang','Central Java'),('ID','Makassar','South Sulawesi'),
    ('ID','Tangerang','Banten'),('ID','Batam','Riau')
  ) v(country, city, region)
),
ind(rn, industry, noun) as (
  select row_number() over (), * from (values
    ('Food & Hospitality','Cafe & Roastery'),
    ('Food & Hospitality','Restaurant Group'),
    ('Food & Hospitality','Bakery & Patisserie'),
    ('Retail','Homewares Retailer'),
    ('Retail','Specialty Grocer'),
    ('Retail','Pet Supplies Store'),
    ('Professional Services','Accounting Practice'),
    ('Professional Services','Marketing Agency'),
    ('Professional Services','Recruitment Firm'),
    ('Health & Beauty','Day Spa & Wellness Clinic'),
    ('Health & Beauty','Dental Practice'),
    ('Health & Beauty','Boutique Gym'),
    ('Trades & Construction','Plumbing Business'),
    ('Trades & Construction','Electrical Contracting Business'),
    ('Trades & Construction','Landscaping Business'),
    ('Manufacturing','Food Manufacturing Plant'),
    ('Manufacturing','Packaging Manufacturer'),
    ('Transport & Logistics','Courier & Last-Mile Operator'),
    ('Transport & Logistics','Freight Forwarding Business'),
    ('Online & Technology','E-commerce Brand'),
    ('Online & Technology','SaaS Platform'),
    ('Online & Technology','Digital Marketplace'),
    ('Automotive','Auto Service Centre'),
    ('Automotive','Tyre & Mechanical Franchise'),
    ('Education & Training','Childcare Centre'),
    ('Education & Training','Vocational Training College'),
    ('Agriculture','Horticulture Operation'),
    ('Agriculture','Craft Beverage Producer'),
    ('Tourism & Leisure','Boutique Accommodation'),
    ('Tourism & Leisure','Adventure Tour Operator'),
    ('Cleaning','Commercial Cleaning Business'),
    ('Cleaning','Facilities Management Business')
  ) v(industry, noun)
),
adj(rn, adjective) as (
  select row_number() over (), * from (values
    ('Established'),('Profitable'),('Fully Managed'),('High-Growth'),('Award-Winning'),
    ('Turnkey'),('Long-Standing'),('Premium'),('Absentee-Run'),('Rapidly Scaling'),
    ('Well-Systemised'),('Market-Leading')
  ) v(adjective)
),
hook(rn, hook) as (
  select row_number() over (), * from (values
    ('Strong recurring revenue and a loyal repeat customer base.'),
    ('Experienced team in place, owner works on the business not in it.'),
    ('Long lease with favourable terms and clear scope to expand trading hours.'),
    ('Consistent year-on-year growth with documented financials.'),
    ('Blue-chip contracts underpinning predictable monthly income.'),
    ('Highly rated online with a steady flow of inbound enquiry.'),
    ('Genuine relocation sale — owner will support a full handover.'),
    ('Scalable systems, documented processes and low staff turnover.')
  ) v(hook)
),
nums as (select i from generate_series(1, 12600) i),
picks as (
  select
    n.i,
    c.country, c.city, c.region,
    d.industry, d.noun,
    a.adjective,
    h.hook,
    (60000 + ((n.i * 37) % 380) * 7500)::bigint as base_amount
  from nums n
  join cty c on c.rn = 1 + ((n.i * 7919) % (select count(*) from cty))
  join ind d on d.rn = 1 + ((n.i * 104729) % (select count(*) from ind))
  join adj a on a.rn = 1 + ((n.i * 1543) % (select count(*) from adj))
  join hook h on h.rn = 1 + ((n.i * 2749) % (select count(*) from hook))
),
made as (
  select
    p.*,
    p.adjective || ' ' || p.noun || ' — ' || p.city as title,
    (1985 + (p.i % 38)) as est_year,
    (2 + (p.i % 48)) as staff,
    (p.i % 19 = 0) as poa,
    (p.i % 23 = 0) as boost,
    (p.i % 11 = 0) as franchise
  from picks p
)
insert into public.listings (
  owner_id, title, slug, summary, description, industry, price_cents, price_label,
  location_city, location_state, country, image_url, images, is_franchise,
  revenue_cents, ebitda_cents, employees, established_year, status, boosted, views,
  created_at, updated_at
)
select
  'af86a47f-e4df-43bd-a84c-7cdf44d4384a'::uuid,
  m.title,
  lower(regexp_replace(regexp_replace(m.title, '[^a-zA-Z0-9]+', '-', 'g'), '(^-|-$)', '', 'g')) || '-' || m.i,
  m.adjective || ' ' || m.noun || ' for sale in ' || m.city || '. ' || m.hook,
  m.adjective || ' ' || m.noun || ' for sale in ' || m.city || ', ' || m.region || '.' || chr(10) || chr(10)
    || 'Trading since ' || (1985 + (m.i % 38))::text || ', this ' || lower(m.industry)
    || ' business employs ' || (2 + (m.i % 48))::text || ' staff and has built a strong position in the '
    || m.city || ' market. ' || m.hook || chr(10) || chr(10)
    || 'Financials, lease details and a full information memorandum are available to qualified buyers on '
    || 'signed confidentiality. This is a demonstration listing created to showcase how businesses are '
    || 'presented on Utopia.Broker across our ' || m.country || ' marketplace.',
  m.industry,
  case when m.poa then null
       when m.country = 'ID' then m.base_amount * 11000
       else m.base_amount * 100 end,
  case when m.poa then 'P.O.A' else null end,
  m.city,
  m.region,
  m.country,
  'https://picsum.photos/seed/utb' || m.i || '/1200/800',
  array[
    'https://picsum.photos/seed/utb' || m.i || '/1200/800',
    'https://picsum.photos/seed/utb' || (m.i + 20000) || '/1200/800'
  ],
  m.franchise,
  case when m.country = 'ID' then (m.base_amount * 11000 * 3) / 2 else (m.base_amount * 100 * 3) / 2 end,
  case when m.country = 'ID' then (m.base_amount * 11000) / 3 else (m.base_amount * 100) / 3 end,
  m.staff,
  m.est_year,
  'active'::listing_status,
  m.boost,
  (m.i * 13) % 900,
  now() - ((m.i % 400) || ' days')::interval,
  now() - ((m.i % 400) || ' days')::interval
from made m
on conflict (slug) do nothing;