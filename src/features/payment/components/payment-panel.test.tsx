import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PaymentPanel } from "./payment-panel";
import type { PaymentView } from "../types";
import { buildPaymentRecap } from "../recap";
import {
  VS2247_BASE_TOTAL,
  VS2247_ITEMS,
  VS2247_NIGHT_OUT,
  VS2247_ORDER,
} from "@/lib/orders/vs2247.fixture";

/**
 * The payment page's three states.
 *
 * The pending state is the one worth pinning down: it is what a customer sees
 * while the money is still outstanding, and the whole point of the page is
 * that it must not read as a receipt for an order that is still `pending`.
 */

vi.mock("@/lib/analytics", () => ({ trackPurchase: vi.fn() }));

/**
 * `useRouter` нь App Router-ийн контекстгүйгээр шидэлт хийдэг. Хуудас үүнийг
 * зөвхөн invoice үүсгэлт унасан үед `router.refresh()`-д ашигладаг тул
 * тестэд ердөө mock хангалттай.
 */
const routerRefresh = vi.fn();
const routerPush = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: routerRefresh, push: routerPush }),
}));

/**
 * jsdom answers every media query with "no match", which for
 * `(pointer: coarse)` means *desktop* — the opposite of the setup file's
 * intended mobile baseline. These tests are a phone unless they say otherwise.
 */
