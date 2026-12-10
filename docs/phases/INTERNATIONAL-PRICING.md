# Dedicated phase: international pricing and launch readiness

## Current approval status
The user confirmed that no fixed local subscription prices or additional launch-ready countries have been approved. Preserve the existing Australian catalogue and current indicative conversion behaviour until replacement prices are explicitly approved. Payment-safety replacement is separately approved.

## Deliverables for this phase
- A single market-pricing catalogue reusing existing plan codes, listing allowances and commercial structure.
- Optional fixed local prices, currency, Stripe price identifiers, monthly/annual availability, tax treatment and launch-readiness per market.
- Separate technical configuration from commercial launch approval; do not advertise unapproved countries as commercially ready.
- A review screen showing current AUD prices, proposed local prices and final tax-inclusive checkout amounts; changes require explicit approval.
- One shared price resolver for quotes, pricing display and server checkout, with no client-submitted prices trusted.
- A market-by-market operational checklist for taxes, payment settlement, terms, support coverage and verification.
- Tests confirming identical catalogue amount/currency at quote, checkout and receipt, and unavailable annual prices remain unavailable.

## Markets to prepare, not auto-launch
United Kingdom, Singapore, Canada, United States and Australia first; New Zealand, Ireland, South Africa and Indonesia remain configurable. Current country pickers identify technical marketplace coverage, not a new commercial launch approval.

## Approval inputs still required
Approved fixed local amounts (or explicit approval of a conversion policy), applicable tax treatment, launch-ready countries, and any annual billing terms. Do not invent any of these to finish the interface.

## Implementation status — 10 December 2026
The private /market-readiness page exposes the existing catalogue and shared conversions, lists launch-review requirements and downloads a CSV. Only administrators can read it. The approved administrator downloaded the review and the UK Base total matched 12,480 minor units. No fixed local prices, annual terms or market-launch approvals were fabricated. The production legacy checkout still uses its existing duplicated catalogue; migrating it awaits the verified-payment release gate.
