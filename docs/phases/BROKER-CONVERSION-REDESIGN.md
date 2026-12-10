# Broker conversion redesign — delivered increment

## Conversion improvements
- Homepage now positions Utopia.Broker as the growth platform for business brokers, with free broker registration primary and the existing interactive demo secondary.
- The journey covers broker pain points, listing exposure, enquiry management, buyer matching, real product imagery, marketplace examples, free account value, paid upgrades and FAQs.
- The product image is a screenshot of the actual existing demo, not a fabricated customer dashboard. Demonstration deals remain marked and no testimonials, customer totals or transaction claims were invented.
- Free account access is explicitly separated from paid publication, import credits and promotional capacity. No prices, allowances, security rules or billing integrations were changed.
- A shared broker acquisition presentation serves nine existing markets at `/for-brokers/$country`, with distinct currency/region guidance and existing market examples. Pages are English; Indonesia is not misrepresented as translated. They have unique metadata, reciprocal English-country alternatives and sitemap inclusion.
- Broker-specific signup links preselect the broker role and selected country. Stage one asks name, country, email and password; the existing persistent onboarding remains stage two for brokerage identity, logo and first listing.
- Pricing starts with free broker membership and monthly broker plans before seller/pack products. Removed the contradictory flat per-listing claim; exact plan totals and allowances remain authoritative.

## Illustrative calculator
Inputs are active listings, average success fee and assumed additional completed deals. Gross commission opportunity is fee × additional deals, not fee × portfolio × deals. Additional deals cannot exceed the entered portfolio. No period, exposure uplift, extra deals or guaranteed revenue is inferred. Outputs are before costs and tax; no financial input values are sent to analytics.

## Experiment and events
One headline experiment, `broker_headline_v1`, is implemented: A uses the requested outcome proposition; B uses a brokerage-growth alternative. Assignment occurs after hydration and stays in browser-session storage. This is a visit/session experiment, not persistent user identification. Neither version is declared a winner.

Five catalogued events passed collector schema validation:
- `project.broker_cta_clicked`: CTA placement, destination and optional headline variant.
- `project.broker_experiment_exposed`: experiment and variant.
- `project.growth_calculator_changed`: field name and market only.
- `project.registration_started`: submitted account type and country.
- `project.registration_completed`: account creation response and whether confirmation is required; this is not activation or payment.

Calls use the existing injected Lovable pipeline, not a competing tracker. Existing page-view analytics counts pricing visits. Browser-local checks verified handler emissions with a test stub; they do not prove live ingestion, which requires published traffic. Existing acquisition data is preserved.

## Tests and acceptance
- 45 regression tests passed across nine files, including four concrete calculator rules.
- Browser verified 382 × 591 mobile and 1440 × 1000 desktop homepage layout without horizontal overflow, actual product-image rendering, calculator result 2 × 25,000 = 50,000, broker signup intent, UK country preselection and broker-first pricing.
- No browser page errors were reported; current preview reported build OK.
- Signup navigation and form fields were checked. New-account email delivery, email confirmation and complete onboarding/publishing were not reverified in this increment.

## Outstanding requirements
- Actual testimonials require real authorized evidence; none were supplied, so none were added.
- A conversion dashboard grouped by country/device/channel/landing page, complete profile/publication/upgrade/payment events and live collection acceptance remain unfinished. Do not report invented conversion rates.
- Further CTA, free-offer, screenshot, pricing and signup experiments remain pending; changing multiple commercial presentation factors simultaneously would confound the first headline test.
- Genuine translations and deeper local editorial content remain pending review, not mass-generated thin pages.
- Existing payment, email configuration, commercial approval and full-production acceptance gates remain unchanged. Code is saved in preview, not published by this increment.

## Measurement safeguards
The existing north-star metric is buyer enquiries received on listings each week; the existing `enquiries` records count that metric. New broker acquisition events measure intermediate funnel interactions, not completed deals or recurring revenue. Headline results need real non-bot traffic and uncertainty analysis before selecting a winner.