function stubPointer(coarse: boolean) {
  // Assigned on `window` rather than via `vi.stubGlobal`: setup.ts already
  // defined an own `window.matchMedia`, and that is the reference the hook
  // reads.
  window.matchMedia = ((query: string) => ({
    matches: query.includes("pointer: coarse") ? coarse : false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

const DEEPLINKS = [
  {
    name: "Khan bank",
    link: "khanbank://q?qPay_QRcode=x",
    logo: "https://qpay.mn/q/logo/khanbank.png",
  },
  { name: "Trade and Development bank", link: "tdbbank://q?qPay_QRcode=x" },
  { name: "Tino", link: "tino://q?qPay_QRcode=x" },
];

function view(over: Partial<PaymentView> = {}): PaymentView {
  const v: Omit<PaymentView, "entries"> & { entries?: PaymentView["entries"] } =
    {
      orderNo: "VS-1042",
      total: 45000,
      omittedGifts: [],
      lines: [
        {
          productId: "p-floral",
          name: "Floral",
          brand: "Coach",
          ml: 5,
          variantLabel: null,
          isExtra: false,
          qty: 2,
          lineTotal: 36000,
          baseTotal: 36000,
          isSample: false,
          isGift: false,
          collectionName: null,
          image: null,
        },
      ],
      subtotal: 36000,
      grossSubtotal: 36000,
      couponCode: null,
      shippingFee: 9000,
      discount: 0,
      loyaltyUsed: 0,
      rewards: null,
      reviewPoints: 0,
      paymentMethod: "qpay",
      paid: false,
      cancelled: false,
      savedForLater: false,
      canSaveForLater: true,
      expiresAt: null,
      owner: null,
      deliverOn: "2026-09-09",
      giftCard: null,
      invoice: {
        invoiceId: "inv_42",
        amount: 45000,
        qrText: "0002010102121531…",
        qrImage: "data:image/png;base64,AAAA",
        shortUrl: "https://s.qpay.mn/abc",
        deeplinks: DEEPLINKS,
      },
      mock: false,
      ...over,
    };
  // Тоймын мөрүүд — өгөөгүй бол задгай мөр бүр нэг мөр.
  return {
    ...v,
    entries:
      over.entries ??
      v.lines.map((line, i) => ({ kind: "item" as const, key: `l${i}`, line })),
  };
}

beforeEach(() => {
  stubPointer(true);
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ paid: false }),
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  // Хадгалсан тэмдэг (`markAbandoned`) дараагийн тестэд нэвтрэхгүй.
  sessionStorage.clear();
});

describe("pending payment", () => {
  it("leads with the amount and reads as unpaid", () => {
    render(<PaymentPanel view={view()} token="tok" />);

    expect(
      screen.getByRole("heading", { level: 1, name: /45,000₮/ }),
    ).toBeTruthy();
    expect(screen.getByText(/Төлбөр хүлээгдэж байна/)).toBeTruthy();
    // The old page opened with "Захиалга баталгаажлаа" over an unpaid invoice.
    expect(screen.queryByText(/Төлбөр амжилттай/)).toBeNull();
    expect(screen.queryByText(/баталгаажлаа/)).toBeNull();
  });

  it("offers no way off the page while the payment is outstanding", () => {
    // Every exit here is an invitation to abandon a checkout mid-payment.
    render(<PaymentPanel view={view()} token="tok" />);

    expect(screen.queryByText("Захиалгаа хянах")).toBeNull();
    expect(screen.queryByText(/автоматаар хянаж байна/)).toBeNull();
  });

  it("carries no explanatory copy around the payment options", () => {
    // The page was trimmed to the amount, the apps, the QR and the action —
    // the group headings and the button labels already say everything these
    // sentences repeated.
    render(<PaymentPanel view={view()} token="tok" />);

    expect(screen.queryByText(/Банкны аппаа сонгоно уу/)).toBeNull();
    expect(
      screen.queryByText(/картын мэдээлэл бидэнд хадгалагдахгүй/),
    ).toBeNull();
    expect(screen.queryByText(/минут нөөцлөгдсөн/)).toBeNull();
  });

  it("groups the apps the way QPay's own picker does", () => {
    render(<PaymentPanel view={view()} token="tok" />);

    // Банк leads Цахим хэтэвч, and each app sits under its own heading.
    const headings = screen
      .getAllByRole("heading", { level: 3 })
      .map((h) => h.textContent);
    expect(headings).toEqual(["Банк", "Цахим хэтэвч"]);
  });

  it("renders one link per deeplink, locally named and ordered", () => {
    render(<PaymentPanel view={view()} token="tok" />);

    const khan = screen.getByRole("link", { name: /Хаан банк аппаар төлөх/ });
    expect(khan.getAttribute("href")).toBe("khanbank://q?qPay_QRcode=x");
    // QPay's "Trade and Development bank" becomes the name on the customer's
    // own phone, banks come before wallets, and Хаан outranks TDB.
    const links = screen.getAllByRole("link", { name: /аппаар төлөх/ });
    expect(links.map((a) => a.getAttribute("aria-label"))).toEqual([
      "Хаан банк аппаар төлөх",
      "TDB online аппаар төлөх",
      "Tino аппаар төлөх",
    ]);
  });

  it("pulls the last-used app to the top on a later visit", async () => {
    localStorage.setItem("vonscent-last-bank", "tdbbank");
    render(<PaymentPanel view={view()} token="tok" />);

    expect(await screen.findByText("Сүүлд хэрэглэсэн")).toBeTruthy();
    // Two links now point at TDB: the recent row and its tile in the grid.
    expect(
      screen.getAllByRole("link", { name: /TDB online аппаар төлөх/ }),
    ).toHaveLength(2);
    localStorage.clear();
  });

  it("shows the QR, and nothing about the invoice itself", () => {
    render(<PaymentPanel view={view()} token="tok" />);

    expect(screen.getByAltText("QPay QR код").getAttribute("src")).toBe(
      "data:image/png;base64,AAAA",
    );
    // Invoice ID нь төлөгч хүнд хэрэггүй дотоод дугаар — захиалгын дугаар
    // зүүн талын тоймд аль хэдийн байна.
    expect(screen.queryByText("Төлбөрийн дэлгэрэнгүй")).toBeNull();
    expect(screen.queryByText("inv_42")).toBeNull();
  });

  it("reports back when a manual check finds no payment", async () => {
    render(<PaymentPanel view={view()} token="tok" />);

    await userEvent.click(
      screen.getByRole("button", { name: /Төлбөр шалгах/ }),
    );
    expect(fetch).toHaveBeenCalledWith(
      "/api/payments/status?token=tok&verify=1",
    );
    expect(
      await screen.findByText(/хараахан бүртгэгдээгүй байна/),
    ).toBeTruthy();
  });

  it("flips to the confirmed state once a check reports paid", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({ paid: true }),
      }),
    );
    render(<PaymentPanel view={view()} token="tok" />);

    await userEvent.click(
      screen.getByRole("button", { name: /Төлбөр шалгах/ }),
    );
    expect(await screen.findByText("Төлбөр баталгаажлаа")).toBeTruthy();
  });

  it("offers the mock confirm button only in mock mode", async () => {
    const { unmount } = render(<PaymentPanel view={view()} token="tok" />);
    expect(screen.queryByText(/mock/i)).toBeNull();
    unmount();

    render(
      <PaymentPanel
        view={view({
          mock: true,
          invoice: { ...view().invoice!, deeplinks: [] },
        })}
        token="tok"
      />,
    );
    expect(
      screen.getByRole("button", { name: /Төлбөр баталгаажуулах \(mock\)/ }),
    ).toBeTruthy();
    // Mock invoices carry no deeplinks, so the roster renders linkless rather
    // than leaving the page's main action an empty box.
    expect(screen.queryByRole("link", { name: /аппаар төлөх/ })).toBeNull();
    expect(screen.getByText("Хаан банк")).toBeTruthy();
    // Бүтэн жагсаалт нь эхний хоёр мөрөөр хумигдана: утсан дээр 660px
    // өндөр сүлжээ нь QR ба баталгаажуулах товчийг эхний дэлгэцээс
    // шахаж гаргадаг. Бүлгийн гарчгууд дэлгэсний дараа эргэж ирнэ.
    expect(
      screen.getByRole("heading", { level: 3, name: "Банкны апп" }),
    ).toBeTruthy();
    expect(
      screen.queryByRole("heading", { level: 3, name: "Банк" }),
    ).toBeNull();
  });

  it("keeps every app one tap away when the roster is folded", async () => {
    render(
      <PaymentPanel
        view={view({
          mock: true,
          invoice: { ...view().invoice!, deeplinks: [] },
        })}
        token="tok"
      />,
    );

    await userEvent.click(
      screen.getByRole("button", { name: /Бусад \d+ апп/ }),
    );

    const headings = screen
      .getAllByRole("heading", { level: 3 })
      .map((h) => h.textContent);
    expect(headings).toEqual(["Банк", "Цахим хэтэвч"]);
  });

  it("says so loudly when the QR asks for a test amount", () => {
    // A staff test order under QPAY_TEST_AMOUNT. An invoice that quietly
    // collects 10₮ is the bug this feature would be if it reached a customer.
    render(
      <PaymentPanel
        view={view({ invoice: { ...view().invoice!, amount: 10 } })}
        token="tok"
      />,
    );
    expect(screen.getByText(/Тест горим/)).toBeTruthy();
    expect(screen.getByText(/10₮ нэхнэ/)).toBeTruthy();
  });

  it("carries no test banner when the invoice matches the order", () => {
    render(<PaymentPanel view={view()} token="tok" />);
    expect(screen.queryByText(/Тест горим/)).toBeNull();
  });

  it("shows bank transfer details instead of QPay when that was chosen", () => {
    render(
      <PaymentPanel
        view={view({ paymentMethod: "bank_transfer", invoice: null })}
        token="tok"
      />,
    );
    expect(screen.getByText(/Банкны шилжүүлгээр төлөх/)).toBeTruthy();
    expect(screen.getByText("Гүйлгээний утга")).toBeTruthy();
    expect(screen.queryByAltText("QPay QR код")).toBeNull();
  });

  it("survives an invoice QPay never returned", () => {
    render(<PaymentPanel view={view({ invoice: null })} token="tok" />);
    expect(screen.getByText(/QPay-тэй холбогдож чадсангүй/)).toBeTruthy();
    expect(screen.getByText(/нөөцлөгдсөн хэвээр/)).toBeTruthy();
  });
});

