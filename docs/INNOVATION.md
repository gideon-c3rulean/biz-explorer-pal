# Innovation R&D — from clone to category tool

**Date:** July 2026 · **ICP:** Australian business brokers · **Goal:** stop being a
nicer SeekBusiness; become infrastructure brokers can't leave.

## Research findings

1. **Buyer qualification is the #1 broker pain.** Unqualified/unserious buyers waste
   broker time and jeopardise confidentiality; prolonged screening extends sale
   timelines. Brokers mitigate with pre-screening, NDAs and proof-of-funds before
   releasing sensitive data.
2. **Broker-portal tooling is why brokers stay on a marketplace.** Industry commentary
   on BizBuySell (the US category leader) notes brokers prefer it *because of its
   broker-portal tools and reach* — not the listing pages. Tooling is the moat.
3. **Incumbent weakness: search & data.** BizBuySell-class marketplaces are criticised
   for basic filters and for lacking financial-metric search; SeekBusiness has neither
   analytics nor broker tooling at all. Data products are open ground at this tier.

## Thesis

A listing on a classifieds board is an expense. A listing that generates
**vendor-facing reporting, demand data and website infrastructure** is a business
tool. Brokers pay for tools; they resent expenses.

## Shipped in this iteration

| Feature | Broker job it does | Moat mechanic |
|---|---|---|
| **Live vendor reports** (`/report/:token`) | Kills the weekly vendor-update email. Broker shares one secret link; the owner sees live views, enquiry pipeline, conversion and days-on-market under the broker's branding. | Vendors start asking other brokers "where's my live report?" — pulls brokers onto the platform. |
| **Buyer demand intelligence** (`get_buyer_demand` RPC) | Win mandates with data: "23 buyers have live alerts for Food & Drink in QLD." Surfaced on the sell form and as a demand-by-industry chart in the dashboard. | Aggregated from our saved-search corpus — a data asset competitors can't copy without our buyer base. Privacy-safe: counts only, never rows. |
| **Listing quality score** (`src/lib/listing-score.ts`) | Turns "why no enquiries?" support calls into self-serve fixes. Live 0–100 meter while composing; grade badges + top tip per listing in the dashboard. | Deterministic, zero API cost, and it raises average listing quality — which compounds marketplace conversion. |
| **Embeddable listings widget** (`/embed/brokers/:id`) | One iframe snippet puts a broker's live listings on their own website, always in sync. | We become part of the broker's own web presence; churn now breaks *their* site. |

All four degrade gracefully until the `20260703120000_broker_intelligence.sql`
migration is applied (buttons/panels simply don't render).

## Roadmap (highest-impact next, in order)

1. **NDA-gated confidential listings** — the direct answer to pain #1. Blind listing
   ("Established cafe, Inner West, $180k EBITDA"), buyer signs a digital CA +
   optionally uploads proof of funds → broker one-click approves → full reveal.
   Needs: doc templates, signature capture, storage bucket, approval flow.
2. **AI listing copywriter & IM assistant** — draft title/summary/description (and a
   one-page information memorandum) from the structured facts brokers already enter.
   Needs: LLM API key server-side (Supabase edge function).
3. **Buyer↔listing match alerts** — email/push when a new listing matches a saved
   search; broker sees "12 matched buyers notified" on publish. Needs: email infra
   (Resend/Postmark) + a trigger on listing insert.
4. **Deal rooms** — per-enquiry doc sharing (financials, lease) with view tracking, so
   the enquiry pipeline becomes a lightweight deal CRM. Needs: storage + granular RLS.
5. **Market comps API** — median asking multiples by industry/state from listing data;
   feeds the valuation calculator with live numbers instead of static ranges.

## Sources

- Alberta Business Exchange — 10 pain points when selling a business (buyer
  qualification, confidentiality): https://abexchange.ca/blog/10-pain-points-when-selling-a-business-you-might-not-expect/
- CT Acquisitions — BizBuySell alternatives 2026 (broker-portal tools as retention
  driver): https://ctacquisitions.com/bizbuysell-alternatives-2026/
- Grata — BizBuySell alternatives (search/filter weakness of incumbents):
  https://grata.com/resources/bizbuysell-alternatives
