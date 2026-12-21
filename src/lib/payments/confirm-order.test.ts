import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Төлбөр батлагдахад нүүрийн «Шилдэг худалдан авагчид»-ын кэш цэвэрлэгдэнэ
 * (тэр нь зөвхөн төлөгдсөн захиалгыг тоолдог). Зөвхөн leaderboard tag —
 * үлдэгдэл, хуудас хөндөгдөхгүй.
 */

const revalidatePath = vi.fn();
const revalidateTag = vi.fn();
vi.mock("next/cache", () => ({
  revalidatePath: (...a: unknown[]) => revalidatePath(...a),
  revalidateTag: (...a: unknown[]) => revalidateTag(...a),
}));
vi.mock("server-only", () => ({}));

const callRpc = vi.fn();
vi.mock("@/lib/supabase/rpc", () => ({
  callRpc: (...a: unknown[]) => callRpc(...a),
}));
const notifyAdmin = vi.fn(async () => {});
vi.mock("@/lib/notify/telegram", () => ({
  notifyAdmin: (...a: unknown[]) => notifyAdmin(...(a as [])),
  tgEscape: (s: string) => s,
}));
const sendOrderCustomerEmail = vi.fn(async () => {});
vi.mock("@/lib/notify/customer-email", () => ({
  sendOrderCustomerEmail: (...a: unknown[]) =>
    sendOrderCustomerEmail(...(a as [])),
}));
const deliverGiftCardOrder = vi.fn(async () => {});
vi.mock("@/features/gift-cards/email", () => ({
  deliverGiftCardOrder: (...a: unknown[]) => deliverGiftCardOrder(...(a as [])),
}));
vi.mock("@/lib/meta/capi", () => ({ reportPurchase: async () => {} }));
const checkPayment = vi.fn();
vi.mock("@/lib/payments/qpay", () => ({
  checkPayment: (...a: unknown[]) => checkPayment(...a),
}));
vi.mock("@/lib/payments/invoice", () => ({
  readInvoice: async () => ({ amount: 50_000 }),
}));

let order: Record<string, unknown> | null = null;
/** Эхний `maybeSingle` нь захиалгыг уншина; дараагийнх (Telegram-ийн
 * дэлгэрэнгүй) хоосон — дохио товч хувилбараар явна. */
let reads = 0;
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => {
      const chain: Record<string, unknown> = {};
      Object.assign(chain, {
        select: () => chain,
        eq: () => chain,
        insert: async () => ({ error: null }),
        upsert: async () => ({ error: null }),
        maybeSingle: async () => ({ data: reads++ === 0 ? order : null }),
      });
      return chain;
    },
  }),
}));

const { markOrderPaid, verifyAndMarkOrderPaid } =
  await import("./confirm-order");
const { CACHE_TAG_LEADERBOARD } = await import("@/lib/cache-tags");

beforeEach(() => {
  reads = 0;
  order = {
    id: "o1",
    order_no: "V-1",
    payment_status: "unpaid",
    qpay_invoice_id: "inv-1",
    total: 50_000,
    order_type: "goods",
  };
  notifyAdmin.mockClear();
  sendOrderCustomerEmail.mockClear();
  deliverGiftCardOrder.mockClear();
  revalidatePath.mockReset();
  revalidateTag.mockReset();
  callRpc.mockReset().mockResolvedValue({ data: null, error: null });
  checkPayment
    .mockReset()
    .mockResolvedValue({ paid: true, paidAmount: 50_000, rows: [] });
});

