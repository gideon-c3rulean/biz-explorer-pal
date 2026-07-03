import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "./about";

export const Route = createFileRoute("/contact")({
  head: () => {
    const title = "Contact Utopia.Broker — Support for buyers, sellers & brokers";
    const description = "Get in touch with the Utopia.Broker team. Support for buyers, private sellers, franchise owners and business brokers across Australia.";
    const url = "https://utopia.broker/contact";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:url", content: url },
        { name: "twitter:title", content: title },
        { name: "twitter:description", content: description },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  component: () => (
    <Shell title="Contact us">
      <p>Have a question about a listing, pricing or account? Email us at <a className="text-brand hover:underline" href="mailto:hello@utopia.broker">hello@utopia.broker</a>.</p>
      <p>For broker subscription enquiries, mention "Broker" in the subject line and a team member will respond within one business day.</p>
    </Shell>
  ),
});
