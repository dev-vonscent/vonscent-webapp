import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * `/api/account/sms-marketing` (0214, туг `sms_marketing`):
 * - туг хаалттай бол 404, санд юу ч бичихгүй, WeSend дуудахгүй;
 * - зочинд 401;
 * - PATCH: эхлээд санд (opt_out_at), дараа нь WeSend синк.
 */

let flagOn = true;
let user: { id: string } | null = null;
let profileRow: Record<string, unknown> | null = null;
const updates: { row: Record<string, unknown>; id: unknown }[] = [];
const sync = vi.fn(async () => true);

vi.mock("server-only", () => ({}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/env", () => ({ isSupabaseConfigured: true }));
vi.mock("@/lib/feature-flags", () => ({
  isFeatureEnabled: async () => flagOn,
}));
vi.mock("@/lib/rate-limit", () => ({ enforceRateLimit: async () => null }));
vi.mock("@/lib/wesend-contacts", () => ({
  syncWeSendContact: (...args: unknown[]) => sync(...(args as [])),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user } }) },
  }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => {
      const chain: Record<string, unknown> = {};
      let pending: Record<string, unknown> | undefined;
      chain.select = () => chain;
      chain.update = (row: Record<string, unknown>) => {
        pending = row;
        return chain;
      };
      chain.eq = (_c: string, v: unknown) => {
        if (pending) {
          updates.push({ row: pending, id: v });
          return Promise.resolve({ error: null });
        }
        return chain;
      };
      chain.maybeSingle = async () => ({ data: profileRow, error: null });
      return chain;
    },
  }),
}));

const route = await import("./route");

async function get() {
  const res = await route.GET();
  if (!res) throw new Error("no response");
  return res;
}

async function patch(body: unknown) {
  const res = await route.PATCH(
    new Request("http://x/api/account/sms-marketing", {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  );
  if (!res) throw new Error("no response");
  return res;
}

function firstUpdate() {
  const u = updates[0];
  if (!u) throw new Error("no update");
  return u;
}

describe("/api/account/sms-marketing", () => {
  beforeEach(() => {
    flagOn = true;
    user = { id: "me" };
    profileRow = { sms_marketing_opt_out_at: null };
    updates.length = 0;
    sync.mockClear();
  });

  it("404s with the flag off and touches nothing", async () => {
    flagOn = false;
    expect((await get()).status).toBe(404);
    expect((await patch({ enabled: false })).status).toBe(404);
    expect(updates).toHaveLength(0);
    expect(sync).not.toHaveBeenCalled();
  });

  it("401s for guests", async () => {
    user = null;
    expect((await patch({ enabled: false })).status).toBe(401);
  });

  it("GET reports enabled unless the user opted out", async () => {
    expect(await (await get()).json()).toEqual({ enabled: true });
    profileRow = { sms_marketing_opt_out_at: "2026-12-11T00:00:00Z" };
    expect(await (await get()).json()).toEqual({ enabled: false });
  });

  it("opting out stamps the time on the own row, then syncs sms=false", async () => {
    const res = await patch({ enabled: false });
    expect(res.status).toBe(200);
    expect(updates).toHaveLength(1);
    expect(firstUpdate().id).toBe("me");
    expect(typeof firstUpdate().row.sms_marketing_opt_out_at).toBe("string");
    expect(sync).toHaveBeenCalledWith(expect.anything(), "me", {
      marketingOptIn: false,
    });
  });

  it("opting back in clears the stamp and syncs an explicit opt-in", async () => {
    await patch({ enabled: true });
    expect(firstUpdate().row).toEqual({ sms_marketing_opt_out_at: null });
    expect(sync).toHaveBeenCalledWith(expect.anything(), "me", {
      marketingOptIn: true,
    });
  });

  it("rejects a malformed body", async () => {
    expect((await patch({ enabled: "no" })).status).toBe(400);
    expect((await patch({ enabled: true, extra: 1 })).status).toBe(400);
    expect(updates).toHaveLength(0);
  });
});