describe("төлбөр батлагдахад leaderboard", () => {
  it("QPay-ээр батлагдвал (callback, reconcile, poller) зөвхөн leaderboard tag", async () => {
    expect(await verifyAndMarkOrderPaid("o1")).toEqual({ ok: true });
    expect(revalidateTag.mock.calls).toEqual([[CACHE_TAG_LEADERBOARD, "max"]]);
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it("итгэлтэй дуудагч (mock confirm) — мөн адил", async () => {
    expect(await markOrderPaid("o1", "mock")).toEqual({ ok: true });
    expect(revalidateTag.mock.calls).toEqual([[CACHE_TAG_LEADERBOARD, "max"]]);
  });

  it("аль хэдийн төлөгдсөн бол цэвэрлэхгүй — poller давтагдах бүрт нүүр бичигдэхгүй", async () => {
    order = { ...order, payment_status: "paid" };
    expect(await verifyAndMarkOrderPaid("o1")).toEqual({
      ok: true,
      alreadyPaid: true,
    });
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("төлөгдөөгүй эсвэл commit унасан бол цэвэрлэхгүй", async () => {
    checkPayment.mockResolvedValueOnce({
      paid: false,
      paidAmount: 0,
      rows: [],
    });
    expect(await verifyAndMarkOrderPaid("o1")).toEqual({
      ok: false,
      error: "NOT_PAID",
    });
    reads = 0;
    callRpc.mockResolvedValueOnce({ data: null, error: { message: "boom" } });
    expect(await verifyAndMarkOrderPaid("o1")).toEqual({
      ok: false,
      error: "COMMIT_FAILED",
    });
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});

describe("төлбөрийн дараах мэдэгдэл — бараа ба бэлгийн карт", () => {
  it("бараа: админы Telegram + «төлбөр баталгаажлаа» имэйл, картын хүргэлтгүй", async () => {
    expect(await markOrderPaid("o1", "mock")).toEqual({ ok: true });
    expect(notifyAdmin).toHaveBeenCalledTimes(1);
    expect(sendOrderCustomerEmail).toHaveBeenCalledWith("o1", "paid");
    expect(deliverGiftCardOrder).not.toHaveBeenCalled();
  });

  it("бэлгийн карт: Telegram, барааны имэйлгүй — зөвхөн картын хүргэлт", async () => {
    order = { ...order, order_type: "gift_card" };
    expect(await markOrderPaid("o1", "mock")).toEqual({ ok: true });
    expect(notifyAdmin).not.toHaveBeenCalled();
    expect(sendOrderCustomerEmail).not.toHaveBeenCalled();
    expect(deliverGiftCardOrder).toHaveBeenCalledWith("o1");
  });

  it("бэлгийн карт цуцлагдсаны дараа төлбөр орвол анхааруулга хэвээр явна", async () => {
    order = { ...order, order_type: "gift_card" };
    callRpc.mockResolvedValueOnce({
      data: null,
      error: { message: "ORDER_CANCELLED" },
    });
    expect(await markOrderPaid("o1", "mock")).toEqual({
      ok: false,
      error: "ORDER_CANCELLED",
    });
    expect(notifyAdmin).toHaveBeenCalledTimes(1);
    expect(deliverGiftCardOrder).not.toHaveBeenCalled();
  });
});

describe("telegramItemList — VS-2247", () => {
  it("хямдралтай дан бараа үндсэн үнээр, бусад формат хэвээр", async () => {
    const { telegramItemList } = await import("./confirm-order");
    const { VS2247_ITEMS, VS2247_NIGHT_OUT } =
      await import("@/lib/orders/vs2247.fixture");
    const text = telegramItemList(
      VS2247_ITEMS.map((i) => ({ ...i })),
      new Set([VS2247_NIGHT_OUT]),
    );
    expect(text.split("\n")).toEqual([
      "• Byredo — Blanche 2ml × 1 — 34,000₮",
      "• Creed — Aventus 5ml × 1 — 79,000₮",
      "• Burberry — Goddess EDP 10ml × 1 — 78,000₮",
      "• Tom Ford — Oud Wood 20ml × 1 — 256,000₮",
      "• NIGHT OUT багц 2ml × 1 — 69,000₮",
      "• NIGHT OUT багц 10ml × 1 — 260,000₮",
      "• Bvlgari — Glacial Essence 1ml × 1 🎁",
      "• Dior — Homme intense 1ml × 1 🎁",
      "• Giorgio Armani — My Way 1ml × 1 🎁",
    ]);
  });
});