describe("on a desktop", () => {
  beforeEach(() => stubPointer(false));

  it("keeps the app grid off the page and the icons unlinked", () => {
    // A `khanbank://` click on a desktop produces a browser error, not a
    // payment. Web дээр QR л жинхэнэ арга тул сүлжээ бүхэлдээ зөвхөн
    // хүрэлцэхүйц төхөөрөмжид (`pointer: coarse`) харагдана — CSS-ээр,
    // ингэснээр утсан дээр эхний зурагтаа шууд зөв гарна.
    render(<PaymentPanel view={view()} token="tok" />);

    expect(screen.queryByRole("link", { name: /аппаар төлөх/ })).toBeNull();
    expect(screen.getByText("Хаан банк").closest("[data-touch-only]")).not.toBe(
      null,
    );
    expect(screen.getByAltText("QPay QR код")).toBeTruthy();
  });

  it("shows the QR without a disclosure to open first", () => {
    render(<PaymentPanel view={view()} token="tok" />);
    // «QR кодоор төлөх» нугаралт нь зөвхөн апптай төхөөрөмжид.
    expect(screen.getByText("QR кодоор төлөх").closest("button")).toHaveClass(
      "pointer-coarse:flex",
    );
  });

  it("drops the recently-used shortcut, which exists only to be tapped", () => {
    localStorage.setItem("vonscent-last-bank", "khanbank");
    render(<PaymentPanel view={view()} token="tok" />);

    expect(screen.queryByText("Сүүлд хэрэглэсэн")).toBeNull();
    localStorage.clear();
  });
});

