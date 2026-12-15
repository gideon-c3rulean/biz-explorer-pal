import { createFileRoute, Link } from "@tanstack/react-router";
import { PageShell, Prose } from "@/components/site/PageShell";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/privacy")({
  head: () => pageMeta({
    title: "Privacy policy — Utopia.Broker",
    description: "How Utopia.Broker collects, stores and uses your personal information when you use our Australian business marketplace.",
    path: "/privacy",
  }),
  component: () => (
    <PageShell title="Privacy policy" subtitle="Last updated 3 July 2026.">
      <Prose>
        <h2>What we collect</h2>
        <p>We collect only the data needed to operate the marketplace: your account details (name, email, account type), the listings you publish, saved listings and searches, and the enquiries you send or receive.</p>
        <h2>Payments</h2>
        <p>Payment data is handled entirely by Stripe and is never stored on our servers. We retain a record of which plan or ad pack you purchased so we can apply your credits.</p>
        <h2>How we use it</h2>
        <p>Your data is used to run your account, display your listings, deliver enquiries to sellers, and — if you opt in — send you alerts for saved searches. We don't sell your personal information.</p>
        <h2>Your rights</h2>
        <p>You can request an export or deletion of your account and associated data at any time by contacting us at{" "}
          <Link to="/contact" className="text-brand hover:underline">our contact page</Link>. Enquiry recipients can see the contact details you provide when you send an enquiry.</p>
        <h2>Cookies</h2>
        <p>We use essential cookies to keep you signed in. We use a first-party analytics cookie, ub_funnel_aid, to measure sign-ups and conversions. On the first visit we store the campaign parameters from the landing address (utm_source, utm_medium and utm_campaign) and reuse them on later conversion events. We don't store the full referring link or its query string, and we don't run third-party advertising trackers.</p>
      </Prose>
    </PageShell>
  ),
});
