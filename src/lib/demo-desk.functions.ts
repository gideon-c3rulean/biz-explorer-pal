import { createServerFn } from "@tanstack/react-start";

/**
 * Public, unauthenticated demo of the deal pipeline: financials in, buyer-ready
 * material and scored buyer mandates out. Kept to a single AI call with hard
 * input caps so it stays cheap and fast for anonymous visitors.
 */
const MODEL = "google/gemini-3.8-flash";

export type DemoInput = {
  name: string;
  industry: string;
  country: string;
  location: string;
  askingPrice: string;
  revenue: string;
  ebitda: string;
  notes: string;
};

export type DemoResult = {
  headline: string;
  summary: string;
  financials: {
    normalised_ebitda: string;
    addbacks: { label: string; amount: string }[];
    metrics: { label: string; value: string }[];
    valuation_low: string;
    valuation_high: string;
    multiple: string;
    commentary: string;
  };
  teaser: string;
  im_sections: { heading: string; body: string }[];
  outreach_email: string;
  buyers: { name: string; type: string; mandate: string; score: number; rationale: string }[];
};

const cap = (v: unknown, n: number) => String(v ?? "").slice(0, n).trim();

export const runDemoDeal = createServerFn({ method: "POST" })
  .inputValidator((input: DemoInput) => {
    if (!input?.industry?.trim()) throw new Error("Choose an industry.");
    return {
      name: cap(input.name, 120) || "Confidential business",
      industry: cap(input.industry, 80),
      country: cap(input.country, 40) || "Australia",
      location: cap(input.location, 80),
      askingPrice: cap(input.askingPrice, 40),
      revenue: cap(input.revenue, 40),
      ebitda: cap(input.ebitda, 40),
      notes: cap(input.notes, 2000),
    };
  })
  .handler(async ({ data }): Promise<DemoResult> => {
    const key = process.env["LOVABLE_API_KEY"];
    if (!key) throw new Error("The demo is temporarily unavailable.");

    const brief = [
      `Business: ${data.name}`,
      `Industry: ${data.industry}`,
      `Location: ${[data.location, data.country].filter(Boolean).join(", ")}`,
      `Asking price: ${data.askingPrice || "not supplied"}`,
      `Annual revenue: ${data.revenue || "not supplied"}`,
      `EBITDA / owner earnings: ${data.ebitda || "not supplied"}`,
      data.notes ? `Broker notes / raw financials:\n${data.notes}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          {
            role: "system",
            content:
              "You are a senior M&A analyst at a business brokerage. You turn raw deal facts into buyer-ready material and realistic buyer mandates. Be concrete and commercial. Where a figure was not supplied, estimate from industry norms and say so in the commentary. Respond with JSON only.",
          },
          {
            role: "user",
            content:
              `Prepare this business for market and identify buyers.\n\n${brief}\n\n` +
              `Return JSON exactly matching this shape (no markdown fences):\n` +
              `{"headline":string,"summary":string (40 words),` +
              `"financials":{"normalised_ebitda":string,"addbacks":[{"label":string,"amount":string}] (2-4),` +
              `"metrics":[{"label":string,"value":string}] (4, e.g. gross margin, EBITDA margin, revenue per employee, implied multiple),` +
              `"valuation_low":string,"valuation_high":string,"multiple":string,"commentary":string (2 sentences)},` +
              `"teaser":string (anonymous 120-word teaser, no business name),` +
              `"im_sections":[{"heading":string,"body":string (60-90 words)}] (5 sections of an Information Memorandum),` +
              `"outreach_email":string (short anonymous cold email to an acquirer, 90 words),` +
              `"buyers":[{"name":string (plausible anonymised mandate name e.g. "Family office — roll-up"),` +
              `"type":string,"mandate":string (one line),"score":number 60-97,"rationale":string (one line)}] (4, descending score)}`,
          },
        ],
        response_format: { type: "json_object" },
      }),
    });

    if (res.status === 429) throw new Error("The demo is busy right now — try again in a moment.");
    if (res.status === 402) throw new Error("The demo is temporarily unavailable.");
    if (!res.ok) throw new Error(`The demo could not run (${res.status}).`);

    const json = (await res.json()) as { choices?: { message?: { content?: string } }[] };
    const raw = json.choices?.[0]?.message?.content?.trim() ?? "";
    const cleaned = raw.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
    let parsed: DemoResult;
    try {
      parsed = JSON.parse(cleaned) as DemoResult;
    } catch {
      throw new Error("The demo returned an unexpected response — please try again.");
    }
    if (!parsed?.financials || !Array.isArray(parsed.buyers)) {
      throw new Error("The demo returned an incomplete response — please try again.");
    }
    return parsed;
  });
