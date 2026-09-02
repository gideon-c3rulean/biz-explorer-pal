import { Link } from "@tanstack/react-router";
import { ENABLED_COUNTRIES, countrySlug } from "@/lib/geo";

export function SiteFooter() {
  return (
    <footer className="bg-secondary/50 text-foreground border-t border-border">
      <div className="mx-auto max-w-7xl px-4 py-14 grid grid-cols-2 md:grid-cols-4 gap-10 text-sm">
        <div>
          <h4 className="micro-label mb-4">Buy</h4>
          <ul className="space-y-2.5 text-muted-foreground">
            <li><Link to="/listings" className="hover:text-foreground transition-colors">Businesses for sale</Link></li>
            <li><Link to="/listings" search={{ franchise: true }} className="hover:text-foreground transition-colors">Franchises for sale</Link></li>
            <li><Link to="/brokers" className="hover:text-foreground transition-colors">Find a broker</Link></li>
            <li><Link to="/advice" className="hover:text-foreground transition-colors">Buying advice</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="micro-label mb-4">Sell</h4>
          <ul className="space-y-2.5 text-muted-foreground">
            <li><Link to="/sell" className="hover:text-foreground transition-colors">Sell your business</Link></li>
            <li><Link to="/valuation" className="hover:text-foreground transition-colors">Value your business</Link></li>
            <li><Link to="/pricing" className="hover:text-foreground transition-colors">Pricing</Link></li>
            <li><Link to="/advice" className="hover:text-foreground transition-colors">Selling advice</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="micro-label mb-4">Account</h4>
          <ul className="space-y-2.5 text-muted-foreground">
            <li><Link to="/auth" search={{ mode: "signin" }} className="hover:text-foreground transition-colors">Sign in</Link></li>
            <li><Link to="/auth" search={{ mode: "signup" }} className="hover:text-foreground transition-colors">Register</Link></li>
            <li><Link to="/dashboard" className="hover:text-foreground transition-colors">Dashboard</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="micro-label mb-4">About</h4>
          <ul className="space-y-2.5 text-muted-foreground">
            <li><Link to="/about" className="hover:text-foreground transition-colors">About Utopia.Broker</Link></li>
            <li><Link to="/contact" className="hover:text-foreground transition-colors">Contact us</Link></li>
            <li><Link to="/privacy" className="hover:text-foreground transition-colors">Privacy</Link></li>
            <li><Link to="/terms" className="hover:text-foreground transition-colors">Terms of use</Link></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-border">
        <div className="mx-auto max-w-7xl px-4 py-6">
          <h4 className="micro-label mb-4">Markets</h4>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
            {ENABLED_COUNTRIES.map((c) => (
              <Link key={c.code} to="/businesses-for-sale/$country" params={{ country: countrySlug(c) }} className="hover:text-foreground transition-colors">
                Businesses for sale in {c.name}
              </Link>
            ))}
          </div>
        </div>
      </div>
      <div className="border-t border-border">
        <div className="mx-auto max-w-7xl px-4 py-6">
          <h4 className="micro-label mb-4">Markets</h4>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
            {ENABLED_COUNTRIES.map((c) => (
              <Link key={c.code} to="/listings" search={{ country: c.code }} className="hover:text-foreground transition-colors">
                {c.name} <span className="text-foreground/40">{c.currency}</span>
              </Link>
            ))}
          </div>
        </div>
      </div>
      <div className="border-t border-border">
        <div className="mx-auto max-w-7xl px-4 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-muted-foreground">
          <p>© {new Date().getFullYear()} Utopia.Broker. All rights reserved.</p>
          <p>The world's marketplace for buying and selling businesses.</p>
        </div>
      </div>
    </footer>
  );
}
