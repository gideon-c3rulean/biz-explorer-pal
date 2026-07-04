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
| **Listing editor + platform import** (`/edit/:id`, dashboard import panel) | Full post-publish editing incl. financials; paste URLs from SeekBusiness/BizBuySell and get pre-filled drafts (server-side OG/JSON-LD extraction, SSRF-guarded). | Onboarding a broker's book drops from an afternoon of retyping to one paste. |
| **NDA-gated confidential listings** | Blind public profile; buyers accept a confidentiality undertaking, broker approves/declines from the dashboard, and only then can the buyer read the gated payload. Enforced by RLS on a separate `listing_confidential` table — not UI logic. | Directly answers the #1 broker pain (buyer qualification + confidentiality); SeekBusiness has nothing comparable. |
| **Proof-of-funds on NDA requests** | Buyers optionally attach a funds statement (private `nda-docs` bucket); the broker views it via signed URL before approving. Storage RLS: buyer + that listing's owner only. | Harder buyer screening with zero admin. |
| **Buyer↔listing match notifications** | A DB trigger fans out an in-app notification to every buyer whose saved search matches a newly activated listing; buyers get a "Matches" tab with unread counts. | The demand banner's promise ("buyers will be notified") is now literally true — and it makes saved searches sticky. |
| **Live market comps** (`get_market_comps` RPC) | The valuation calculator shows median asking price and median price/EBITDA multiple per industry from real platform listings alongside its estimate. | The calculator improves as listing volume grows — a data flywheel competitors can't copy. |
| **Deal rooms** (`/deals/:enquiryId`) | Two-way private document sharing per signed-in enquiry (IM/financials from the broker; proof of funds/offers from the buyer) with viewed receipts, short-lived signed downloads and alert fan-out to the counterparty. RLS gates everything through the enquiry↔listing relationship. | The enquiry pipeline becomes a lightweight deal CRM — the last reason to take a deal off-platform goes away. |

All four degrade gracefully until the `20260703120000_broker_intelligence.sql`
migration is applied (buttons/panels simply don't render).

## Roadmap (highest-impact next, in order)

Everything buildable without external services has shipped. What remains needs keys
or providers to be configured:

1. **AI listing copywriter & IM assistant** — draft title/summary/description (and a
   one-page information memorandum) from the structured facts brokers already enter;
   slot AI extraction into the existing import server function. Needs: LLM API key
   server-side (Supabase edge function).
2. **Email channel for alerts** — the in-app notifications triggers (matches, deal
   docs) already exist; add email delivery (Resend/Postmark) honouring the
   saved-search `email_alerts` flag.

## Sources

- Alberta Business Exchange — 10 pain points when selling a business (buyer
  qualification, confidentiality): https://abexchange.ca/blog/10-pain-points-when-selling-a-business-you-might-not-expect/
- CT Acquisitions — BizBuySell alternatives 2026 (broker-portal tools as retention
  driver): https://ctacquisitions.com/bizbuysell-alternatives-2026/
- Grata — BizBuySell alternatives (search/filter weakness of incumbents):
  https://grata.com/resources/bizbuysell-alternatives
