import { describe, expect, test } from "bun:test";
import {
  sendTransactionalEmail,
  transactionalEmailConfigured,
  type TransactionalEmailEnv,
} from "../src/lib/transactional-email.server";

const message = {
  to: "buyer@example.com",
  subject: "Enquiry received",
  text: "A buyer asked about the listing.",
};

function silence(run: () => Promise<void>) {
  const original = console.error;
  const errors: unknown[][] = [];
  console.error = (...args: unknown[]) => {
    errors.push(args);
  };
  return run()
    .then(() => errors)
    .finally(() => {
      console.error = original;
    });
}

describe("transactional email", () => {
  test("is not configured when either value is missing", () => {
    const missing: TransactionalEmailEnv = { apiKey: undefined, from: undefined };
    const partial: TransactionalEmailEnv = { apiKey: "re_test_only", from: undefined };
    expect(transactionalEmailConfigured(missing)).toBe(false);
    expect(transactionalEmailConfigured(partial)).toBe(false);
    expect(
      transactionalEmailConfigured({
        apiKey: "re_test_only",
        from: "Utopia.Broker <notifications@utopiacapfin.com>",
      }),
    ).toBe(true);
  });

  test("fails closed without calling the provider when it is not configured", async () => {
    let called = false;
    const fetchImpl: typeof fetch = async () => {
      called = true;
      return new Response("should not be called", { status: 500 });
    };
    const errors = await silence(async () => {
      const result = await sendTransactionalEmail(
        message,
        { apiKey: undefined, from: undefined },
        fetchImpl,
      );
      expect(result).toEqual({ delivered: false, reason: "not_configured" });
    });
    expect(called).toBe(false);
    expect(errors.some((line) => String(line[0]).includes("RESEND_API_KEY"))).toBe(true);
    expect(errors.some((line) => String(line[0]).includes("TRANSACTIONAL_EMAIL_FROM"))).toBe(true);
    expect(JSON.stringify(errors)).not.toContain("re_");
  });

  test("does not report delivery when the provider rejects the message", async () => {
    const fetchImpl: typeof fetch = async (_input, init) => {
      const headers = new Headers(init?.headers);
      expect(headers.get("Authorization")).toBe("Bearer re_test_only");
      return new Response("no", { status: 403 });
    };
    const errors = await silence(async () => {
      const result = await sendTransactionalEmail(
        message,
        { apiKey: "re_test_only", from: "Utopia.Broker <notifications@utopiacapfin.com>" },
        fetchImpl,
      );
      expect(result).toEqual({ delivered: false, reason: "provider_rejected" });
    });
    expect(JSON.stringify(errors)).not.toContain("re_test_only");
  });
});
