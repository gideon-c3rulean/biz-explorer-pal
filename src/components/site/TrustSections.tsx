import { visibleLogos, visibleTestimonials } from "@/lib/trust-content";

/** Renders nothing until the owner supplies at least three approved, consented quotes. */
export function ApprovedTestimonials() {
  const items = visibleTestimonials();
  if (items.length < 3) return null;
  return (
    <section className="max-w-6xl mx-auto px-5 py-16">
      <h2 className="text-3xl font-medium">What brokers say</h2>
      <div className="mt-8 grid gap-5 md:grid-cols-3">
        {items.map((item) => (
          <figure key={item.name} className="border border-border p-5">
            <blockquote className="text-sm leading-7">{item.quote}</blockquote>
            <figcaption className="mt-4 text-sm font-medium">{item.name}</figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

/** Renders nothing until the owner supplies at least five logos with written permission. */
export function ApprovedLogos() {
  const logos = visibleLogos();
  if (logos.length < 5) return null;
  return (
    <section className="max-w-6xl mx-auto px-5 py-10">
      <h2 className="text-sm text-muted-foreground">Brokers using Utopia.Broker</h2>
      <ul className="mt-4 flex flex-wrap items-center gap-6">
        {logos.map((logo) => (
          <li key={logo.name}>
            <img src={logo.imageUrl} alt={logo.name} className="h-8 w-auto" />
          </li>
        ))}
      </ul>
    </section>
  );
}
