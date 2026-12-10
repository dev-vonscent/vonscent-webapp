import { describe, it, expect } from "vitest";
import {
  collectionItem,
  fillRail,
  mixCatalog,
  mixRandom,
  newestRail,
  scatterCollections,
  sprinkle,
  sortSaleRail,
  shuffle,
  topUpRandom,
} from "./rail";
import type { ProductListItem } from "@/lib/types";
import { seededRandom } from "@/lib/seeded-random";
import type { Collection } from "@/features/collections/types";

const p = (id: string) => ({ id }) as ProductListItem;
const c = (id: string) => ({ id }) as Collection;
const ps = (n: number) => Array.from({ length: n }, (_, i) => p(`p${i + 1}`));
const cs = (n: number) => Array.from({ length: n }, (_, i) => c(`c${i + 1}`));

describe("fillRail", () => {
  it("6 багц + 6 ус", () => {
    const r = fillRail(ps(12), cs(8), 12, 6);
    expect(r.collections).toHaveLength(6);
    expect(r.products).toHaveLength(6);
  });

  it("3 багц л байвал 9 ус нөхнө", () => {
    const r = fillRail(ps(12), cs(3), 12, 6);
    expect(r.collections).toHaveLength(3);
    expect(r.products.map((x) => x.id)).toEqual(ps(9).map((x) => x.id));
  });

  it("багцгүй бол 12 ус", () => {
    expect(fillRail(ps(20), [], 12, 6).products).toHaveLength(12);
  });
});

describe("sprinkle", () => {
  const ids = (xs: ReturnType<typeof sprinkle>) =>
    xs.map((x) => (x.kind === "product" ? x.product.id : x.collection.id));

  it("every ус тутамд нэг багц, эрэмбийг хадгална", () => {
    expect(ids(sprinkle(ps(5), cs(3), 2, false))).toEqual([
      "p1",
      "p2",
      "c1",
      "p3",
      "p4",
      "c2",
      "p5",
    ]);
  });

  it("бүх хуудас ачаалагдсан бол үлдсэн багц араас нь", () => {
    expect(ids(sprinkle(ps(3), cs(3), 2, true))).toEqual([
      "p1",
      "p2",
      "c1",
      "p3",
      "c2",
      "c3",
    ]);
  });

  it("ус огт байхгүй (зөвхөн багц) бол бүгд гарна", () => {
    expect(ids(sprinkle([], cs(2), 4, false))).toEqual(["c1", "c2"]);
  });
});

describe("shuffle / mixRandom", () => {
  it("элемент алдахгүй, оролтыг өөрчлөхгүй", () => {
    const xs = [1, 2, 3, 4, 5];
    const out = shuffle(xs);
    expect([...out].sort()).toEqual(xs);
    expect(xs).toEqual([1, 2, 3, 4, 5]);
  });

  it("ус, багц хоёуланг нь агуулна", () => {
    const items = mixRandom(ps(2), cs(2), () => 0);
    expect(items).toHaveLength(4);
    expect(items.filter((x) => x.kind === "collection")).toHaveLength(2);
  });
});

