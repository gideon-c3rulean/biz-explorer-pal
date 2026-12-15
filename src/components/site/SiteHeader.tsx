import { Link, useRouterState } from "@tanstack/react-router";
import { Menu, X } from "lucide-react";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { MarketSwitcher } from "@/components/site/MarketSwitcher";
import { brokerDirectoryOptions } from "@/lib/broker-directory-query";
import { Button } from '@/components/ui/button';

const NAV = [
  { to: "/listings", label: "Buy a business", search: undefined as Record<string, unknown> | undefined },
  { to: "/sell", label: "Sell a business", search: undefined },
  { to: "/listings", label: "Franchise", search: { franchise: true } },
  { to: "/brokers", label: "Brokers", search: undefined },
  { to: "/valuation", label: "Valuation", search: undefined },
  { to: "/demo", label: "Demo", search: undefined },
  { to: "/pricing", label: "Pricing", search: undefined },
  { to: "/advice", label: "Advice", search: undefined },
] as const;

export function Logo() {
  return (
    <Link to="/" className="flex items-center select-none">
      <span className="text-[17px] font-medium tracking-tight">
        <span className="text-foreground">Utopia</span>
        <span className="text-muted-foreground">.Broker</span>
      </span>
    </Link>
  );
}

export function SiteHeader() {
  const { user, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const { data: directory } = useQuery(brokerDirectoryOptions());
  const showBrokers = directory?.mode === "open";
  const brokerAudience = !user && (pathname === "/" || pathname === "/demo" || pathname === "/pricing" || pathname === "/brokers" || pathname.startsWith("/for-brokers"));
  const nav = NAV.filter((item) => showBrokers || item.label !== "Brokers");
  const { data: isAdmin } = useQuery({ queryKey: ["admin-access", user?.id], enabled: !!user, queryFn: async () => { if (!user) return false; const { data, error } = await supabase.rpc("has_role", { _user_id: user.id, _role: "admin" }); return !error && data === true; } });

  return (
    <header className="border-b border-border bg-background/85 backdrop-blur-md sticky top-0 z-40">
      <div className="mx-auto max-w-7xl px-4 h-16 flex items-center justify-between gap-4">
        <Logo />
        <nav className="hidden lg:flex items-center gap-5 xl:gap-7 text-[14px] text-muted-foreground">
          {(user ? nav : nav.filter(n => ['Buy a business', 'Brokers', 'Demo', 'Pricing', 'Valuation'].includes(n.label))).map((n) => (
            <Link
              key={n.label}
              to={n.to}
              search={n.search as never}
              className="whitespace-nowrap hover:text-foreground transition-colors"
              activeProps={{ className: "text-foreground" }}
              activeOptions={{ exact: n.to === "/listings", includeSearch: n.label === "Franchise" }}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <div className="flex items-center gap-3">
          <MarketSwitcher className="hidden md:block" />
          {user ? (
            <>
              <Link to="/deal-desk" className="hidden lg:inline whitespace-nowrap text-[14px] text-muted-foreground hover:text-foreground">Deal Desk</Link>
              <Link to="/buyer-book" className="hidden 2xl:inline whitespace-nowrap text-[14px] text-muted-foreground hover:text-foreground">Buyer Book</Link>
              <Link to="/verification" className="hidden 2xl:inline whitespace-nowrap text-[14px] text-muted-foreground hover:text-foreground">Verification</Link>
              <Link to="/firm" className="hidden 2xl:inline whitespace-nowrap text-[14px] text-muted-foreground hover:text-foreground">Firm</Link>
              <Link to="/onboarding" className="hidden 2xl:inline whitespace-nowrap text-[14px] text-muted-foreground hover:text-foreground">Get started</Link>
              <Link to="/dashboard" className="hidden lg:inline whitespace-nowrap text-[14px] text-muted-foreground hover:text-foreground">Dashboard</Link>
              <span className="hidden lg:inline h-5 w-px bg-border" />
              <button onClick={() => signOut()} className="hidden lg:inline whitespace-nowrap text-[14px] text-muted-foreground hover:text-foreground">Sign out</button>
            </>
          ) : (
            <>
              <Link to="/auth" search={{ mode: "signin" }} className="hidden lg:inline whitespace-nowrap text-[14px] text-muted-foreground hover:text-foreground">Sign in</Link>
              <span className="hidden lg:inline h-5 w-px bg-border" />
              <Button asChild className="bg-brand text-brand-foreground hover:bg-brand/90"><Link to="/auth" search={{ mode: "signup", account:'broker',redirect:'/onboarding' }} onClick={()=>window.__lovableEvents?.track?.('project.broker_cta_clicked',{placement:'header',destination:'signup'})}>Join for free</Link></Button>
            </>
          )}
          <Link to="/sell" className={`${user ? "hidden sm:inline-flex lg:hidden 2xl:inline-flex" : "hidden"} whitespace-nowrap items-center bg-foreground px-5 py-2.5 text-[13px] font-medium tracking-wide text-background hover:bg-foreground/90 transition`}>
            Sell a business
          </Link>
          <button aria-label="Menu" onClick={() => setMenuOpen((v) => !v)} className="lg:hidden p-2">
            {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>
      {menuOpen && (
        <div className="lg:hidden border-t border-border bg-background">
          <nav className="mx-auto max-w-7xl px-4 py-3 flex flex-col gap-2 text-[15px]">
            {nav.map((n) => (
              <Link key={n.label} to={n.to} search={n.search as never} onClick={() => setMenuOpen(false)} className="py-2">
                {n.label}
              </Link>
            ))}
            <div className="border-t border-border pt-3 mt-1 md:hidden">
              <MarketSwitcher />
            </div>
            <div className="border-t border-border pt-2 mt-1 flex flex-col gap-2">
              {user ? (
                <>
                  <Link to="/deal-desk" onClick={() => setMenuOpen(false)} className="py-2">Deal Desk</Link>
                  <Link to="/buyer-book" onClick={() => setMenuOpen(false)} className="py-2">Buyer Book</Link>
                  <Link to="/branding" onClick={() => setMenuOpen(false)} className="py-2">Branding</Link>
                  <Link to="/verification" onClick={() => setMenuOpen(false)} className="py-2">Firm verification</Link>
                  <Link to="/firm" onClick={() => setMenuOpen(false)} className="py-2">Your firm</Link>
                  <Link to="/import-listings" onClick={() => setMenuOpen(false)} className="py-2">Listing imports</Link>
                  <Link to="/import-from-url" onClick={() => setMenuOpen(false)} className="py-2">Paste a listing URL</Link>
                  {isAdmin && <Link to="/market-readiness" onClick={() => setMenuOpen(false)} className="py-2">International pricing review</Link>}
                  {isAdmin && <Link to="/acquisition-admin" onClick={() => setMenuOpen(false)} className="py-2">Acquisition administration</Link>}
                  <Link to="/onboarding" onClick={() => setMenuOpen(false)} className="py-2">Broker setup & concierge</Link>
                  <Link to="/buyer-profile" onClick={() => setMenuOpen(false)} className="py-2">Buyer criteria</Link>
                  <Link to="/dashboard" onClick={() => setMenuOpen(false)} className="py-2">Dashboard</Link>
                  <button onClick={() => { setMenuOpen(false); signOut(); }} className="py-2 text-left">Sign out</button>
                </>
              ) : (
                <>
                  <Link to="/auth" search={{ mode: "signin" }} onClick={() => setMenuOpen(false)} className="py-2">Sign in</Link>
                  <Link to="/auth" search={{ mode: "signup",account:'broker',redirect:'/onboarding' }} onClick={() => setMenuOpen(false)} className="py-2">Join for free</Link>
                </>
              )}
              {!brokerAudience && <Link to="/sell" onClick={() => setMenuOpen(false)} className="py-2.5 bg-foreground text-background text-center font-medium">Sell a business</Link>}
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
