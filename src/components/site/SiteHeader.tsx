import { Link } from "@tanstack/react-router";
import { Menu, X } from "lucide-react";
import { useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import { MarketSwitcher } from "@/components/site/MarketSwitcher";

const NAV = [
  { to: "/listings", label: "Buy a business", search: undefined as Record<string, unknown> | undefined },
  { to: "/sell", label: "Sell a business", search: undefined },
  { to: "/listings", label: "Franchise", search: { franchise: true } },
  { to: "/brokers", label: "Brokers", search: undefined },
  { to: "/valuation", label: "Valuation", search: undefined },
  { to: "/pricing", label: "Pricing", search: undefined },
  { to: "/advice", label: "Advice", search: undefined },
] as const;

export function Logo() {
  return (
    <Link to="/" className="flex items-center select-none">
      <span className="text-[18px] font-semibold tracking-tight">
        <span className="text-navy">Utopia</span>
        <span className="text-brand">.Broker</span>
      </span>
    </Link>
  );
}

export function SiteHeader() {
  const { user, signOut } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <header className="border-b border-border bg-white sticky top-0 z-40">
      <div className="mx-auto max-w-7xl px-4 h-16 flex items-center justify-between gap-4">
        <Logo />
        <nav className="hidden lg:flex items-center gap-7 text-[15px] text-foreground/80">
          {NAV.map((n) => (
            <Link
              key={n.label}
              to={n.to}
              search={n.search as never}
              className="hover:text-foreground"
              activeProps={{ className: "font-semibold text-foreground" }}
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
              <Link to="/dashboard" className="hidden sm:inline text-[15px] text-foreground/80 hover:text-foreground">Dashboard</Link>
              <span className="hidden sm:inline h-5 w-px bg-border" />
              <button onClick={() => signOut()} className="hidden sm:inline text-[15px] text-foreground/80 hover:text-foreground">Sign out</button>
            </>
          ) : (
            <>
              <Link to="/auth" search={{ mode: "signin" }} className="hidden sm:inline text-[15px] text-foreground/80 hover:text-foreground">Sign in</Link>
              <span className="hidden sm:inline h-5 w-px bg-border" />
              <Link to="/auth" search={{ mode: "signup" }} className="hidden sm:inline text-[15px] text-foreground/80 hover:text-foreground">Register</Link>
            </>
          )}
          <Link to="/sell" className="hidden sm:inline-flex items-center rounded-full bg-brand px-5 py-2.5 text-[14px] font-semibold text-brand-foreground hover:opacity-90">
            Sell a business
          </Link>
          <button aria-label="Menu" onClick={() => setMenuOpen((v) => !v)} className="lg:hidden p-2">
            {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>
      {menuOpen && (
        <div className="lg:hidden border-t border-border bg-white">
          <nav className="mx-auto max-w-7xl px-4 py-3 flex flex-col gap-2 text-[15px]">
            {NAV.map((n) => (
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
                  <Link to="/dashboard" onClick={() => setMenuOpen(false)} className="py-2">Dashboard</Link>
                  <button onClick={() => { setMenuOpen(false); signOut(); }} className="py-2 text-left">Sign out</button>
                </>
              ) : (
                <>
                  <Link to="/auth" search={{ mode: "signin" }} onClick={() => setMenuOpen(false)} className="py-2">Sign in</Link>
                  <Link to="/auth" search={{ mode: "signup" }} onClick={() => setMenuOpen(false)} className="py-2">Register</Link>
                </>
              )}
              <Link to="/sell" onClick={() => setMenuOpen(false)} className="py-2 rounded-full bg-brand text-brand-foreground text-center font-semibold">Sell a business</Link>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