describe("the order recap", () => {
  it("says what the money is for", () => {
    render(<PaymentPanel view={view()} token="tok" />);

    expect(screen.getByText("Floral")).toBeTruthy();
    expect(screen.getByText("Coach · 5ml")).toBeTruthy();
    // Дүнгийн бүтэц: 36,000 + 9,000 = 45,000 гэдэг нь хуудсан дээрээ.
    // Мөрийн дүн ба дэд дүн хоёулаа 36,000₮ тул хоёр таарна.
    expect(screen.getAllByText("36,000₮")).toHaveLength(2);
    // Хүргэлт нь НЭМЭГДЭЖ байгаа нь тэмдгээсээ уншигдана.
    expect(screen.getByText("+9,000₮")).toBeTruthy();
    // Том дүн хасагдсан (2026-12-10) — нийт дүн тооцооны төгсгөлд л.
    expect(screen.getByText("Нийт төлөх дүн")).toBeTruthy();
    expect(screen.getAllByText("45,000₮")).toHaveLength(1);
    expect(screen.getByText("Захиалгын дугаар")).toBeTruthy();
    expect(screen.getByText("VS-1042")).toBeTruthy();
  });

  it("names a discount and the points spent when there are any", () => {
    render(
      <PaymentPanel
        view={view({ discount: 4000, loyaltyUsed: 210 })}
        token="tok"
      />,
    );

    expect(screen.getByText("−4,000₮")).toBeTruthy();
    expect(screen.getByText("−210₮")).toBeTruthy();
  });

  it("VS-2247: багц нэг мөр, гишүүд, бэлэг доор, нийлбэр = «Нийт үндсэн үнэ»", () => {
    const recap = buildPaymentRecap(
      VS2247_ITEMS.map((i) => ({ ...i })),
      { baseIds: new Set([VS2247_NIGHT_OUT]), images: new Map() },
      new Map(),
    );
    const o = VS2247_ORDER;
    const { container } = render(
      <PaymentPanel
        view={view({
          ...recap,
          subtotal: o.subtotal,
          grossSubtotal: o.gross_subtotal,
          saleBreakdown: [...o.sale_breakdown],
          shippingFee: o.shipping_fee,
          total: o.total,
        })}
        token="tok"
      />,
    );

    const rows = [...container.querySelectorAll("#order-recap-body > ul > li")];
    expect(rows.map((li) => li.querySelector("p")?.textContent)).toEqual([
      "Blanche",
      "Aventus",
      "Goddess EDP",
      "Oud Wood",
      "NIGHT OUT багц",
      "NIGHT OUT багц",
      "Glacial Essence",
      "Homme intense",
      "My Way",
    ]);
    // Багцын гишүүд нэрийн доор, ml давтахгүй.
    expect(rows[4].textContent).toContain("2ml × 1");
    expect(rows[4].textContent).toContain(
      "• Rabanne — Invictus Victory elixir",
    );
    expect(rows[4].textContent).toContain("69,000₮");
    expect(rows[5].textContent).toContain("260,000₮");
    // Хямдралтай дан бараа үндсэн үнээр.
    expect(rows[2].textContent).toContain("78,000₮");
    // Бэлэг — дүнгийн оронд «Бэлэг».
    for (const li of rows.slice(6)) {
      expect(li.textContent).toContain("Бэлэг");
      expect(li.textContent).not.toContain("₮");
    }
    // Мөрүүдийн нийлбэр = «Нийт үндсэн үнэ».
    const amount = (li: Element) =>
      Number(
        [...li.querySelectorAll("span")]
          .map((s) => s.textContent ?? "")
          .find((t) => /^[\d,]+₮$/.test(t))
          ?.replace(/[^\d]/g, "") ?? 0,
      );
    expect(rows.reduce((n, li) => n + amount(li), 0)).toBe(VS2247_BASE_TOTAL);
    expect(screen.getByText("Нийт үндсэн дүн").nextSibling?.textContent).toBe(
      "776,000₮",
    );
  });

  it("stays out of the way for an order with no lines on file", () => {
    render(
      <PaymentPanel view={view({ lines: [], entries: [] })} token="tok" />,
    );
    expect(screen.queryByText("Захиалга")).toBeNull();
  });
});

