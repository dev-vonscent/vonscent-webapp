import { describe, expect, it } from "vitest";
import {
  brandCounts,
  countExtrasTabs,
  extraSection,
  extrasTab,
  extrasTabHref,
  filterBottles,
  hasBottleFilter,
  legacyExtrasHref,
  parseBottleFilters,
  resolveExtrasTab,
} from "./sections";

const bottle = (
  name: string,
  categorySlug: string,
  mode: "local_quantity" | "leftover_liquid" = "local_quantity",
  brand: string | null = null,
  soldOut = false,
) => ({
  name,
  categorySlug,
  mode,
  soldOut,
  fromPrice: 10000,
  perfume: brand ? { brand, name } : null,
});

describe("extraSection", () => {
  it("бүтэн шил «Бүтэн шил»-д, бусад нь «Нэмэлт бараа»-нд", () => {
    expect(extraSection(bottle("a", "bottled"))).toBe("bottles");
    expect(extraSection(bottle("a", "empty-bottle"))).toBe("extras");
    expect(extraSection(bottle("a", "bottled", "leftover_liquid"))).toBe(
      "extras",
    );
    for (const slug of ["syringe", "vial", "gift-box", "шинэ-ангилал"])
      expect(extraSection(bottle("a", slug))).toBe("extras");
  });
});

describe("таб", () => {
  const items = [
    bottle("a", "empty-bottle"),
    bottle("b", "empty-bottle"),
    bottle("c", "bottled", "leftover_liquid"),
    bottle("d", "bottled"),
    bottle("e", "gift-box"),
  ];
  it("ангилал, горимоор; бүтэн шил тоологдохгүй", () => {
    expect(extrasTab(bottle("d", "bottled"))).toBe(null);
    expect(countExtrasTabs(items)).toEqual({
      accessories: 1,
      empty: 2,
      leftover: 1,
    });
  });
  it("URL-ийн табыг (хоосон ч), үгүй бол бараатай эхнийг", () => {
    const counts = { accessories: 0, empty: 2, leftover: 1 };
    expect(resolveExtrasTab("leftover", counts)).toBe("leftover");
    expect(resolveExtrasTab("accessories", counts)).toBe("accessories");
    expect(resolveExtrasTab(null, counts)).toBe("empty");
    expect(resolveExtrasTab("sealed", counts)).toBe("empty");
    expect(
      resolveExtrasTab(null, { accessories: 0, empty: 0, leftover: 0 }),
    ).toBe(null);
  });
  it("эхний таб URL-гүй", () => {
    expect(extrasTabHref("accessories")).toBe("/extras");
    expect(extrasTabHref("empty")).toBe("/extras?type=empty");
  });
});

describe("брэнд", () => {
  it("олноос цөөн рүү, холбоогүйг алгасна", () => {
    expect(
      brandCounts([
        bottle("a", "empty-bottle", "local_quantity", "Creed"),
        bottle("b", "empty-bottle", "local_quantity", "Dior"),
        bottle("c", "empty-bottle", "local_quantity", "Dior"),
        bottle("d", "empty-bottle"),
      ]),
    ).toEqual([
      { brand: "Dior", count: 2 },
      { brand: "Creed", count: 1 },
    ]);
  });
});

describe("filterBottles", () => {
  const items = [
    bottle("Sauvage", "empty-bottle", "local_quantity", "Dior"),
    bottle("Aventus", "empty-bottle", "local_quantity", "Creed", true),
    bottle("Нэргүй шил", "empty-bottle"),
  ];
  const f = (qs: string) =>
    filterBottles(items, parseBottleFilters(new URLSearchParams(qs))).map(
      (e) => e.name,
    );
  it("брэнд, хайлт (брэндээр ч), байгаа бараа", () => {
    expect(f("")).toHaveLength(3);
    expect(f("brand=Dior,Creed")).toEqual(["Sauvage", "Aventus"]);
    expect(f("q=creed")).toEqual(["Aventus"]);
    expect(f("q=xyz")).toEqual([]);
    expect(f("stock=1")).toEqual(["Sauvage", "Нэргүй шил"]);
  });
});

describe("filterBottles — хүйс", () => {
  const withGender = (name: string, gender: string | null) => ({
    ...bottle(name, "bottled", "local_quantity", "Creed"),
    facets: gender ? { gender, families: [], seasons: [] } : null,
  });
  const items = [
    withGender("A", "male"),
    withGender("B", "female"),
    withGender("C", null),
  ];
  const f = (qs: string) =>
    filterBottles(items, parseBottleFilters(new URLSearchParams(qs))).map(
      (e) => e.name,
    );
  it("хүйсээр; хуучин улирал/үнэ/үнэрийн төрлийн түлхүүрийг үл тооно", () => {
    expect(f("gender=male")).toEqual(["A"]);
    expect(f("gender=male,female")).toEqual(["A", "B"]);
    expect(f("season=winter&family=woody&maxPrice=1")).toEqual(["A", "B", "C"]);
    expect(
      hasBottleFilter(parseBottleFilters(new URLSearchParams("season=winter"))),
    ).toBe(false);
  });
});

describe("legacyExtrasHref", () => {
  it("бүтэн шил «Бүтэн шил» руу, хоосон шил таб руу, бусад «Нэмэлт бараа» руу", () => {
    expect(legacyExtrasHref({})).toBe("/extras");
    expect(legacyExtrasHref({ cat: "empty-bottle", q: "dior" })).toBe(
      "/extras?type=empty&q=dior",
    );
    expect(legacyExtrasHref({ cat: "bottled", tab: "extras" })).toBe(
      "/bottles",
    );
    expect(legacyExtrasHref({ cat: "gift-box", q: "x" })).toBe("/extras");
    expect(legacyExtrasHref({ cat: "gift-box,empty-bottle" })).toBe("/extras");
  });
});
