/**
 * Renders a JSON-LD structured-data <script> that is server-rendered into the
 * document, so search crawlers pick it up without executing JS.
 */
export function JsonLd({ data }: { data: Record<string, unknown> | Record<string, unknown>[] }) {
  return (
    <script
      type="application/ld+json"
      // eslint-disable-next-line react/no-danger
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}

/** Origin that is safe during SSR (empty string) and correct on the client. */
export function siteOrigin() {
  return typeof window !== "undefined" ? window.location.origin : "";
}