describe("resolved states", () => {
  it("confirms a paid order with its delivery day", () => {
    render(<PaymentPanel view={view({ paid: true })} token="tok" />);
    expect(
      screen.getByRole("heading", { level: 1, name: "Төлбөр баталгаажлаа" }),
    ).toBeTruthy();
    // Компакт толгой: «VS-1042 · Хүргэлт: 9 сарын 9».
    const sub = screen.getByText(/Хүргэлт: 9 сарын 9/);
    expect(sub.textContent).toContain("VS-1042");
    // «Захиалгаа харах» товчтой давхардсан тайлбар байхгүй.
    expect(screen.queryByText(/хэсгээс харна уу/)).toBeNull();
    // Nothing to pay any more.
    expect(screen.queryByAltText("QPay QR код")).toBeNull();
    // Зочин / эзэн биш — хувийн хэсэггүй, ерөнхий товчнууд.
    expect(screen.queryByRole("progressbar")).toBeNull();
    expect(screen.getByRole("link", { name: "Захиалгаа харах" })).toBeTruthy();
  });

  it("shows the owner's rewards under the heading, tier progress and review link", () => {
    render(
      <PaymentPanel
        view={view({
          paid: true,
          rewards: {
            points: 1990,
            spins: 1,
            coupon: { code: "VS10", label: "10%", endsAt: null },
          },
          reviewPoints: 500,
          owner: {
            orderId: "ord-1",
            tier: { before: 300_000, added: 199_000 },
          },
        })}
        token="tok"
      />,
    );
    const panel = screen.getByRole("region", {
      name: "Танд нээгдсэн урамшуулал",
    });
    expect(panel.textContent).toContain("Хүрдний 1 эрх");
    expect(panel.textContent).toContain("+1,990 V point");
    expect(panel.textContent).toContain("10%-ийн купон");
    // Код, нэмэлт тайлбар энэ дэлгэцэнд байхгүй.
    expect(panel.textContent).not.toContain("VS10");
    expect(panel.textContent).not.toContain("бэлэг хожоорой");
    expect(panel.textContent).not.toContain("Дансанд орлоо");
    const wheel = screen.getByRole("link", { name: "Азын хүрд эргүүлэх" });
    expect(wheel.getAttribute("href")).toBe("/lucky-wheel");
    // Хүрдний эрх авсан бол хуудасны ганц үндсэн товч нь хүрд.
    expect(wheel.className).toContain("bg-cta");
    expect(
      screen.getByRole("link", { name: "Дансаа харах" }).className,
    ).not.toContain("bg-cta");
    expect(
      screen.getByRole("link", { name: "Дансаа харах" }).getAttribute("href"),
    ).toBe("/account/loyalty");
    expect(
      screen.getByRole("link", { name: "Купон харах" }).getAttribute("href"),
    ).toBe("/account/coupons");
    const review = screen.getByRole("link", { name: "Сэтгэгдэл бичих" });
    expect(review.getAttribute("href")).toBe("/account/orders/ord-1#review");
    expect(review.className).not.toContain("bg-primary");
    const bar = screen.getByRole("progressbar", { name: "Түвшний явц" });
    // (499,000 − 0) / 1,000,000 → 50%
    expect(bar.getAttribute("aria-valuenow")).toBe("50");
    expect(screen.getByText("501,000₮")).toBeTruthy();
  });

  it("shows only what was actually granted — no block when nothing was", () => {
    const { unmount } = render(
      <PaymentPanel
        view={view({
          paid: true,
          rewards: { points: 430, spins: 0, coupon: null },
          owner: { orderId: "o", tier: null },
        })}
        token="tok"
      />,
    );
    expect(screen.getByText("+430 V point")).toBeTruthy();
    expect(screen.queryByText(/Хүрдний/)).toBeNull();
    expect(
      screen.queryByRole("link", { name: "Азын хүрд эргүүлэх" }),
    ).toBeNull();
    expect(screen.queryByText(/купон/)).toBeNull();
    unmount();

    render(
      <PaymentPanel
        view={view({
          paid: true,
          rewards: { points: 0, spins: 0, coupon: null },
        })}
        token="tok"
      />,
    );
    expect(screen.queryByText("Танд нээгдсэн урамшуулал")).toBeNull();
  });

  it("gift card: the buyer sees rewards and tier progress too", () => {
    render(
      <PaymentPanel
        view={view({
          paid: true,
          total: 300_000,
          deliverOn: null,
          rewards: {
            points: 3_000,
            spins: 3,
            coupon: { code: "VS10", label: "10%", endsAt: null },
          },
          owner: { orderId: "o", tier: { before: 0, added: 300_000 } },
          giftCard: {
            recipientName: "Болд",
            recipientEmail: "bold@example.com",
            sendAt: null,
            sentAt: "2026-12-21T01:00:00Z",
          },
        })}
        token="tok"
      />,
    );
    const panel = screen.getByRole("region", {
      name: "Танд нээгдсэн урамшуулал",
    });
    expect(panel.textContent).toContain("Хүрдний 3 эрх");
    expect(panel.textContent).toContain("+3,000 V point");
    expect(
      screen.getByRole("progressbar", { name: "Түвшний явц" }),
    ).toBeTruthy();
    expect(screen.getByText("Бэлгийн карт · 300,000₮")).toBeTruthy();
    // «Картаа харах» нэг л удаа — илгээлтийн хэсэгт.
    expect(screen.getAllByRole("link", { name: "Картаа харах" })).toHaveLength(
      1,
    );
    // Хүлээн авагчийн нэр толгойд гарахгүй.
    expect(screen.queryByText(/Болд/)).toBeNull();
  });

  it.each([
    [{ kind: "sending" }, "Имэйл илгээж байна", /Энэ хуудсыг хааж болно/],
    [
      { kind: "sent", at: "2026-12-21T01:00:00Z" },
      "s***@gmail.com руу илгээсэн",
      null,
    ],
    [
      { kind: "scheduled", at: "2026-12-22T01:00:00Z" },
      "12 сарын 22, 09:00-д илгээнэ",
      null,
    ],
    [
      { kind: "retrying" },
      "Имэйл илгээхэд түр саатлаа",
      /Та одоохондоо юу ч хийх шаардлагагүй/,
    ],
    [{ kind: "failed" }, "Имэйл илгээж чадсангүй", /хаягаа шалгаад/],
    [
      { kind: "unknown" },
      "Илгээлтийн төлвийг «Картаа харах»-аас шалгана уу",
      null,
    ],
  ] as const)("gift card send status %o", (sendStatus, title, note) => {
    render(
      <PaymentPanel
        view={view({
          paid: true,
          deliverOn: null,
          giftCard: {
            recipientName: "Болд",
            recipientEmail: "sara@gmail.com",
            recipientEmailMasked: "s***@gmail.com",
            sendAt: null,
            sentAt: null,
            sendStatus,
          },
        })}
        token="tok"
      />,
    );
    const status = screen.getByRole("status");
    expect(status.textContent).toBe(title);
    expect(screen.queryByText(/Хүрсэн/)).toBeNull();
    // Бүтэн хаяг энэ дэлгэцэнд гарахгүй.
    expect(screen.queryByText(/sara@gmail\.com/)).toBeNull();
    if (note) expect(screen.getByText(note)).toBeTruthy();
  });

  it("explains a cancelled order rather than offering the QR", () => {
    render(<PaymentPanel view={view({ cancelled: true })} token="tok" />);
    expect(screen.getByText("Захиалга цуцлагдсан")).toBeTruthy();
    expect(screen.queryByAltText("QPay QR код")).toBeNull();
    expect(screen.queryByRole("link", { name: /аппаар төлөх/ })).toBeNull();
  });
});

