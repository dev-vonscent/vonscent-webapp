import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * V point-ийг гараар засахад үлдэгдлийг шууд update хийхгүй — 0240
 * `admin_set_loyalty_points` RPC-ээр (онооны түүхэнд `admin_adjust` +
 * ажилтан) бичнэ.
 */

const ID = "7d3c1a52-9e0b-4f7e-8a51-2c6f0b9d4e11";
const rpc = vi.fn();
const update = vi.fn();

vi.mock("@/lib/env", () => ({ isSupabaseConfigured: true }));
vi.mock("@/lib/wesend-contacts", () => ({ syncWeSendContact: vi.fn() }));
vi.mock("@/lib/auth/guard", () => ({
  getStaffUser: async () => ({ id: "staff-1", role: "operator" }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    rpc,
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { is_blocked: false } }),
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
