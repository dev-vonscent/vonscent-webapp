import { describe, expect, it } from "vitest";
import {
  productEditSchema,
  productInputSchema,
  variantDraftSchema,
  unpricedActiveSizes,
} from "./product";

/**
 * The rule these cover is a money rule, not a formatting one: a size marked
 * "зарна" at 0₮ publishes a free decant that still draws down real ml stock.
 * It shipped that way, so it gets a test on both sides — the schema the route
 * runs, and the predicate the forms block on.
 */
describe("variantDraftSchema", () => {
  it("accepts a priced, active size", () => {
    expect(
      variantDraftSchema.safeParse({ ml: 5, price: 24000, active: true })
        .success,
    ).toBe(true);
  });

  it("accepts an unpriced size that is not on sale", () => {
    // This is how every size starts on the create form.
    expect(
      variantDraftSchema.safeParse({ ml: 2, price: 0, active: false }).success,
    ).toBe(true);
  });

  it("refuses an active size priced at zero", () => {
    const res = variantDraftSchema.safeParse({
      ml: 20,
      price: 0,
      active: true,
    });
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.error.issues[0].path).toEqual(["price"]);
    }
  });

  it("keeps 2ml an ordinary size, not a special case", () => {
    // 2ml is priced and sold like 5/10/20 — the schema must not treat it
    // differently in either direction.
    expect(
      variantDraftSchema.safeParse({ ml: 2, price: 9000, active: true })
        .success,
    ).toBe(true);
    expect(
      variantDraftSchema.safeParse({ ml: 2, price: 0, active: true }).success,
    ).toBe(false);
  });

  it("refuses a size outside ML_SIZES", () => {
    expect(
      variantDraftSchema.safeParse({ ml: 30, price: 50000, active: true })
        .success,
    ).toBe(false);
  });

  it("refuses a fractional price — ₮ are integers", () => {
    expect(
      variantDraftSchema.safeParse({ ml: 5, price: 24000.5, active: true })
        .success,
    ).toBe(false);
  });
});

describe("unpricedActiveSizes", () => {
  it("names every offending size, in the order given", () => {
    expect(
      unpricedActiveSizes([
        { ml: 2, price: 0, active: true },
        { ml: 5, price: 24000, active: true },
        { ml: 10, price: 0, active: false },
        { ml: 20, price: 0, active: true },
      ]),
    ).toEqual([2, 20]);
  });

  it("is empty when nothing is wrong", () => {
    expect(
      unpricedActiveSizes([
        { ml: 5, price: 24000, active: true },
        { ml: 10, price: 0, active: false },
      ]),
    ).toEqual([]);
  });
});

/**
 * Хэмжээ тус бүрийн БОДИТ хямдрал (0054, backlog B1). Хямдарсан үнэ бол
 * төлөгдөх дүн, тиймээс үндсэн үнээс дээгүүр байх нь мөнгөний алдаа — DB-ийн
 * check-ээс өмнө энд таслагдана.
 */
describe("variantDraftSchema — хямдарсан үнэ", () => {
  it("хямдралгүй мөр null-аар өгөгдмөл орно", () => {
    const res = variantDraftSchema.safeParse({
      ml: 5,
      price: 24000,
      active: true,
    });
    expect(res.success).toBe(true);
    if (res.success) expect(res.data.salePrice).toBeNull();
  });

  it("үндсэн үнээс бага хямдралыг зөвшөөрнө", () => {
    expect(
      variantDraftSchema.safeParse({
        ml: 10,
        price: 52000,
        salePrice: 42000,
        active: true,
      }).success,
    ).toBe(true);
  });

  it("үндсэн үнээс их хямдралыг татгалзана", () => {
    const res = variantDraftSchema.safeParse({
      ml: 10,
      price: 52000,
      salePrice: 60000,
      active: true,
    });
    expect(res.success).toBe(false);
    if (!res.success) {
      expect(res.error.issues[0].path).toEqual(["salePrice"]);
    }
  });
});

