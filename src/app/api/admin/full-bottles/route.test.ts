import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Бүтэн үнэртний сан (0243): туг → super_admin → Zod → RPC. Оролцогчдын мөнгө
 * тул operator ч бичихгүй; SQL-ийн `FB_*` алдаа монгол мессеж болно.
 */

let staff: { id: string; role: string } | null = {
  id: "admin-1",
  role: "super_admin",
};
let enabled = true;
const rpc = vi.fn();

vi.mock("server-only", () => ({}));
vi.mock("@sentry/nextjs", () => ({ captureException: vi.fn() }));
vi.mock("@/lib/feature-flags", () => ({
  isFeatureEnabled: async () => enabled,
}));
vi.mock("@/lib/auth/guard", () => ({ getStaffUser: async () => staff }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({}) }));
vi.mock("@/lib/supabase/rpc", () => ({
  callRpc: (...args: unknown[]) => rpc(...args),
}));

const { POST } = await import("./route");

const P = "11111111-1111-4111-8111-111111111111";
const O = "22222222-2222-4222-8222-222222222222";
const P2 = "33333333-3333-4333-8333-333333333333";
const V = "44444444-4444-4444-8444-444444444444";

const post = (body: unknown) =>
  POST(
    new Request("http://x/api/admin/full-bottles", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  staff = { id: "admin-1", role: "super_admin" };
  enabled = true;
  rpc.mockReset().mockResolvedValue({ data: 1, error: null });
});

describe("POST /api/admin/full-bottles — хаалга", () => {
  const deposit = {
    action: "money",
    participantId: P,
    kind: "deposit",
    amount: 500000,
  };

  it("туг хаалттай → 404", async () => {
    enabled = false;
    expect((await post(deposit)).status).toBe(404);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("operator → 403", async () => {
    staff = { id: "op-1", role: "operator" };
    expect((await post(deposit)).status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });

  it("нэвтрээгүй → 403", async () => {
    staff = null;
    expect((await post(deposit)).status).toBe(403);
  });
});

describe("POST /api/admin/full-bottles — үйлдлүүд", () => {
  it("цэнэглэлт → fb_money, хэн хийснийг дамжуулна", async () => {
    const res = await post({
      action: "money",
      participantId: P,
      kind: "deposit",
      amount: 500000,
      note: "Хаан банк",
    });
    expect(res.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith(expect.anything(), "fb_money", {
      p_participant: P,
      p_kind: "deposit",
      p_amount: 500000,
      p_note: "Хаан банк",
      p_by: "admin-1",
    });
  });

  it("бараа → fb_offering_save: сайтын хувилбар, хувь basis point-оор", async () => {
    await post({
      action: "offering.save",
      extraVariantId: V,
      profitBp: 1500,
      leadDaysMin: 7,
      leadDaysMax: 10,
    });
    expect(rpc).toHaveBeenCalledWith(expect.anything(), "fb_offering_save", {
      p: {
        id: null,
        extra_variant_id: V,
        profit_bp: 1500,
        lead_days_min: 7,
        lead_days_max: 10,
        is_active: true,
      },
      p_by: "admin-1",
    });
  });

  it("бараа засах → дарааллыг шинэ эрэмбээр дамжуулна", async () => {
    await post({
      action: "offering.save",
      id: O,
      profitBp: 1900,
      leadDaysMin: null,
      leadDaysMax: null,
      queue: [P2, P],
    });
    expect(rpc).toHaveBeenCalledWith(
      expect.anything(),
      "fb_offering_save",
      expect.objectContaining({
        p: expect.objectContaining({ id: O, profit_bp: 1900, queue: [P2, P] }),
      }),
    );
  });

  it("дараалалд орох → fb_join", async () => {
    await post({ action: "join", participantId: P, offeringId: O, qty: 2 });
    expect(rpc).toHaveBeenCalledWith(expect.anything(), "fb_join", {
      p_participant: P,
      p_offering: O,
      p_qty: 2,
      p_by: "admin-1",
    });
  });

  it("дараалал засах → fb_queue_edit (үлдэх мөрүүд шинэ эрэмбээр)", async () => {
    await post({ action: "queue", offeringId: O, keep: [P2, P] });
    expect(rpc).toHaveBeenCalledWith(expect.anything(), "fb_queue_edit", {
      p_offering: O,
      p_keep: [P2, P],
      p_by: "admin-1",
    });
  });

  it("буруу өгөгдөл → 400, RPC дуудахгүй", async () => {
    for (const bad of [
      { action: "queue", offeringId: O, keep: [P, P] },
      { action: "money", participantId: P, kind: "deposit", amount: 0 },
      { action: "money", participantId: P, kind: "withdrawal", amount: -5 },
      { action: "money", participantId: P, kind: "adjustment", amount: 100 },
      { action: "money", participantId: P, kind: "deposit", amount: 1.5 },
      { action: "join", participantId: P, offeringId: O, qty: 0 },
      {
        action: "offering.save",
        extraVariantId: V,
        profitBp: 10001,
        leadDaysMin: null,
        leadDaysMax: null,
      },
      {
        action: "offering.save",
        extraVariantId: V,
        profitBp: 0,
        leadDaysMin: 10,
        leadDaysMax: 7,
      },
      // Шинэ бараанд сайтын хувилбар заавал; нэр / үнийг хүлээн авахгүй.
      {
        action: "offering.save",
        profitBp: 1000,
        leadDaysMin: null,
        leadDaysMax: null,
      },
      {
        action: "offering.save",
        extraVariantId: V,
        price: 1,
        profitBp: 0,
        leadDaysMin: null,
        leadDaysMax: null,
      },
      {
        action: "offering.save",
        id: O,
        profitBp: 0,
        leadDaysMin: null,
        leadDaysMax: null,
        queue: [P, P],
      },
      { action: "nope" },
    ]) {
      expect((await post(bad)).status, JSON.stringify(bad)).toBe(400);
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it("FB_INSUFFICIENT_BALANCE → 409 монгол мессеж", async () => {
    rpc.mockResolvedValue({
      data: null,
      error: { message: "FB_INSUFFICIENT_BALANCE" },
    });
    const res = await post({
      action: "join",
      participantId: P,
      offeringId: O,
      qty: 1,
    });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/үлдэгдэл хүрэлцэхгүй/);
  });

  it("үл мэдэгдэх алдаа → 500", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "boom" } });
    const res = await post({ action: "sync" });
    expect(res.status).toBe(500);
  });
});
