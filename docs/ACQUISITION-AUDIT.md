# Autonomous acquisition engine — audit and delivery gates

## Existing application
- React 19 / TanStack Start, file routes, TanStack Query, Tailwind v4 and existing shadcn controls. No replacement framework or authentication is needed.
- The existing Cloud connection serves preview and production. Accounts use email/password authentication; profiles contain broker identity, company, biography, logo, website and country. There is no organisation membership or internal administrator role system.
- Listings are user-owned with draft/active/expired/sold states, images, country, financial metrics and confidential data separated into listing_confidential. Owner read/write policies exist. Public reads select active rows. Existing enquiry, NDA, deal-document, saved-listing, notification and buyer-criteria systems are reusable.
- Deal Desk persists five AI deliverable types, matches buyers and records outreach. Demo is public. Buyer Book already accepts CSV/Excel. PDF, DOCX, XLSX and email export utilities and firm branding/microsites are reusable.
- Dashboard, account, branding, seller editor, market search, listing dossiers, broker directory, valuation, sitemap and public content routes already exist. Most protected pages currently gate in effects rather than a pathless authenticated layout; new protected pages must use the managed layout instead.
- Listing import currently accepts up to ten URLs and creates drafts. It has no spreadsheet field mapping, persistent job/row reports, durable worker or retry mechanism. Preserve it; do not broaden competitor scraping.
- Billing uses existing stripe-checkout and stripe-verify edge functions, purchases, subscriptions and ad_credits. Prices are duplicated between client and checkout; nine markets use indicative FX and fixed tax assumptions. There is no approved market-specific catalogue or launch-readiness process.
- Payment-return verification writes purchases/subscriptions/credits after Stripe session lookup. Its paid-or-complete test and non-transactional credit updates need replacement. No signature-verified webhook or webhook signing secret is configured. Do not silently retire the production payment path.
- Existing storage usage: listing-images and deal-docs; firm branding embeds capped logo data URLs. Bucket configuration is being checked separately. No durable background scheduler is installed (cron.job absent).
- Configured private secrets: managed AI credential and Stripe secret. No email provider, email sender, Stripe webhook signing secret or Explee credential is configured. Workspace connections are not linked to this app.
- No existing automated test files were found. Existing observability reports build OK.

## Reuse rather than duplicate
Keep profiles, listings, subscriptions, purchases, ad_credits, enquiries, notifications, buyer_criteria, deal_assets, deal_outreach and firm_branding. Onboarding derives completion from these records, not a competing profile or listing store. Organisation membership is additive and does not reassign existing assets.

## Delivery sequence
1. **Foundation:** organisation membership, owner-private acquisition leads/events, conversations, proposals, support cases and audit trail; bounded secure functions and small rule tests.
2. **Acquisition and onboarding:** source attribution on registration, progressive qualification, resumable checklist, existing account/branding/listing links. Never accept converted/paid state from the browser.
3. **Concierge:** real AI grounded in the existing price/market/capability catalogue; deterministic plan eligibility and proposals; explicit actions, persisted conversation, private support escalation. AI never changes payment or publication state.
4. **Commerce:** after approval, build/test signed, transactional, idempotent payment notifications and billing portal; only then retire redirect activation. Obtain approved fixed local prices, tax policy and launch countries. Annual prices must not be invented.
5. **Organisation onboarding:** opt-in organisation creation initially; moving asset ownership and shared listing access requires an approved migration design. Verification stays unverified until real checks finish.
6. **Fulfilment:** durable CSV/Excel import jobs, mapping, row validation, duplicate detection and approval; publication continues through existing credit/publication rules.
7. **Automation:** verified email sender/provider, consent and suppression, durable delayed jobs, retries and circuit breakers; do not claim email delivery before configuration.
8. **Administration:** separately authorised internal roles, real aggregate funnel/revenue/AI/exception metrics, excluding synthetic marketplace seed rows from commercial performance.
9. **Hardening:** real payment failure/duplicate-event tests, two-tenant RLS checks, authenticated flows, spreadsheet jobs, mobile and international checkout.

## Explicit release gates
- Approval to replace the payment activation path; Stripe webhook setup and verified real test events.
- Approved fixed local prices and commercial launch readiness; preserve current indicative pricing until then.
- Email provider and verified sender, marketing consent/retention/unsubscribe policy; no automated marketing yet.
- Explee or other acquisition service connection and authorised API contract.
- Referral commission rules approved separately from M&A transaction fees.
- Named internal admin(s), verification requirements and organisation asset-transfer approval.

## Preservation
The foundation migration adds only new private structures and functions. It does not delete or rewrite customer rows, alter auth, modify publication rules, activate subscriptions, grant credits, enable marketing or change checkout.
