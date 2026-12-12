# Utopia.Broker — final delivery roadmap

## Production funnel optimisation — active increment
- [ ] Audit the public catalogue, checkout, entitlements, cancellation, refunds and both journeys; record gaps.
- [ ] Replace new-customer public products with the authorised Solo/Growth/Scale and 180-day private listing, preserving historical customers.
- [ ] Show immediate broker/seller selection and upfront AUD pricing on `/explee`; remove obsolete public packs and prices.
- [ ] Enforce active-slot/seat limits, private duration and signed payment lifecycle, without migrating existing subscriptions.
- [ ] Verify synthetic broker/seller/payment/security flows and mobile/desktop; report external release gates honestly.


## Universal Explee acquisition and commerce — delivered increment
- [x] Audit every existing acquisition, marketplace, AI, account, catalogue, payment and analytics path; identify operational, demonstration and incomplete capabilities without duplicating them.
- [x] Build permanent public `/explee` entry with broker/private-seller selection, expiring hashed onboarding sessions and no anonymous access to imported Explee records.
- [x] Use direct Explee hyperlink attribution and ordinary onboarding without identity matching; the user advised API/webhook/import integration is unnecessary because leads click the link. Any future imported-record matching requires a separate approved data source.
- [x] Reuse broker registration, workspace preview, portfolio import, Buyer Book, Deal Desk and existing catalogue; reuse private-seller listing preparation, editable preview and existing single-listing checkout.
- [x] Unify product/entitlement descriptions and funnel instrumentation; keep prices server-authoritative and signed-payment activation gated on the missing webhook secret.
- [x] Add synthetic-data acceptance tests for selection, sessions, privacy, pricing, listing preparation and commerce boundaries; document deferred custom throttling plus external payment/email/market release blockers in `docs/phases/EXPLEE-UNIVERSAL-COMMERCE.md`. Live paid activation, email, hosted-registration acceptance and publication remain open in their existing phases.

## Activation guidance — current increment
- [x] Add record-backed next steps to onboarding and contextual subscription allowance recommendations.
- [x] Test next-step priority, allowance boundaries, expired subscriptions and catalogue limits; verify signed-in profile → branding → import guidance on mobile and desktop. Live paid-subscription prompt acceptance remains in Phase 8.
- [x] Document remaining consent-aware email automation and live billing gates without enabling either.

## Renewed autonomous brief — current increment
- [x] Add record-backed broker activation, country/channel revenue and subscription distribution to private administration.
- [x] Test currency isolation, unique-broker conversion and demonstration exclusion; verify administrator and non-administrator access.
- [x] Record delivered scope and remaining automation/payment/email gates without claiming full completion in docs/phases/AUTONOMOUS-GROWTH-UPGRADE.md.

## Broker conversion redesign — active increment
- [x] Reposition the homepage around free broker registration and preserve marketplace access.
- [x] Add an explicitly illustrative commission calculator and market-specific broker acquisition pages.
- [x] Simplify broker signup entry and clarify free versus paid pricing without changing commercial terms; full new-account confirmation acceptance remains open in Phase 2.
- [x] Instrument five conversion interactions through existing Lovable events, verify mobile/desktop entry flows and document the headline experiment and remaining reporting work in docs/phases/BROKER-CONVERSION-REDESIGN.md.
- [ ] Complete live event-ingestion acceptance, conversion dashboard and downstream profile/publication/upgrade/payment coverage; no live conversion results are available for the new experiment yet.

Status reconciled 10 December 2026 against the autonomous international growth brief and the implementation report in `docs/phases/AUTONOMOUS-GROWTH-UPGRADE.md`.

**The roadmap is finalized; the autonomous-platform implementation is not complete.** Checked items are delivered milestones, not a claim that the whole phase or its production acceptance has passed. Existing features, ownership, publication requirements and commercial safeguards remain in force.

## Phase 1 — Architecture audit and critical fixes
- [x] Audit reusable architecture, authentication, billing, AI, imports and acquisition gaps; preserve the existing application.
- [x] Restrict public profiles to safe fields and public photos to same-owner active non-confidential listings or public profile logos.
- [x] Add private acquisition leads, conversations, proposals, support and audit records without duplicating customer stores.
- [x] Reconcile the new brief and record implemented changes, tests and outstanding work in the implementation report.
- [x] Review available security results: current application/database scans report no findings; the dependency result is outdated. The previous photo-scanner-exception gate is no longer an active finding.

