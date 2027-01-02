import { describe, expect, it } from "vitest";
import {
  bpToPercent,
  leadDaysLabel,
  parseMoney,
  percentToBp,
  profitOf,
  payoutLabel,
} from "./money";

describe("profitOf — SQL fb_profit()-тэй ижил", () => {
  it("танилцуулгын жишээ", () => {
    expect(profitOf(1_429_000, 1500)).toBe(214_350);
    expect(profitOf(470_000, 1000)).toBe(47_000);
  });
  it("0.5-ыг дээш тоймлоно", () => {
    expect(profitOf(5, 1000)).toBe(1); // 0.5
    expect(profitOf(4, 1000)).toBe(0); // 0.4
  });
  it("0% → 0", () => expect(profitOf(500_000, 0)).toBe(0));
});

describe("хувь ↔ basis point", () => {
  it("percentToBp", () => {
    expect(percentToBp("15")).toBe(1500);
    expect(percentToBp("12,5")).toBe(1250);
    expect(percentToBp("0")).toBe(0);
    expect(percentToBp("100")).toBe(10000);
  });
  it("буруу утга → null", () => {
    expect(percentToBp("")).toBeNull();
    expect(percentToBp("101")).toBeNull();
    expect(percentToBp("1.234")).toBeNull();
    expect(percentToBp("-1")).toBeNull();
  });
  it("bpToPercent", () => {
    expect(bpToPercent(1500)).toBe("15");
    expect(bpToPercent(1250)).toBe("12.5");
  });
});

describe("parseMoney", () => {
  it("таслал, зай, ₮-ийг хасна", () => {
    expect(parseMoney("1,429,000")).toBe(1_429_000);
    expect(parseMoney("1 429 000₮")).toBe(1_429_000);
    expect(parseMoney("-5000")).toBe(-5000);
  });
  it("бутархай, хоосон → null", () => {
    expect(parseMoney("12.5")).toBeNull();
    expect(parseMoney("")).toBeNull();
  });
});

describe("leadDaysLabel", () => {
  it("хүрээ, ганц, хоосон", () => {
    expect(leadDaysLabel(7, 10)).toBe("7–10 хоног");
    expect(leadDaysLabel(7, 7)).toBe("7 хоног");
    expect(leadDaysLabel(null, 12)).toBe("12 хоног");
    expect(leadDaysLabel(null, null)).toBeNull();
  });
});

describe("payoutLabel", () => {
  it("оруулсан ба авах нийт дүн", () => {
    expect(payoutLabel(1200000, 228000)).toBe(
      "Оруулсан 1,200,000₮ · Авах 1,428,000₮",
    );
  });
});
