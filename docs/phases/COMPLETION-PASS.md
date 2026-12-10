# Completion pass — 10 December 2026

## Delivered and checked
- Public profile pages use a safe projection excluding phone fields; underlying profile rows are owner-readable only.
- Public storage access requires a referenced active non-confidential listing or public profile logo, and the publishing account must own the uploaded path. Owner access is preserved.
- Real behavioral checks: unpublished photo signing denied anonymously, owner signing allowed, active public reference allowed, confidential reference denied. Anonymous drafts and foreign profile records stayed hidden.
- Spreadsheet imports save validated reports, confirm valid rows only, consume existing credits atomically and create private drafts. Repeated confirmation returns the existing IDs; it cannot spend credits again. The signed-in test imported two drafts, one confidential, rejected an invalid row, and left exactly zero of its two test credits.
- Approved administrator can read acquisition, support and currency-separated recorded revenue. Ordinary test user was denied by the server. Historical payments with no currency are not mislabeled as AUD revenue.
- Private market-readiness page downloads existing conversions and identifies outstanding approvals; it never changes checkout terms.
- Nineteen targeted tests passed. Import, administration and readiness pages passed 382px mobile overflow checks. Broker profiles, sitemap and llms.txt returned 200. Preview build passed.

## Payment preparation, not a production replacement
The signed /api/public/stripe-webhook endpoint validates signatures, paid status, catalogue allowances, amount and currency before invoking a service-only atomic payment transaction. Duplicate events/sessions cannot grant credits twice. No signing secret was configured: the request was declined. The endpoint returns 503 without it. Legacy stripe-verify remains unchanged until real provider-event tests pass. Renewal/refund handling and operational subscription acceptance remain unfinished; do not treat this endpoint as a completed billing system.

## Unfinished dependencies
- Signed payments and payment-dependent concierge actions: signing secret and provider event configuration/test access.
- International commercial rollout: approved conversion policy or fixed prices, tax treatment and launch countries.
- Shared brokerage assets: transfer approval and verification evidence requirements.
- App email notifications: owned verified sender domain; no sender is configured. Promotional lifecycle drips cannot use the built-in app-email service; they require a dedicated marketing service and approved consent/suppression policy.
- Referrals and Explee: approved commercial terms and service access.
- Search Console: connection declined. Translations require evidence and genuine translated content; external backlinks require site access and approval. Search uplift needs a meaningful post-release measurement period.
- Current pass publication: not requested pending security review.

## Security exceptions
The scanner flags intentional anonymous/signed-in public-photo download permissions despite the tightened reference conditions. They must remain active unless the owner approves the clearly scoped public-photo exceptions. Private document buckets were not widened.
