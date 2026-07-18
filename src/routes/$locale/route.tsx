import { createFileRoute, notFound } from "@tanstack/react-router";
import { marketLocale } from "@/lib/i18n";

// Layout guard for the market surface (/nz, /id, /uk/listings, …).
// Static routes (/about, /pricing, …) outrank this param route, so it only
// sees genuinely unmatched top-level segments — anything that isn't a live
// market code is a 404. The default market (AU) lives at the root and never
// renders here.
export const Route = createFileRoute("/$locale")({
  beforeLoad: ({ params }) => {
    if (!marketLocale(params.locale)) throw notFound();
  },
});
