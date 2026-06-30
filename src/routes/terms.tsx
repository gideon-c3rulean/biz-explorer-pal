import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "./about";

export const Route = createFileRoute("/terms")({
  head: () => ({ meta: [{ title: "Terms of use — Utopia.Broker" }] }),
  component: () => (
    <Shell title="Terms of use">
      <p>Listings must be accurate and reflect genuine businesses for sale. Misleading content, scams, or non-business listings will be removed and accounts suspended.</p>
      <p>Ad credits are non-refundable once redeemed and expire 12 months from purchase. Broker subscriptions can be cancelled at any time and continue until the end of the paid month.</p>
    </Shell>
  ),
});
