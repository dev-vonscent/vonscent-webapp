import { describe, expect, it } from "vitest";
import { normalizeNoteList, suggestNote } from "./aliases";

describe("normalizeNoteList", () => {
  it("renames synonyms, splits merged cells and drops duplicates", () => {
    expect(
      normalizeNoteList(["Жасмин", "Мэлрэг", " бергамот ", "Амброфикс пачули", "Пачули", ""]),
    ).toEqual(["Мэлрэг", "Бергамот", "Амброфикс", "Пачули"]);
  });
});

describe("suggestNote", () => {
  const known = ["Ягаан чинжүү", "Калабрийн бергамот", "Хуш мод", "Мэлрэг", "Бергамот"];

  it("returns null for a known note", () => {
    expect(suggestNote("Мэлрэг", known)).toBeNull();
  });
  it("uses the alias table first", () => {
    expect(suggestNote("Ягаан перец", known)).toBe("Ягаан чинжүү");
    expect(suggestNote("Кедр", known)).toBe("Хуш мод");
  });
  it("matches case-insensitively", () => {
    expect(suggestNote("бергамот", known)).toBe("Бергамот");
  });
  it("catches small misspellings", () => {
    expect(suggestNote("Калабрын бергамот", known)).toBe("Калабрийн бергамот");
  });
  it("does not force a match on a genuinely new note", () => {
    expect(suggestNote("Юзу", known)).toBeNull();
  });
});
