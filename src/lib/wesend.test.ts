import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "crypto";
import {
  WeSendError,
  attemptsRemaining,
  bulkUpsertContacts,
  checkVerify,
  createVerify,
  isWeSendConfigured,
  maskPhone,
  sendSms,
  upsertContact,
  verifyWebhookSignature,
} from "./wesend";

const fetchMock = vi.fn();

function reply(
  status: number,
  body: unknown,
  headers: Record<string, string> = {},
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

const PARAMS = {
  to: "99112233",
  brand: "Vonscent",
  code_length: 6,
  ttl: 300,
  locale: "mn" as const,
};

describe("wesend client", () => {
  beforeEach(() => {
    vi.stubEnv("WESEND_API_KEY", "ws_test_key");
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("POSTs /v1/verify with Bearer auth and the params", async () => {
    fetchMock.mockResolvedValue(
      reply(200, {
        id: "ver_1",
        status: "pending",
        channel: "sms",
        to: "99112233",
        sandbox: true,
        expires_at: "2026-12-01T00:05:00Z",
        credits: 80,
        balance: 1000,
      }),
    );
    const v = await createVerify(PARAMS);
    expect(v.id).toBe("ver_1");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.wesend.mn/v1/verify");
    expect(init.method).toBe("POST");
    expect(init.headers.Authorization).toBe("Bearer ws_test_key");
    expect(JSON.parse(init.body)).toEqual(PARAMS);
  });

  it("maps the error body, request id and Retry-After", async () => {
    fetchMock.mockResolvedValue(
      reply(
        422,
        {
          error: {
            code: "invalid_code",
            message: "Wrong code",
            request_id: "req_9",
            attempts_remaining: 3,
          },
        },
        { "retry-after": "12" },
      ),
    );
    const err = (await checkVerify("ver_1", "111111").catch(
      (e: unknown) => e,
    )) as WeSendError;
    expect(err).toBeInstanceOf(WeSendError);
    expect(err.status).toBe(422);
    expect(err.code).toBe("invalid_code");
    expect(err.requestId).toBe("req_9");
    expect(err.retryAfter).toBe(12);
    expect(attemptsRemaining(err)).toBe(3);
  });

  it("never retries — a second create would cancel the first code", async () => {
    fetchMock.mockRejectedValue(new TypeError("fetch failed"));
    const err = (await createVerify(PARAMS).catch(
      (e: unknown) => e,
    )) as WeSendError;
    expect(err.code).toBe("network_error");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("treats a sandbox key in production as not configured", () => {
    expect(isWeSendConfigured()).toBe(true);
    vi.stubEnv("VERCEL_ENV", "production");
    expect(isWeSendConfigured()).toBe(false);
    vi.stubEnv("WESEND_API_KEY", "ws_live_key");
    expect(isWeSendConfigured()).toBe(true);
    vi.stubEnv("WESEND_API_KEY", "");
    expect(isWeSendConfigured()).toBe(false);
  });

  it("masks phones for logs", () => {
    expect(maskPhone("99112233")).toBe("9911••33");
  });
});

describe("verifyWebhookSignature", () => {
  const secret = "whsec_test";
  const body = '{"id":"evt_1","type":"balance.low"}';
  const now = 1_800_000_000;
  const sign = (t: number, b = body) =>
    `t=${t},v1=${createHmac("sha256", secret).update(`${t}.${b}`).digest("hex")}`;

  it("accepts a fresh, correct signature", () => {
    expect(verifyWebhookSignature(body, sign(now), secret, now)).toBe(true);
  });
  it("rejects a tampered body", () => {
    expect(
      verifyWebhookSignature(body + " ", sign(now), secret, now),
    ).toBe(false);
  });
  it("rejects a stale timestamp (replay)", () => {
    expect(verifyWebhookSignature(body, sign(now - 301), secret, now)).toBe(
      false,
    );
  });
  it("rejects missing header / secret", () => {
    expect(verifyWebhookSignature(body, null, secret, now)).toBe(false);
    expect(verifyWebhookSignature(body, sign(now), "", now)).toBe(false);
    expect(verifyWebhookSignature(body, "t=abc,v1=", secret, now)).toBe(false);
  });
});

describe("wesend contacts", () => {
  beforeEach(() => {
    vi.stubEnv("WESEND_API_KEY", "ws_test_key");
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("POSTs /v1/contacts with the contact as the body", async () => {
    fetchMock.mockResolvedValue(
      reply(201, {
        id: "c1",
        external_id: "u1",
        phone: "99112233",
        marketing: { sms: "unsubscribed", email: "unknown" },
        sandbox: true,
        created: true,
      }),
    );
    const c = await upsertContact({
      external_id: "u1",
      phone: "99112233",
      marketing: { sms: false },
    });
    expect(c.created).toBe(true);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.wesend.mn/v1/contacts");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({
      external_id: "u1",
      phone: "99112233",
      marketing: { sms: false },
    });
  });

  it("POSTs /v1/sms with the Idempotency-Key header", async () => {
    fetchMock.mockResolvedValue(
      reply(200, { id: "m1", status: "sent", to: "99112233", parts: 1 }),
    );
    await sendSms({ to: "99112233", text: "Vonscent: hi" }, "k-1");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.wesend.mn/v1/sms");
    expect(init.headers["Idempotency-Key"]).toBe("k-1");
    expect(JSON.parse(init.body)).toEqual({ to: "99112233", text: "Vonscent: hi" });
  });

  it("wraps bulk contacts and refuses more than 1000", async () => {
    fetchMock.mockResolvedValue(reply(200, { created: 1, updated: 0, results: [] }));
    await bulkUpsertContacts([{ external_id: "u1", phone: "99112233" }]);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("https://api.wesend.mn/v1/contacts/bulk");
    expect(JSON.parse(init.body)).toEqual({
      contacts: [{ external_id: "u1", phone: "99112233" }],
    });

    const many = Array.from({ length: 1001 }, (_, i) => ({
      external_id: `u${i}`,
      phone: "99112233",
    }));
    expect(() => bulkUpsertContacts(many)).toThrow(RangeError);
  });
});
