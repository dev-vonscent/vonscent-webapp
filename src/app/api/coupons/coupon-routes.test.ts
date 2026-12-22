import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * Купоны хоёр нийтийн route-ийн хаалга (0104):
 * - зочин купон шалгаж, санал авч чадахгүй;
 * - санал болгох жагсаалтад ЗӨВХӨН тухайн хэрэглэгчийн хувийн купон орно —
 *   нийтийн купон (`user_id` null) кодоор л ажиллана.
 */

let user: { id: string } | null = null;
const callRpc = vi.fn();
/** Every filter the available route put on its coupons query. */
const calls: [string, unknown[]][] = [];
let rows: unknown[] = [];

vi.mock("@/lib/env", () => ({ isSupabaseConfigured: true }));
// 0238: туг ба серверийн үнийн тооцоо (`/api/orders`-ийнх).
let sealedFlag = false;
vi.mock("@/lib/feature-flags", () => ({
  isFeatureEnabled: async (key: string) =>
    key === "coupon_sealed_exclusion" && sealedFlag,
}));
const priceLines = vi.fn();
const priceCollectionLines = vi.fn();
vi.mock("@/features/checkout/api", () => ({
  priceLines: (...a: unknown[]) => priceLines(...a),
  priceCollectionLines: (...a: unknown[]) => priceCollectionLines(...a),
}));
vi.mock("@/lib/rate-limit", () => ({ enforceRateLimit: async () => null }));
vi.mock("@/lib/supabase/rpc", () => ({
  callRpc: (...args: unknown[]) => callRpc(...args),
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
      for (const m of ["select", "eq", "or", "is", "order", "limit"]) {
        chain[m] = (...args: unknown[]) => {
          calls.push([m, args]);
          return chain;
        };
      }
      chain.then = (resolve: (v: unknown) => unknown) =>
        resolve({ data: rows });
      return chain;
    },
  }),
}));

const validate = await import("./validate/route");
const available = await import("./available/route");

function post(body: unknown) {
  return new Request("http://test/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  user = null;
  sealedFlag = false;
  priceLines.mockReset();
  priceCollectionLines.mockReset();
  priceLines.mockResolvedValue({ lines: [], missing: [], stock: new Map() });
  priceCollectionLines.mockResolvedValue({
    lines: [],
    pricedBundles: 0,
    bundleEvents: [],
    stock: new Map(),
  });
  rows = [];
  calls.length = 0;
  callRpc.mockReset();
});

