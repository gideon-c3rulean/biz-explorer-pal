# Phase delivery: broker onboarding and concierge

## Implemented
- Repaired the interrupted AI event handling; the app builds again.
- `/onboarding` is a signed-in broker workspace with progressive brokerage and coverage questions, a real-record setup checklist, catalogue-based plan recommendations, a downloadable recommendation, private persisted AI conversation and saved review requests.
- Qualification and recommendations use existing plan codes and shared currency calculations. UK quotes remain explicitly indicative. Clicking Explore plans carries the broker's country to the existing pricing page.
- Registration preserves source attribution, safely sanitises return destinations and correctly waits for email confirmation instead of navigating as if a session exists.
- Optional organisation creation uses the existing secure RPC; it does not transfer listings, grant extra roles or change subscriptions.
- Qualification, proposal and support actions now write private audit records. Chat messages are stored in chronological order.
- All content routes were inspected and missing leaf descriptions/social metadata were supplied. Root-level fallback share images were removed; meaningful absolute leaf images are retained.

## Reused
Existing profiles, firm branding, listing counts, catalogue, geo conversion helpers, authentication/bearer middleware, site header, shadcn controls, dashboard/import and pricing checkout.

## Data and server changes
No new schema migration in this continuation. The prior `0003_acquisition_foundation` migration supplies the private tables and organisation RPC. Protected TanStack server functions handle acquisition actions; no new edge functions or payment changes were deployed.

## Verified
- Five commercial-rule tests pass: existing AUD entry price, published-plan volume limit, UK currency calculation, supported-country validation and safe same-origin returns.
- Authenticated UK broker saved details, created/downloaded a GBP recommendation, received real AI answers without sale guarantees, saved support requests and read the records back after reload.
- A subsequent chat retained user-before-assistant ordering; organisation creation and recommendation-to-GBP-pricing navigation succeeded.
- Desktop and 382px phone layouts rendered with no horizontal overflow; signed-out onboarding returned to sign-in. No runtime errors were observed in the initial central-flow browser test.
- Owner reads succeed and another test broker cannot read acquisition leads, messages, proposals, tickets or audit records. Direct browser writes are rejected; anonymous reads expose no acquisition records.
- The live database reports RLS enabled for all eight new private foundation tables.

## Not yet delivered
This is an onboarding/concierge milestone, not the complete autonomous acquisition platform. The concierge currently performs saved actions through explicit controls, not autonomous tool execution. Commerce replacement awaits a configured Stripe signing secret and real-event tests; existing checkout/activation is unchanged. Durable spreadsheet listing jobs, automatic lifecycle email, shared-asset organisation permissions, internal acquisition analytics and referrals remain separate roadmap phases. Email service/sender, verification rules, named administrators, referral terms and external acquisition-service credentials are still required. Fixed international pricing has a dedicated review phase; no prices were invented or new markets commercially approved.
