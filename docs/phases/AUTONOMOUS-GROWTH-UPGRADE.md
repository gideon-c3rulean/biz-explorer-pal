# Autonomous international growth upgrade

## Scope and implementation plan
The uploaded eight-phase brief extends the existing platform, not a replacement application. The original acquisition audit is historical; this report records the current increment. Preserve existing accounts, listings, branding, buyer matching, enquiries, subscriptions and commercial safeguards.

1. Audit existing registration, onboarding, imports, marketplace metadata, attribution, billing and security boundaries.
2. Improve self-service migration without changing publication or credit rules.
3. Correct public search rendering, international targeting and unsupported acquisition claims.
4. Continue activation, subscription lifecycle and full-funnel analytics after their separate implementation and external release gates are resolved.

## Changed and added
- Spreadsheet uploads now show suggested column mappings, editable selections and source-value previews before saving a validation report.
- Required mappings, duplicate source mappings, row/column bounds and source header references are validated on both client and server.
- Existing owner inventory is checked during staging. Exact normalized title/country/city matches are marked invalid rather than silently imported again.
- Import confirmation checks duplicates again inside an owner-scoped transaction lock, before consuming credits. Committed-batch retries still return the original listing IDs.
- Homepage deal links use the shared anonymous, server-rendered public inventory query. Confidential deals are excluded; unrelated fallback advertising has been removed.
- Unsupported verified-broker totals and speed promises were removed. Market and currency counts derive from the existing registry, not invented customer metrics.
- Country collections use reciprocal English country-targeted alternatives on their existing URLs, including English-language Indonesian content rather than claiming a Bahasa translation.
- Filtered search combinations and empty country pages receive noindex; unfiltered pagination keeps its own canonical URL.

## Database changes and security
- `prevent_duplicate_listing_imports` adds an owner/country/normalized identity index and replaces the existing confirmation function with duplicate checks and an owner-scoped advisory lock.
- No new customer stores, ownership transfers, prices, allowances or publication privileges were added.
- Import functions still validate caller sessions independently of the page guard; inventory checks explicitly filter by caller ownership, not firm membership.
- A duplicate found at confirmation aborts the complete transaction, preserving credits and preventing partial drafts.
- Existing private-document, safe public-profile and same-owner public-photo rules remain unchanged.

## Automation and analytics
No email automation was enabled and no competing visitor tracker was introduced. Existing first-touch attribution and acquisition events are reusable, but do not yet form a complete lifecycle funnel. This increment does not claim automated sending, MRR, churn or campaign results.

### Renewed autonomous brief — private growth reporting
- Extended existing acquisition administration with lifetime broker cohorts: account creation, company details, published firm pages, active non-demonstration listings, paid purchasers and active subscribers.
- Free-to-paid percentage counts distinct broker accounts with a recorded paid purchase, divided by current broker accounts. It is not a sequential visitor funnel or a claim about subscription conversion.
- Recorded broker payments are grouped by current profile country, earliest saved acquisition source and payment currency. Unknown currency/source stay explicitly unknown; pending purchases and non-broker purchases are excluded.
- Current subscription distribution preserves plan and recorded status. No MRR, churn, net revenue, refund reconciliation or historical country attribution is inferred from incomplete billing data.
- Reads paginate existing tables in stable identifier order, cap each source at 20,000 records and fail visibly rather than display truncated totals. No schema changes, new tracking store, sending automation or payment-path changes were introduced.
- Existing administrator role validation still occurs through the caller's client before privileged reads; only aggregate growth data is returned alongside the existing administration workspace.
- Six new unit tests cover currency separation, paid-only broker revenue, demonstration exclusion, unique-broker conversion, missing evidence, subscription status and empty data. Full regression suite: 51 tests pass across ten files.
- Verified live preview as the approved administrator: record-backed activation totals rendered, empty-payment state remained honest and no page errors occurred. At 382 × 591 the page had no horizontal overflow. Signed-out visitors redirected to sign-in; an ordinary authenticated test account received administration denial and no private report.
- Remaining work includes lifecycle event ingestion/reporting, configurable consent-aware automation, MRR/churn backed by verified subscription events, full registration/recovery acceptance, local commercial approval and production publication. Existing declined payment/Search Console configuration and unconfigured email sender remain release gates, not completed integrations.

