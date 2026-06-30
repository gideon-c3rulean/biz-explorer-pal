import { createFileRoute } from "@tanstack/react-router";
import { Shell } from "./about";

export const Route = createFileRoute("/privacy")({
  head: () => ({ meta: [{ title: "Privacy — Utopia.Broker" }] }),
  component: () => (
    <Shell title="Privacy policy">
      <p>We collect only the data needed to operate the marketplace: account details, listings you publish, and enquiries you send or receive.</p>
      <p>Payment data is handled by Stripe and never stored on our servers. You can request export or deletion of your account at any time by contacting us.</p>
    </Shell>
  ),
});
