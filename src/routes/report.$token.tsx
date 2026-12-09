import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { formatAud } from "@/lib/plans";
import { BadgeCheck, Eye, MessageSquare, TrendingUp, CalendarDays, MapPin, Briefcase } from "lucide-react";
import {
  Bar, BarChart, LabelList, ResponsiveContainer, Tooltip as ChartTooltip, XAxis, YAxis,
} from "recharts";

const CHART_BLUE = "#1f83b8"; // brand hue darkened to pass 3:1 on the light surface

type Report = {
  title: string;
  slug: string | null;
  status: string;
  industry: string;
  location_city: string | null;
  location_state: string | null;
  image_url: string | null;
  price_label: string | null;
  price_cents: number | null;
  boosted: boolean;
  views: number;
  created_at: string;
  enquiry_counts: Record<string, number>;
  broker_name: string | null;
  broker_logo: string | null;
  broker_phone: string | null;
  broker_is_broker: boolean;
};

export const Route = createFileRoute("/report/$token")({
  loader: async ({ params }) => {
    const { data, error } = await supabase.rpc("get_vendor_report", { p_token: params.token });
    if (error || !data) throw notFound();
    return { report: data as unknown as Report };
  },
  head: ({ loaderData }) => ({
    meta: [
      { title: `Campaign report — ${loaderData?.report.title ?? "listing"}` },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "description", content: "Review business-listing campaign performance and buyer engagement in your private Utopia.Broker vendor report." },
      { property: "og:title", content: `Campaign report — ${loaderData?.report.title ?? "listing"}` },
      { property: "og:description", content: "Review business-listing campaign performance and buyer engagement in your private Utopia.Broker vendor report." },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: VendorReport,
});

function VendorReport() {
  const { report: r } = Route.useLoaderData();

  const daysLive = Math.max(1, Math.round((Date.now() - new Date(r.created_at).getTime()) / 86_400_000));
  const totalEnquiries = Object.values(r.enquiry_counts ?? {}).reduce<number>((a, b) => a + (b as number), 0);
  const conversion = r.views > 0 ? ((totalEnquiries / r.views) * 100).toFixed(1) : null;

  const pipeline = (["new", "read", "replied", "archived"] as const).map((s) => ({
    name: s.charAt(0).toUpperCase() + s.slice(1),
    count: r.enquiry_counts?.[s] ?? 0,
  }));

  return (
    <div className="min-h-screen bg-muted/30 flex flex-col">
      {/* Broker-branded top bar */}
      <header className="bg-navy text-navy-foreground">
        <div className="mx-auto max-w-4xl px-4 py-6 flex items-center gap-4">
          {r.broker_logo ? (
            <img src={r.broker_logo} alt="" className="size-12 rounded-full object-cover border-2 border-white/20" />
          ) : r.broker_name ? (
            <div className="size-12 rounded-full bg-brand text-brand-foreground grid place-items-center font-bold text-xl">
              {r.broker_name.charAt(0).toUpperCase()}
            </div>
          ) : null}
          <div className="min-w-0">
            <div className="font-semibold flex items-center gap-1.5">
              {r.broker_name ?? "Your agent"}
              {r.broker_is_broker && <BadgeCheck className="size-4 text-brand shrink-0" />}
            </div>
            <div className="text-xs text-white/70">Live sale campaign report{r.broker_phone ? ` · ${r.broker_phone}` : ""}</div>
          </div>
          <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-white/10 ring-1 ring-white/15 px-3 py-1.5 text-xs">
            <span className="relative flex size-2">
              <span className="absolute inline-flex size-full rounded-full bg-green-400 opacity-75 animate-ping" />
              <span className="relative inline-flex size-2 rounded-full bg-green-400" />
            </span>
            Live — updates automatically
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8 w-full flex-1 space-y-5">
        {/* Listing summary */}
        <section className="rounded-2xl border border-border bg-card p-5 flex gap-5 items-start">
          {r.image_url && (
            <img src={r.image_url} alt="" className="hidden sm:block w-40 aspect-[16/10] rounded-lg object-cover border border-border shrink-0" />
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={`text-[10px] uppercase tracking-wider px-2 py-0.5 rounded-full font-semibold ${r.status === "active" ? "bg-green-100 text-green-700" : "bg-muted text-muted-foreground"}`}>
                {r.status === "active" ? "Live" : r.status}
              </span>
              {r.boosted && <span className="text-[10px] uppercase tracking-wider bg-brand/10 text-brand px-2 py-0.5 rounded-full font-semibold">Boosted placement</span>}
            </div>
            <h1 className="text-xl font-bold mt-2">{r.title}</h1>
            <p className="text-sm text-muted-foreground mt-1 flex items-center gap-3 flex-wrap">
              <span className="flex items-center gap-1"><MapPin className="size-3.5" />{[r.location_city, r.location_state].filter(Boolean).join(", ") || "Australia"}</span>
              <span className="flex items-center gap-1"><Briefcase className="size-3.5" />{r.industry}</span>
            </p>
            <p className="text-sm mt-2 font-semibold">{r.price_label || (r.price_cents ? formatAud(r.price_cents) : "P.O.A")}</p>
            {r.slug && (
              <Link to="/listings/$slug" params={{ slug: r.slug }} className="inline-block mt-2 text-sm text-brand hover:underline">
                View the live listing ›
              </Link>
            )}
          </div>
        </section>

        {/* Stats */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <Stat icon={Eye} label="Total views" value={r.views} />
          <Stat icon={MessageSquare} label="Buyer enquiries" value={totalEnquiries} />
          <Stat icon={TrendingUp} label="View → enquiry" value={conversion ? `${conversion}%` : "—"} />
          <Stat icon={CalendarDays} label="Days on market" value={daysLive} />
        </section>

        {/* Pipeline */}
        <section className="rounded-2xl border border-border bg-card p-5">
          <h2 className="font-bold">Enquiry pipeline</h2>
          <p className="text-xs text-muted-foreground">Where each buyer enquiry currently sits.</p>
          {totalEnquiries === 0 ? (
            <p className="text-sm text-muted-foreground mt-4">
              No enquiries yet — buyer interest typically builds over the first few weeks of a campaign.
            </p>
          ) : (
            <ResponsiveContainer width="100%" height={4 * 44}>
              <BarChart data={pipeline} layout="vertical" margin={{ left: 0, right: 44, top: 8, bottom: 0 }}>
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="name" width={90} tickLine={false} axisLine={false}
                  tick={{ fontSize: 12, fill: "oklch(0.5 0.02 80)" }} />
                <ChartTooltip cursor={{ fill: "rgba(31,131,184,0.06)" }} formatter={(v: number) => [`${v} enquiries`, ""]}
                  contentStyle={{ borderRadius: 8, border: "1px solid var(--border)", fontSize: 12 }} />
                <Bar dataKey="count" fill={CHART_BLUE} radius={[0, 4, 4, 0]} barSize={14} isAnimationActive={false}>
                  <LabelList dataKey="count" position="right" style={{ fill: "oklch(0.25 0.024 245)", fontSize: 12, fontWeight: 600 }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </section>

        <p className="text-xs text-muted-foreground text-center">
          This is a private report link — anyone with the URL can view it. Ask your agent to reissue the listing if you need it revoked.
        </p>
      </main>

      <footer className="border-t border-border bg-white">
        <div className="mx-auto max-w-4xl px-4 py-4 flex items-center justify-between text-xs text-muted-foreground">
          <span>Generated {new Date().toLocaleDateString("en-AU")}</span>
          <Link to="/" className="hover:text-brand">
            Powered by <span className="font-semibold text-navy">Utopia<span className="text-brand">.Broker</span></span>
          </Link>
        </div>
      </footer>
    </div>
  );
}

function Stat({ icon: Icon, label, value }: { icon: React.ElementType; label: string; value: number | string }) {
  return (
    <div className="rounded-2xl border border-border bg-card p-4">
      <div className="flex items-center gap-1.5 text-xs uppercase tracking-wider text-muted-foreground">
        <Icon className="size-3.5" />{label}
      </div>
      <div className="text-2xl font-bold mt-1">{value}</div>
    </div>
  );
}