## Verification
### Activation guidance increment
- Added a next-action section to existing onboarding, derived server-side from caller-owned profile, logo and listing records plus authenticated email confirmation. Next actions link to existing account, branding, import, dashboard and Buyer Book workflows.
- Added advisory near-limit guidance at 80% usage of a current dated active subscription. Recommendations only select a higher published plan that preserves recorded capacity; catalogue overflow requires review, never invented terms.
- Inactive, expired, undated, invalid and unknown-plan subscriptions do not produce commercial recommendations. Free accounts receive no paid-subscription warning. No billing state, credits or publication rights are changed.
- Ten pure rule tests cover action priority, draft versus published state, the 80% boundary, boosted capacity, expiry, unknown values and preserving actual recorded allowances.
- Full regression suite passes: 61 tests across eleven files. Preview reports build OK.
- Verified a temporary authenticated account: profile guidance changed to branding after saving the profile; after uploading and saving a logo it changed to listing imports. The import button opened the existing import page, saved state read back, the free-account allowance warning stayed absent and no page errors occurred. Desktop and 382 × 591 screenshots showed no horizontal overflow.
- Removed the temporary firm-branding row after verification. No schema, payment-provider or email configuration changes were made.
- A real near-limit paid-subscription UI check remains pending verified billing acceptance; unit tests are not a claim that the live payment integration works. Configurable consent-aware email orchestration, suppression and administrator overrides are still unfinished.

- Import unit tests cover mappings, required fields, unique source selections, existing-inventory duplicates, market separation, confidentiality, local minor units, 200-row bounds and CSV formula safety.
- A temporary signed-in broker uploaded custom headers, changed a mapping, staged the report and confirmed one confidential draft at the expected price.
- A repeated upload was excluded with zero eligible drafts; only one credit was spent.
- Mobile review at 538 × 579 showed no horizontal overflow; the browser reported no page errors.
- International search tests cover filtered indexing and country/pagination alternatives.
- All 41 regression tests passed across eight files; the preview reported build OK.
- A second previously staged import was rejected after another review created the same draft; the failed confirmation spent no additional credit. Created drafts were read back through the Dashboard.
- JavaScript-disabled browsing verified homepage deal links, the Anywhere default, US/UK/Indonesia country alternatives, filtered noindex and page-two canonical URLs.

## Outstanding implementation gaps
- Registration/social sign-in and account recovery need a fresh hosted-settings and end-to-end acceptance pass; creating a preconfirmed test account is not proof of self-service registration.
- Listing imports do not yet support updating existing deals or arbitrary third-party feeds; duplicate identity is deliberately conservative and title/country/city-based.
- Industry/city editorial landing pages and further localized guides need genuinely useful content, not mass-generated thin pages.
- Reporting/moderation, abuse rate limits, retention policy and independent professional accreditation require additional design and security acceptance; existing identity verification is not accreditation.
- Subscription renewal, invoice failure, upgrade/downgrade and billing portal coverage require implementation and real provider-event tests.
- Full conversion-event coverage, consent preferences, configurable automation, suppression, administrative overrides and durable scheduling remain incomplete.

## External configuration and approval gates
- Signed live payments: webhook signing secret was declined; do not replace the functioning legacy activation until verified live tests pass.
- Emails: approved sender is utopiacapfin.com, but configuration, verification and sending service are not complete; marketing also requires approved consent/unsubscribe rules.
- International commerce: approved local price/conversion policy, taxes and launch terms remain outstanding; browseable markets are not commercial launch certification.
- Search Console authorization was declined; translations require evidence/content, backlinks on external sites require access and approval.
- Referral commissions and Explee require approved terms and service access.
- Code changes need publication separately; applying a database change does not publish the interface.

## Final roadmap reconciliation
The root roadmap now follows the uploaded brief's eight phases, separates delivered milestones from unfinished engineering, and lists external gates once. It includes a cross-reference to the earlier phase numbering so delivered work is not lost or counted twice.

Available current application/database security results report no findings; the dependency result is outdated. The earlier photo-scanner-exception item is therefore no longer treated as an active finding, but dependency/deep coverage and behavior-based security acceptance remain required.

The full autonomous-platform acceptance criteria are **not complete**. Finalizing this roadmap does not enable emails, replace live payment activation, approve commercial terms, publish code or certify remaining acceptance criteria.