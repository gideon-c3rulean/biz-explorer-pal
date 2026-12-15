import { GatewayError, streamResponse } from "@lovable.dev/ai-gateway";
import {
  VALUATION_AI_MAX_OUTPUT_TOKENS,
  VALUATION_AI_TIMEOUT_MS,
  VALUATION_REASONING_INSTRUCTIONS,
} from "@/lib/valuation-lead";

/**
 * Rewrites the public explanation. The earnings multiple and value are already
 * fixed; this call is skipped when the gateway key is absent, and it never
 * receives the visitor's email, revenue or exact earnings.
 */
export async function rewriteValuationReasoning(brief: string): Promise<string | null> {
  if (!process.env.LOVABLE_API_KEY) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), VALUATION_AI_TIMEOUT_MS);
  try {
    const stream = await streamResponse(
      {
        model: "openai/gpt-5.4-mini",
        instructions: VALUATION_REASONING_INSTRUCTIONS,
        input: brief,
        max_output_tokens: VALUATION_AI_MAX_OUTPUT_TOKENS,
      },
      { maxRetries: 0, retryWaitBudgetMs: 0, signal: controller.signal },
    );
    let text = "";
    for await (const event of stream) {
      if (event.type === "response.output_text.delta") text += event.delta;
      if (text.length > 600) break;
    }
    return text.trim() ? text : null;
  } catch (error) {
    if (error instanceof GatewayError) {
      console.error("Valuation AI failed", { code: error.code, httpStatus: error.httpStatus });
    } else {
      console.error("Valuation AI failed", error instanceof Error ? error.name : "error");
    }
    return null;
  } finally {
    clearTimeout(timer);
  }
}
