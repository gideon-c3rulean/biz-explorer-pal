/**
 * Client-side deliverable exporters.
 * Turns markdown deal assets into finished, sellable documents:
 * PDF (branded), DOCX (editable), XLSX (financial model), MD/TXT (raw).
 */

export type Block =
  | { type: "h1" | "h2" | "h3" | "p"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "table"; head: string[]; rows: string[][] };

const BRAND: [number, number, number] = [72, 187, 237];
const INK: [number, number, number] = [24, 26, 28];
const MUTED: [number, number, number] = [120, 126, 132];

function clean(s: string) {
  return s
    .replace(/\*\*(.+?)\*\*/g, "$1")
    .replace(/\*(.+?)\*/g, "$1")
    .replace(/`(.+?)`/g, "$1")
    .replace(/\[(.+?)\]\((.+?)\)/g, "$1")
    .trim();
}

function tableCells(line: string) {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((c) => clean(c));
}

const isDivider = (line: string) => /^\|?[\s:|-]+\|[\s:|-]*$/.test(line.trim()) && line.includes("-");

/** Parse the subset of markdown the AI produces into structured blocks. */
export function parseMarkdown(md: string): Block[] {
  const lines = md.replace(/\r/g, "").split("\n");
  const blocks: Block[] = [];
  let para: string[] = [];
  let list: string[] = [];

  const flushPara = () => {
    if (para.length) blocks.push({ type: "p", text: clean(para.join(" ")) });
    para = [];
  };
  const flushList = () => {
    if (list.length) blocks.push({ type: "ul", items: list });
    list = [];
  };
  const flush = () => {
    flushPara();
    flushList();
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    const t = line.trim();

    if (!t) {
      flush();
      continue;
    }
    if (/^#{1,6}\s/.test(t)) {
      flush();
      const level = (t.match(/^#+/)?.[0].length ?? 1) as number;
      blocks.push({ type: level === 1 ? "h1" : level === 2 ? "h2" : "h3", text: clean(t.replace(/^#+\s*/, "")) });
      continue;
    }
    if (/^(-{3,}|_{3,}|\*{3,})$/.test(t)) {
      flush();
      continue;
    }
    if (t.startsWith("|") && t.includes("|", 1)) {
      flush();
      const head = tableCells(t);
      let j = i + 1;
      if (lines[j] && isDivider(lines[j] as string)) j++;
      const rows: string[][] = [];
      while (j < lines.length && (lines[j] ?? "").trim().startsWith("|")) {
        const cells = tableCells(lines[j] as string);
        if (!isDivider(lines[j] as string)) rows.push(cells);
        j++;
      }
      blocks.push({ type: "table", head, rows });
      i = j - 1;
      continue;
    }
    if (/^([-*•]|\d+[.)])\s+/.test(t)) {
      flushPara();
      list.push(clean(t.replace(/^([-*•]|\d+[.)])\s+/, "")));
      continue;
    }
    flushList();
    para.push(t);
  }
  flush();
  return blocks;
}

export function slugify(s: string) {
  return (
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "deal"
  );
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** White-label identity applied to every exported document. */
export type DocBrand = {
  name: string;
  /** Hex colour, e.g. #48bbed */
  color?: string | null;
  /** Data URL (png/jpeg) — embedded on the cover */
  logo?: string | null;
  website?: string | null;
  email?: string | null;
  phone?: string | null;
  disclaimer?: string | null;
};

export type DocMeta = {
  /** Document title, e.g. "Information Memorandum" */
  docTitle: string;
  /** Deal name or reference shown on the cover */
  dealName: string;
  /** Small line under the deal name, e.g. "Retail · Sydney, AU" */
  dealMeta?: string;
  /** Preparer / brokerage name */
  preparedBy?: string;
  confidential?: boolean;
  /** Firm branding — when set, no platform marks appear anywhere */
  brand?: DocBrand | null;
};

function rgb(hex: string | null | undefined, fallback: [number, number, number]): [number, number, number] {
  const m = /^#?([0-9a-f]{6}|[0-9a-f]{3})$/i.exec((hex ?? "").trim());
  if (!m || !m[1]) return fallback;
  const h = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}

const hexOf = (c: [number, number, number]) => c.map((n) => n.toString(16).padStart(2, "0")).join("").toUpperCase();

/* ------------------------------- PDF ---------------------------------- */

export async function exportPdf(md: string, meta: DocMeta, filename: string) {
  const { jsPDF } = await import("jspdf");
  const autoTable = (await import("jspdf-autotable")).default;

  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();
  const M = 56;
  const maxW = W - M * 2;
  const ACCENT = rgb(meta.brand?.color, BRAND);
  const wordmark = (meta.brand?.name ?? "UTOPIA.BROKER").toUpperCase();
  const preparer = meta.brand?.name ?? meta.preparedBy;

  // Cover
  doc.setFillColor(...INK);
  doc.rect(0, 0, W, H, "F");
  doc.setFillColor(...ACCENT);
  doc.rect(M, 150, 48, 3, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "normal");

  let logoDrawn = false;
  if (meta.brand?.logo?.startsWith("data:image")) {
    try {
      const fmt = meta.brand.logo.includes("image/png") ? "PNG" : "JPEG";
      const props = doc.getImageProperties(meta.brand.logo);
      const h = Math.min(46, (props.height / props.width) * 150);
      const w = (props.width / props.height) * h;
      doc.addImage(meta.brand.logo, fmt, M, 78, w, h);
      logoDrawn = true;
    } catch {
      logoDrawn = false;
    }
  }
  if (!logoDrawn) {
    doc.setFontSize(10);
    doc.text(wordmark, M, 120, { charSpace: 2 });
  }

  doc.setFontSize(30);
  doc.text(doc.splitTextToSize(meta.docTitle, maxW), M, 210);
  doc.setFontSize(16);
  doc.setTextColor(220, 226, 232);
  doc.text(doc.splitTextToSize(meta.dealName, maxW), M, 268);
  if (meta.dealMeta) {
    doc.setFontSize(11);
    doc.setTextColor(...ACCENT);
    doc.text(meta.dealMeta, M, 300);
  }
  doc.setFontSize(9);
  doc.setTextColor(160, 168, 176);
  doc.text(
    [
      preparer ? `Prepared by ${preparer}` : "",
      [meta.brand?.email, meta.brand?.phone, meta.brand?.website].filter(Boolean).join("  ·  "),
      new Date().toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }),
      meta.confidential === false ? "" : "Strictly private and confidential",
    ]
      .filter(Boolean)
      .join("\n"),
    M,
    H - 124,
  );

  doc.addPage();
  let y = M + 10;

  const ensure = (need: number) => {
    if (y + need > H - 70) {
      doc.addPage();
      y = M + 10;
    }
  };

  for (const b of parseMarkdown(md)) {
    if (b.type === "table") {
      ensure(90);
      autoTable(doc, {
        startY: y,
        head: [b.head],
        body: b.rows,
        margin: { left: M, right: M },
        styles: { font: "helvetica", fontSize: 9, cellPadding: 6, textColor: INK, lineColor: [226, 230, 234], lineWidth: 0.5 },
        headStyles: { fillColor: INK, textColor: [255, 255, 255], fontStyle: "normal" },
        alternateRowStyles: { fillColor: [248, 250, 251] },
        theme: "grid",
      });
      y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 22;
      continue;
    }
    if (b.type === "ul") {
      for (const item of b.items) {
        const lines = doc.splitTextToSize(item, maxW - 16) as string[];
        ensure(lines.length * 14 + 6);
        doc.setFillColor(...ACCENT);
        doc.circle(M + 3, y - 3.5, 2, "F");
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10.5);
        doc.setTextColor(...INK);
        doc.text(lines, M + 16, y);
        y += lines.length * 14 + 4;
      }
      y += 8;
      continue;
    }
    if (b.type === "h1" || b.type === "h2") {
      ensure(58);
      y += 8;
      doc.setFillColor(...ACCENT);
      doc.rect(M, y - 12, 26, 2, "F");
      y += 12;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(b.type === "h1" ? 17 : 14);
      doc.setTextColor(...INK);
      const lines = doc.splitTextToSize(b.text, maxW) as string[];
      doc.text(lines, M, y);
      y += lines.length * 20 + 8;
      continue;
    }
    if (b.type === "h3") {
      ensure(34);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(11.5);
      doc.setTextColor(...INK);
      doc.text(b.text, M, y);
      y += 20;
      continue;
    }
    const lines = doc.splitTextToSize(b.text, maxW) as string[];
    ensure(lines.length * 14 + 10);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(10.5);
    doc.setTextColor(...INK);
    doc.text(lines, M, y);
    y += lines.length * 14 + 12;
  }

  const pages = doc.getNumberOfPages();
  for (let p = 2; p <= pages; p++) {
    doc.setPage(p);
    doc.setDrawColor(232, 236, 240);
    doc.line(M, H - 52, W - M, H - 52);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text(`${meta.dealName} — ${meta.docTitle}`, M, H - 36);
    doc.text(`${p - 1} / ${pages - 1}`, W - M, H - 36, { align: "right" });
  }

  saveBlob(doc.output("blob"), filename);
}

/* ------------------------------- DOCX --------------------------------- */

export async function exportDocx(md: string, meta: DocMeta, filename: string) {
  const d = await import("docx");
  const { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, AlignmentType, BorderStyle } = d;

  const children: unknown[] = [];
  const accentHex = hexOf(rgb(meta.brand?.color, BRAND));
  const preparer = meta.brand?.name ?? meta.preparedBy;
  const contact = [meta.brand?.email, meta.brand?.phone, meta.brand?.website].filter(Boolean).join("  ·  ");

  children.push(
    new Paragraph({
      children: [
        new TextRun({ text: (meta.brand?.name ?? "UTOPIA.BROKER").toUpperCase(), size: 18, characterSpacing: 40, color: "787E84" }),
      ],
    }),
    new Paragraph({ text: meta.docTitle, heading: HeadingLevel.TITLE, spacing: { before: 300, after: 80 } }),
    new Paragraph({ children: [new TextRun({ text: meta.dealName, size: 28 })] }),
    new Paragraph({
      children: [new TextRun({ text: [meta.dealMeta, preparer ? `Prepared by ${preparer}` : ""].filter(Boolean).join("  ·  "), size: 20, color: accentHex })],
      spacing: { after: contact ? 80 : 400 },
      ...(contact ? {} : { border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "E2E6EA", space: 8 } } }),
    }),
  );
  if (contact) {
    children.push(
      new Paragraph({
        children: [new TextRun({ text: contact, size: 18, color: "787E84" })],
        spacing: { after: 400 },
        border: { bottom: { style: BorderStyle.SINGLE, size: 6, color: "E2E6EA", space: 8 } },
      }),
    );
  }

  for (const b of parseMarkdown(md)) {
    if (b.type === "table") {
      children.push(
        new Table({
          width: { size: 100, type: WidthType.PERCENTAGE },
          rows: [
            new TableRow({
              tableHeader: true,
              children: b.head.map(
                (h) =>
                  new TableCell({
                    shading: { fill: "181A1C" },
                    children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, color: "FFFFFF", size: 18 })] })],
                  }),
              ),
            }),
            ...b.rows.map(
              (r) =>
                new TableRow({
                  children: b.head.map(
                    (_, i) => new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: r[i] ?? "", size: 18 })] })] }),
                  ),
                }),
            ),
          ],
        }),
        new Paragraph({ text: "", spacing: { after: 200 } }),
      );
      continue;
    }
    if (b.type === "ul") {
      for (const item of b.items) children.push(new Paragraph({ text: item, bullet: { level: 0 }, spacing: { after: 60 } }));
      continue;
    }
    if (b.type === "p") {
      children.push(new Paragraph({ children: [new TextRun({ text: b.text, size: 22 })], spacing: { after: 160 } }));
      continue;
    }
    children.push(
      new Paragraph({
        text: b.text,
        heading: b.type === "h1" ? HeadingLevel.HEADING_1 : b.type === "h2" ? HeadingLevel.HEADING_2 : HeadingLevel.HEADING_3,
        spacing: { before: 280, after: 120 },
      }),
    );
  }

  if (meta.brand?.disclaimer) {
    children.push(
      new Paragraph({
        spacing: { before: 500 },
        children: [new TextRun({ text: meta.brand.disclaimer, size: 15, color: "787E84" })],
      }),
    );
  }

  if (meta.confidential !== false) {
    children.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 300 },
        children: [new TextRun({ text: "Strictly private and confidential", size: 16, color: "787E84" })],
      }),
    );
  }

  const doc = new Document({ sections: [{ children: children as never[] }] });
  saveBlob(await Packer.toBlob(doc), filename);
}

