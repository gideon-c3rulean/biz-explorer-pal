<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

## Acquisition engine
- Public broker conversion pages share one presentation component and market content module; free account CTAs carry broker/country intent into existing registration and never grant paid listing capacity.
- Illustrative commission calculations are pure validated arithmetic using entered fees and deals; analytics calls use the injected Lovable events contract directly in interaction handlers, without a competing visitor store.
- Extend existing profiles, listings, subscriptions, purchases and credit stores rather than duplicating them, so customer data and workflows remain compatible.
- New protected acquisition pages belong under the client-gated `_authenticated` layout; server functions independently validate bearer sessions and scope all records to the caller.
- Acquisition state, proposals and support writes are server-owned; the browser and AI cannot grant paid status, credits, publication or membership roles.
- Derive onboarding progress from actual profile, branding and listing records rather than self-reported completion flags.
- Compute onboarding next actions and quota recommendations from caller-owned records on the server; only current dated active subscriptions and published catalogue capacity can produce advisory upgrade prompts, never paid privileges.
- Recommendations use the existing plan catalogue and shared market conversion helpers; volumes beyond the catalogue require review, not fabricated commercial terms.
- New AI calls use the typed AI Gateway SDK within server handlers; preserve existing Deal Desk model choices during unrelated changes.

## Universal Explee commerce
- `/explee` is the permanent two-journey entry; use direct hyperlink attribution and shared account/catalogue/listing/credit stores, with no CRM, identity lookup or bespoke package.
- Onboarding tokens are hashed, expiring and server-owned; AI supplies editable copy only, while supplied financial facts, deterministic checks, approval, payment and entitlement state remain authoritative outside AI output.
- Paid activation fails closed without signed webhook verification; approved private listings publish only through atomic existing-credit fulfilment.

## Public search inventory
- Public collection routes share a paginated anonymous server read and Query cache; project safe card fields only and exclude confidential listings so search rendering cannot expose private deal data.
- Mark seeded demonstration inventory from its existing explicit description; never treat seeded deals as verified commercial opportunities.
- Homepage inventory uses the same anonymous paginated query as search so confidential records stay excluded and deal links are server-rendered.
- English country collection alternates target their actual country URLs; filtered search combinations and empty collection pages are noindex, while unfiltered pagination keeps self-referencing canonical URLs.

- Country search guidance is supplied by one browser-safe content module and links to existing workflows; avoid duplicating country routes or making unverified local commercial claims.
- Sitemap reads use anonymous public access, exclude confidential inventory and fail visibly on query errors; lastmod remains sourced from page-specific content timestamps.

## Private profiles and public media
- Public pages read only the safe public_profiles view; profiles stays owner-readable, so private phone numbers cannot leak through a broad table policy.
- Public storage reads require a photo reference from active non-confidential inventory or a public profile logo; owners retain read access to their own uploads.
- Brokerage verification is administrator-owned: the public verified flag comes only from an approved row in brokerage_verifications surfaced through public_profiles, so no browser, AI or self-declared path can grant it.
- Firm sharing is read-only: organisation membership grants fellow members SELECT on a broker's listings and buyer criteria through security-definer predicates, while owner_id and user_id stay unchanged so only the owning broker can edit or delete a record.

## Import and administrator boundaries
- Spreadsheet batches are server-validated, owner-scoped and confirmed through a locked transaction that creates free private drafts; paid capacity is checked at publication.
- Spreadsheet column mapping uses the shared import schema; duplicate identities are checked against the caller's inventory during review and under an owner-scoped transaction lock at confirmation to prevent repeated imports without exposing colleagues' records.
- Administrator privileges live in user_roles; every administration function checks has_role through the caller client before loading a privileged client.
- Broker growth reporting uses paginated existing records, distinct broker cohorts and currency-separated paid amounts; fail visibly rather than truncate totals, and never infer MRR or sequential visitor conversion from purchase records.

## Verified billing and readiness
- The shared catalogue is authoritative for new sales; historical entries are read-only compatibility records. Verified provider events alone activate purchases; legacy checkout is retired and return verification is read-only to prevent competing entitlement writes.
- Market-readiness screens only project existing catalogue conversions and approval requirements; they cannot grant launch readiness or change commercial prices.

- New broker subscriptions enforce concurrent active listing slots and firm seats through database locks and triggers; historical contracts remain unchanged. Explicit drafts never consume paid capacity.
- Provider prices use stable catalogue lookup keys; owner-authorised plan changes verify capacity and paid provider state, and refunds, payment references and approved seller fulfilment commit atomically.
- Explee conversion reporting uses saved session cohorts and unique outcomes per session, with currency-separated recorded revenue and no inferred retention metrics.
