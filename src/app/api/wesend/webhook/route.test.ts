import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "crypto";

const notifyAdmin = vi.fn(async () => {});
const inserted: unknown[] = [];
const afterTasks: (() => Promise<void>)[] = [];

vi.mock("next/server", async (orig) => ({
  ...(await orig<typeof import("next/server")>()),
  after: (fn: () => Promise<void>) => afterTasks.push(fn),
}));
vi.mock("@/lib/notify/telegram", () => ({ notifyAdmin }));
vi.mock("@/lib/rate-limit", () => ({ enforceRateLimit: async () => null }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({ insert: async (r: unknown) => (inserted.push(r), {}) }),
  }),
}));

const { POST } = await import("./route");

const SECRET = "whsec_x";
function signed(body: string, secret = SECRET) {
  const t = Math.floor(Date.now() / 1000);
  const v1 = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  return new Request("http://x", {
    method: "POST",
    body,
    headers: { "WeSend-Signature": `t=${t},v1=${v1}` },
  });
}

beforeEach(() => {
  vi.stubEnv("WESEND_WEBHOOK_SECRET", SECRET);
  notifyAdmin.mockClear();
  inserted.length = 0;
  afterTasks.length = 0;
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/wesend/webhook", () => {
  it("is closed without a secret", async () => {
    vi.stubEnv("WESEND_WEBHOOK_SECRET", "");
    expect((await POST(signed("{}"))).status).toBe(503);
  });

  it("rejects a bad signature before parsing", async () => {
    const res = await POST(signed('{"type":"balance.low"}', "whsec_wrong"));
    expect(res.status).toBe(400);
    expect(afterTasks).toHaveLength(0);
  });

  it("notifies admins on balance.low (after the 200)", async () => {
    const body = JSON.stringify({
      id: "evt_1",
      type: "balance.low",
      createdAt: "",
      projectId: "p",
      data: { balance: 1200 },
    });
    const res = await POST(signed(body));
    expect(res.status).toBe(200);
    await Promise.all(afterTasks.map((t) => t()));
    expect(inserted[0]).toMatchObject({ kind: "wesend_balance_low" });
    expect(notifyAdmin).toHaveBeenCalledWith(expect.stringContaining("1,200"));
  });

  it("ignores unrelated events", async () => {
    const res = await POST(
      signed(JSON.stringify({ id: "e", type: "webhook.test", data: {} })),
    );
    expect(res.status).toBe(200);
    await Promise.all(afterTasks.map((t) => t()));
    expect(notifyAdmin).not.toHaveBeenCalled();
  });
});