## Phase 2 — Broker acquisition and registration
- [x] Preserve free account creation, existing profile/branding workflows and market-aware catalogue recommendations.
- [x] Persist qualification and registration attribution; provide resumable onboarding based on actual profile, branding and listing records.
- [x] Remove unsupported homepage broker totals and speed claims; derive browsable market and currency counts from configuration.
- [ ] Verify fresh self-service registration, email confirmation, social sign-in and account recovery against hosted settings; a preconfirmed test account does not prove registration acceptance.
- [ ] Complete acquisition conversion review across signup, pricing, seller/buyer entry points and contextual upgrade prompts without inventing terms or testimonials.

## Phase 3 — Automated onboarding and activation
- [x] Deliver private AI concierge, grounded catalogue recommendations, downloadable proposals and saved support escalation.
- [x] Link concierge/onboarding to existing listing imports, Buyer Book, branding and verification.
- [x] Guide brokers to their next saved-record action and show advisory allowance prompts at 80% usage of a dated active subscription; recommendations use existing catalogue capacity and never upgrade or grant credits.
- [ ] Implement configurable activation rules, consent preferences, suppression, unsubscribe, retry-safe orchestration and administrator override.
- [ ] Enable and verify onboarding, inactivity and reactivation communications only after sender/service configuration and consent-policy approval.
- [ ] Verify direct signed-checkout activation after the payment release gate passes.

## Phase 4 — International SEO and market architecture
- [x] Server-render paginated marketplace, homepage and country inventory through one anonymous safe read; exclude confidential deals and identify demonstrations.
- [x] Preserve existing country URLs, canonical metadata, sitemap and robots foundations; provide English country-targeted alternatives.
- [x] Add filtered-search and empty-country noindex rules; keep unfiltered pagination self-canonical.
- [x] Strengthen US demo positioning and Singapore, Ireland and South Africa guidance; add `/llms.txt` and demo sitemap coverage.
- [ ] Add useful industry/regional editorial pages and additional local guides; do not generate thin pages or index empty categories.
- [ ] Verify sitemap behavior for empty markets and remaining public-page SEO in the release acceptance pass.
- [ ] Measure international query/country performance through Search Console when authorized; connection was declined.
- [ ] Add genuine translations only with audience evidence and reviewed content; external ecosystem backlinks require access and approval.
- [ ] Publish the latest approved changes and compare post-release international search visits and enquiries; no performance uplift is claimed.

## Phase 5 — Verification, confidentiality and security
- [x] Deliver LinkedIn company-page submission, administrator approval/rejection and approved-only public verification badges; verify the flow end to end.
- [x] Deliver firm invitations, manager controls and shared read-only deals/buyer mandates; brokers keep ownership and only owners edit their records.
- [x] Verify owner isolation, non-admin denial and private-draft/public-inventory boundaries in the delivered increments.
- [ ] Complete reporting/moderation, suspicious-activity controls, abuse rate limiting, retention and AI-sharing review.
- [ ] Recheck confidential-document access with authorized and unauthorized accounts, sessions and administrator permissions in the full acceptance suite.
- [ ] Award professional accreditation only after independently substantiated evidence; identity verification is not accreditation.

## Phase 6 — Listing migration and subscription optimization
- [x] Deliver CSV/Excel uploads, editable column mapping, server validation, saved review reports and credit-backed private draft confirmation.
- [x] Detect duplicate title/country/city identities in the sheet and caller inventory; recheck under an owner-scoped transaction lock before spending credits.
- [x] Verify confirmed-batch retry safety, stale-review rejection, draft readback, confidentiality, local price units and mobile imports.
- [x] Prepare signed payment validation, private idempotent payment ledger and atomic catalogue-based checkout application.
- [x] Deliver a downloadable market-readiness catalogue without granting commercial launch approval or changing prices.
- [ ] Add safe existing-listing update mode and authorized feed adapters without changing ownership or bypassing publication requirements.
- [ ] Implement/verify subscription renewals, invoice failures, upgrades, downgrades, cancellation and billing-portal coverage.
- [ ] Replace legacy payment activation only after signing-secret configuration and successful real provider-event tests, including duplicate and failure cases.
- [ ] Resolve approved local pricing/conversion policy, tax treatment and commercial launch terms before certifying markets ready.

