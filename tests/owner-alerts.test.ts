import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_OWNER_ALERT_EMAIL,
  OWNER_ALERT_HOURLY_CAP,
  accountTypeLabel,
  buildOwnerAlert,
  countryCodeLabel,
  deliverOwnerAlert,
  escapeHtml,
  runOwnerAlert,
  formatAlertAmount,
  isFirstListingBatch,
  isRecentTimestamp,
  maskEmail,
  ownerAlertRecipient,
  type OwnerAlertInput,
  type OwnerAlertMessage,
  type OwnerAlertStore,
} from "../src/lib/owner-alerts";
import {
  sendTransactionalEmail,
  type TransactionalEmailEnv,
} from "../src/lib/transactional-email.server";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const USERS = [
  "11111111-1111-4111-8111-111111111111",
  "22222222-2222-4222-8222-222222222222",
  "33333333-3333-4333-8333-333333333333",
  "44444444-4444-4444-8444-444444444444",
] as const;
const LISTING = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const SESSION = "cs_test_a1b2c3d4e5";
const RAW_EMAIL = "jane.doe@secret.example";
const PASSWORD = "hunter2-plaintext";
const TOKEN = "re_live_secret";

function memoryStore(): OwnerAlertStore & { rows: { event: string; entity: string }[] } {
  const rows: { event: string; entity: string; at: number }[] = [];
  return {
    rows,
    async claim(event, entity) {
      if (rows.some((row) => row.event === event && row.entity === entity)) return "duplicate";
      rows.push({ event, entity, at: Date.now() });
      return "claimed";
    },
    async countSince(event, sinceIso) {
      const since = Date.parse(sinceIso);
      return rows.filter((row) => row.event === event && row.at >= since).length;
    },
  };
}

function recorder() {
  const messages: OwnerAlertMessage[] = [];
  return {
    messages,
    async send(message: OwnerAlertMessage) {
      messages.push(message);
      return { delivered: true as const, id: "email_test" };
    },
  };
}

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

function signup(userId: string, accountType = "broker", country: string | null = "AU"): OwnerAlertInput {
  return { event: "signup", userId, accountType, country, email: RAW_EMAIL };
}

describe("owner alert payloads", () => {
  test("signup includes the account type, country, masked email and user id", () => {
    const built = buildOwnerAlert(signup(USERS[0], "broker", "AU"));
    expect(built?.subject).toBe("New signup (broker, AU)");
    const blob = `${built?.text}\n${built?.html}`;
    expect(blob).toContain("Account type: broker");
    expect(blob).toContain("Country: AU");
    expect(blob).toContain("j***@secret.example");
    expect(blob).toContain(USERS[0]);
    expect(blob).not.toContain("jane.doe");
    expect(blob).not.toContain(RAW_EMAIL);
    expect(blob).not.toContain(PASSWORD);
    expect(blob).not.toContain(TOKEN);
  });

  test("private seller is reported as owner and a buyer stays a buyer", () => {
    expect(accountTypeLabel("private_seller")).toBe("owner");
    expect(accountTypeLabel("buyer")).toBe("buyer");
    const owner = buildOwnerAlert(signup(USERS[0], "private_seller", "NZ"));
    const buyer = buildOwnerAlert(signup(USERS[1], "buyer", "GB"));
    expect(owner?.text).toContain("Account type: owner");
    expect(owner?.text).toContain("Country: NZ");
    expect(buyer?.text).toContain("Account type: buyer");
    expect(buyer?.text).toContain("Country: GB");
    expect(owner?.text).not.toContain("private_seller");
  });

  test("a signup drops passwords, tokens and a full address even when they are offered as the account type", () => {
    const built = buildOwnerAlert({
      event: "signup",
      userId: USERS[0],
      accountType: `broker ${PASSWORD} token=${TOKEN}`,
      country: "AU<script>",
      email: `Jane Doe <${RAW_EMAIL}>`,
    });
    const blob = JSON.stringify(built);
    expect(blob).toContain("unknown");
    expect(blob).toContain("not available");
    expect(blob).not.toContain(PASSWORD);
    expect(blob).not.toContain(TOKEN);
    expect(blob).not.toContain("jane.doe");
    expect(blob).not.toContain("<script");
    expect(countryCodeLabel("AU<script>")).toBe("unknown");
  });

  test("the first listing includes the title and listing id", () => {
    const built = buildOwnerAlert({
      event: "first_listing",
      listingId: LISTING,
      title: "Corner cafe",
    });
    expect(built?.subject).toBe("First listing created");
    expect(built?.text).toContain("Title: Corner cafe");
    expect(built?.text).toContain(`Listing id: ${LISTING}`);
    expect(built?.eventType).toBe("first_listing");
    expect(built?.entityKey).toBe(LISTING);
  });

  test("a Deal Pack says whether it was a free credit or paid", () => {
    const free = buildOwnerAlert({ event: "deal_pack", listingId: LISTING, billing: "free_credit" });
    const paid = buildOwnerAlert({ event: "deal_pack", listingId: LISTING, billing: "paid" });
    expect(free?.text).toContain(`Listing id: ${LISTING}`);
    expect(free?.text).toContain("Charge: free credit");
    expect(free?.text).not.toContain("Charge: paid");
    expect(paid?.text).toContain("Charge: paid");
    expect(paid?.subject).toBe("Deal Pack generated (paid)");
    expect(free?.entityKey).toBe(LISTING);
  });

  test("checkout includes the product and the amount and currency when they are known", () => {
    const built = buildOwnerAlert({
      event: "checkout_started",
      sessionId: SESSION,
      productCode: "private_listing_180d",
      productName: "Private Business Listing",
      amountMinor: 24900,
      currency: "AUD",
    });
    expect(built?.text).toContain("Product: Private Business Listing");
    expect(built?.text).toContain("Product code: private_listing_180d");
    expect(built?.text).toContain("Amount: AUD 249.00");
    expect(formatAlertAmount(16390, "AUD")).toBe("AUD 163.90");
    const unknown = buildOwnerAlert({
      event: "checkout_started",
      sessionId: SESSION,
      productCode: "deal_pack",
      productName: "Deal Pack",
      amountMinor: null,
      currency: null,
    });
    expect(unknown?.text).toContain("Amount: not known");
    expect(unknown?.html).not.toContain("null");
    expect(unknown?.html).not.toContain("undefined");
  });
});

