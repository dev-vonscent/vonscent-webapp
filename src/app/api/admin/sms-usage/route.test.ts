import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * `/api/admin/sms-usage` (0217, туг `sms_usage`): WeSend-ийн самбарын
 * илгээлтийн зардлыг staff гараар нэмнэ; устгах нь зөвхөн гар мөрийг.
 */

let flagOn = true;
let staff: { id: string; role: string } | null = { id: "admin-1", role: "operator" };
const inserts: Record<string, unknown>[] = [];
const deletes: [string, unknown][][] = [];
const updates: { row: Record<string, unknown>; filters: [string, unknown][] }[] = [];
let updatedRows = 1;

vi.mock("@/lib/env", () => ({ isSupabaseConfigured: true }));
vi.mock("@/lib/feature-flags", () => ({ isFeatureEnabled: async () => flagOn }));
vi.mock("@/lib/auth/guard", () => ({ getStaffUser: async () => staff }));
vi.mock("@/lib/time", () => ({ ubToday: () => "2026-12-11" }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      insert: async (row: Record<string, unknown>) => {
        inserts.push(row);
        return { error: null };
      },
      update: (row: Record<string, unknown>) => {
        const filters: [string, unknown][] = [];
        updates.push({ row, filters });
        const chain = {
          eq: (col: string, v: unknown) => {
            filters.push([col, v]);
            return chain;
          },
          select: async () => ({
            data: Array.from({ length: updatedRows }, () => ({ id: 1 })),
            error: null,
          }),
        };
        return chain;
      },
      delete: () => {
        const filters: [string, unknown][] = [];
        deletes.push(filters);
        const chain = {
          eq: (col: string, v: unknown) => {
            filters.push([col, v]);
            return filters.length === 2 ? Promise.resolve({ error: null }) : chain;
          },
        };
        return chain;
      },
    }),
  }),
}));

const { POST } = await import("./route");
const { DELETE, PATCH } = await import("./[id]/route");

const VALID = {
  sentOn: "2026-12-10",
  note: "Шинэ жилийн хямдрал",
  messages: 556,
  credits: 44480,
};

function post(body: unknown) {
  return POST(
    new Request("http://x/api/admin/sms-usage", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );
}

function patch(id: string, body: unknown) {
  return PATCH(
    new Request("http://x", { method: "PATCH", body: JSON.stringify(body) }),
    { params: Promise.resolve({ id }) },
  );
}

function del(id: string) {
  return DELETE(new Request("http://x"), { params: Promise.resolve({ id }) });
}

describe("/api/admin/sms-usage", () => {
  beforeEach(() => {
    flagOn = true;
    staff = { id: "admin-1", role: "operator" };
    inserts.length = 0;
    deletes.length = 0;
    updates.length = 0;
    updatedRows = 1;
  });

  it("404s with the flag off and 403s for non-staff", async () => {
    flagOn = false;
    expect((await post(VALID)).status).toBe(404);
    expect((await del("1")).status).toBe(404);
    flagOn = true;
    staff = null;
    expect((await post(VALID)).status).toBe(403);
    expect((await del("1")).status).toBe(403);
    expect(inserts).toHaveLength(0);
    expect(deletes).toHaveLength(0);
  });

  it("stores a manual row on the given UB day with its author", async () => {
    expect((await post(VALID)).status).toBe(200);
    expect(inserts[0]).toEqual({
      kind: "manual",
      note: "Шинэ жилийн хямдрал",
      messages: 556,
      credits: 44480,
      created_at: "2026-12-10T12:00:00+08:00",
      created_by: "admin-1",
    });
  });

  it("rejects future dates and malformed bodies", async () => {
    expect((await post({ ...VALID, sentOn: "2026-12-12" })).status).toBe(400);
    expect((await post({ ...VALID, messages: 0 })).status).toBe(400);
    expect((await post({ ...VALID, note: " " })).status).toBe(400);
    expect((await post({ ...VALID, credits: 1.5 })).status).toBe(400);
    expect(inserts).toHaveLength(0);
  });

  it("edits only manual rows, keeping the author", async () => {
    expect((await patch("7", { ...VALID, credits: 88960 })).status).toBe(200);
    expect(updates[0]).toEqual({
      row: {
        note: "Шинэ жилийн хямдрал",
        messages: 556,
        credits: 88960,
        created_at: "2026-12-10T12:00:00+08:00",
      },
      filters: [
        ["id", 7],
        ["kind", "manual"],
      ],
    });
    updatedRows = 0;
    expect((await patch("8", VALID)).status).toBe(404);
  });

  it("validates edits like inserts and guards by flag and role", async () => {
    expect((await patch("7", { ...VALID, sentOn: "2026-12-12" })).status).toBe(400);
    expect((await patch("7", { ...VALID, messages: -1 })).status).toBe(400);
    expect((await patch("x", VALID)).status).toBe(404);
    staff = null;
    expect((await patch("7", VALID)).status).toBe(403);
    flagOn = false;
    expect((await patch("7", VALID)).status).toBe(404);
    expect(updates).toHaveLength(0);
  });

  it("deletes only manual rows", async () => {
    expect((await del("42")).status).toBe(200);
    expect(deletes[0]).toEqual([
      ["id", 42],
      ["kind", "manual"],
    ]);
    expect((await del("abc")).status).toBe(404);
  });
});