describe("mixCatalog", () => {
  const pp = (id: string, startingPrice: number) =>
    ({ id, name: id, startingPrice }) as ProductListItem;
  const cc = (id: string, startingPrice: number) =>
    ({ id, name: id, startingPrice }) as Collection;
  const key = (x: ReturnType<typeof mixCatalog>[number]) =>
    x.kind === "product" ? x.product.id : x.collection.id;

  it("үнээр эрэмбэлсэн бол багц байрандаа орно", () => {
    const out = mixCatalog(
      [pp("p1", 10), pp("p2", 30)],
      [cc("c1", 20), cc("c2", 40)],
      "price_asc",
      true,
    );
    expect(out.map(key)).toEqual(["p1", "c1", "p2", "c2"]);
  });

  it("дараагийн хуудас үлдсэн бол сүүлийн усны цаадах багц хүлээнэ", () => {
    const out = mixCatalog(
      [pp("p1", 10), pp("p2", 30)],
      [cc("c1", 20), cc("c2", 40)],
      "price_asc",
      false,
    );
    expect(out.map(key)).toEqual(["p1", "c1", "p2"]);
  });

  it("хямдрал их → бага: ус (хамгийн их хувь), багц (багцын хувь) холилдоно (2.7)", () => {
    const sp = (id: string, maxPct: number) =>
      ({
        id,
        name: id,
        sale: { minPct: maxPct, maxPct, allSizes: true },
      }) as ProductListItem;
    const sc = (id: string, max: number) =>
      ({ id, name: id, discountRange: { min: max, max } }) as Collection;
    const plain = { id: "p0", name: "p0" } as ProductListItem;
    const out = mixCatalog(
      [sp("p30", 30), sp("p10", 10), plain],
      [sc("c20", 20), sc("c5", 5), sc("c0", 0)],
      "discount",
      true,
    );
    expect(out.map(key)).toEqual(["p30", "c20", "p10", "c5", "p0", "c0"]);
  });

  it("бусад эрэмбэд CATALOG_BUNDLE_EVERY ус тутамд нэг багц", () => {
    const out = mixCatalog(
      ["p1", "p2", "p3", "p4", "p5"].map((id) => pp(id, 1)),
      [cc("c1", 1), cc("c2", 1)],
      "new",
      false,
    );
    expect(out.map(key)).toEqual(["p1", "p2", "p3", "p4", "c1", "p5"]);
  });
});

describe("topUpRandom", () => {
  it("keeps the ranked ones first and fills the rest from the pool", () => {
    const out = topUpRandom([c("a")], [c("a"), c("b"), c("c"), c("d")], 3);
    expect(out).toHaveLength(3);
    expect(out[0].id).toBe("a");
    expect(new Set(out.map((x) => x.id)).size).toBe(3);
  });

  it("never exceeds count, nor invents items", () => {
    expect(topUpRandom([c("a"), c("b")], [], 1)).toEqual([c("a")]);
    expect(topUpRandom([], [c("x")], 3)).toEqual([c("x")]);
  });
});

describe("scatterCollections", () => {
  const perfumes = ps(9);
  const bundles = cs(3);

  it("keeps the perfumes in rank order and the top seller first", () => {
    for (let k = 0; k < 20; k++) {
      const out = scatterCollections(perfumes, bundles);
      expect(out).toHaveLength(12);
      expect(out[0]).toEqual({ kind: "product", product: perfumes[0] });
      const order = out.flatMap((it) =>
        it.kind === "product" ? [it.product.id] : [],
      );
      expect(order).toEqual(perfumes.map((x) => x.id));
      expect(out.filter((it) => it.kind === "collection")).toHaveLength(3);
    }
  });

  it("always has a bundle in the 2nd, 3rd or 4th cell", () => {
    const leads = new Set<number>();
    for (let k = 0; k < 60; k++) {
      const out = scatterCollections(perfumes, bundles);
      const lead = out.findIndex((it) => it.kind === "collection");
      expect([1, 2, 3]).toContain(lead);
      leads.add(lead);
    }
    expect(leads.size).toBeGreaterThan(1);
  });

  it("fits every bundle behind the lead when perfumes are few", () => {
    for (let k = 0; k < 20; k++) {
      const out = scatterCollections(ps(1), bundles);
      expect(out.map((it) => it.kind)).toEqual([
        "product",
        "collection",
        "collection",
        "collection",
      ]);
    }
  });

  it("puts the bundles at random positions", () => {
    const positions = new Set<string>();
    for (let k = 0; k < 30; k++) {
      positions.add(
        scatterCollections(perfumes, bundles)
          .map((it, i) => (it.kind === "collection" ? i : -1))
          .filter((i) => i >= 0)
          .join(","),
      );
    }
    expect(positions.size).toBeGreaterThan(1);
  });

  it("works with bundles only", () => {
    expect(scatterCollections([], bundles).map((it) => it.kind)).toEqual([
      "collection",
      "collection",
      "collection",
    ]);
  });
});

describe("collectionItem", () => {
  it("тайлбарыг хасна — card уншдаггүй, RSC-д хоёр удаа бичигддэг", () => {
    const full = {
      id: "c1",
      name: "Багц",
      description: "<p>урт тайлбар</p>",
      usageDescription: "<p>хэрэглээ</p>",
    } as Collection;
    const it = collectionItem(full);
    expect(it.kind).toBe("collection");
    const col = it.kind === "collection" ? it.collection : null;
    expect(col).toEqual({ id: "c1", name: "Багц" });
    expect(col).not.toHaveProperty("description");
    expect(col).not.toHaveProperty("usageDescription");
    // Эх объект хөндөгдөхгүй — багцын хуудас ижил объектыг ашиглаж болно.
    expect(full.description).toBe("<p>урт тайлбар</p>");
  });
});

