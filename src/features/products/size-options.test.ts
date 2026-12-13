import { describe, expect, it } from "vitest";
import { SPRAYS_PER_ML } from "@/lib/constants";
import { bundleSizeOptions } from "@/features/collections/size-options";
import type { Variant } from "@/lib/types";
import {
  defaultSizeId,
  productSizeOptions,
  sizeHint,
  spraysText,
} from "./size-options";

function v(ml: number, over: Partial<Variant> = {}): Variant {
  return {
    id: `v${ml}`,
    ml,
    price: ml * 5000,
    basePrice: ml * 5000,
    isActive: true,
    inStock: true,
    bottleLocked: false,
    sellable: true,
    unavailableReason: null,
    ...over,
  };
}

describe("size options (task 15, 4, 2.6)", () => {
  it("цацалт = ml × SPRAYS_PER_ML", () => {
    expect(spraysText(2)).toBe("30 цацалт");
    expect(spraysText(5)).toBe("75 цацалт");
    expect(spraysText(20)).toBe("300 цацалт");
  });

  it("хэмжээ бүрийн доорх зөвлөмж (SIZE_HINTS)", () => {
    // 1ml-ийн үнэ: 6000 / 5000 / 4500 / 4000 — 20ml хамгийн хямд.
    const opts = productSizeOptions([
      v(2, { price: 12000, basePrice: 12000 }),
      v(5, { price: 25000, basePrice: 25000 }),
      v(10, { price: 45000, basePrice: 45000 }),
      v(20, { price: 80000, basePrice: 80000 }),
    ]);
    const hint = (i: number) => sizeHint(opts, opts[i])?.text;
    expect(hint(0)).toBe("Бага зардлаар шинэ үнэр туршиж үзэх");
    expect(hint(1)).toBe("Халаасанд багтах, авч явахад тохиромжтой");
    expect(hint(2)).toBe("Аялал зугаалга, урт хугацааны хэрэглээ");
    expect(hint(3)).toBe("Хамгийн хямд, хамгийн хэмнэлттэй сонголт");
    expect(sizeHint(opts, null)).toBeNull();
    expect(opts.map((o) => sizeHint(opts, o)?.kind)).toEqual([
      "trial",
      "pocket",
      "travel",
      "value",
    ]);
  });

  it("20ml-ийн 1ml-ийн үнэ хамгийн бага биш бол «Дуртай үнэртнээ удаан хэрэглэ»", () => {
    // 10ml хямдарч 1ml нь 3,800₮ < 20ml-ийн 4,000₮.
    const opts = productSizeOptions([
      v(2, { price: 12000, basePrice: 12000 }),
      v(10, { price: 38000, basePrice: 45000 }),
      v(20, { price: 80000, basePrice: 80000 }),
    ]);
    expect(sizeHint(opts, opts[2])).toEqual({
      text: "Дуртай үнэртнээ удаан хэрэглэ",
      kind: "largest",
    });
    // Тэнцүү бол хэмнэлттэй хэвээр.
    const tie = productSizeOptions([
      v(10, { price: 40000, basePrice: 40000 }),
      v(20, { price: 80000, basePrice: 80000 }),
    ]);
    expect(sizeHint(tie, tie[1])?.text).toBe(
      "Хамгийн хямд, хамгийн хэмнэлттэй сонголт",
    );
  });

  it("«Зарахгүй» хэмжээ харьцуулалтад орохгүй, дууссан нь орно", () => {
    const cheap10 = { price: 30000, basePrice: 30000 };
    const off = productSizeOptions([
      v(10, { ...cheap10, isActive: false, sellable: false }),
      v(20, { price: 80000, basePrice: 80000 }),
    ]);
    expect(sizeHint(off, off[1])?.text).toBe(
      "Хамгийн хямд, хамгийн хэмнэлттэй сонголт",
    );
    const sold = productSizeOptions([
      v(10, { ...cheap10, inStock: false, sellable: false }),
      v(20, { price: 80000, basePrice: 80000 }),
    ]);
    expect(sizeHint(sold, sold[1])?.text).toBe("Дуртай үнэртнээ удаан хэрэглэ");
  });

  it("дууссан хэмжээ сонгогдоно, зарахгүй нь үгүй", () => {
    const opts = productSizeOptions([
      v(2),
      v(5, { inStock: false, sellable: false, unavailableReason: "stock" }),
      v(10, {
        bottleLocked: true,
        sellable: false,
        unavailableReason: "bottle",
      }),
      v(20, {
        isActive: false,
        sellable: false,
        unavailableReason: "inactive",
      }),
    ]);
    // Нэг стандарт: зарагдахгүй бүх шалтгаан «Дууссан», сонгогдоно.
    expect(opts.map((o) => [o.note, o.selectable, o.buyable])).toEqual([
      [null, true, true],
      ["Дууссан", true, false],
      ["Дууссан", true, false],
      ["Дууссан", true, false],
    ]);
  });

  it("үнэгүй хаасан хэмжээ «Дууссан» ч сонгогдохгүй (харуулах үнэгүй)", () => {
    const [opt] = productSizeOptions([
      v(20, {
        isActive: false,
        price: 0,
        basePrice: 0,
        sellable: false,
        unavailableReason: "inactive",
      }),
    ]);
    expect([opt.note, opt.selectable, opt.buyable]).toEqual([
      "Дууссан",
      false,
      false,
    ]);
  });

  it("хямдралтай хэмжээг тэмдэглэнэ (үндсэн үнээс бага бодит үнэ)", () => {
    const opts = productSizeOptions([
      v(2),
      v(5, { price: 21000, basePrice: 25000 }),
    ]);
    expect(opts.map((o) => o.salePct)).toEqual([0, 16]);
  });

  it("анхдагч: зарагдах хамгийн эхний хэмжээ, дууссаныг алгасна", () => {
    const out = {
      inStock: false,
      sellable: false,
      unavailableReason: "stock",
    } as const;
    expect(defaultSizeId(productSizeOptions([v(2, out), v(5), v(10)]))).toBe(
      "v5",
    );
    // Нэг ч зарагдахгүй бол сонгож болох эхнийх.
    expect(
      defaultSizeId(
        productSizeOptions([
          v(2, { isActive: false, sellable: false }),
          v(5, out),
        ]),
      ),
    ).toBe("v5");
  });

  it("2ml-ийн цацалт SPRAYS_PER_ML-ээс — картын тоо", () => {
    const opts = productSizeOptions([v(2)]);
    const n = 2 * SPRAYS_PER_ML;
    expect(sizeHint(opts, opts[0])?.text).toBe(
      "Бага зардлаар шинэ үнэр туршиж үзэх",
    );
    expect(opts[0].sprays).toBe(`${n} цацалт`);
  });

  it("багцын 2ml — олон тоогоор, бусад нь ижил", () => {
    const row = { variantId: "x", price: 1, inStock: true };
    const members = ["a", "b"].map((id) => ({
      productId: id,
      variantByMl: { 2: row, 5: row },
    }));
    const opts = bundleSizeOptions({
      members,
      prices: [2, 5].map((ml) => ({
        ml,
        price: ml * 1000,
        memberSum: ml * 1000,
        discountPct: 0,
        nominalDiscountPct: 0,
        saved: 0,
        available: true,
      })),
    } as unknown as Parameters<typeof bundleSizeOptions>[0]);
    expect(sizeHint(opts, opts[0])?.text).toBe(
      "Бага зардлаар шинэ үнэрүүд туршиж үзэх",
    );
    expect(sizeHint(opts, opts[1])?.text).toBe(
      "Халаасанд багтах, авч явахад тохиромжтой",
    );
  });

  it("багцын хэмжээ: хаасан (0220) ба дууссан → «Дууссан», сонгогдоно; гишүүнд байхгүй → сонгогдохгүй", () => {
    const row = { variantId: "x", price: 1, inStock: true };
    const members = ["a", "b"].map((id) => ({
      productId: id,
      variantByMl:
        id === "a" ? { 2: row, 5: row, 10: row } : { 2: row, 5: row },
    }));
    const price = (ml: number, over = {}) => ({
      ml,
      price: ml * 1000,
      memberSum: ml * 1000,
      discountPct: 0,
      nominalDiscountPct: 0,
      saved: 0,
      available: true,
      ...over,
    });
    const [two, five, ten] = bundleSizeOptions({
      members,
      prices: [
        price(2, { available: false }),
        price(5, { available: false, disabled: true }),
        price(10, { available: false }),
      ],
    } as unknown as Parameters<typeof bundleSizeOptions>[0]);
    expect(two).toMatchObject({
      note: "Дууссан",
      selectable: true,
      buyable: false,
    });
    expect(five).toMatchObject({
      note: "Дууссан",
      selectable: true,
      buyable: false,
      disabled: true,
    });
    expect(ten).toMatchObject({
      note: "Дууссан",
      selectable: false,
      buyable: false,
    });
  });

  it("quick-add: картын үнийн хэмжээ (2.5) анхдагч, зарагдахгүй бол ердийн дүрэм", () => {
    const opts = productSizeOptions([
      v(2),
      v(5, { price: 21300, basePrice: 25000 }),
      v(10, { inStock: false, sellable: false, unavailableReason: "stock" }),
    ]);
    expect(defaultSizeId(opts, 5)).toBe("v5");
    expect(defaultSizeId(opts, 10)).toBe("v2");
    expect(defaultSizeId(opts, null)).toBe("v2");
    expect(defaultSizeId(opts)).toBe("v2");
  });
});
