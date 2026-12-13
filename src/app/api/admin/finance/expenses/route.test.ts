import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * `/api/admin/finance/expenses` (0218, туг `finance_report`): гараар оруулах
 * зардал — зөвхөн super_admin, сар нь `YYYY-MM-01` болж хадгалагдана.
 */

let flagOn = true;
let staff: { id: string; role: string } | null = {
  id: "admin-1",
  role: "super_admin",
};
const inserts: Record<string, unknown>[] = [];
const deletes: [string, unknown][] = [];

vi.mock("server-only", () => ({}));
vi.mock("@/lib/feature-flags", () => ({
  isFeatureEnabled: async () => flagOn,
}));
vi.mock("@/lib/auth/guard", () => ({ getStaffUser: async () => staff }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      insert: async (row: Record<string, unknown>) => {
        inserts.push(row);
        return { error: null };
      },
      delete: () => ({
        eq: async (col: string, v: unknown) => {
          deletes.push([col, v]);
          return { error: null };
        },
      }),
    }),
  }),
}));

const { POST } = await import("./route");
const { DELETE } = await import("./[id]/route");

const VALID = {
  category: "software",
  label: "Vercel",
  amount: 70000,
  monthFrom: "2026-12",
  monthTo: null,
  note: "$20 × 3,500₮",
};

const post = (body: unknown) =>
  POST(new Request("http://x", { method: "POST", body: JSON.stringify(body) }));
const del = (id: string) =>
  DELETE(new Request("http://x"), { params: Promise.resolve({ id }) });

describe("/api/admin/finance/expenses", () => {
  beforeEach(() => {
    flagOn = true;
    staff = { id: "admin-1", role: "super_admin" };
    inserts.length = 0;
    deletes.length = 0;
  });

  it("туг хаалттай 404, operator 403", async () => {
    flagOn = false;
    expect((await post(VALID)).status).toBe(404);
    flagOn = true;
    staff = { id: "op-1", role: "operator" };
    expect((await post(VALID)).status).toBe(403);
    expect((await del("1")).status).toBe(403);
    staff = null;
    expect((await post(VALID)).status).toBe(403);
    expect(inserts).toHaveLength(0);
    expect(deletes).toHaveLength(0);
  });

  it("сар бүрийн зардлыг сарын 1-ээр хадгална", async () => {
    expect((await post(VALID)).status).toBe(200);
    expect(inserts[0]).toEqual({
      category: "software",
      label: "Vercel",
      amount: 70000,
      month_from: "2026-12-01",
      month_to: null,
      note: "$20 × 3,500₮",
      created_by: "admin-1",
    });
  });

  it("буруу оролтыг татгалзана", async () => {
    expect((await post({ ...VALID, category: "food" })).status).toBe(400);
    expect((await post({ ...VALID, amount: 1.5 })).status).toBe(400);
    expect((await post({ ...VALID, monthFrom: "2026-13" })).status).toBe(400);
    expect((await post({ ...VALID, monthTo: "2026-11" })).status).toBe(400);
    expect((await post({ ...VALID, label: " " })).status).toBe(400);
    expect(inserts).toHaveLength(0);
  });

  it("устгах — дугаараар", async () => {
    expect((await del("42")).status).toBe(200);
    expect(deletes[0]).toEqual(["id", 42]);
    expect((await del("abc")).status).toBe(404);
  });
});