describe("POST /api/coupons/validate", () => {
  it("refuses a guest before looking the code up", async () => {
    const res = await validate.POST(
      post({ code: "WELCOME11", subtotal: 50000 }),
    );
    expect(res.status).toBe(401);
    const data = await res.json();
    expect(data).toMatchObject({ valid: false, reason: "LOGIN_REQUIRED" });
    expect(callRpc).not.toHaveBeenCalled();
  });

  it("names the minimum when the cart is below it", async () => {
    user = { id: "u1" };
    callRpc.mockResolvedValue({
      data: {
        valid: false,
        discount: 0,
        reason: "MIN_SUBTOTAL",
        minSubtotal: 100000,
      },
    });
    const res = await validate.POST(post({ code: "MIN100", subtotal: 60000 }));
    expect((await res.json()).message).toBe(
      "Энэ купон 100,000₮-өөс дээш захиалгад хэрэглэгдэнэ.",
    );
  });

  it("validates a signed-in customer's code against their own id", async () => {
    user = { id: "u-friend" };
    callRpc.mockResolvedValue({
      data: { valid: true, discount: 5000, code: "VS-ABCDEF" },
    });
    const res = await validate.POST(
      post({ code: "vs-abcdef", subtotal: 50000 }),
    );
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ valid: true, discount: 5000 });
    expect(callRpc).toHaveBeenCalledWith(
      expect.anything(),
      "validate_coupon_cart",
      expect.objectContaining({ p_user: "u-friend", p_excluded: 0 }),
    );
    // Нэмэлт бараагүй сагсанд хамрагдахгүй дүнг асуухгүй.
    expect(callRpc).not.toHaveBeenCalledWith(
      expect.anything(),
      "coupon_excluded_extras",
      expect.anything(),
    );
  });

  // 0238: туг асаалттай үед дүнг сервер өөрөө бодно, бүтэн сав хамрагдахгүй.
  const SEALED = "00000000-0000-4000-8000-000000000001";
  const cart = {
    items: [{ productId: "p1", variantId: "v10", ml: 10, qty: 2 }],
    collections: [],
    extras: [{ extraVariantId: SEALED, qty: 1 }],
  };
  function serverPrices(validateResult: object) {
    // Декант 2 × 25,000₮ = 50,000₮ (клиент 1₮ гэж хэлсэн ч), бүтэн сав 300,000₮.
    priceLines.mockResolvedValue({
      lines: [{ lineTotal: 50000 }],
      missing: [],
      stock: new Map(),
    });
    callRpc.mockImplementation(async (_c: unknown, fn: string) =>
      fn === "coupon_excluded_extras"
        ? { data: { total: 300000, amount: 300000, variant_ids: ["sealed"] } }
        : { data: validateResult },
    );
  }

  it("prices the cart itself when the flag is on — the client subtotal is ignored", async () => {
    user = { id: "u1" };
    sealedFlag = true;
    serverPrices({
      valid: true,
      discount: 5000,
      code: "TEN",
      type: "percent",
      value: 10,
      base: 50000,
    });
    const res = await validate.POST(
      post({ code: "TEN", subtotal: 1, cart }),
    );
    expect(await res.json()).toMatchObject({
      valid: true,
      discount: 5000,
      pct: 10,
      base: 50000,
      excludedVariantIds: ["sealed"],
    });
    expect(priceLines).toHaveBeenCalledWith(cart.items);
    expect(callRpc).toHaveBeenCalledWith(
      expect.anything(),
      "coupon_excluded_extras",
      { p_extras: [{ extra_variant_id: SEALED, qty: 1 }] },
    );
    expect(callRpc).toHaveBeenCalledWith(
      expect.anything(),
      "validate_coupon_cart",
      expect.objectContaining({ p_subtotal: 350000, p_excluded: 300000 }),
    );
  });

  it("keeps the old client-subtotal path while the flag is off", async () => {
    user = { id: "u1" };
    callRpc.mockResolvedValue({ data: { valid: true, discount: 3500 } });
    const res = await validate.POST(
      post({ code: "TEN", subtotal: 35000, cart }),
    );
    expect(await res.json()).toMatchObject({
      valid: true,
      discount: 3500,
      excludedVariantIds: [],
    });
    expect(priceLines).not.toHaveBeenCalled();
    expect(callRpc).toHaveBeenCalledTimes(1);
    expect(callRpc).toHaveBeenCalledWith(
      expect.anything(),
      "validate_coupon_cart",
      expect.objectContaining({ p_subtotal: 35000, p_excluded: 0 }),
    );
  });

  it("refuses to guess for a client that sends no cart while the flag is on", async () => {
    user = { id: "u1" };
    sealedFlag = true;
    callRpc.mockResolvedValue({ data: { valid: true, discount: 35000 } });
    const res = await validate.POST(post({ code: "TEN", subtotal: 350000 }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      valid: false,
      discount: 0,
      reason: "CART_REQUIRED",
      message:
        "Сагсны мэдээлэл шинэчлэгдсэн. Хуудсаа дахин ачаалаад купоноо дахин оруулна уу.",
    });
    expect(priceLines).not.toHaveBeenCalled();
    expect(callRpc).not.toHaveBeenCalled();
  });

  it("keeps the old path for a client that sends no cart while the flag is off", async () => {
    user = { id: "u1" };
    callRpc.mockResolvedValue({ data: { valid: true, discount: 3500 } });
    const res = await validate.POST(post({ code: "TEN", subtotal: 35000 }));
    expect(await res.json()).toMatchObject({ valid: true, discount: 3500 });
    expect(priceLines).not.toHaveBeenCalled();
    expect(callRpc).toHaveBeenCalledWith(
      expect.anything(),
      "validate_coupon_cart",
      expect.objectContaining({ p_subtotal: 35000, p_excluded: 0 }),
    );
  });

  it("explains a cart with nothing the coupon covers", async () => {
    user = { id: "u1" };
    sealedFlag = true;
    serverPrices({ valid: false, discount: 0, reason: "NO_ELIGIBLE_ITEMS" });
    const res = await validate.POST(
      post({ code: "TEN", subtotal: 300000, cart }),
    );
    expect(await res.json()).toMatchObject({
      valid: false,
      reason: "NO_ELIGIBLE_ITEMS",
      message: "Энэ купон сагсан дахь бараанд үйлчлэхгүй.",
    });
  });

  it("refuses an extras line without a variant id", async () => {
    user = { id: "u1" };
    const res = await validate.POST(
      post({
        code: "TEN",
        subtotal: 1000,
        cart: { items: [], collections: [], extras: [{ qty: 1 }] },
      }),
    );
    expect(res.status).toBe(400);
    expect(callRpc).not.toHaveBeenCalled();
  });
});

