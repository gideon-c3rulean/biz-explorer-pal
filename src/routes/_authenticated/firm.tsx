import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { queryOptions, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { useState } from "react";
import {
  Building2,
  Check,
  Copy,
  LoaderCircle,
  Plus,
  Trash2,
  Users,
} from "lucide-react";
import { SiteHeader } from "@/components/site/SiteHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { pageMeta } from "@/lib/seo";
import { useAuth } from "@/hooks/use-auth";
import {
  createFirm,
  createFirmInvite,
  getFirmWorkspace,
  removeFirmMember,
} from "@/lib/firm.functions";
import {
  canManageFirm,
  firmCountryName,
  firmInviteLink,
  firmRoleLabel,
  inviteExpiryLabel,
  firmCreationSchema,
} from "@/lib/firm";

const options = queryOptions({
  queryKey: ["firm-workspace"],
  queryFn: () => getFirmWorkspace(),
});

export const Route = createFileRoute("/_authenticated/firm")({
  head: () => {
    const head = pageMeta({
      title: "Your firm — Utopia.Broker",
      description:
        "Invite colleagues to your brokerage and work the firm's shared deals and buyer book, while every broker keeps ownership of their own records.",
      path: "/firm",
    });
    return { ...head, meta: [...head.meta, { name: "robots", content: "noindex,nofollow" }] };
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(options),
  component: FirmPage,
});

function priceText(listing: { price_label: string | null; price_cents: number | string | null }) {
  if (listing.price_label?.trim()) return listing.price_label.trim();
  const cents = Number(listing.price_cents);
  if (Number.isFinite(cents) && cents > 0) return `$${Math.round(cents / 100).toLocaleString()}`;
  return "Price on request";
}

function CreateFirmCard() {
  const cache = useQueryClient();
  const make = useServerFn(createFirm);
  const [form, setForm] = useState({ name: "", country: "AU" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = firmCreationSchema.safeParse(form);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check the firm details.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await make({ data: parsed.data });
      await cache.invalidateQueries({ queryKey: options.queryKey });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 border border-border bg-card">
      <header className="border-b border-border px-5 py-4">
        <p className="micro-label">Your firm</p>
        <h2 className="mt-1 text-lg font-medium tracking-tight">Set up your brokerage</h2>
      </header>
      <div className="space-y-5 p-5">
        <div>
          <Label htmlFor="firm-name">Firm name</Label>
          <Input
            id="firm-name"
            required
            minLength={2}
            maxLength={200}
            value={form.name}
            onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
            className="mt-1.5"
            placeholder="Harbour &amp; Co Advisory"
          />
        </div>
        <div>
          <Label htmlFor="firm-country">Country</Label>
          <select
            id="firm-country"
            value={form.country}
            onChange={(e) => setForm((f) => ({ ...f, country: e.target.value }))}
            className="mt-1.5 h-10 w-full border border-border bg-background px-3 text-sm"
          >
            {["AU", "NZ", "US", "GB", "CA", "IE", "SG", "ZA", "ID"].map((code) => (
              <option key={code} value={code}>
                {firmCountryName(code)}
              </option>
            ))}
          </select>
        </div>
        {error && (
          <p role="alert" className="border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      <div className="border-t border-border px-5 py-4">
        <Button type="submit" disabled={busy} className="h-11 px-6">
          {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Building2 className="size-4" />}
          Create firm
        </Button>
      </div>
    </form>
  );
}

function InviteCard() {
  const cache = useQueryClient();
  const invite = useServerFn(createFirmInvite);
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const link = token && typeof window !== "undefined" ? firmInviteLink(window.location.origin, token) : "";

  async function onInvite() {
    setBusy(true);
    setError("");
    try {
      const result = await invite();
      setToken(result.token);
      setCopied(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function onCopy() {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      setCopied(true);
    } catch {
      setError("Copy the address below instead.");
    }
  }

  return (
    <section className="mt-8 border border-border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <p className="micro-label">Invitations</p>
          <h2 className="mt-1 text-lg font-medium tracking-tight">Invite a colleague</h2>
        </div>
        <Button variant="outline" onClick={() => void onInvite()} disabled={busy} className="h-10">
          {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Plus className="size-4" />}
          New invitation link
        </Button>
      </header>
      <div className="space-y-4 p-5">
        <p className="text-sm text-muted-foreground leading-6">
          Each link works once and expires after 7 days. The colleague who opens it joins your firm
          as an agent and can then see the firm's shared deals and buyer book.
        </p>
        {link && (
          <div className="flex flex-wrap items-center gap-3 border border-border bg-secondary/40 p-3">
            <code className="min-w-0 flex-1 break-all text-xs">{link}</code>
            <Button variant="ghost" size="sm" onClick={() => void onCopy()} className="h-8 px-3">
              {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
              {copied ? "Copied" : "Copy"}
            </Button>
          </div>
        )}
        {error && (
          <p role="alert" className="border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
    </section>
  );
}

function FirmPage() {
  const { data: workspace } = useSuspenseQuery(options);
  const { user } = useAuth();
  const cache = useQueryClient();
  const remove = useServerFn(removeFirmMember);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");

  const manager = canManageFirm(workspace.role);
  const nameOf = (id: string) => {
    const entry = workspace.roster.find((r) => r.member_user_id === id);
    return entry?.full_name || entry?.company_name || "A colleague";
  };

  async function onRemove(userId: string) {
    setBusyId(userId);
    setError("");
    try {
      await remove({ data: { userId } });
      await cache.invalidateQueries({ queryKey: options.queryKey });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please try again.");
    } finally {
      setBusyId("");
    }
  }

  if (!workspace.organisation) {
    return (
      <div className="min-h-screen bg-background flex flex-col">
        <SiteHeader />
        <main className="flex-1 mx-auto w-full max-w-4xl px-4 py-10">
          <p className="micro-label text-[color:var(--brand)]">Your firm</p>
          <h1 className="mt-3 text-3xl md:text-4xl font-medium tracking-tight leading-[1.1]">
            Work your brokerage together.
          </h1>
          <p className="mt-4 max-w-2xl text-[15px] text-muted-foreground leading-6">
            Create your firm, then invite colleagues. Everyone in the firm can see the firm's deals
            and buyer book, but each broker keeps ownership of the records they created.
          </p>
          <CreateFirmCard />
        </main>
      </div>
    );
  }

  const sharedListings = workspace.listings.filter((l) => l.owner_id !== user?.id);
  const sharedBuyers = workspace.buyers.filter((b) => b.user_id !== user?.id);

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SiteHeader />
      <main className="flex-1 mx-auto w-full max-w-5xl px-4 py-10">
        <p className="micro-label text-[color:var(--brand)]">Your firm</p>
        <h1 className="mt-3 text-3xl md:text-4xl font-medium tracking-tight leading-[1.1]">
          {workspace.organisation.name}
        </h1>
        <p className="mt-3 text-[15px] text-muted-foreground">
          {firmCountryName(workspace.organisation.country)} · You are a{" "}
          {firmRoleLabel(workspace.role ?? "")}
        </p>

        {error && (
          <p role="alert" className="mt-6 border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">
            {error}
          </p>
        )}

        <section className="mt-8 border border-border bg-card">
          <header className="border-b border-border px-5 py-4">
            <p className="micro-label">People</p>
            <h2 className="mt-1 text-lg font-medium tracking-tight">Firm members</h2>
          </header>
          <ul className="divide-y divide-border">
            {workspace.roster.map((entry) => (
              <li key={entry.member_user_id} className="flex items-center justify-between gap-4 px-5 py-3">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {entry.full_name || entry.company_name || "A colleague"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {firmRoleLabel(entry.member_role)}
                    {entry.company_name ? ` · ${entry.company_name}` : ""}
                  </p>
                </div>
                {manager &&
                  entry.member_role !== "owner" &&
                  entry.member_user_id !== user?.id && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 px-3 text-destructive"
                      disabled={busyId === entry.member_user_id}
                      onClick={() => void onRemove(entry.member_user_id)}
                    >
                      {busyId === entry.member_user_id ? (
                        <LoaderCircle className="size-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="size-3.5" />
                      )}
                      Remove
                    </Button>
                  )}
              </li>
            ))}
          </ul>
        </section>

        {manager && <InviteCard />}

        <section className="mt-8 border border-border bg-card">
          <header className="border-b border-border px-5 py-4">
            <p className="micro-label">Shared deals</p>
            <h2 className="mt-1 text-lg font-medium tracking-tight">
              {workspace.listings.length} deal{workspace.listings.length === 1 ? "" : "s"} in your firm
            </h2>
            <p className="mt-2 text-sm text-muted-foreground leading-6">
              {sharedListings.length > 0
                ? "Deals owned by colleagues are shown for reference. Only the broker who created a deal can change or delete it."
                : "No colleague has shared a deal with you yet."}
            </p>
          </header>
          {workspace.listings.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted-foreground">
              Nothing has been listed yet.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {workspace.listings.slice(0, 25).map((listing) => (
                <li key={listing.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{listing.title}</p>
                    <p className="text-xs text-muted-foreground">
                      {nameOf(listing.owner_id)} · {listing.status}
                      {listing.is_confidential ? " · confidential" : ""}
                    </p>
                  </div>
                  <span className="text-sm">{priceText(listing)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="mt-8 border border-border bg-card">
          <header className="border-b border-border px-5 py-4">
            <p className="micro-label">Shared buyer book</p>
            <h2 className="mt-1 text-lg font-medium tracking-tight">
              {workspace.buyers.length} buyer mandate{workspace.buyers.length === 1 ? "" : "s"} in
              your firm
            </h2>
            <p className="mt-2 text-sm text-muted-foreground leading-6">
              {sharedBuyers.length > 0
                ? "Buyer mandates saved by colleagues are visible to the firm. Only the broker who saved one can change or delete it."
                : "No colleague has saved a buyer mandate yet."}
            </p>
          </header>
          {workspace.buyers.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted-foreground">
              Nothing has been saved yet.
            </p>
          ) : (
            <ul className="divide-y divide-border">
              {workspace.buyers.slice(0, 25).map((buyer) => (
                <li key={buyer.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{buyer.label}</p>
                    <p className="text-xs text-muted-foreground">
                      {nameOf(buyer.user_id)} · {buyer.buyer_type || "buyer"}
                      {buyer.active ? "" : " · inactive"}
                    </p>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    {buyer.industries?.slice(0, 3).join(", ") || "Any industry"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <p className="mt-6 flex items-start gap-2 text-xs text-muted-foreground leading-5">
          <Users className="mt-0.5 size-3.5 shrink-0" />
          Sharing is read-only inside the firm. Deals and buyer mandates stay owned by the broker who
          created them, and leaving a firm does not remove their records.
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <Button asChild variant="outline">
            <Link to="/buyer-book">Match your buyer book</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/import-listings">Import listings</Link>
          </Button>
        </div>
      </main>
    </div>
  );
}