/* ------------------------------- XLSX --------------------------------- */

const NUM = /^-?[$€£¥]?\s?-?[\d,]+(\.\d+)?%?$/;
function coerce(v: string): string | number {
  const t = v.trim();
  if (!t || !NUM.test(t) || t === "-") return v;
  const n = Number(t.replace(/[^0-9.-]/g, ""));
  return Number.isFinite(n) && !t.endsWith("%") ? n : v;
}

/** Financial model workbook: one sheet per markdown table + a notes sheet. */
export async function exportXlsx(md: string, meta: DocMeta, filename: string) {
  const XLSX = await import("xlsx");
  const blocks = parseMarkdown(md);
  const wb = XLSX.utils.book_new();

  let heading = meta.docTitle;
  const used = new Set<string>();
  let n = 0;
  for (const b of blocks) {
    if (b.type === "h1" || b.type === "h2" || b.type === "h3") heading = b.text;
    if (b.type !== "table") continue;
    n++;
    const aoa = [b.head, ...b.rows.map((r) => b.head.map((_, i) => coerce(r[i] ?? "")))];
    const ws = XLSX.utils.aoa_to_sheet(aoa);
    ws["!cols"] = b.head.map((h, i) => ({
      wch: Math.min(48, Math.max(12, h.length + 2, ...b.rows.map((r) => (r[i] ?? "").length + 2))),
    }));
    let name = (heading || `Table ${n}`).replace(/[\\/?*[\]:]/g, "").slice(0, 28) || `Table ${n}`;
    while (used.has(name)) name = `${name.slice(0, 26)} ${n}`;
    used.add(name);
    XLSX.utils.book_append_sheet(wb, ws, name);
  }

  const notes: string[][] = [
    [meta.docTitle],
    [meta.dealName],
    [meta.dealMeta ?? ""],
    [[`Generated ${new Date().toLocaleString()}`, meta.brand?.name ?? meta.preparedBy].filter(Boolean).join(" · ")],
    [""],
  ];
  for (const b of blocks) {
    if (b.type === "table") continue;
    if (b.type === "ul") notes.push(...b.items.map((i) => [`• ${i}`]));
    else notes.push([b.text]);
  }
  const notesWs = XLSX.utils.aoa_to_sheet(notes);
  notesWs["!cols"] = [{ wch: 110 }];
  XLSX.utils.book_append_sheet(wb, notesWs, "Notes");

  const out = XLSX.write(wb, { bookType: "xlsx", type: "array" }) as ArrayBuffer;
  saveBlob(new Blob([out], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), filename);
}

/* ------------------------------ Text ---------------------------------- */

export function exportText(md: string, filename: string, mime = "text/markdown") {
  saveBlob(new Blob([md], { type: `${mime};charset=utf-8` }), filename);
}

/** Outreach as a ready-to-send .eml draft that opens in any mail client. */
export function exportEml(subject: string, body: string, filename: string) {
  const eml = [
    "MIME-Version: 1.0",
    `Subject: ${subject}`,
    "X-Unsent: 1",
    'Content-Type: text/plain; charset="utf-8"',
    "",
    body,
  ].join("\r\n");
  saveBlob(new Blob([eml], { type: "message/rfc822" }), filename);
}
