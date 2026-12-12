import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * `/api/admin/orders/[id]/finance` (0218, туг `finance_report`): хүргэлтийн
 * зардал, буцаалтын хүсэлт, дахин хүргэлт — staff, төлөгдсөн барааны
 * захиалгад л; өөрчлөлт бүр түүхэнд мөр.
 */

let flagOn = true;
let staff: { id: string; role: string } | null = {
  id: "op-1",
  role: "operator",
};
let order: Record<string, unknown> | null;
const updates: Record<string, unknown>[] = [];
const history: Record<string, unknown>[] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/lib/feature-flags", () => ({
  isFeatureEnabled: async () => flagOn,
}));
vi.mock("@/lib/auth/guard", () => ({ getStaffUser: async () => staff }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) =>
      table === "order_status_history"
        ? {
            insert: async (row: Record<string, unknown>) => {
              history.push(row);
              return { error: null };
            },
          }
        : {
            select: () => ({
              eq: () => ({ maybeSingle: async () => ({ data: order }) }),
            }),
            update: (row: Record<string, unknown>) => ({
              eq: async () => {
                updates.push(row);
                return { error: null };
              },
            }),
          },
  }),
}));

const { PATCH } = await import("./route");

const patch = (body: unknown) =>
  PATCH(
    new Request("http://x", { method: "PATCH", body: JSON.stringify(body) }),
    {
      params: Promise.resolve({ id: "o1" }),
    },
  );

describe("/api/admin/orders/[id]/finance", () => {
  beforeEach(() => {
    flagOn = true;
    staff = { id: "op-1", role: "operator" };
    order = {
      status: "delivered",
      order_type: "goods",
      payment_status: "paid",
      return_requested_at: null,
    };
    updates.length = 0;
    history.length = 0;
  });

  it("туг хаалттай 404, staff биш 403", async () => {
    flagOn = false;
    expect((await patch({ deliveryCost: 15000 })).status).toBe(404);
    flagOn = true;
    staff = null;
    expect((await patch({ deliveryCost: 15000 })).status).toBe(403);
    expect(updates).toHaveLength(0);
  });

  it("operator хүргэлтийн зардал засна, түүхэнд бичнэ", async () => {
    expect((await patch({ deliveryCost: 15000 })).status).toBe(200);
    expect(updates[0]).toEqual({ delivery_cost: 15000 });
    expect(history[0]).toMatchObject({
      order_id: "o1",
      status: "delivered",
      changed_by: "op-1",
    });
    expect(String(history[0].note)).toContain("Хүргэлтийн зардал");
  });

  it("null = анхдагч руу буцаана", async () => {
    expect((await patch({ deliveryCost: null })).status).toBe(200);
    expect(updates[0]).toEqual({ delivery_cost: null });
  });

  it("буцаалтын хүсэлт — давтан тэмдэглэхэд юу ч бичихгүй", async () => {
    expect((await patch({ returnRequested: true })).status).toBe(200);
    expect(updates[0].return_requested_at).toEqual(expect.any(String));
    order = { ...order, return_requested_at: "2026-12-13T00:00:00Z" };
    expect((await patch({ returnRequested: true })).status).toBe(200);
    expect(updates).toHaveLength(1);
  });

  it("төлөгдөөгүй, бэлгийн картын захиалгад 409", async () => {
    order = { ...order, payment_status: "unpaid" };
    expect((await patch({ redeliveryCount: 1 })).status).toBe(409);
    order = { ...order, payment_status: "paid", order_type: "gift_card" };
    expect((await patch({ redeliveryCount: 1 })).status).toBe(409);
    expect(updates).toHaveLength(0);
  });

  it("хоосон эсвэл буруу биеийг татгалзана", async () => {
    expect((await patch({})).status).toBe(400);
    expect((await patch({ redeliveryCount: -1 })).status).toBe(400);
    expect((await patch({ deliveryCost: 1.5 })).status).toBe(400);
  });
});
