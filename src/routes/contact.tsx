import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { PageShell } from "@/components/site/PageShell";
import { pageMeta } from "@/lib/seo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Mail, Building2, Clock } from "lucide-react";

const CONTACT_EMAIL = "hello@utopiacapfin.com";

export const Route = createFileRoute("/contact")({
  head: () => pageMeta({
    title: "Contact Utopia.Broker — Support for buyers, sellers & brokers",
    description: "Get in touch with the Utopia.Broker team. Support for buyers, private sellers, franchise owners and business brokers.",
    path: "/contact",
  }),
  component: Contact,
});

function Contact() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [sent, setSent] = useState(false);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = `From: ${name} <${email}>\n\n${message}`;
    window.location.href = `mailto:${CONTACT_EMAIL}?subject=${encodeURIComponent(subject || "Website enquiry")}&body=${encodeURIComponent(body)}`;
    setSent(true);
  }

  return (
    <PageShell title="Contact us" subtitle="Questions about a listing, pricing, or a broker subscription? We're here to help." wide>
      <div className="grid lg:grid-cols-[1fr_320px] gap-8">
        <div className="rounded-2xl border border-border bg-card p-6">
          {sent ? (
            <div className="text-center py-8">
              <div className="size-12 rounded-full bg-green-100 text-green-700 grid place-items-center mx-auto mb-3"><Mail className="size-6" /></div>
              <h2 className="font-bold text-lg">Your email is ready to send</h2>
              <p className="text-sm text-muted-foreground mt-1">We've opened your email app with the message pre-filled. If nothing happened, write to us directly at{" "}
                <a href={`mailto:${CONTACT_EMAIL}`} className="text-brand hover:underline">{CONTACT_EMAIL}</a>.</p>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div><Label htmlFor="c-name">Your name</Label><Input id="c-name" required value={name} onChange={(e) => setName(e.target.value)} /></div>
                <div><Label htmlFor="c-email">Email</Label><Input id="c-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></div>
              </div>
              <div><Label htmlFor="c-subject">Subject</Label><Input id="c-subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Broker subscription" /></div>
              <div><Label htmlFor="c-message">Message</Label><Textarea id="c-message" rows={6} required value={message} onChange={(e) => setMessage(e.target.value)} /></div>
              <Button type="submit" className="bg-brand hover:bg-brand/90 text-brand-foreground">Send message</Button>
            </form>
          )}
        </div>

        <aside className="space-y-4">
          <InfoCard icon={Mail} title="Email">
            <a href={`mailto:${CONTACT_EMAIL}`} className="text-brand hover:underline">{CONTACT_EMAIL}</a>
          </InfoCard>
          <InfoCard icon={Building2} title="Brokers">
            Mention “Broker” in your subject line and our partnerships team will respond within one business day.
          </InfoCard>
          <InfoCard icon={Clock} title="Hours">
            Monday–Friday, 9am–5pm Sydney time (AEST/AEDT). We reply to broker enquiries within one business day.
          </InfoCard>
        </aside>
      </div>
    </PageShell>
  );
}

function InfoCard({ icon: Icon, title, children }: { icon: React.ElementType; title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-5">
      <div className="flex items-center gap-2 text-sm font-semibold">
        <Icon className="size-4 text-brand" />{title}
      </div>
      <div className="text-sm text-muted-foreground mt-1.5">{children}</div>
    </div>
  );
}
