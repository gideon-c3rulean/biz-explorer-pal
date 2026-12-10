import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import { BadgeCheck, Clock, ExternalLink, LoaderCircle, XCircle } from "lucide-react";
import { SiteHeader } from "@/components/site/SiteHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { pageMeta } from "@/lib/seo";
import { useAuth } from "@/hooks/use-auth";
import { getBrokerageVerification, submitBrokerageVerification } from "@/lib/verification.functions";
import {
  verificationStatusBlurb,
  verificationStatusLabel,
  verificationSubmissionSchema,
} from "@/lib/verification";

const options = queryOptions({
  queryKey: ["brokerage-verification"],
  queryFn: () => getBrokerageVerification(),
});

export const Route = createFileRoute("/_authenticated/verification")({
  head: () => {
    const head = pageMeta({
      title: "Firm verification — Utopia.Broker",
      description:
        "Submit your firm's LinkedIn company page so buyers can see your brokerage is verified on Utopia.Broker.",
      path: "/verification",
    });
    return { ...head, meta: [...head.meta, { name: "robots", content: "noindex,nofollow" }] };
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(options),
  component: VerificationPage,
});

function StatusBanner({ status }: { status: "pending" | "approved" | "rejected" }) {
  const tone =
    status === "approved"
      ? "border-brand/40 bg-brand/10 text-foreground"
      : status === "rejected"
        ? "border-destructive/30 bg-destructive/5 text-foreground"
        : "border-border bg-secondary/40 text-foreground";
  const Icon = status === "approved" ? BadgeCheck : status === "rejected" ? XCircle : Clock;

  return (
    <p className={`flex items-start gap-3 border p-4 text-sm ${tone}`} role="status">
      <Icon className="mt-0.5 size-4 shrink-0 text-brand" />
      <span>
        <strong className="font-medium">{verificationStatusLabel(status)}.</strong>{" "}
        {verificationStatusBlurb(status)}
      </span>
    </p>
  );
}

function VerificationPage() {
  const { data: request } = useSuspenseQuery(options);
  const { user } = useAuth();
  const cache = useQueryClient();
  const submit = useServerFn(submitBrokerageVerification);

  const [form, setForm] = useState({
    firm_name: request?.firm_name ?? "",
    linkedin_company_url: request?.linkedin_company_url ?? "",
    linkedin_profile_url: request?.linkedin_profile_url ?? "",
    website_url: request?.website_url ?? "",
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const set =
    (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
      setForm((f) => ({ ...f, [key]: e.target.value }));

  async function onSave(e: React.FormEvent) {
    e.preventDefault();
    const parsed = verificationSubmissionSchema.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check the addresses you entered.");
      setNotice("");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await submit({ data: parsed.data });
      setNotice("Sent for review. An administrator will check your LinkedIn company page.");
      await cache.invalidateQueries({ queryKey: options.queryKey });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const verified = request?.status === "approved";

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SiteHeader />
      <main className="flex-1 mx-auto w-full max-w-4xl px-4 py-10">
        <p className="micro-label text-[color:var(--brand)]">Firm verification</p>
        <h1 className="mt-3 text-3xl md:text-4xl font-medium tracking-tight leading-[1.1]">
          Prove your firm with its LinkedIn page.
        </h1>
        <p className="mt-4 max-w-2xl text-[15px] text-muted-foreground leading-6">
          Send us the LinkedIn company page for your brokerage. An administrator checks that the
          page is real and belongs to the firm you describe. Once approved, buyers see your firm as
          verified on your broker profile.
        </p>

        <div className="mt-8 space-y-4">
          {request && <StatusBanner status={request.status} />}
          {request?.review_notes && (
            <p className="border border-border bg-card p-4 text-sm">
              <span className="micro-label block mb-1">Reviewer note</span>
              {request.review_notes}
            </p>
          )}
          {error && (
            <p role="alert" className="border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
              {error}
            </p>
          )}
          {notice && (
            <p role="status" className="border border-border bg-secondary/40 p-4 text-sm">
              {notice}
            </p>
          )}
        </div>

        <form onSubmit={onSave} className="mt-8 border border-border bg-card">
          <header className="border-b border-border px-5 py-4">
            <p className="micro-label">Submission</p>
            <h2 className="mt-1 text-lg font-medium tracking-tight">
              {verified ? "Your verified details" : "Your firm's LinkedIn page"}
            </h2>
          </header>

          <div className="space-y-5 p-5">
            <div>
              <Label htmlFor="firm-name">Firm name</Label>
              <Input
                id="firm-name"
                required
                minLength={2}
                maxLength={200}
                value={form.firm_name}
                onChange={set("firm_name")}
                className="mt-1.5"
                placeholder="Harbour &amp; Co Advisory"
              />
            </div>

            <div>
              <Label htmlFor="linkedin-company">LinkedIn company page</Label>
              <Input
                id="linkedin-company"
                required
                maxLength={600}
                value={form.linkedin_company_url}
                onChange={set("linkedin_company_url")}
                className="mt-1.5"
                placeholder="https://www.linkedin.com/company/your-firm"
              />
              <p className="mt-1.5 text-xs text-muted-foreground">
                The company page for your brokerage, not a personal profile.
              </p>
            </div>

            <div>
              <Label htmlFor="linkedin-profile">Your LinkedIn profile (optional)</Label>
              <Input
                id="linkedin-profile"
                maxLength={600}
                value={form.linkedin_profile_url}
                onChange={set("linkedin_profile_url")}
                className="mt-1.5"
                placeholder="https://www.linkedin.com/in/your-name"
              />
            </div>

            <div>
              <Label htmlFor="firm-website">Firm website (optional)</Label>
              <Input
                id="firm-website"
                maxLength={300}
                value={form.website_url}
                onChange={set("website_url")}
                className="mt-1.5"
                placeholder="https://yourfirm.com"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 border-t border-border px-5 py-4">
            <Button type="submit" disabled={busy || verified} className="h-11 px-6">
              {busy ? <LoaderCircle className="size-4 animate-spin" /> : <BadgeCheck className="size-4" />}
              {verified ? "Already verified" : request ? "Resubmit for review" : "Submit for review"}
            </Button>
            {verified && user && (
              <Link
                to="/brokers/$id"
                params={{ id: user.id }}
                className="inline-flex items-center gap-1.5 text-sm underline underline-offset-4"
              >
                See your public profile <ExternalLink className="size-3.5" />
              </Link>
            )}
          </div>
        </form>

        <p className="mt-6 text-xs text-muted-foreground leading-5">
          Verification confirms your firm's identity. It is not an endorsement of any deal, and it
          does not change listing approval, pricing or subscription status.
        </p>
      </main>
    </div>
  );
}
