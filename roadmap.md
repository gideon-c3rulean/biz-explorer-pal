# Autonomous acquisition engine roadmap

## Autonomous international growth brief — 10 December 2026
- [x] Audit the new eight-phase brief against existing features and release gates; maintain the current implementation report in docs/phases/AUTONOMOUS-GROWTH-UPGRADE.md without rebuilding the platform.
- [x] Upgrade self-service spreadsheet migration with field mapping and owner-scoped existing-listing duplicate checks, preserving credit-backed private drafts.
- [x] Verify the upgraded import flow with a signed-in broker, regression tests and mobile review.
- [x] Correct homepage search rendering, unsupported claims, country collection targeting and filtered-search indexing; keep remaining engineering gaps explicitly listed in the implementation report.

- [x] Phase 0: inspect existing architecture, schema, auth, billing, AI, imports and integration gaps; document reuse and release gates.
- [x] Phase 1: private acquisition/conversation/proposal/support foundation and opt-in organisation membership; verified live schema and owner isolation.
- [x] Phase 2: persistent qualification, registration attribution and resumable onboarding at /onboarding.
- [x] Phase 3A: grounded private AI concierge, catalogue-based recommendations, downloadable recommendation and saved support escalation.
- [ ] Phase 3B: concierge now links to persisted recommendation, listing-import and buyer-book actions; direct verified checkout and follow-up orchestration remain blocked by payment configuration and email service.
- [ ] Phase 4: signed payment endpoint and atomic deduplication ledger prepared; signing-secret request declined, so live provider-event tests and production replacement remain blocked.
- [ ] Phase 4B: private downloadable market-readiness catalogue delivered; fixed local prices/conversion policy, taxes and commercial launch approvals remain required.
- [x] Phase 5A: LinkedIn company-page verification — a firm submits its LinkedIn company page, an administrator approves or rejects it, and only an approved row marks the firm verified on public profiles; submission, admin review and the public badge verified end to end.
- [x] Phase 5B: shared brokerage assets — firm members read a broker's deals and buyer book while the broker keeps ownership; invitation links, manager controls and read-only sharing verified end to end.
- [x] Phase 6: durable CSV/Excel listing import, server validation, downloadable review, atomic credit-backed draft creation and retry safety; signed-in flow and mobile verified.
- [ ] Phase 7: lifecycle follow-ups — sender domain approved as utopiacapfin.com; waiting for that domain to be configured and verified, then email service setup and consent policy.
- [x] Phase 8: private acquisition, currency-separated recorded revenue and support dashboard; approved Hello@utopiacapfin.com access verified, non-admin denied.
- [ ] Phase 9: production acceptance suite including real payment and automation events — depends on preceding release gates.
- [ ] Referral commissions and Explee ingestion — waiting for approved commercial terms and service access.

- [ ] Phase 10: international search acquisition — implement existing recommendations without changing commercial market approvals.
  - [x] 10A: server-render paginated public marketplace and country inventory; identify seeded demonstrations and exclude confidential deals from these public collections.
  - [x] 10B: strengthen existing US broker demo and Singapore, Ireland and South Africa country content with verified capabilities and clearly fictional examples; include demo in sitemap.
  - [ ] 10C: connect Search Console and verify international query/country performance — connection declined; waiting for authorization.
  - [ ] 10D: add genuine translations only after audience evidence; ecosystem backlink changes require external-site access and approval.
  - [ ] 10E: publish approved changes, then compare international search visits and enquiries — international search update publication confirmed 10 December 2026; post-release measurement pending.

## Completion pass — 10 December 2026
- [x] Restrict public profile access to safe broker fields and limit public photo downloads to published, non-confidential inventory.
- [x] Deliver durable owner-scoped spreadsheet imports with validation, review and draft-only creation.
- [x] Prepare signed payment processing without switching production until webhook verification is configured.
- [x] Document external blockers explicitly; never mark blocked release gates complete.
- [x] Grant acquisition dashboard access only to the confirmed Hello@utopiacapfin.com account and verify server-side access.

## Remaining release gates
- [ ] Photo policy scan exceptions: intentional public photos now require same-owner active non-confidential references; behavioral privacy checks passed, but scanner exceptions require user approval.
- [ ] Current completion-pass code publication: preview verified; not yet requested while security review is outstanding.
- [ ] Full acceptance: real signed payment events, subscription renewals/refunds and email events cannot be verified without configured services.
- [x] Brokerage transfers: delivered as shared read access with the broker keeping ownership, verified end to end. Verification evidence is settled — a LinkedIn company page approved by an administrator.
- [ ] Email notifications: utopiacapfin.com approved as the sender domain but not yet configured in the workspace; marketing lifecycle campaigns also require a dedicated marketing service and approved consent rules.