describe("POST /api/coupons/available", () => {
  it("offers a guest nothing", async () => {
    const res = await available.POST(post({ subtotal: 50000 }));
    expect(await res.json()).toEqual({ coupons: [] });
    expect(calls).toHaveLength(0);
  });

  it("lists only coupons issued to this customer — never public ones", async () => {
    user = { id: "u1" };
    await available.POST(post({ subtotal: 50000 }));
    expect(calls).toContainEqual(["eq", ["user_id", "u1"]]);
    // The old query was `or(user_id.is.null, …)`: public codes leaked into
    // every customer's suggestions.
    expect(calls.some(([m]) => m === "or")).toBe(false);
    expect(calls.some(([m, a]) => m === "is" && a[0] === "user_id")).toBe(
      false,
    );
  });

  it("keeps identical coupons as separate offers, soonest expiry first", async () => {
    user = { id: "u1" };
    const base = {
      type: "percent",
      value: 10,
      min_subtotal: 0,
      max_discount: null,
      user_id: "u1",
    };
    rows = [
      { ...base, id: "a", code: "LATE", ends_at: "2026-12-01T00:00:00Z" },
      { ...base, id: "b", code: "SOON", ends_at: "2026-10-05T00:00:00Z" },
    ];
    callRpc.mockResolvedValue({ data: { valid: true, discount: 5000 } });
    const res = await available.POST(post({ subtotal: 50000 }));
    const { coupons } = await res.json();
    expect(coupons.map((c: { code: string }) => c.code)).toEqual([
      "SOON",
      "LATE",
    ]);
  });

  it("lists a coupon below its minimum as not yet usable, with the shortfall", async () => {
    user = { id: "u1" };
    rows = [
      {
        id: "m",
        code: "MIN100",
        type: "fixed",
        value: 10000,
        min_subtotal: 100000,
        max_discount: null,
        ends_at: null,
        user_id: "u1",
      },
    ];
    callRpc.mockResolvedValue({
      data: { valid: false, discount: 0, reason: "MIN_SUBTOTAL" },
    });
    const res = await available.POST(post({ subtotal: 60000 }));
    const { coupons } = await res.json();
    expect(coupons).toEqual([
      expect.objectContaining({
        code: "MIN100",
        eligible: false,
        shortfall: 40000,
        discount: 0,
        minSubtotal: 100000,
      }),
    ]);
  });

  it("measures the shortfall on server prices without full bottles (0238)", async () => {
    user = { id: "u1" };
    sealedFlag = true;
    rows = [
      {
        id: "m",
        code: "MIN100",
        type: "percent",
        value: 10,
        min_subtotal: 100000,
        max_discount: null,
        ends_at: null,
        user_id: "u1",
      },
    ];
    priceLines.mockResolvedValue({
      lines: [{ lineTotal: 50000 }],
      missing: [],
      stock: new Map(),
    });
    callRpc.mockImplementation(async (_c: unknown, fn: string) =>
      fn === "coupon_excluded_extras"
        ? { data: { total: 300000, amount: 300000, variant_ids: ["sealed"] } }
        : { data: { valid: false, discount: 0, reason: "MIN_SUBTOTAL" } },
    );
    // 300,000₮ бүтэн сав + 50,000₮ декант: босго 100,000₮ хүрээгүй.
    const res = await available.POST(
      post({
        subtotal: 1,
        cart: {
          items: [{ productId: "p1", variantId: "v10", ml: 10, qty: 2 }],
          collections: [],
          extras: [
            { extraVariantId: "00000000-0000-4000-8000-000000000001", qty: 1 },
          ],
        },
      }),
    );
    const body = await res.json();
    expect(body.coupons).toEqual([
      expect.objectContaining({ eligible: false, shortfall: 50000 }),
    ]);
    expect(body.excludedVariantIds).toEqual(["sealed"]);
  });

  it("offers nothing to a client that sends no cart while the flag is on", async () => {
    user = { id: "u1" };
    sealedFlag = true;
    rows = [
      {
        id: "c1",
        code: "TEN",
        type: "percent",
        value: 10,
        min_subtotal: 0,
        max_discount: null,
        ends_at: null,
        user_id: "u1",
      },
    ];
    callRpc.mockResolvedValue({ data: { valid: true, discount: 35000 } });
    const res = await available.POST(post({ subtotal: 350000 }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({
      coupons: [],
      reason: "CART_REQUIRED",
    });
    expect(callRpc).not.toHaveBeenCalled();
  });

  it("still offers coupons to a client that sends no cart while the flag is off", async () => {
    user = { id: "u1" };
    rows = [
      {
        id: "c1",
        code: "TEN",
        type: "percent",
        value: 10,
        min_subtotal: 0,
        max_discount: null,
        ends_at: null,
        user_id: "u1",
      },
    ];
    callRpc.mockResolvedValue({ data: { valid: true, discount: 3500 } });
    const res = await available.POST(post({ subtotal: 35000 }));
    expect((await res.json()).coupons).toEqual([
      expect.objectContaining({ code: "TEN", discount: 3500, eligible: true }),
    ]);
  });

  it("still drops coupons that fail for any other reason", async () => {
    user = { id: "u1" };
    rows = [
      {
        id: "x",
        code: "GONE",
        type: "fixed",
        value: 1,
        min_subtotal: 0,
        max_discount: null,
        ends_at: null,
        user_id: "u1",
      },
    ];
    callRpc.mockResolvedValue({
      data: { valid: false, discount: 0, reason: "MAX_USES" },
    });
    const res = await available.POST(post({ subtotal: 60000 }));
    expect((await res.json()).coupons).toEqual([]);
  });
});
