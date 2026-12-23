import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * V point-ийг гараар засахад үлдэгдлийг шууд update хийхгүй — 0240
 * `admin_set_loyalty_points` RPC-ээр (онооны түүхэнд `admin_adjust` +
 * ажилтан) бичнэ.
 */

const ID = "7d3c1a52-9e0b-4f7e-8a51-2c6f0b9d4e11";
const rpc = vi.fn();
const update = vi.fn();
let staffUser = { id: "staff-1", role: "operator" };
let target: { is_blocked: boolean; role: string } = {
  is_blocked: false,
  role: "customer",
};

vi.mock("@/lib/env", () => ({ isSupabaseConfigured: true }));
vi.mock("next/server", async (orig) => ({
  ...(await orig<typeof import("next/server")>()),
  // Хориг солигдоход WeSend синк `after()`-д явдаг — тестэд request scope алга.
  after: vi.fn(),
}));
vi.mock("@/lib/wesend-contacts", () => ({ syncWeSendContact: vi.fn() }));
vi.mock("@/lib/auth/guard", () => ({
  getStaffUser: async () => staffUser,
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc,
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: target }),
        }),
      }),
      update: (u: unknown) => {
        update(u);
        return { eq: async () => ({ error: null }) };
      },
    }),
  }),
}));

const { PATCH } = await import("./route");

function patch(body: unknown) {
  return PATCH(
    new Request(`http://test/api/admin/customers/${ID}`, {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
    { params: Promise.resolve({ id: ID }) },
  );
}

beforeEach(() => {
  rpc.mockReset();
  update.mockReset();
  staffUser = { id: "staff-1", role: "operator" };
  target = { is_blocked: false, role: "customer" };
});

describe("PATCH /api/admin/customers/[id] — V point", () => {
  it("RPC-ээр ажилтны id-тай засна, profiles-ийг шууд шинэчлэхгүй", async () => {
    rpc.mockResolvedValue({ data: 3000, error: null });
    const res = await patch({ loyaltyPoints: 8000 });
    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("admin_set_loyalty_points", {
      p_user: ID,
      p_points: 8000,
      p_actor: "staff-1",
    });
    expect(update).not.toHaveBeenCalled();
  });

  it("RPC алдаа → 500", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "x" } });
    const res = await patch({ loyaltyPoints: 10 });
    expect(res.status).toBe(500);
  });

  it("V point-гүй хүсэлт RPC дуудахгүй", async () => {
    const res = await patch({ isBlocked: false });
    expect(res.status).toBe(200);
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("PATCH /api/admin/customers/[id] — хамгаалалт", () => {
  it("өөрийнхөө эрхийг солих → 400 SELF_CHANGE", async () => {
    staffUser = { id: ID, role: "super_admin" };
    const res = await patch({ role: "customer" });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "SELF_CHANGE" });
    expect(update).not.toHaveBeenCalled();
  });

  it("өөрийгөө хориглох → 400 SELF_CHANGE", async () => {
    staffUser = { id: ID, role: "super_admin" };
    const res = await patch({ isBlocked: true });
    expect(res.status).toBe(400);
    expect(update).not.toHaveBeenCalled();
  });

  it("өөрийнхөө V point-ийг засаж болно", async () => {
    staffUser = { id: ID, role: "super_admin" };
    rpc.mockResolvedValue({ data: 0, error: null });
    const res = await patch({ loyaltyPoints: 5 });
    expect(res.status).toBe(200);
  });

  it("оператор ажилтныг хориглох → 403", async () => {
    target = { is_blocked: false, role: "super_admin" };
    const res = await patch({ isBlocked: true });
    expect(res.status).toBe(403);
    expect(update).not.toHaveBeenCalled();
  });

  it("super_admin ажилтныг хориглож чадна", async () => {
    staffUser = { id: "staff-1", role: "super_admin" };
    target = { is_blocked: false, role: "operator" };
    const res = await patch({ isBlocked: true });
    expect(res.status).toBe(200);
    expect(update).toHaveBeenCalledWith({ is_blocked: true });
  });

  it("оператор энгийн хэрэглэгчийг хориглож чадна", async () => {
    const res = await patch({ isBlocked: true });
    expect(res.status).toBe(200);
  });
});

describe("PATCH /api/admin/customers/[id] — V point ±дүн", () => {
  it("delta + шалтгааныг RPC-д дамжуулна", async () => {
    rpc.mockResolvedValue({ data: 1500, error: null });
    const res = await patch({
      pointsAdjust: { delta: -500, note: " Буруу оноо " },
    });
    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith("admin_adjust_loyalty_points", {
      p_user: ID,
      p_delta: -500,
      p_note: "Буруу оноо",
      p_actor: "staff-1",
    });
  });

  it("0 эсвэл шалтгаангүй → 400", async () => {
    expect(
      (await patch({ pointsAdjust: { delta: 0, note: "x" } })).status,
    ).toBe(400);
    expect(
      (await patch({ pointsAdjust: { delta: 10, note: "  " } })).status,
    ).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("үлдэгдэл хүрэлцэхгүй → 400 INSUFFICIENT_POINTS", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { message: "INSUFFICIENT_POINTS" },
    });
    const res = await patch({ pointsAdjust: { delta: -9999, note: "x" } });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "INSUFFICIENT_POINTS" });
  });
});
