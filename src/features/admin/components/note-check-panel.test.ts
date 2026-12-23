import { describe, expect, it } from "vitest";
import { replaceNoteInText } from "./note-check-panel";

describe("replaceNoteInText", () => {
  it("replaces one note and keeps the order", () => {
    expect(
      replaceNoteInText(
        "Бергамот, Ягаан перец, Лаванда",
        "Ягаан перец",
        "Ягаан чинжүү",
      ),
    ).toBe("Бергамот, Ягаан чинжүү, Лаванда");
  });
  it("drops the duplicate a merge creates and empty entries", () => {
    expect(replaceNoteInText("Мэлрэг, , Жасмин", "Жасмин", "Мэлрэг")).toBe(
      "Мэлрэг",
    );
  });
  it("leaves text without the note untouched (apart from spacing)", () => {
    expect(replaceNoteInText("Ваниль,Амбер", "Жасмин", "Мэлрэг")).toBe(
      "Ваниль, Амбер",
    );
  });
});
