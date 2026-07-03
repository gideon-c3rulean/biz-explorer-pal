import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "./about";

export const Route = createFileRoute("/privacy")({
  head: () => {
    const title = "Privacy policy — Utopia.Broker";
    const description = "How Utopia.Broker collects, stores and uses your personal information when you use our Australian business marketplace.";
    const url = "https://utopia.broker/privacy";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:url", content: url },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
  component: () => (
    <Shell title="Privacy policy">
      <p>We collect only the data needed to operate the marketplace: account details, listings you publish, and enquiries you send or receive.</p>
      <p>Payment data is handled by Stripe and never stored on our servers. You can request export or deletion of your account at any time by contacting us.</p>
    </Shell>
  ),
});
