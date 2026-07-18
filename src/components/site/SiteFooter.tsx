import { Link } from "@tanstack/react-router";
import { Globe2 } from "lucide-react";
import { DEFAULT_LOCALE, MARKET_LOCALES } from "@/lib/i18n";

export function SiteFooter() {
  return (
    <footer className="bg-navy text-navy-foreground">
      <div className="mx-auto max-w-7xl px-4 py-10 grid grid-cols-2 md:grid-cols-4 gap-8 text-sm">
        <div>
          <h4 className="font-bold mb-3">Buy</h4>
          <ul className="space-y-2 text-white/80">
            <li><Link to="/listings" className="hover:text-white">Businesses for sale</Link></li>
            <li><Link to="/listings" search={{ franchise: true }} className="hover:text-white">Franchises for sale</Link></li>
            <li><Link to="/brokers" className="hover:text-white">Find a broker</Link></li>
            <li><Link to="/advice" className="hover:text-white">Buying advice</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="font-bold mb-3">Sell</h4>
          <ul className="space-y-2 text-white/80">
            <li><Link to="/sell" className="hover:text-white">Sell your business</Link></li>
            <li><Link to="/valuation" className="hover:text-white">Value your business</Link></li>
            <li><Link to="/pricing" className="hover:text-white">Pricing</Link></li>
            <li><Link to="/advice" className="hover:text-white">Selling advice</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="font-bold mb-3">Account</h4>
          <ul className="space-y-2 text-white/80">
            <li><Link to="/auth" search={{ mode: "signin" }} className="hover:text-white">Sign in</Link></li>
            <li><Link to="/auth" search={{ mode: "signup" }} className="hover:text-white">Register</Link></li>
            <li><Link to="/dashboard" className="hover:text-white">Dashboard</Link></li>
          </ul>
        </div>
        <div>
          <h4 className="font-bold mb-3">About</h4>
          <ul className="space-y-2 text-white/80">
            <li><Link to="/about" className="hover:text-white">About Utopia.Broker</Link></li>
            <li><Link to="/contact" className="hover:text-white">Contact us</Link></li>
            <li><Link to="/privacy" className="hover:text-white">Privacy</Link></li>
            <li><Link to="/terms" className="hover:text-white">Terms of use</Link></li>
          </ul>
        </div>
      </div>
      {/* Market switcher — crawlable entry points into every live market. */}
      <div className="border-t border-white/10">
        <nav aria-label="Markets" className="mx-auto max-w-7xl px-4 py-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-white/70">
          <span className="inline-flex items-center gap-1.5 font-semibold text-white/85">
            <Globe2 className="size-3.5" aria-hidden /> Markets
          </span>
          <Link to="/" className="hover:text-white">{DEFAULT_LOCALE.label}</Link>
          {MARKET_LOCALES.map((l) => (
            <Link key={l.code} to="/$locale" params={{ locale: l.code }} className="hover:text-white">
              {l.label}
            </Link>
          ))}
        </nav>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto max-w-7xl px-4 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-white/70">
          <p>© {new Date().getFullYear()} Utopia.Broker. All rights reserved.</p>
          <p>The smarter way to buy and sell a business — wherever you are.</p>
        </div>
      </div>
    </footer>
  );
}
