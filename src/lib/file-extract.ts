/**
 * Client-side extraction of financial documents into plain text the AI can read.
 * Supports PDF (text layer), Excel (.xlsx/.xls), CSV and plain text.
 * Runs in the browser only — uses dynamic imports and FileReader.
 */

export type ExtractedFile = { name: string; text: string; kind: "pdf" | "sheet" | "text" };

const MAX_CHARS = 12000;

const clip = (s: string) => (s.length > MAX_CHARS ? `${s.slice(0, MAX_CHARS)}\n…[truncated]` : s);

async function extractPdf(file: File): Promise<string> {
  const pdfjs = await import("pdfjs-dist");
  // Vite resolves this to a bundled worker URL.
  const workerUrl = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  (pdfjs as unknown as { GlobalWorkerOptions: { workerSrc: string } }).GlobalWorkerOptions.workerSrc = workerUrl;

  const buf = await file.arrayBuffer();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
  const pages: string[] = [];
  const limit = Math.min(doc.numPages, 30);
  for (let i = 1; i <= limit; i++) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const line = content.items
      .map((it) => (typeof it === "object" && it && "str" in it ? String((it as { str: string }).str) : ""))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    if (line) pages.push(`--- page ${i} ---\n${line}`);
  }
  return pages.join("\n\n");
}

async function extractSheet(file: File): Promise<string> {
  const XLSX = await import("xlsx");
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const out: string[] = [];
  for (const name of wb.SheetNames.slice(0, 8)) {
    const sheet = wb.Sheets[name];
    if (!sheet) continue;
    const csv = XLSX.utils.sheet_to_csv(sheet, { blankrows: false });
    if (csv.trim()) out.push(`--- sheet: ${name} ---\n${csv.trim().split("\n").slice(0, 400).join("\n")}`);
  }
  return out.join("\n\n");
}

export async function extractFinancialFile(file: File): Promise<ExtractedFile> {
  const lower = file.name.toLowerCase();
  if (lower.endsWith(".pdf")) return { name: file.name, text: clip(await extractPdf(file)), kind: "pdf" };
  if (/\.(xlsx|xls|xlsm|csv)$/.test(lower)) return { name: file.name, text: clip(await extractSheet(file)), kind: "sheet" };
  return { name: file.name, text: clip(await file.text()), kind: "text" };
}

/** Parse a buyer list (CSV/XLSX) into rows of loosely-typed columns. */
export async function parseBuyerSheet(file: File): Promise<Record<string, string>[]> {
  const XLSX = await import("xlsx");
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: "array" });
  const first = wb.SheetNames[0];
  if (!first) return [];
  const sheet = wb.Sheets[first];
  if (!sheet) return [];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });
  return rows.slice(0, 500).map((r) => {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(r)) out[String(k).trim().toLowerCase()] = String(v ?? "").trim();
    return out;
  });
}

const pick = (row: Record<string, string>, keys: string[]) => {
  for (const k of keys) {
    const hit = Object.keys(row).find((c) => c === k || c.includes(k));
    if (hit && row[hit]) return row[hit];
  }
  return "";
};

const money = (v: string): number | null => {
  if (!v) return null;
  const mult = /m\b|million/i.test(v) ? 1_000_000 : /k\b/i.test(v) ? 1_000 : 1;
  const n = Number(v.replace(/[^0-9.]/g, ""));
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(n * mult * 100);
};

const list = (v: string) =>
  v
    .split(/[;,|/]/)
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 8);

export type BuyerDraft = {
  label: string;
  buyer_type: string;
  industries: string[];
  countries: string[];
  locations: string[];
  min_price_cents: number | null;
  max_price_cents: number | null;
  min_ebitda_cents: number | null;
  contact_email: string;
  notes: string;
};

/** Map arbitrary spreadsheet columns onto buyer mandates. */
export function rowsToBuyers(rows: Record<string, string>[]): BuyerDraft[] {
  return rows
    .map((r) => {
      const label = pick(r, ["name", "buyer", "company", "client", "label", "contact"]) || "";
      const email = pick(r, ["email", "e-mail", "mail"]);
      if (!label && !email) return null;
      return {
        label: (label || email).slice(0, 120),
        buyer_type: (pick(r, ["type", "buyer type", "category"]) || "individual").slice(0, 40),
        industries: list(pick(r, ["industry", "industries", "sector", "vertical"])),
        countries: list(pick(r, ["country", "countries", "market"])).map((c) => c.slice(0, 40)),
        locations: list(pick(r, ["location", "city", "state", "region"])),
        min_price_cents: money(pick(r, ["min price", "budget min", "price min", "from"])),
        max_price_cents: money(pick(r, ["max price", "budget", "budget max", "price max", "to", "capacity"])),
        min_ebitda_cents: money(pick(r, ["ebitda", "min ebitda", "earnings"])),
        contact_email: email.slice(0, 160),
        notes: pick(r, ["notes", "mandate", "criteria", "comments"]).slice(0, 600),
      } satisfies BuyerDraft;
    })
    .filter((b): b is BuyerDraft => Boolean(b));
}
