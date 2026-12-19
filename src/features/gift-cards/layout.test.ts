import { describe, expect, it } from "vitest";
import {
  BACK_LAYOUT,
  CARD_H,
  FRONT_LAYOUT,
  clampText,
  contrastRatio,
  money,
  ornamentColor,
} from "./layout";

describe("clampText", () => {
  it("хязгаарт багтвал trim хийгээд хэвээр", () => {
    expect(clampText("  Номин  ", 40)).toBe("Номин");
    expect(clampText("а".repeat(40), 40)).toBe("а".repeat(40));
  });

  it("хэтэрвэл «…»-тай яг maxChars тэмдэгт", () => {
    const out = clampText("Өнөрболормаа Батцэцэг", 10);
    expect(Array.from(out)).toHaveLength(10);
    expect(out.endsWith("…")).toBe(true);
  });

  it("таслалтын өмнөх зайг авна", () => {
    expect(clampText("аб вг", 4)).toBe("аб…");
  });
});

describe("money", () => {
  it("мянганы таслалтай, зайгүй ₮", () => {
    expect(money(100000)).toBe("100,000₮");
  });
});

describe("FRONT_LAYOUT", () => {
  it("тэмдэгтийн хязгаар нь DB check-тэй ижил (0179)", () => {
    expect(FRONT_LAYOUT.heading.maxChars).toBe(60);
    expect(FRONT_LAYOUT.subtext.maxChars).toBe(120);
  });
});

describe("contrastRatio", () => {
  it("хар/цагаан = 21, ижил өнгө = 1", () => {
    expect(contrastRatio("#000000", "#FFFFFF")).toBeCloseTo(21, 1);
    expect(contrastRatio("#0E1B3B", "#0E1B3B")).toBe(1);
  });
});

describe("ornamentColor", () => {
  const base = { bgColor: "#0E1B3B", textColor: "#FFFFFF" };
  it("тод өргөлтийг (navy дээр алт) хэрэглэнэ", () => {
    expect(ornamentColor({ ...base, accentColor: "#C9A86A" })).toBe("#C9A86A");
  });
  it("хар шахам өргөлт → текстийн өнгө (ягаан дээр хар хэт хүнд)", () => {
    expect(
      ornamentColor({ bgColor: "#C2245C", textColor: "#FFFFFF", accentColor: "#0E0E0E" }),
    ).toBe("#FFFFFF");
  });
  it("дэвсгэртэй уусах өргөлт эсвэл null → текстийн өнгө", () => {
    expect(ornamentColor({ ...base, accentColor: "#14234A" })).toBe("#FFFFFF");
    expect(ornamentColor({ ...base, accentColor: null })).toBe("#FFFFFF");
  });
});

describe("BACK_LAYOUT", () => {
  it("хаяглалт + 4 мөр мэндчилгээ захидлын хайрцагт багтана", () => {
    const { letter, salutation, message } = BACK_LAYOUT;
    const box = CARD_H - letter.top - letter.bottom;
    const need =
      salutation.fontSize * salutation.lineHeight +
      message.marginTop +
      message.fontSize * message.lineHeight * message.maxLines;
    expect(need).toBeLessThanOrEqual(box);
  });
  it("урт мэндчилгээ гарын үсгийн дээд ирмэгээс дээр дуусна", () => {
    const { letter, signature } = BACK_LAYOUT;
    const signatureTop = CARD_H - signature.bottom - signature.fontSize * signature.lineHeight;
    expect(CARD_H - letter.bottom).toBeLessThan(signatureTop);
  });
  it("урт илгээгч «…»-аар тасарна", () => {
    const out = clampText("Батмэндийн Энхтүвшин, Оюунчимэг нар", BACK_LAYOUT.signature.maxChars);
    expect(out.endsWith("…")).toBe(true);
    expect(Array.from(out)).toHaveLength(BACK_LAYOUT.signature.maxChars);
  });
  it("тэмдэгтийн хязгаар нь DB check-тэй ижил (0179)", () => {
    expect(BACK_LAYOUT.message.maxChars).toBe(120);
    expect(BACK_LAYOUT.salutation.maxChars).toBe(40);
    // Гарын үсэг нь DB-ийн 40-өөс богино — «…»-аар тасарна.
    expect(BACK_LAYOUT.signature.maxChars).toBeLessThan(40);
  });
});
