import { describe, expect, it } from "vitest";
import { planNoteCopy } from "./copy";
import type { NoteRow } from "./generate";

const row = (
  name: string,
  image_status: NoteRow["image_status"] = "none",
  image_url: string | null = null,
): NoteRow => ({
  id: name,
  name,
  name_en: "",
  visual: "",
  image_url,
  image_status,
});

describe("planNoteCopy", () => {
  const source = [
    row("Бергамот", "approved", "https://dev/b.webp"),
    row("Сарнай", "pending", "https://dev/s.webp"),
    row("Мэлрэг", "approved", "https://dev/m.webp"),
  ];

  it("зөвхөн батлагдсан, нэр нь яг таарсан зургийг хуулна", () => {
    const plan = planNoteCopy(
      source,
      [row("Бергамот"), row("Сарнай"), row("Жасмин")],
      new Set(["Бергамот", "Сарнай", "Жасмин"]),
    );
    expect(plan.copy.map((c) => c.target.name)).toEqual(["Бергамот"]);
    // Сарнай: dev-д батлагдаагүй; Жасмин: нэр нэгтгэгдээгүй — админ шийднэ.
    expect(plan.missing.map((n) => n.name)).toEqual(["Сарнай", "Жасмин"]);
  });

  it("зорилтот санд батлагдсан зургийг дарахгүй", () => {
    const plan = planNoteCopy(
      source,
      [row("Мэлрэг", "approved", "https://prod/m.webp")],
      new Set(["Мэлрэг"]),
    );
    expect(plan.copy).toEqual([]);
    expect(plan.kept.map((n) => n.name)).toEqual(["Мэлрэг"]);
  });

  it("бараанд ороогүй зураггүй нотыг «дутуу» гэж тооцохгүй", () => {
    const plan = planNoteCopy(source, [row("Айва")], new Set());
    expect(plan).toEqual({ copy: [], kept: [], missing: [] });
  });
});
