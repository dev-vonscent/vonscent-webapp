import { describe, expect, it } from "vitest";
import {
  STORE_NAV_PRIMARY,
  STORE_NAV_SECONDARY,
  isNavActive,
  visibleNavItems,
} from "./store-nav";

describe("isNavActive — «Бүтэн шил», «Нэмэлт бараа»", () => {
  it("өөрийн хуудсан дээр тодорч «Каталог» унтарна", () => {
    for (const href of ["/bottles", "/extras"]) {
      expect(isNavActive(href, href)).toBe(true);
      expect(isNavActive("/catalog", href)).toBe(false);
    }
    expect(isNavActive("/bottles", "/extras")).toBe(false);
  });

  it("«Нэмэлт бараа» барааны дэлгэрэнгүй дээр тодрохгүй", () => {
    expect(isNavActive("/extras", "/extras/dior-sauvage-shil")).toBe(false);
  });

  it("каталог дээр тодрохгүй", () => {
    expect(isNavActive("/catalog", "/catalog")).toBe(true);
    expect(isNavActive("/bottles", "/catalog")).toBe(false);
  });
});

describe("visibleNavItems", () => {
  it("extras_shop хаалттай үед хоёр мөр харагдахгүй", () => {
    const hrefs = visibleNavItems(STORE_NAV_PRIMARY, new Set()).map(
      (i) => i.href,
    );
    expect(hrefs).not.toContain("/bottles");
    expect(hrefs).not.toContain("/extras");
    expect(hrefs).toContain("/catalog");
  });

  it("extras_shop асаалттай үед «Бүтэн шил»-ийн дараа «Нэмэлт бараа»", () => {
    const hrefs = visibleNavItems(
      STORE_NAV_PRIMARY,
      new Set(["extras_shop"]),
    ).map((i) => i.href);
    expect(hrefs.slice(-2)).toEqual(["/bottles", "/extras"]);
  });

  it("«Үнэрээ олох» багцын дараа, бүтэн үнэртнээс өмнө", () => {
    const hrefs = visibleNavItems(
      STORE_NAV_PRIMARY,
      new Set(["extras_shop"]),
    ).map((i) => i.href);
    expect(hrefs).toEqual([
      "/catalog",
      "/collections",
      "/collections/build",
      "/quiz",
      "/bottles",
      "/extras",
    ]);
  });
});

describe("«Бэлгийн карт» (gift_cards)", () => {
  it("туг хаалттай үед харагдахгүй, extras_shop-оос хамааралгүй", () => {
    const off = visibleNavItems(STORE_NAV_SECONDARY, new Set(["extras_shop"]));
    expect(off.map((i) => i.href)).not.toContain("/gift-cards");
    const on = visibleNavItems(STORE_NAV_SECONDARY, new Set(["gift_cards"]));
    expect(on.map((i) => i.href)).toEqual(["/gift-cards"]);
  });
});

describe("STORE_NAV_SECONDARY — «Азын хүрд»", () => {
  it("lucky_wheel тугтай үед л харагдана", () => {
    const off = visibleNavItems(STORE_NAV_SECONDARY, new Set()).map(
      (i) => i.href,
    );
    expect(off).not.toContain("/lucky-wheel");
    const on = visibleNavItems(
      STORE_NAV_SECONDARY,
      new Set(["lucky_wheel"]),
    ).map((i) => i.href);
    expect(on).toContain("/lucky-wheel");
  });
});
