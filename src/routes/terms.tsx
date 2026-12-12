import { createFileRoute, Link } from "@tanstack/react-router";
import { PageShell, Prose } from "@/components/site/PageShell";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/terms")({
  head: () => pageMeta({
    title: "Terms of use — Utopia.Broker",
    description: "The terms and conditions that govern your use of Utopia.Broker, Australia's marketplace for buying and selling businesses.",
    path: "/terms",
  }),
  component: () => (
    <PageShell title="Terms of use" subtitle="Last updated 12 December 2026.">
      <Prose>
        <h2>Listings</h2>
        <p>Listings must be accurate and reflect genuine businesses for sale. Misleading content, scams, or non-business listings will be removed and the associated accounts suspended.</p>
        <h2>Credits &amp; refunds</h2>
        <p>New private listings cost A$249 including GST for 180 days in Australia, with no sale commission or automatic renewal. They are self-service advertising, not a brokerage engagement. Solo, Growth and Scale subscriptions renew monthly and provide active listing slots and user seats, not accumulating credits. Draft, paused and sold listings do not consume active slots. Cancellation takes effect at the end of the paid billing period. Downgrades retain your data; if over capacity, pause listings before publishing further. Existing customers retain their purchased historical terms and entitlements until they explicitly change plan. Refunds do not limit applicable consumer rights.</p>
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
