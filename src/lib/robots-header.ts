/** Reads a robots meta tag from rendered HTML so the document response can repeat it as X-Robots-Tag. */
export function robotsHeaderFromHtml(html: string) {
  const metas = html.slice(0, 100_000).match(/<meta\b[^>]*>/gi) ?? [];
  for (const meta of metas) {
    const name = meta.match(/\bname=["']([^"']+)["']/i)?.[1];
    if (name?.toLowerCase() !== "robots") continue;
    return meta.match(/\bcontent=["']([^"']+)["']/i)?.[1] ?? null;
  }
  return null;
}
