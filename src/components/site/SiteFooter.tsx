import { Link } from "@tanstack/react-router";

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
      <div className="border-t border-white/10">
        <div className="mx-auto max-w-7xl px-4 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-white/70">
          <p>© {new Date().getFullYear()} Utopia.Broker. All rights reserved.</p>
          <p>The smarter way to buy and sell a business in Australia.</p>
        </div>
      </div>
    </footer>
  );
}