describe("PaymentPanel — leaving an unpaid order (0124)", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    routerPush.mockReset();
  });

  it("offers «Дараа захиалахаар хадгалах» only to a signed-in customer's order", () => {
    const { unmount } = render(<PaymentPanel view={view()} token="tok" />);
    expect(
      screen.getByRole("button", { name: "Дараа захиалахаар хадгалах" }),
    ).toBeTruthy();
    // «Устгах» хасагдсан (клиент, 2026-12-10).
    expect(screen.queryByRole("button", { name: "Устгах" })).toBeNull();
    unmount();

    render(
      <PaymentPanel view={view({ canSaveForLater: false })} token="tok" />,
    );
    expect(
      screen.queryByRole("button", { name: "Дараа захиалахаар хадгалах" }),
    ).toBeNull();
  });

  it("moves the order to saved checkouts and leaves for the order list", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ ok: true }), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetchMock);
    render(<PaymentPanel view={view()} token="tok" />);

    await userEvent.click(
      screen.getByRole("button", { name: "Дараа захиалахаар хадгалах" }),
    );

    expect(fetchMock).toHaveBeenCalledWith(
      "/api/payments/abandon",
      expect.objectContaining({
        body: JSON.stringify({ token: "tok", saveForLater: true }),
      }),
    );
    expect(routerPush).toHaveBeenCalledWith("/account/orders?tab=saved");
  });

  it("counts down to the payment deadline", async () => {
    // Нөөц 35 минут, хэрэглэгчид 30 — 10 минутын дараа дуусах нөөц = 5:00.
    const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString();
    render(<PaymentPanel view={view({ expiresAt })} token="tok" />);
    expect(await screen.findByLabelText(/^(5:00|4:59) үлдсэн$/)).toBeTruthy();
  });

  it("hides the QR once the payment window has passed", async () => {
    // Нөөц 3 минутын дараа дуусна — хэрэглэгчийн 30 минут аль хэдийн өнгөрсөн.
    const expiresAt = new Date(Date.now() + 3 * 60_000).toISOString();
    render(<PaymentPanel view={view({ expiresAt })} token="tok" />);
    expect(await screen.findByText("Төлбөрийн хугацаа дууссан")).toBeTruthy();
    expect(screen.queryByAltText("QPay QR код")).toBeNull();
    expect(screen.queryByText("Автомат шалгалт зогслоо")).toBeNull();
  });

  it("switches to the paid state when the server finds the money first", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(JSON.stringify({ paid: true }), { status: 200 }),
        ),
    );
    render(<PaymentPanel view={view()} token="tok" />);

    await userEvent.click(
      screen.getByRole("button", { name: "Дараа захиалахаар хадгалах" }),
    );

    expect(await screen.findByText("Төлбөр баталгаажлаа")).toBeTruthy();
    expect(routerPush).not.toHaveBeenCalled();
  });
});

