/**
 * Transactional email gate.
 *
 * Account confirmation and recovery are not sent here. Supabase Auth sends
 * those. Configure them in the Supabase dashboard (Authentication → Emails,
 * and SMTP settings if the sender must be utopiacapfin.com). SMTP credentials
 * belong in that dashboard, not in this repository.
 *
 * Product email (saved-search alerts, enquiry copies, outreach) has no sender
 * in the app today. In-app notifications still work. Call
 * `sendTransactionalEmail` for any new product email. It does not call the
 * network, throw, or report delivery when Resend is not configured.
 *
 * Server-only. Set these in Lovable Cloud secrets, never as VITE_* variables:
 * - RESEND_API_KEY (secret)
 * - TRANSACTIONAL_EMAIL_FROM (verified utopiacapfin.com sender, for example
 *   Utopia.Broker <notifications@utopiacapfin.com>)
 */

export type TransactionalEmail = {
  to: string;
  subject: string;
  text: string;
  /** Caller-escaped HTML. Omitted when the message is plain text only. */
  html?: string;
};

export type TransactionalEmailOptions = {
  /** Aborts the provider request. Owner alerts set this so a hung send cannot stall the user. */
  timeoutMs?: number;
};

export type TransactionalEmailEnv = {
  apiKey: string | undefined;
  from: string | undefined;
};

export type TransactionalEmailResult =
  | { delivered: true; id: string }
  | { delivered: false; reason: "not_configured" | "provider_rejected" };

export function readTransactionalEmailEnv(
  env: NodeJS.ProcessEnv = process.env,
): TransactionalEmailEnv {
  return {
    apiKey: env["RESEND_API_KEY"]?.trim() || undefined,
    from: env["TRANSACTIONAL_EMAIL_FROM"]?.trim() || undefined,
  };
}

export function transactionalEmailConfigured(
  env: TransactionalEmailEnv = readTransactionalEmailEnv(),
): boolean {
  return Boolean(env.apiKey?.trim() && env.from?.trim());
}

export async function sendTransactionalEmail(
  message: TransactionalEmail,
  env: TransactionalEmailEnv = readTransactionalEmailEnv(),
  fetchImpl: typeof fetch = fetch,
  options?: TransactionalEmailOptions,
): Promise<TransactionalEmailResult> {
  const apiKey = env.apiKey?.trim();
  const from = env.from?.trim();
  if (!apiKey || !from) {
    const missing = [
      apiKey ? null : "RESEND_API_KEY",
      from ? null : "TRANSACTIONAL_EMAIL_FROM",
    ].filter((name): name is string => name !== null);
    console.error(
      `Transactional email is not configured (${missing.join(", ")}). No message was sent.`,
    );
    return { delivered: false, reason: "not_configured" };
  }

  const timeoutMs = options?.timeoutMs;
  const signal =
    typeof timeoutMs === "number" && timeoutMs > 0 ? AbortSignal.timeout(timeoutMs) : undefined;
  let response: Response;
  try {
    response = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      signal,
      body: JSON.stringify({
        from,
        to: [message.to],
        subject: message.subject,
        text: message.text,
        ...(message.html ? { html: message.html } : {}),
      }),
    });
  } catch (error) {
    const name = error instanceof Error ? error.name : "Error";
    const timedOut = name === "TimeoutError" || name === "AbortError";
    console.error(
      timedOut
        ? "Transactional email timed out."
        : "Transactional email could not reach the provider.",
      { name },
    );
    return { delivered: false, reason: "provider_rejected" };
  }

  if (!response.ok) {
    console.error("Transactional email was rejected by the provider.", { status: response.status });
    return { delivered: false, reason: "provider_rejected" };
  }

  let id = "";
  try {
    const body = (await response.json()) as { id?: unknown };
    if (typeof body.id === "string") id = body.id;
  } catch {
    id = "";
  }
  return { delivered: true, id };
}