describe("sortSaleRail (2.1)", () => {
  const sp = (id: string, maxPct: number, endsAt: string | null) =>
    ({
      id,
      sale: { minPct: maxPct, maxPct, allSizes: true, endsAt },
    }) as ProductListItem;
  const ids = (xs: { id: string }[]) => xs.map((x) => x.id);

  it("дуусах мөч ойр → хувь их → хугацаагүй нь ард", () => {
    const list = [
      sp("none-50", 50, null),
      sp("d30-10", 10, "2026-11-30T16:00:00Z"),
      sp("d20-10", 10, "2026-11-20T16:00:00Z"),
      sp("d30-25", 25, "2026-11-30T16:00:00Z"),
      sp("none-5", 5, null),
    ];
    const now = Date.parse("2026-11-18T00:00:00Z");
    expect(ids(sortSaleRail(list, seededRandom("x"), now))).toEqual([
      "d20-10",
      "d30-25",
      "d30-10",
      "none-50",
      "none-5",
    ]);
  });

  it("өнгөрсөн дуусах мөч хэзээ ч «ойр» биш — хугацаагүйтэй адил ард", () => {
    const now = Date.parse("2026-11-18T00:00:00Z");
    const list = [
      sp("stale-10", 10, "2026-10-31T16:00:00Z"),
      sp("bf-10", 10, "2026-11-21T16:00:00Z"),
      sp("none-50", 50, null),
    ];
    expect(ids(sortSaleRail(list, seededRandom("x"), now))).toEqual([
      "bf-10",
      "none-50",
      "stale-10",
    ]);
  });

  it("бүгд ижил бол seed-ээр холино — ижил seed ижил дараалал, оролт хөндөгдөхгүй", () => {
    const list = Array.from({ length: 8 }, (_, i) =>
      sp(`p${i}`, 10, "2026-11-30T16:00:00Z"),
    );
    const a = ids(sortSaleRail(list, seededRandom("2026-11-18:home-sale")));
    const b = ids(sortSaleRail(list, seededRandom("2026-11-18:home-sale")));
    const c2 = ids(sortSaleRail(list, seededRandom("2026-11-19:home-sale")));
    expect(a).toEqual(b);
    expect(a).not.toEqual(c2);
    expect([...a].sort()).toEqual(ids(list).sort());
    expect(ids(list)).toEqual(ids(list).slice());
    expect(list[0].id).toBe("p0");
  });
});

describe("newestRail (1)", () => {
  const np = (id: string, createdAt: string) =>
    ({ id, createdAt }) as ProductListItem;
  const nc = (id: string, createdAt: string) =>
    ({ id, createdAt }) as Collection;
  const key = (it: ReturnType<typeof newestRail>[number]) =>
    it.kind === "product" ? it.product.id : it.collection.id;

  it("ус, багц холилдож шинэ нь эхэнд, хамгийн ихдээ size", () => {
    const rail = newestRail(
      [
        np("p-old", "2026-10-01T00:00:00Z"),
        np("p-new", "2026-11-15T00:00:00Z"),
        np("p-mid", "2026-11-01T00:00:00Z"),
      ],
      [
        nc("c-newest", "2026-11-17T00:00:00Z"),
        nc("c-mid", "2026-11-05T00:00:00Z"),
      ],
      4,
    );
    expect(rail.map(key)).toEqual(["c-newest", "p-new", "c-mid", "p-mid"]);
  });

  it("13 дахь нь гарна", () => {
    const products = Array.from({ length: 13 }, (_, i) =>
      np(`p${i}`, new Date(Date.UTC(2026, 10, 1 + i)).toISOString()),
    );
    const rail = newestRail(products, [], 12);
    expect(rail).toHaveLength(12);
    expect(rail.map(key)).not.toContain("p0");
    expect(key(rail[0])).toBe("p12");
  });
});
