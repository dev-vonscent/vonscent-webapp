import { describe, expect, it } from "vitest";
import { scentFromAttrs, scentFromJson, scentToJson, splitNotes } from "./scent";

describe("каталогт байхгүй үнэртний мэдээлэл (attrs.scent)", () => {
  it("хадгалаад уншихад ижил", () => {
    const s = {
      brand: "Tom Ford",
      concentration: "EDP",
      gender: "male" as const,
      sillage: "strong" as const,
      longevity: "8+ цаг",
      projection: "1-2",
      originCountry: "АНУ",
      releaseYear: 2007,
      scentFamilies: ["woody"],
      seasons: ["autumn" as const, "winter" as const],
      notesTop: ["Кардамон"],
      notesHeart: ["Оуд"],
      notesBase: ["Ваниль", "Хув"],
    };
    expect(scentFromJson(scentToJson(s))).toEqual(s);
  });

  it("scent байхгүй бол null, буруу утгыг анхдагчаар", () => {
    expect(scentFromAttrs({ bottle_ml: 100 })).toBeNull();
    expect(scentFromAttrs(null)).toBeNull();
    const s = scentFromJson({ brand: "X", gender: "robot", seasons: ["x"] });
    expect(s?.gender).toBe("unisex");
    expect(s?.sillage).toBe("medium");
    expect(s?.seasons).toEqual([]);
    expect(s?.releaseYear).toBeNull();
  });

  it("нотыг таслалаар салгана", () => {
    expect(splitNotes(" Бергамот, , Чинжүү ")).toEqual(["Бергамот", "Чинжүү"]);
  });
});
