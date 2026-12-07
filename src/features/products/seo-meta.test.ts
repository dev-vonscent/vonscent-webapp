import { describe, expect, it } from "vitest";
import { productSeoMeta, seoSizes } from "./seo-meta";

const v = (ml: number, isActive = true) =>
  ({ ml, isActive }) as Parameters<typeof seoSizes>[0][number];

const base = {
  name: "Bleu de Chanel edp",
  brand: "Chanel",
  description: "Модлог, цитрус ноттой эрэгтэй үнэр.",
  variants: [v(20), v(2), v(10), v(5)],
  startingPrice: 15000,
  comingSoon: false,
};

describe("seoSizes", () => {
  it("идэвхтэй хэмжээг өсөхөөр", () => {
    expect(seoSizes(base.variants)).toBe("2/5/10/20ml");
  });
  it("идэвхгүйг алгасна", () => {
    expect(seoSizes([v(2), v(5, false), v(10)])).toBe("2/10ml");
  });
  it("хоосон бол null", () => {
    expect(seoSizes([v(5, false)])).toBeNull();
  });
});

describe("productSeoMeta", () => {
  it("гарчигт үнэ ба хэмжээ", () => {
    expect(productSeoMeta(base).title).toBe(
      "Bleu de Chanel edp — Chanel үнэ, 2/5/10/20ml",
    );
  });
  it("тайлбарт эхлэх үнэ", () => {
    const { description } = productSeoMeta(base);
    expect(description).toContain("2/5/10/20ml decant-аар.");
    expect(description).toContain("15,000₮-өөс.");
    expect(description).toContain("Модлог");
  });
  it("тун удахгүй бараанд үнэ бичихгүй", () => {
    const { description } = productSeoMeta({ ...base, comingSoon: true });
    expect(description).toContain("Тун удахгүй.");
    expect(description).not.toContain("₮");
  });
  it("хэмжээгүй бол гарчигт таслал үлдэхгүй", () => {
    expect(productSeoMeta({ ...base, variants: [] }).title).toBe(
      "Bleu de Chanel edp — Chanel үнэ",
    );
  });
  it("160 тэмдэгтээс хэтрэхгүй, үгийн дундуур таслахгүй", () => {
    const { description } = productSeoMeta({
      ...base,
      description: "үнэртэн ".repeat(60),
    });
    expect(description.length).toBeLessThanOrEqual(160);
    expect(description.endsWith("үнэртэн…")).toBe(true);
  });
});
