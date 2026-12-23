import type * as React from "react";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({ isSupabaseConfigured: true }));

import { bestOffer, couponBase, useCoupon } from "./use-coupon";
import { useCart, type CartExtra, type CartItem } from "@/features/cart/store";
import { FeatureFlagsProvider } from "@/components/feature-flags";

/** Хариулт бүрийг URL-аар нь салгаж буцаадаг fetch mock. */
function mockFetch(
  handler: (url: string, body: Record<string, unknown>) => unknown,
) {
  const fetchMock = vi.fn(async (url: string, init?: RequestInit) => ({
    ok: true,
    json: async () =>
      handler(url, init?.body ? JSON.parse(String(init.body)) : {}),
  }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

describe("useCoupon", () => {
  beforeEach(() => {
    useCart.setState({
      items: [],
      collections: [],
      excludedItems: [],
      excludedCollections: [],
      coupon: null,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("stores the code and discount the server returns", async () => {
    mockFetch((url) =>
      url.includes("validate")
        ? { valid: true, code: "SALE10", discount: 3000, pct: 10 }
        : { coupons: [] },
    );

    const { result } = renderHook(() => useCoupon(30000));
    await result.current.apply("sale10");

    await waitFor(() =>
      expect(useCart.getState().coupon).toEqual({
        code: "SALE10",
        discount: 3000,
        pct: 10,
        base: 30000,
        excluded: [],
      }),
    );
  });

  it("uses the typed code when handed a click event instead", async () => {
    mockFetch((url, body) =>
      url.includes("validate")
        ? { valid: true, code: String(body.code).toUpperCase(), discount: 3000 }
        : { coupons: [] },
    );

    const { result } = renderHook(() => useCoupon(30000));
    act(() => result.current.setCode("sale10"));
    await act(() => result.current.apply({ type: "click" }));

    expect(useCart.getState().coupon?.code).toBe("SALE10");
  });

  it("refreshes a discount that went stale when the cart changed", async () => {
    // 10% купон: 30,000₮ дээр 3,000₮ байсан нь 50,000₮ дээр 5,000₮ болно.
    mockFetch((url, body) =>
      url.includes("validate")
        ? {
            valid: true,
            code: "SALE10",
            discount: Math.round(Number(body.subtotal) * 0.1),
          }
        : { coupons: [] },
    );
    useCart.setState({ coupon: { code: "SALE10", discount: 3000 } });

    const { rerender } = renderHook(({ sum }) => useCoupon(sum), {
      initialProps: { sum: 50000 },
    });
    rerender({ sum: 50000 });

    await waitFor(() => expect(useCart.getState().coupon?.discount).toBe(5000));
  });

  it("drops a coupon the cart no longer qualifies for, and says why", async () => {
    mockFetch((url) =>
      url.includes("validate")
        ? {
            valid: false,
            discount: 0,
            message: "Захиалгын дүн хүрэхгүй байна.",
          }
        : { coupons: [] },
    );
    useCart.setState({ coupon: { code: "SALE10", discount: 3000 } });

    const { result } = renderHook(() => useCoupon(5000));

    await waitFor(() => expect(useCart.getState().coupon).toBeNull());
    expect(result.current.message).toBe("Захиалгын дүн хүрэхгүй байна.");
  });

  it("drops a coupon below its minimum quietly — the nudge under the field explains it", async () => {
    mockFetch((url) =>
      url.includes("validate")
        ? {
            valid: false,
            discount: 0,
            reason: "MIN_SUBTOTAL",
            message: "Энэ купон 100,000₮-өөс дээш захиалгад хэрэглэгдэнэ.",
          }
        : { coupons: [] },
    );
    useCart.setState({ coupon: { code: "MIN100", discount: 5000 } });

    const { result } = renderHook(() => useCoupon(35000));

    await waitFor(() => expect(useCart.getState().coupon).toBeNull());
    expect(result.current.message).toBeNull();
  });

  it("re-picks the best fit when the coupon it chose stops qualifying", async () => {
    const offer = (
      code: string,
      discount: number,
      min: number,
      sub: number,
    ) => ({
      id: code,
      code,
      type: "fixed" as const,
      value: discount,
      discount: sub >= min ? discount : 0,
      minSubtotal: min,
      maxDiscount: null,
      endsAt: null,
      personal: true,
      eligible: sub >= min,
      shortfall: Math.max(0, min - sub),
    });
    const offersAt = (sub: number) => [
      offer("BIG", 10000, 100000, sub),
      offer("SMALL", 2000, 0, sub),
    ];
    mockFetch((url, body) => {
      const sub = Number(body.subtotal);
      if (url.includes("available")) return { coupons: offersAt(sub) };
      const o = offersAt(sub).find((x) => x.code === body.code)!;
      return o.eligible
        ? { valid: true, code: o.code, discount: o.discount }
        : { valid: false, discount: 0, reason: "MIN_SUBTOTAL" };
    });

    const { result, rerender } = renderHook(
      ({ sub }) => useCoupon(sub, { autoPickBest: true }),
      { initialProps: { sub: 144000 } },
    );
    await waitFor(() => expect(useCart.getState().coupon?.code).toBe("BIG"));

    // Сагсаа засаж 100k-аас доош болгов.
    rerender({ sub: 35000 });
    await waitFor(() => expect(useCart.getState().coupon?.code).toBe("SMALL"));
    expect(result.current.message).toBeNull();
    expect(result.current.autoApplied).toBe(true);
  });

  it("never shows a discount larger than the subtotal", () => {
    useCart.setState({ coupon: { code: "BIG", discount: 90000 } });
    const { result } = renderHook(() => useCoupon(10000));
    expect(result.current.discount).toBe(10000);
  });

  it("keeps asking for offers while a coupon is applied, so it can be swapped", async () => {
    const fetchMock = mockFetch((url) =>
      url.includes("validate")
        ? { valid: true, code: "SALE10", discount: 3000 }
        : { coupons: [offerJson({ code: "WHEEL5", discount: 1500 })] },
    );
    useCart.setState({ coupon: { code: "SALE10", discount: 3000 } });

    const { result } = renderHook(() => useCoupon(30000));
    await waitFor(() => expect(result.current.offers).toHaveLength(1));
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).includes("available")),
    ).toBe(true);
  });
});

function offerJson(over: Record<string, unknown> = {}) {
  return {
    id: over.code ?? "C1",
    code: "C1",
    type: "percent",
    value: 5,
    discount: 1500,
    minSubtotal: 0,
    maxDiscount: null,
    eligible: true,
    shortfall: 0,
    endsAt: null,
    personal: true,
    ...over,
  };
}

describe("bestOffer", () => {
  it("picks the biggest usable saving, the earliest one on a tie", () => {
    const offers = [
      offerJson({ code: "A", discount: 3000 }),
      offerJson({ code: "B", discount: 9000 }),
      offerJson({ code: "C", discount: 9000 }),
      offerJson({ code: "D", discount: 20000, eligible: false }),
    ] as never[];
    expect(bestOffer(offers)?.code).toBe("B");
    expect(bestOffer([])).toBeNull();
  });
});

describe("useCoupon · autoPickBest", () => {
  beforeEach(() => {
    sessionStorage.clear();
    useCart.setState({
      items: [],
      collections: [],
      excludedItems: [],
      excludedCollections: [],
      coupon: null,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const OFFERS = [
    offerJson({ code: "SMALL", discount: 3000 }),
    offerJson({ code: "BIG", discount: 24420 }),
  ];

  function serve() {
    return mockFetch((url, body) =>
      url.includes("validate")
        ? {
            valid: true,
            code: body.code,
            discount: OFFERS.find((o) => o.code === body.code)?.discount ?? 0,
            // Хувийн купон — `/api/coupons/validate` хувийг буцаана (0199).
            pct: OFFERS.find((o) => o.code === body.code)?.value ?? null,
          }
        : { coupons: OFFERS },
    );
  }

  it("applies the biggest saving on its own", async () => {
    serve();
    const { result } = renderHook(() =>
      useCoupon(244200, { autoPickBest: true }),
    );
    await waitFor(() =>
      expect(useCart.getState().coupon).toEqual({
        code: "BIG",
        discount: 24420,
        // Хувийн купон — тооцооны «Купон (5%)» мөрөнд.
        pct: 5,
        base: expect.any(Number),
        excluded: [],
      }),
    );
    expect(result.current.autoApplied).toBe(true);
    expect(result.current.discount).toBe(24420);
  });

  it("respects a coupon already brought from the cart", async () => {
    serve();
    useCart.setState({ coupon: { code: "SMALL", discount: 3000 } });
    const { result } = renderHook(() =>
      useCoupon(244200, { autoPickBest: true }),
    );
    await waitFor(() => expect(result.current.offers).toHaveLength(2));
    expect(useCart.getState().coupon?.code).toBe("SMALL");
    expect(result.current.autoApplied).toBe(false);
  });

  it("does not put back a coupon the customer removed", async () => {
    serve();
    const first = renderHook(() => useCoupon(244200, { autoPickBest: true }));
    await waitFor(() => expect(useCart.getState().coupon?.code).toBe("BIG"));
    first.result.current.clear();
    await waitFor(() => expect(useCart.getState().coupon).toBeNull());
    first.unmount();

    // Хуудсыг дахин ачаалсантай адил — шинэ mount.
    const again = renderHook(() => useCoupon(244200, { autoPickBest: true }));
    await waitFor(() => expect(again.result.current.offers).toHaveLength(2));
    expect(useCart.getState().coupon).toBeNull();
  });

  it("stays off unless asked for", async () => {
    serve();
    const { result } = renderHook(() => useCoupon(244200));
    await waitFor(() => expect(result.current.offers).toHaveLength(2));
    expect(useCart.getState().coupon).toBeNull();
  });
});

/** Сагсны нэмэлт барааны мөр — тестэд хэрэгтэй талбарууд л. */
function extra(id: string, unitPrice: number, qty = 1): CartExtra {
  return {
    key: id,
    extraVariantId: id,
    extraId: `e-${id}`,
    slug: id,
    name: id,
    label: "",
    categoryName: "Шилтэй ус",
    mode: "local_quantity",
    unitPrice,
    qty,
    image: null,
  };
}

/** Зөвхөн нэмэлт бараатай сагс. */
const lines = (extras: CartExtra[]) => ({ items: [], collections: [], extras });
/** 50,000₮ декант + өгсөн нэмэлт бараа — купонд хамрагдах мөртэй сагс. */
const DECANT: CartItem = {
  key: "v10",
  productId: "p1",
  slug: "p1",
  name: "Декант",
  brand: "B",
  variantId: "v10",
  ml: 10,
  unitPrice: 50000,
  image: null,
  qty: 1,
};
const mixed = (extras: CartExtra[]) => ({
  items: [DECANT],
  collections: [],
  extras,
});

// 0238: бүтэн (лацтай) үнэртэн купонд хамрагдахгүй.
describe("couponBase", () => {
  it("is the whole subtotal when nothing is excluded", () => {
    expect(couponBase(350000, [extra("sealed", 300000)], undefined)).toBe(
      350000,
    );
    expect(couponBase(350000, [extra("sealed", 300000)], [])).toBe(350000);
  });

  it("leaves the excluded lines out, by quantity", () => {
    expect(
      couponBase(
        650000,
        [extra("sealed", 300000, 2), extra("box", 20000)],
        ["sealed"],
      ),
    ).toBe(50000);
  });

  it("never goes below zero", () => {
    expect(couponBase(300000, [extra("sealed", 300000)], ["sealed"])).toBe(0);
  });
});

describe("useCoupon · full bottles (0238)", () => {
  beforeEach(() => {
    useCart.setState({
      items: [],
      collections: [],
      extras: [],
      excludedItems: [],
      excludedCollections: [],
      excludedExtras: [],
      coupon: null,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("sends the extras lines and takes the percent off the eligible part only", async () => {
    const sealed = extra("sealed", 300000);
    const fetchMock = mockFetch((url) =>
      url.includes("validate")
        ? {
            valid: true,
            code: "TEN",
            discount: 5000,
            pct: 10,
            base: 50000,
            excludedVariantIds: ["sealed"],
          }
        : { coupons: [], excludedVariantIds: ["sealed"] },
    );

    // 300,000₮ бүтэн сав + 50,000₮ декант.
    const { result } = renderHook(() =>
      useCoupon(350000, { cart: mixed([sealed]) }),
    );
    await act(() => result.current.apply("ten"));

    const validateCall = fetchMock.mock.calls.find(([u]) =>
      String(u).includes("validate"),
    )!;
    expect(JSON.parse(String(validateCall[1]?.body))).toEqual({
      code: "ten",
      subtotal: 350000,
      cart: {
        items: [{ productId: "p1", variantId: "v10", ml: 10, qty: 1 }],
        collections: [],
        extras: [{ extraVariantId: "sealed", qty: 1 }],
      },
    });
    await waitFor(() => expect(result.current.discount).toBe(5000));
    expect(result.current.eligibleSubtotal).toBe(50000);
  });

  it("keeps the discount when only the full bottle's quantity changes", async () => {
    mockFetch((url, body) => {
      const extras = ((body.cart as { extras?: { qty: number }[] })?.extras ??
        []) as { qty: number }[];
      const out = extras.reduce((n, e) => n + 300000 * e.qty, 0);
      const base = Number(body.subtotal) - out;
      return url.includes("validate")
        ? {
            valid: true,
            code: "TEN",
            discount: Math.floor(base * 0.1),
            pct: 10,
            base,
            excludedVariantIds: ["sealed"],
          }
        : { coupons: [], excludedVariantIds: ["sealed"] };
    });
    useCart.setState({
      coupon: {
        code: "TEN",
        discount: 5000,
        pct: 10,
        base: 50000,
        excluded: ["sealed"],
      },
    });

    const { result, rerender } = renderHook(
      ({ qty }) =>
        useCoupon(50000 + 300000 * qty, {
          cart: mixed([extra("sealed", 300000, qty)]),
        }),
      { initialProps: { qty: 1 } },
    );
    expect(result.current.discount).toBe(5000);

    // Бүтэн савыг 2 болгоход — шууд бодолт ч, дахин шалгалт ч 5,000₮.
    rerender({ qty: 2 });
    expect(result.current.discount).toBe(5000);
    await waitFor(() => expect(useCart.getState().coupon?.base).toBe(50000));
    expect(result.current.discount).toBe(5000);
  });

  it("recomputes when an eligible line changes next to a full bottle", async () => {
    mockFetch((url, body) => {
      const base = Number(body.subtotal) - 300000;
      return url.includes("validate")
        ? {
            valid: true,
            code: "TEN",
            discount: Math.floor(base * 0.1),
            pct: 10,
            base,
            excludedVariantIds: ["sealed"],
          }
        : { coupons: [], excludedVariantIds: ["sealed"] };
    });
    useCart.setState({
      coupon: {
        code: "TEN",
        discount: 5000,
        pct: 10,
        base: 50000,
        excluded: ["sealed"],
      },
    });
    const sealed = mixed([extra("sealed", 300000)]);
    const { result, rerender } = renderHook(
      ({ sum }) => useCoupon(sum, { cart: sealed }),
      { initialProps: { sum: 350000 } },
    );

    // Декант 50,000 → 80,000₮: 10% нь 8,000₮, бүтэн савнаас 0₮.
    rerender({ sum: 380000 });
    expect(result.current.discount).toBe(8000);
    await waitFor(() =>
      expect(useCart.getState().coupon).toMatchObject({
        discount: 8000,
        base: 80000,
      }),
    );
  });

  it("shows the server's discount when the cart's prices are stale", async () => {
    // Сагсанд хайрцаг 50,000₮, сервер 60,000₮ гэж бодсон → 6,000₮.
    mockFetch((url) =>
      url.includes("validate")
        ? {
            valid: true,
            code: "TEN",
            discount: 6000,
            pct: 10,
            base: 60000,
            excludedVariantIds: ["sealed"],
          }
        : { coupons: [], excludedVariantIds: ["sealed"] },
    );
    const { result } = renderHook(() =>
      useCoupon(350000, {
        cart: mixed([extra("sealed", 300000), extra("box", 50000)]),
      }),
    );
    await act(() => result.current.apply("ten"));
    // Шууд бодолт (50,000 × 10%) биш — серверийн дүн, place_order-той ижил.
    await waitFor(() => expect(result.current.discount).toBe(6000));
    expect(useCart.getState().coupon?.base).toBe(50000);
  });

  it("caps a fixed coupon at the eligible part", async () => {
    // 300,000₮ бүтэн сав + 8,000₮ декант, 10,000₮ купон → 8,000₮.
    useCart.setState({
      coupon: {
        code: "FIX10",
        discount: 8000,
        pct: null,
        base: 8000,
        excluded: ["sealed"],
      },
    });
    mockFetch((url) =>
      url.includes("validate")
        ? {
            valid: true,
            code: "FIX10",
            discount: 8000,
            pct: null,
            base: 8000,
            excludedVariantIds: ["sealed"],
          }
        : { coupons: [], excludedVariantIds: ["sealed"] },
    );
    const { result } = renderHook(() =>
      useCoupon(308000, { cart: mixed([extra("sealed", 300000)]) }),
    );
    expect(result.current.discount).toBe(8000);
  });

  it("drops the coupon with a clear message once only full bottles remain", async () => {
    mockFetch((url) =>
      url.includes("validate")
        ? {
            valid: false,
            discount: 0,
            reason: "NO_ELIGIBLE_ITEMS",
            message: "Энэ купон сагсан дахь бараанд үйлчлэхгүй.",
          }
        : { coupons: [], excludedVariantIds: ["sealed"] },
    );
    useCart.setState({
      coupon: {
        code: "TEN",
        discount: 5000,
        pct: 10,
        base: 50000,
        excluded: ["sealed"],
      },
    });

    const { result } = renderHook(() =>
      useCoupon(300000, { cart: mixed([extra("sealed", 300000)]) }),
    );
    // Шууд бодолт ч бүтэн савнаас хасахгүй.
    expect(result.current.discount).toBe(0);
    await waitFor(() => expect(useCart.getState().coupon).toBeNull());
    expect(result.current.message).toBe(
      "Энэ купон сагсан дахь бараанд үйлчлэхгүй.",
    );
  });
});

describe("useCoupon · checkout with only full bottles (0238)", () => {
  const STORED = { code: "TEN", discount: 30000, pct: 10, base: 300000 };
  const flagOn = ({ children }: { children: React.ReactNode }) => (
    <FeatureFlagsProvider enabled={["coupon_sealed_exclusion"]}>
      {children}
    </FeatureFlagsProvider>
  );

  beforeEach(() => {
    useCart.setState({
      items: [],
      collections: [],
      extras: [],
      excludedItems: [],
      excludedCollections: [],
      excludedExtras: [],
      coupon: STORED,
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("hides the coupon at once for a buy-now full bottle while the flag is on", () => {
    mockFetch(() => new Promise(() => {}));
    const sealed = { ...extra("sealed", 300000), sealed: true };
    const { result } = renderHook(
      () => useCoupon(300000, { cart: lines([sealed]) }),
      { wrapper: flagOn },
    );
    expect(result.current.noEligibleLines).toBe(true);
    expect(result.current.discount).toBe(0);
    expect(result.current.eligibleSubtotal).toBe(0);
  });

  it("ignores the line's own mark while the flag is off", () => {
    mockFetch(() => new Promise(() => {}));
    const sealed = { ...extra("sealed", 300000), sealed: true };
    const { result } = renderHook(() =>
      useCoupon(300000, { cart: lines([sealed]) }),
    );
    expect(result.current.noEligibleLines).toBe(false);
    expect(result.current.discount).toBe(30000);
  });

  it("hides it for an old cart line once the server names it excluded", async () => {
    mockFetch((url) =>
      url.includes("available")
        ? { coupons: [], excludedVariantIds: ["sealed"] }
        : {
            valid: false,
            discount: 0,
            reason: "NO_ELIGIBLE_ITEMS",
            excludedVariantIds: ["sealed"],
          },
    );
    const { result } = renderHook(() =>
      useCoupon(300000, { cart: lines([extra("sealed", 300000)]) }),
    );
    await waitFor(() => expect(result.current.noEligibleLines).toBe(true));
    expect(result.current.discount).toBe(0);
  });

  it("keeps the coupon when anything else the coupon covers is in the checkout", () => {
    mockFetch(() => new Promise(() => {}));
    const sealed = { ...extra("sealed", 300000), sealed: true };
    const box = extra("box", 8000);
    const { result } = renderHook(
      () => useCoupon(308000, { cart: lines([sealed, box]) }),
      { wrapper: flagOn },
    );
    expect(result.current.noEligibleLines).toBe(false);
  });
});
