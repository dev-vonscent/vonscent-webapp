import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * `consumeVerifiedSession` (0205): нэг удаагийн claim + intent/утасны шүүлтүүр.
 * WeSend-ийн сесс intent-тэй тул өөр урсгалд баталгаажсан сессийг
 * (ж: change_passcode → reset) ашиглуулахгүй; verify.mn-ийн мөр intent=null.
 */

type Filter = [op: string, ...args: unknown[]];
let filters: Filter[] = [];
let result: { phone: string; user_id: string | null } | null = null;

function builder() {
  const b = {
    update: () => b,
    eq: (...a: unknown[]) => (filters.push(["eq", ...a]), b),
    gte: (...a: unknown[]) => (filters.push(["gte", ...a]), b),
    or: (...a: unknown[]) => (filters.push(["or", ...a]), b),
    select: () => b,
    maybeSingle: async () => ({ data: result }),
  };
  return b;
}

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({ from: () => builder() }),
}));

const { consumeVerifiedSession } = await import("./phone");

beforeEach(() => {
  filters = [];
  result = { phone: "99112233", user_id: null };
});

describe("consumeVerifiedSession", () => {
  it("claims an unconsumed VERIFIED session without intent filter by default", async () => {
    expect(await consumeVerifiedSession("s1")).toEqual({
      ok: true,
      phone: "99112233",
      userId: null,
    });
    expect(filters).toContainEqual(["eq", "session_id", "s1"]);
    expect(filters).toContainEqual(["eq", "status", "VERIFIED"]);
    expect(filters).toContainEqual(["eq", "consumed", false]);
    expect(filters.some(([op]) => op === "or")).toBe(false);
  });

  it("restricts to the given intent (verify.mn rows have intent null)", async () => {
    await consumeVerifiedSession("s1", { intent: "reset" });
    expect(filters).toContainEqual(["or", "intent.is.null,intent.eq.reset"]);
  });

  it("restricts to the given phone", async () => {
    await consumeVerifiedSession("s1", {
      intent: "change_passcode",
      phone: "99112233",
    });
    expect(filters).toContainEqual(["eq", "phone", "99112233"]);
  });

  it("reports NOT_VERIFIED when nothing matches", async () => {
    result = null;
    expect(await consumeVerifiedSession("s1", { intent: "register" })).toEqual(
      { ok: false, error: "NOT_VERIFIED" },
    );
  });
});