describe("owner alert escaping", () => {
  test("user-supplied listing text is escaped in the html", () => {
    const title = `Cafe <script>alert("xss")</script> & O'Brien`;
    const built = buildOwnerAlert({ event: "first_listing", listingId: LISTING, title });
    expect(built?.html).toContain("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;");
    expect(built?.html).toContain("&amp;");
    expect(built?.html).toContain("&#39;");
    expect(built?.html).not.toContain("<script");
    expect(built?.html).not.toContain("<img");
    expect(escapeHtml(`<img src=x onerror=alert(1)>`)).toBe("&lt;img src=x onerror=alert(1)&gt;");
  });

  test("a hostile product name is not copied into the checkout html", () => {
    const built = buildOwnerAlert({
      event: "checkout_started",
      sessionId: SESSION,
      productCode: "deal_pack",
      productName: "<script>alert(1)</script>",
      amountMinor: 14900,
      currency: "AUD",
    });
    expect(built?.html).toContain("Unknown product");
    expect(built?.html).not.toContain("<script");
    expect(built?.text).toContain("AUD 149.00");
  });
});

describe("owner alert delivery", () => {
  test("a repeated signup, listing, Deal Pack or checkout is not emailed twice", async () => {
    const store = memoryStore();
    const sent = recorder();
    const deps = { store, send: sent.send, recipient: DEFAULT_OWNER_ALERT_EMAIL, timeoutMs: 1000 };
    const inputs: OwnerAlertInput[] = [
      signup(USERS[0]),
      { event: "first_listing", listingId: LISTING, title: "Corner cafe" },
      { event: "deal_pack", listingId: LISTING, billing: "free_credit" },
      {
        event: "checkout_started",
        sessionId: SESSION,
        productCode: "broker_solo_monthly",
        productName: "Solo",
        amountMinor: 9900,
        currency: "AUD",
      },
    ];
    for (const input of inputs) {
      expect((await deliverOwnerAlert(input, deps)).outcome).toBe("sent");
      expect((await deliverOwnerAlert(input, deps)).outcome).toBe("duplicate");
    }
    expect(sent.messages).toHaveLength(4);
    expect(sent.messages.every((message) => message.to === DEFAULT_OWNER_ALERT_EMAIL)).toBe(true);
  });

  test("the hourly cap sends one summary and then stays quiet", async () => {
    const store = memoryStore();
    const sent = recorder();
    const deps = { store, send: sent.send, cap: 2, timeoutMs: 1000 };
    expect((await deliverOwnerAlert(signup(USERS[0]), deps)).outcome).toBe("sent");
    expect((await deliverOwnerAlert(signup(USERS[1]), deps)).outcome).toBe("sent");
    expect((await deliverOwnerAlert(signup(USERS[2]), deps)).outcome).toBe("capped_summary");
    expect((await deliverOwnerAlert(signup(USERS[3]), deps)).outcome).toBe("capped");
    expect(sent.messages).toHaveLength(3);
    const summary = sent.messages[2];
    expect(summary?.text).toContain("cap of 2");
    expect(summary?.text).toContain("are not emailed individually");
    expect(summary?.html).toContain("are not emailed individually");
    const blob = JSON.stringify(sent.messages);
    expect(blob).not.toContain(USERS[2]);
    expect(blob).not.toContain(USERS[3]);
    expect(blob).toContain(USERS[0]);
  });

  test("a database error, a provider error or a missing email key does not throw", async () => {
    const broken: OwnerAlertStore = {
      async claim() {
        throw new Error(`db down ${TOKEN}`);
      },
      async countSince() {
        return 0;
      },
    };
    const errors = await silence(async () => {
      await expect(
        deliverOwnerAlert(signup(USERS[0]), {
          store: broken,
          send: async () => {
            throw new Error("should not send");
          },
          timeoutMs: 1000,
        }),
      ).resolves.toEqual({ outcome: "failed" });
    });
    expect(JSON.stringify(errors)).not.toContain(TOKEN);
    expect(JSON.stringify(errors)).not.toContain(RAW_EMAIL);

    const sent = recorder();
    sent.send = async () => {
      throw new Error(`${TOKEN} ${RAW_EMAIL}`);
    };
    const thrown = await silence(async () => {
      await expect(
        deliverOwnerAlert(signup(USERS[0]), {
          store: memoryStore(),
          send: sent.send,
          timeoutMs: 1000,
        }),
      ).resolves.toEqual({ outcome: "failed" });
    });
    expect(JSON.stringify(thrown)).not.toContain(TOKEN);
    expect(JSON.stringify(thrown)).not.toContain("jane.doe");

    let called = false;
    const fetchImpl: typeof fetch = async () => {
      called = true;
      return new Response("no", { status: 500 });
    };
    const env: TransactionalEmailEnv = { apiKey: undefined, from: undefined };
    const missing = await silence(async () => {
      await expect(
        deliverOwnerAlert(signup(USERS[0]), {
          store: memoryStore(),
          send: (message) => sendTransactionalEmail(message, env, fetchImpl),
          timeoutMs: 1000,
        }),
      ).resolves.toEqual({ outcome: "not_configured" });
    });
    expect(called).toBe(false);
    expect(JSON.stringify(missing)).not.toContain(RAW_EMAIL);
    expect(JSON.stringify(missing)).not.toContain(PASSWORD);
  });

  test("a hung lookup or a thrown alert does not block or reject", async () => {
    const started = Date.now();
    await expect(runOwnerAlert(() => new Promise(() => {}), 40)).resolves.toBeUndefined();
    expect(Date.now() - started).toBeLessThan(1000);
    const errors = await silence(async () => {
      await expect(
        runOwnerAlert(async () => {
          throw new Error(TOKEN);
        }, 1000),
      ).resolves.toBeUndefined();
    });
    expect(JSON.stringify(errors)).not.toContain(TOKEN);
  });

  test("a hung send returns before the timeout instead of blocking", async () => {
    const started = Date.now();
    const result = await deliverOwnerAlert(signup(USERS[0]), {
      store: memoryStore(),
      send: () => new Promise(() => {}),
      timeoutMs: 40,
    });
    expect(result).toEqual({ outcome: "timed_out" });
    expect(Date.now() - started).toBeLessThan(1000);
  });

  test("the recipient defaults to the owner inbox and rejects a header injection", () => {
    expect(ownerAlertRecipient({} as NodeJS.ProcessEnv)).toBe(DEFAULT_OWNER_ALERT_EMAIL);
    expect(ownerAlertRecipient({ OWNER_ALERT_EMAIL: "  " } as NodeJS.ProcessEnv)).toBe(
      DEFAULT_OWNER_ALERT_EMAIL,
    );
    expect(
      ownerAlertRecipient({
        OWNER_ALERT_EMAIL: "owner@example.com\nBcc: evil@evil.com",
      } as NodeJS.ProcessEnv),
    ).toBe(DEFAULT_OWNER_ALERT_EMAIL);
    expect(ownerAlertRecipient({ OWNER_ALERT_EMAIL: "owner@example.com" } as NodeJS.ProcessEnv)).toBe(
      "owner@example.com",
    );
    expect(OWNER_ALERT_HOURLY_CAP).toBeGreaterThan(0);
    expect(OWNER_ALERT_HOURLY_CAP).toBeLessThanOrEqual(60);
  });

  test("only the first batch of listings is an alert, and only while it is recent", () => {
    expect(isFirstListingBatch(1, 1)).toBe(true);
    expect(isFirstListingBatch(5, 5)).toBe(true);
    expect(isFirstListingBatch(2, 1)).toBe(false);
    expect(isFirstListingBatch(0, 1)).toBe(false);
    const now = Date.parse("2026-12-16T09:10:00.000Z");
    expect(isRecentTimestamp("2026-12-16T09:09:00.000Z", now)).toBe(true);
    expect(isRecentTimestamp("2026-12-16T08:00:00.000Z", now)).toBe(false);
  });

  test("masked email keeps the domain and hides the local part", () => {
    expect(maskEmail(RAW_EMAIL)).toBe("j***@secret.example");
    expect(maskEmail("a@b.co")).toBe("a***@b.co");
    expect(maskEmail("not-an-email")).toBeNull();
    expect(maskEmail("jane.doe@secret.example\nBcc:evil@evil.com")).toBeNull();
  });
});