## Phase 7 — Growth automation and analytics
- [x] Deliver private acquisition, recorded currency-separated revenue and support administration; approved account access and non-admin denial verified.
- [x] Reuse first-touch attribution and existing acquisition events; do not create competing visitor tracking or synthetic business statistics.
- [x] Add lifetime broker activation cohorts, unique-broker free-to-paid conversion, recorded country/source revenue separated by currency and current subscription distribution. Verify existing administrator access, ordinary-account denial and 382 × 591 mobile layout; do not label these figures MRR, churn or an event funnel.
- [ ] Complete event coverage from visits and registration through profile completion, imports, publication, enquiries, payments and cancellations.
- [ ] Add transparent behavioral lead scoring and configurable growth rules based on real records.
- [ ] Expand administration with reliable MRR, churn, country/channel revenue, free-to-paid conversion and subscription distribution; exclude demonstration inventory and never sum unlike currencies.
- [ ] Deliver durable automation logs, retries, suppression and override controls, then verify real sends after configuration.

## Phase 8 — Full QA and release
- [x] Delivered-increment regression suite: 41 tests across eight files passed; preview reported build OK.
- [x] Renewed autonomous brief reporting increment: 51 tests across ten files pass, authenticated administrator readback and ordinary/signed-out denial pass; preview reports build OK.
- [x] Activation guidance increment: 61 regression tests across eleven files pass; saved profile/branding → import guidance verified on desktop and 382 × 591 mobile, with no page errors or horizontal overflow.
- [x] Signed-in import checks passed: mapping, draft creation, duplicate rejection, stale-review rejection, credit preservation and Dashboard readback.
- [x] JavaScript-disabled checks passed for homepage deal links, Anywhere default, US/UK/Indonesia targeting, filtered noindex and page-two canonical URLs.
- [x] Import mobile review passed at 538 × 579 without horizontal overflow; firm-sharing and verification flows were tested in earlier increments.
- [ ] Run complete registration → profile → import/create → publish → enquiry → subscription acceptance with real configured services and normal allowances.
- [ ] Verify near-limit prompts with a real paid subscription after billing acceptance; rule tests do not prove live payment integration.
- [ ] Complete current 382 × 591 mobile review plus desktop regression across demo, auth, onboarding, branding, listing editor, dashboards and billing.
- [ ] Refresh dependency/deep security coverage and recheck tenant/document isolation; scanner results alone are not a full security certification.
- [ ] Publish approved code and verify the production experience separately from preview and database changes.
- [ ] Issue the final implementation acceptance report only after the remaining engineering and external gates pass.

## External gates — do not retry declined configuration automatically
| Gate | Required before completion |
| --- | --- |
| Signed live payments | Provider webhook signing secret and real event tests; user said “Not yet”. Keep the functioning legacy path until safe replacement passes. |
| Email delivery | Configure and verify utopiacapfin.com plus a sending service; approve consent/unsubscribe policy before marketing campaigns. |
| International commerce | Approve local price/conversion policy, taxes and launch terms; browsing availability is not commercial certification. |
| Search measurement | Search Console authorization; previously declined. Post-release comparison also needs elapsed traffic data. |
| Translations and external backlinks | Reviewed useful content, audience evidence and authorized external-site access. |
| Referrals and Explee | Approved commission terms and service access; separate from M&A success fees. |
| Production release | Explicit publication of approved changes and production verification. |

## Next implementation order
1. Registration/recovery acceptance and current mobile review.
2. Complete conversion-event coverage and real admin funnel reporting.
3. Build consent/override and automation foundations without sending emails prematurely.
4. Finish subscription lifecycle and listing-update coverage, then verify with configured services.
5. Complete useful international content, security acceptance and release QA.

These are unfinished engineering tasks, not all external blockers. The external gates above prevent their associated live acceptance; they do not prevent work on the remaining independent implementation.

## Prior roadmap cross-reference
Earlier phases 0–1 → Phase 1; phase 2 → Phase 2; phases 3A–3B → Phase 3; phase 10 → Phase 4; phases 5A–5B → Phase 5; phases 4/4B/6 → Phase 6; phases 7–8 → Phase 7; phase 9 → Phase 8. Referral/Explee work remains an explicitly gated extension. The completion-pass and import/SEO increments are included above, not counted as separate full-platform completions.