/**
 * «Дараа захиалахаар хадгалах» → «Миний захиалга» → Safari back-swipe
 * (2026-12-21, бодит iPhone). Router cache нь хуудсыг хуучин `view`-тэй
 * (төлбөр хүлээж буй) дахин mount хийдэг байсан: таймер, апп, QR, mock товч
 * гарч, дахин хадгалахад «төлбөрөө төлнө үү» гэж худал хэлдэг байв.
 */
describe("PaymentPanel — back to a page whose order was already saved", () => {
  const STALE_KEY = "vonscent-abandoned-tok";

  function stubFetch(
    handler: (url: string, init?: RequestInit) => [unknown, number],
  ) {
    const fn = vi.fn(async (url: string, init?: RequestInit) => {
      const [body, status] = handler(url, init);
      return new Response(JSON.stringify(body), { status });
    });
    vi.stubGlobal("fetch", fn);
    return fn;
  }

  afterEach(() => {
    sessionStorage.clear();
    vi.unstubAllGlobals();
    routerPush.mockReset();
  });

  it("marks the tab when the save succeeds", async () => {
    stubFetch(() => [{ ok: true }, 200]);
    render(<PaymentPanel view={view()} token="tok" />);
    await userEvent.click(
      screen.getByRole("button", { name: "Дараа захиалахаар хадгалах" }),
    );
    expect(sessionStorage.getItem(STALE_KEY)).toBe("1");
  });

  it("re-reads the order before showing any payment action, then points to the saved tab", async () => {
    sessionStorage.setItem(STALE_KEY, "1");
    const fetchMock = stubFetch(() => [
      { paid: false, cancelled: true, saved: true },
      200,
    ]);
    render(
      <PaymentPanel
        view={view({
          mock: true,
          expiresAt: new Date(Date.now() + 30 * 60_000).toISOString(),
        })}
        token="tok"
      />,
    );
    // Шалгаж байх зуур QR, mock, хадгалах товч харагдахгүй.
    expect(screen.queryByAltText("QPay QR код")).toBeNull();
    expect(screen.queryByRole("button", { name: /mock/ })).toBeNull();

    expect(
      await screen.findByText("Дараа захиалахаар хадгалсан байна"),
    ).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith("/api/payments/status?token=tok");
    expect(
      screen
        .getByRole("link", { name: "Хадгалсан захиалгаа харах" })
        .getAttribute("href"),
    ).toBe("/account/orders?tab=saved");
    expect(screen.queryByAltText("QPay QR код")).toBeNull();
    expect(screen.queryByRole("button", { name: /mock/ })).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Дараа захиалахаар хадгалах" }),
    ).toBeNull();
    expect(screen.queryByText(/төлбөрөө төлнө үү/)).toBeNull();
    expect(screen.queryByText(/үлдсэн$/)).toBeNull();
  });

  it("does not claim «saved» when the saved entry is gone", async () => {
    sessionStorage.setItem(STALE_KEY, "1");
    stubFetch(() => [{ paid: false, cancelled: true, saved: false }, 200]);
    render(<PaymentPanel view={view()} token="tok" />);
    expect(await screen.findByText("Захиалга цуцлагдсан")).toBeTruthy();
    expect(screen.queryByText(/хадгалсан байна/)).toBeNull();
  });

  it("falls back to the normal page when the order is in fact still pending", async () => {
    sessionStorage.setItem(STALE_KEY, "1");
    stubFetch(() => [{ paid: false }, 200]);
    render(<PaymentPanel view={view()} token="tok" />);
    expect(
      await screen.findByRole("button", { name: "Дараа захиалахаар хадгалах" }),
    ).toBeTruthy();
  });

  it("does not check on mount for a page nobody left (normal flow)", () => {
    const fetchMock = stubFetch(() => [{ paid: false }, 200]);
    render(<PaymentPanel view={view({ mock: true })} token="tok" />);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(
      screen.getByRole("button", { name: /Төлбөр баталгаажуулах \(mock\)/ }),
    ).toBeTruthy();
  });

  it("server-rendered reload of a saved order shows the saved state", () => {
    render(
      <PaymentPanel
        view={view({ cancelled: true, savedForLater: true, invoice: null })}
        token="tok"
      />,
    );
    expect(screen.getByText("Дараа захиалахаар хадгалсан байна")).toBeTruthy();
  });

  it("a second save on a stale page creates nothing and shows the saved state", async () => {
    const fetchMock = stubFetch((url) =>
      url === "/api/payments/abandon"
        ? [{ error: "NOT_PENDING", cancelled: true, saved: true }, 409]
        : [{ paid: false }, 200],
    );
    render(<PaymentPanel view={view()} token="tok" />);
    await userEvent.click(
      screen.getByRole("button", { name: "Дараа захиалахаар хадгалах" }),
    );
    expect(
      await screen.findByText("Дараа захиалахаар хадгалсан байна"),
    ).toBeTruthy();
    expect(screen.queryByText(/хадгалах боломжгүй/)).toBeNull();
    expect(routerPush).not.toHaveBeenCalled();
    expect(
      fetchMock.mock.calls.filter(([u]) => u === "/api/payments/abandon"),
    ).toHaveLength(1);
  });

  it("mock confirm on a saved order resolves to the saved state, not «Симуляц бүтсэнгүй»", async () => {
    stubFetch((url) =>
      url === "/api/payments/qpay/mock/confirm"
        ? [{ error: "ORDER_CANCELLED" }, 409]
        : [{ paid: false, cancelled: true, saved: true }, 200],
    );
    render(<PaymentPanel view={view({ mock: true })} token="tok" />);
    await userEvent.click(
      screen.getByRole("button", { name: /Төлбөр баталгаажуулах \(mock\)/ }),
    );
    expect(
      await screen.findByText("Дараа захиалахаар хадгалсан байна"),
    ).toBeTruthy();
    expect(screen.queryByText("Симуляц бүтсэнгүй.")).toBeNull();
  });

  it("re-reads on a bfcache restore (pageshow.persisted)", async () => {
    const fetchMock = stubFetch(() => [
      { paid: false, cancelled: true, saved: true },
      200,
    ]);
    render(<PaymentPanel view={view()} token="tok" />);
    expect(fetchMock).not.toHaveBeenCalled();
    const ev = new Event("pageshow") as PageTransitionEvent;
    Object.defineProperty(ev, "persisted", { value: true });
    window.dispatchEvent(ev);
    expect(
      await screen.findByText("Дараа захиалахаар хадгалсан байна"),
    ).toBeTruthy();
  });
});

describe("PaymentPanel — paid header vs the site header title", () => {
  it("only the confirmed state asks the site header to drop «Төлбөр»", () => {
    const { container, unmount } = render(
      <PaymentPanel view={view()} token="tok" />,
    );
    expect(container.querySelector("[data-no-header-title]")).toBeNull();
    unmount();

    const goods = render(
      <PaymentPanel view={view({ paid: true })} token="tok" />,
    );
    expect(
      goods.container.querySelector("[data-no-header-title]"),
    ).toBeTruthy();
  });

  it("uses the V point coin, not a generic icon, for granted points", () => {
    render(
      <PaymentPanel
        view={view({
          paid: true,
          rewards: { points: 500, spins: 0, coupon: null },
        })}
        token="tok"
      />,
    );
    const panel = screen.getByRole("region", {
      name: "Танд нээгдсэн урамшуулал",
    });
    const svg = panel.querySelector("svg");
    expect(svg?.getAttribute("viewBox")).toBe("0 0 32 32");
    expect(svg?.getAttribute("class")).toContain("text-gold");
    expect(panel.querySelector(".lucide-coins")).toBeNull();
  });
});