describe("owner alert wiring", () => {
  test("the migration is idempotent, locked down, and identical in both folders", () => {
    const supabase = readFileSync(
      join(root, "supabase/migrations/20261216091000_owner_alerts.sql"),
      "utf8",
    );
    const drizzle = readFileSync(join(root, "drizzle/migrations/0034_owner_alerts.sql"), "utf8");
    expect(drizzle).toBe(supabase);
    expect(supabase).toContain("ENABLE ROW LEVEL SECURITY");
    expect(supabase).toContain("REVOKE ALL ON TABLE public.owner_alerts_sent FROM PUBLIC, anon, authenticated");
    expect(supabase).toContain("GRANT ALL ON TABLE public.owner_alerts_sent TO service_role");
    expect(supabase).not.toMatch(/CREATE POLICY/i);
    expect(supabase).not.toMatch(/GRANT [^;]+ TO (anon|authenticated|PUBLIC)/i);
    expect(supabase).toContain("owner_alerts_sent_event_entity_idx");
    expect(supabase).not.toContain(RAW_EMAIL);
    expect(supabase).not.toContain("RESEND_API_KEY");
  });

  test("signup, first listing, Deal Pack and checkout alert after the write", () => {
    const auth = readFileSync(join(root, "src/routes/auth.tsx"), "utf8");
    const sell = readFileSync(join(root, "src/routes/sell.tsx"), "utf8");
    const dealDesk = readFileSync(join(root, "src/lib/deal-desk.functions.ts"), "utf8");
    const commerce = readFileSync(join(root, "src/lib/explee-commerce.functions.ts"), "utf8");
    const urlImport = readFileSync(join(root, "src/lib/listing-url.functions.ts"), "utf8");
    const sheet = readFileSync(join(root, "src/lib/imports/listing-sheet.functions.ts"), "utf8");
    const server = readFileSync(join(root, "src/lib/owner-alerts.server.ts"), "utf8");

    expect(auth.indexOf("reportSignup(")).toBeGreaterThan(auth.indexOf("auth.signUp"));
    expect(sell.indexOf("await reportListing()")).toBeGreaterThan(sell.indexOf("create_listing_draft"));
    expect(dealDesk.indexOf("notifyDealPackGenerated")).toBeGreaterThan(dealDesk.indexOf('from("deal_assets")'));
    expect(urlImport.indexOf("notifyFirstListingForUser")).toBeGreaterThan(urlImport.indexOf("create_listing_draft"));
    expect(sheet.indexOf("notifyFirstListingForUser")).toBeGreaterThan(sheet.indexOf("confirm_listing_import"));
    expect(commerce.indexOf("notifyFirstListingForUser")).toBeGreaterThan(
      commerce.indexOf("publish_explee_private_listing"),
    );
    expect(commerce.split("notifyCheckoutStarted").length - 1).toBe(2);
    expect(commerce.indexOf("notifyCheckoutStarted")).toBeGreaterThan(
      commerce.indexOf("checkout.sessions.create"),
    );
    expect(server).toContain("OWNER_ALERT_TIMEOUT_MS");
    expect(server).toContain("sendTransactionalEmail");
    expect(server).not.toContain(PASSWORD);
  });
});