describe("productInputSchema.bottleStyle", () => {
  // Шинэ бараа нэмэх формын хамгийн бага хүчинтэй хүсэлт.
  const base = {
    name: "Aventus",
    brand: "Creed",
    gender: "male",
    concentration: "edp",
    onHandMl: 100,
    lowStockMl: 20,
    bottlePrice: 900000,
    variants: [{ ml: 5, price: 45000, active: true }],
  };

  it("сонгоогүй бол null — савны зураг нэмэхгүй", () => {
    const res = productInputSchema.safeParse(base);
    expect(res.success).toBe(true);
    if (res.success) expect(res.data.bottleStyle).toBeNull();
  });

  it.each(["black", "pink"])("%s савыг хүлээн авна", (style) => {
    const res = productInputSchema.safeParse({ ...base, bottleStyle: style });
    expect(res.success).toBe(true);
    if (res.success) expect(res.data.bottleStyle).toBe(style);
  });

  it("мөнгөлөг савыг татгалзана — зөвхөн нэмэлт бараагаар зарагдана", () => {
    expect(
      productInputSchema.safeParse({ ...base, bottleStyle: "silver" }).success,
    ).toBe(false);
  });

  it("жагсаалтад байхгүй савыг татгалзана", () => {
    // Эх хувь нь Storage-д байхгүй тул хуулах гээд чимээгүй бүтэлгүйтэхээс
    // өмнө энд зогсооно.
    expect(
      productInputSchema.safeParse({ ...base, bottleStyle: "gold" }).success,
    ).toBe(false);
  });

  it("хүйсээр савны зургийг таамаглахгүй", () => {
    // Хүйсээс авто сонгодог байсныг буцаасан — сонголт зөвхөн админых.
    const res = productInputSchema.safeParse({ ...base, gender: "female" });
    expect(res.success && res.data.bottleStyle).toBeNull();
  });
});

describe("барааны төлөв (0125)", () => {
  const base = {
    name: "Aventus",
    brand: "Creed",
    gender: "male",
    concentration: "edp",
    onHandMl: 0,
    lowStockMl: 20,
    bottlePrice: 900000,
    variants: [{ ml: 5, price: 45000, active: true }],
  };

  it("өгөөгүй бол «Идэвхтэй» — өмнөх «нийтлэх» өгөгдмөлтэй ижил", () => {
    const res = productInputSchema.safeParse(base);
    expect(res.success && res.data.status).toBe("active");
  });

  it.each(["hidden", "coming_soon", "active"])("%s-г хүлээн авна", (status) => {
    const res = productInputSchema.safeParse({ ...base, status });
    expect(res.success && res.data.status).toBe(status);
  });

  it("мэдэгдэхгүй төлөвийг татгалзана", () => {
    expect(
      productInputSchema.safeParse({ ...base, status: "draft" }).success,
    ).toBe(false);
  });

  it("ойролцоо хугацааг тайрч, хоосныг null болгоно", () => {
    const filled = productInputSchema.safeParse({
      ...base,
      status: "coming_soon",
      comingSoonNote: "  10-р сарын сүүлээр ",
    });
    expect(filled.success && filled.data.comingSoonNote).toBe(
      "10-р сарын сүүлээр",
    );
    const blank = productEditSchema.safeParse({ comingSoonNote: "   " });
    expect(blank.success && blank.data.comingSoonNote).toBeNull();
  });

  it("хэт урт хугацааны текстийг татгалзана (DB check 120)", () => {
    expect(
      productEditSchema.safeParse({ comingSoonNote: "а".repeat(121) }).success,
    ).toBe(false);
  });

  it("засварт төлөв өгөхгүй бол хөндөхгүй", () => {
    const res = productEditSchema.safeParse({ name: "X" });
    expect(res.success && res.data.status).toBeUndefined();
    expect(res.success && res.data.comingSoonNote).toBeUndefined();
  });
});

describe("productEditSchema — үнэрийн тархалт (0224)", () => {
  it("тоо, муж хүлээн авна — «м»-ийг дэлгүүр залгана", () => {
    for (const v of ["1", "0.5", "1–2", "1-2", ""]) {
      expect(productEditSchema.safeParse({ projection: v }).success).toBe(true);
    }
  });

  it("нэгж, үг бичвэл татгалзана", () => {
    for (const v of ["1 м", "ойрхон", "2m"]) {
      expect(productEditSchema.safeParse({ projection: v }).success).toBe(
        false,
      );
    }
  });
});
