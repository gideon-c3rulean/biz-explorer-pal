# Universal Explee acquisition and commerce — implementation report

## Outcome

The permanent `/explee` entry now supports broker and private-seller journeys over the existing account, listing, credit, purchase, subscription and payment-event infrastructure. It does not create a CRM, bespoke quotation flow or duplicate customer store. Ordinary onboarding requires no routine sales staff; paid activation remains deliberately closed until signed payment verification is configured.

## Existing features reused

- Existing registration, authenticated sessions, profiles and account types.
- Existing broker portfolio CSV/Excel import, column mapping, duplicate checks, Buyer Book, Deal Desk, enquiries and dashboard.
- Existing authoritative plans: Base A$200/month for 10 standard listings; Standard A$500 for 25; Pro A$1,100 for 50 plus 10 boosted; Boosted A$2,500 for 100 plus 50 boosted. Private single listing remains A$200 ex GST for 90 days.
- Existing credits, purchases, subscriptions, listings, confidential details and verified-payment ledger.
- Existing branded listing presentation and public listing route.

## New functionality

- Focused public `/explee` page with no ordinary site navigation, explicit customer-type selection and correction, trust copy and no invented performance claims.
- Seven-day onboarding sessions using random browser tokens; only SHA-256 token hashes are stored. Cookies are HttpOnly, Secure and SameSite=Lax. Sessions expire and can be linked only to the authenticated owner.
- Lightweight broker identification and links into the real demo and authenticated broker workflows. Free broker registration grants no paid listing capacity.
- Private-seller identification, financial/fact capture and real AI-assisted listing copy generation. Supplied financial values remain separate from generated prose; major currency units are converted exactly to cents.
- Editable preview, deterministic completeness checks, explicit advertising-authority approval and clear unpublished labelling.
- Shared product-offer descriptions disclosing allowances, renewal, cancellation, credit expiry, taxes and excluded outcomes.
- Shared server-authoritative checkout entry and atomic, idempotent credit-backed private-listing fulfilment.
- Eighteen registered funnel events with validated schemas. Account-created events are limited to genuinely new accounts and deduplicated per user.
- Direct Explee hyperlink attribution without an import, API or identity-matching dependency, as directed by the user.

## Database migrations

- `0011_create_explee_onboarding_sessions_and_funnel_events.sql`: private sessions and funnel events; anonymous and authenticated table access revoked.
- `0012_add_atomic_explee_session_workflows.sql`: locked session mutation and account-link functions.
- `0013_enforce_listing_entitlements_and_atomic_confidentiality.sql`: atomic credit-backed creation, publication, boost and confidentiality controls; ordinary browser writes cannot grant paid publication state.
- `0014_add_explee_customer_type_selection.sql`: atomic journey selection and correction.
- `0015_add_explee_fulfilment_and_payment_attribution.sql`: approved private-listing fulfilment and signed-payment Explee attribution.
- `0016_deduplicate_explee_account_created_events.sql`: genuinely-new-account rule and one account-created event per user.

## Payment integration status

**Blocked for live paid activation.** `STRIPE_WEBHOOK_SECRET` is not configured. Explee checkout fails closed before creating a payment session and displays that no payment was taken. The signed webhook and atomic catalogue-validation path exist, but no live signed-payment acceptance has passed. Legacy checkout/return verification elsewhere in the app still requires retirement after that gate passes. Renewal, failure, cancellation and refund lifecycle coverage remains incomplete.

## Explee integration status

The permanent hyperlink and `source=explee` attribution are operational. No Explee API, webhook, CSV/JSON import or identity matching was built because the user advised leads click the hyperlink and import should not be necessary. No anonymous Explee record lookup or existence disclosure exists. A future imported-data match requires an approved source and separate verification design.

## Funnel status

- Broker: selection, identification, real product preview links, existing plans and free registration are operational. Signed broker paid checkout remains gated by verified-payment configuration.
- Private seller: selection, identification, AI draft, exact financial preview, editing, deterministic review, authority approval, account linking and existing-credit publication passed end to end. Paid credit acquisition remains gated.
- Shared commerce: catalogue amounts, accounts, credits, purchases, subscriptions, payment events and listing fulfilment use existing stores. AI cannot set prices, entitlements, permissions, payment or publication state.

## Acceptance results

- TypeScript check passed.
- 74 tests passed across 13 files; catalogue prices, exact currency conversion, generated-copy separation, paid-state payload rejection and unknown-product failure are covered.
- Anonymous browser acceptance passed for broker identification/workspace and seller AI generation/edit/approval at desktop and 382px mobile width; no page errors or horizontal overflow.
- Signed synthetic seller acceptance passed: checkout refused before payment, one standard credit published the approved listing, the public listing showed A$250,000 asking price, A$500,000 revenue and A$80,000 EBITDA, and the completed session resumed correctly.
- Database readback confirmed the listing active, exact financial values, credit-consumption timestamp, zero remaining standard credits and completed session.
- Synthetic test rows used for publication were removed after verification.

## Remaining production blockers and audit findings

- Configure and approve the payment webhook signing secret; run signed live checkout, failure, duplicate-event, subscription and refund acceptance before enabling paid activation.
- Configure and verify the approved `utopiacapfin.com` sender before enabling email automation. No notification-email acceptance is claimed.
- Fresh hosted registration, email confirmation, social sign-in and recovery acceptance remains open; the signed test used a preconfirmed synthetic account.
- Custom attempt throttling was skipped at the user's direction. Expiring hashed tokens remain in place; no built-in server rate limiter was added.
- The broader audit still lists buyer-matching scope review, retirement of the unused URL-import server function, reproducible legacy verification-schema cleanup and full subscription lifecycle work.
- Market-specific fixed prices, tax approvals and legal/publication review remain external commercial gates.
- The latest changes are committed for the preview; they are not published to the live website by this report.
