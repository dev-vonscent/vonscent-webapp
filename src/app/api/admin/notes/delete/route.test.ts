import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Нот устгах: зөвхөн аль ч бараанд ороогүй нот. Бараанд орсныг устгавал
 * тэр бараанууд нотгүй үлдэнэ — 409, сан хөндөгдөхгүй.
 */

let products: Record<string, string[]>[] = [];
let deleted: { image_url: string | null }[] = [];
const deletes: string[] = [];
const removed: string[][] = [];
const revalidated = vi.fn();

vi.mock("@/lib/cache", () => ({ revalidateNotes: () => revalidated() }));
vi.mock("@/lib/storage/storage", () => ({ STORAGE_BUCKET: "b" }));
vi.mock("@/features/notes/guard", () => ({
  notesGuard: async () => ({
    db: {
      from: (t: string) =>
        t === "products"
          ? { select: async () => ({ data: products, error: null }) }
          : {
              delete: () => ({
                eq: (_c: string, name: string) => ({
                  select: async () => {
                    deletes.push(name);
                    return { data: deleted, error: null };
                  },
                }),
              }),
            },
      storage: {
        from: () => ({
          remove: async (p: string[]) => {
            removed.push(p);
            return { error: null };
          },
        }),
      },
    },
  }),
}));

const { POST } = await import("./route");

const call = (body: unknown) =>
  POST(
    new Request("http://x/api/admin/notes/delete", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  );

const product = (top: string[]) => ({
  notes_top: top,
  notes_heart: [],
  notes_base: [],
});

beforeEach(() => {
  products = [product(["Бергамот"])];
  deleted = [
    { image_url: "https://s/storage/v1/object/public/b/notes/x.webp" },
  ];
  deletes.length = 0;
  removed.length = 0;
  revalidated.mockClear();
});

describe("POST /api/admin/notes/delete", () => {
  it("бараанд ороогүй нотыг зурагтай нь устгана", async () => {
    const res = await call({ name: " Чихэр " });
    expect(res.status).toBe(200);
    expect(deletes).toEqual(["Чихэр"]);
    expect(removed).toEqual([["notes/x.webp"]]);
    expect(revalidated).toHaveBeenCalled();
  });

  it("бараанд орсон нотыг устгахгүй (зайтай бичигдсэн ч)", async () => {
    products = [product(["Бергамот "]), product(["Бергамот", "Сарнай"])];
    const res = await call({ name: "Бергамот" });
    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({ error: "NOTE_IN_USE", products: 2 });
    expect(deletes).toEqual([]);
  });

  it("толь дээр байхгүй бол 404", async () => {
    deleted = [];
    const res = await call({ name: "Байхгүй" });
    expect(res.status).toBe(404);
    expect(removed).toEqual([]);
  });

  it("хоосон нэр 400", async () => {
    expect((await call({ name: "  " })).status).toBe(400);
  });
});
