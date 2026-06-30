import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "./about";

export const Route = createFileRoute("/contact")({
  head: () => ({ meta: [{ title: "Contact — Utopia.Broker" }] }),
  component: () => (
    <Shell title="Contact us">
      <p>Have a question about a listing, pricing or account? Email us at <a className="text-brand hover:underline" href="mailto:hello@utopia.broker">hello@utopia.broker</a>.</p>
      <p>For broker subscription enquiries, mention "Broker" in the subject line and a team member will respond within one business day.</p>
    </Shell>
  ),
});
