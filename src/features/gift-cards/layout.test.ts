import { describe, expect, it } from "vitest";
import { FRONT_LAYOUT, clampText, money } from "./layout";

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
    expect(FRONT_LAYOUT.message.maxChars).toBe(120);
    expect(FRONT_LAYOUT.recipient.maxChars).toBe(40);
    expect(FRONT_LAYOUT.from.maxChars).toBe(40);
  });
});
