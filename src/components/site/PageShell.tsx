import { SiteHeader } from "@/components/site/SiteHeader";
import { SiteFooter } from "@/components/site/SiteFooter";

export function PageShell({
  title,
  subtitle,
  children,
  wide,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <SiteHeader />
      <section className="bg-navy text-navy-foreground">
        <div className="mx-auto max-w-7xl px-4 py-10">
          <h1 className="text-3xl md:text-4xl font-semibold">{title}</h1>
          {subtitle && <p className="mt-2 text-white/75 max-w-2xl text-[15px]">{subtitle}</p>}
        </div>
      </section>
      <main className={`mx-auto w-full px-4 py-12 flex-1 ${wide ? "max-w-5xl" : "max-w-3xl"}`}>
        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

/** Prose wrapper for legal / editorial copy. */
export function Prose({ children }: { children: React.ReactNode }) {
  return (
    <div className="space-y-4 text-foreground/90 leading-relaxed [&_h2]:text-xl [&_h2]:font-bold [&_h2]:mt-8 [&_h2]:mb-1 [&_h2:first-child]:mt-0">
      {children}
    </div>
  );
}
