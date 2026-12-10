import { createFileRoute, Link, useSearch } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { BadgeCheck, LoaderCircle } from "lucide-react";
import { SiteHeader } from "@/components/site/SiteHeader";
import { Button } from "@/components/ui/button";
import { pageMeta } from "@/lib/seo";
import { joinFirm } from "@/lib/firm.functions";
import { isFirmInviteToken } from "@/lib/firm";

export const Route = createFileRoute("/_authenticated/firm-join")({
  head: () => {
    const head = pageMeta({
      title: "Join your firm — Utopia.Broker",
      description:
        "Open the invitation link your brokerage sent you to join the firm and see its shared deals and buyer book.",
      path: "/firm-join",
    });
    return { ...head, meta: [...head.meta, { name: "robots", content: "noindex,nofollow" }] };
  },
  validateSearch: (search: Record<string, unknown>): { token?: string } => ({
    token: typeof search.token === "string" ? search.token : undefined,
  }),
  component: JoinFirmPage,
});

function JoinFirmPage() {
  const { token } = useSearch({ from: "/_authenticated/firm-join" });
  const cache = useQueryClient();
  const join = useServerFn(joinFirm);
  const [busy, setBusy] = useState(false);
  const [firmName, setFirmName] = useState("");
  const [error, setError] = useState("");

  const valid = typeof token === "string" && isFirmInviteToken(token);

  async function onJoin() {
    if (!token) return;
    setBusy(true);
    setError("");
    try {
      const result = await join({ data: { token } });
      setFirmName(result.firmName);
      await cache.invalidateQueries({ queryKey: ["firm-workspace"] });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SiteHeader />
      <main className="flex-1 mx-auto w-full max-w-2xl px-4 py-16">
        <p className="micro-label text-[color:var(--brand)]">Firm invitation</p>
        <h1 className="mt-3 text-3xl md:text-4xl font-medium tracking-tight leading-[1.1]">
          {firmName ? `You have joined ${firmName}.` : "Join your brokerage."}
        </h1>

        {firmName ? (
          <>
            <p className="mt-4 text-[15px] text-muted-foreground leading-6">
              You can now see the firm's shared deals and buyer book. The deals and buyer mandates
              your colleagues created stay owned by them.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Button asChild>
                <Link to="/firm">Go to your firm</Link>
              </Button>
              <Button asChild variant="outline">
                <Link to="/dashboard">Dashboard</Link>
              </Button>
            </div>
          </>
        ) : !valid ? (
          <>
            <p className="mt-4 text-[15px] text-muted-foreground leading-6">
              This invitation link is missing or malformed. Ask your firm owner or administrator to
              send a new one.
            </p>
            <div className="mt-8">
              <Button asChild variant="outline">
                <Link to="/firm">Go to your firm</Link>
              </Button>
            </div>
          </>
        ) : (
          <>
            <p className="mt-4 text-[15px] text-muted-foreground leading-6">
              Opening this link adds you to the firm as an agent. You will be able to see the firm's
              shared deals and buyer book, and everything you create stays yours.
            </p>
            {error && (
              <p
                role="alert"
                className="mt-6 border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive"
              >
                {error}
              </p>
            )}
            <div className="mt-8">
              <Button onClick={() => void onJoin()} disabled={busy} className="h-11 px-6">
                {busy ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : (
                  <BadgeCheck className="size-4" />
                )}
                Join the firm
              </Button>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
