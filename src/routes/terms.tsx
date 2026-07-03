import { createFileRoute, Link } from "@tanstack/react-router";
import { PageShell, Prose } from "@/components/site/PageShell";

export const Route = createFileRoute("/terms")({
  head: () => ({
    meta: [
      { title: "Terms of use — Utopia.Broker" },
      { name: "description", content: "The terms governing use of the Utopia.Broker marketplace: listing standards, credits and refunds, and account conduct." },
      { name: "robots", content: "index,follow" },
    ],
  }),
  component: () => (
    <PageShell title="Terms of use" subtitle="Last updated 3 July 2026.">
      <Prose>
        <h2>Listings</h2>
        <p>Listings must be accurate and reflect genuine businesses for sale. Misleading content, scams, or non-business listings will be removed and the associated accounts suspended.</p>
        <h2>Credits &amp; refunds</h2>
        <p>Ad credits are non-refundable once redeemed and expire 12 months from purchase. Unredeemed credits from a cancelled subscription do not roll over. Broker subscriptions can be cancelled at any time and continue until the end of the paid month.</p>
        <h2>Enquiries &amp; conduct</h2>
        <p>Enquiry contact details are provided for legitimate buyer–seller communication only. Harvesting contact details, sending spam, or misrepresenting your identity is prohibited.</p>
        <h2>No advice</h2>
        <p>Valuations, guides and calculators on Utopia.Broker are indicative and general in nature — they are not financial, legal or accounting advice. Always seek professional advice before buying or selling a business.</p>
        <h2>Questions</h2>
        <p>Contact us via <Link to="/contact" className="text-brand hover:underline">our contact page</Link> if anything here is unclear.</p>
      </Prose>
    </PageShell>
  ),
});
