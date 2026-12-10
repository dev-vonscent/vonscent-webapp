import { describe, expect, it } from "vitest";
import { couponDiscount } from "./use-coupon";

describe("couponDiscount", () => {
  it("хувийн купоныг шинэ дүнгээр шууд бодно (бэлгийн боодол нэмэхэд)", () => {
    expect(
      couponDiscount({ discount: 4500, pct: 10, base: 45000 }, 52000),
    ).toBe(5200);
  });

  it("дээд хязгаартаа хүрсэн бол хадгалсан дүнгээ барина", () => {
    expect(
      couponDiscount({ discount: 3000, pct: 10, base: 45000 }, 52000),
    ).toBe(3000);
  });

  it("мөнгөн болон base-гүй хуучин купонд хадгалсан дүн", () => {
    expect(couponDiscount({ discount: 5000, pct: null }, 52000)).toBe(5000);
    expect(couponDiscount({ discount: 4500, pct: 10 }, 52000)).toBe(4500);
  });

  it("барааны дүнгээс хэтрэхгүй", () => {
    expect(couponDiscount({ discount: 5000 }, 3000)).toBe(3000);
  });
});
