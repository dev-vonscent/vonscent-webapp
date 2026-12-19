import { describe, expect, it } from "vitest";
import {
  BACK_LAYOUT,
  BACK_SAFE_AREAS,
  CARD_H,
  CARD_W,
  FRONT_LAYOUT,
  FRONT_SAFE_AREAS,
  type CardRect,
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

/** `inner` нь `outer` дотор (ирмэгт хүрэхгүй). */
function inside(inner: CardRect, outer: CardRect) {
  expect(inner.x).toBeGreaterThan(outer.x);
  expect(inner.y).toBeGreaterThan(outer.y);
  expect(inner.x + inner.w).toBeLessThan(outer.x + outer.w);
  expect(inner.y + inner.h).toBeLessThan(outer.y + outer.h);
}

describe("FRONT_SAFE_AREAS", () => {
  const L = FRONT_LAYOUT;
  const A = FRONT_SAFE_AREAS;

  it("лого зүүн дээд safe area дотор", () => {
    const h = L.logo.height;
    inside({ x: L.padX, y: L.padTop, w: Math.round(h * (233 / 240)), h }, A.logo);
  });
  it("дүн + V point баруун дээд safe area дотор (1,000,000₮ ~0.56em/тэмдэгт)", () => {
    const w = Math.ceil("1,000,000₮".length * L.amount.fontSize * 0.56);
    const h = L.amount.fontSize + L.points.marginTop + L.points.fontSize * 1.25;
    inside({ x: CARD_W - L.padX - w, y: L.padTop, w, h }, A.amount);
  });
  it("гарчиг + ерөнхий текст зүүн дунд safe area дотор", () => {
    const need =
      L.eyebrow.fontSize +
      L.eyebrow.marginBottom +
      L.heading.fontSize * L.heading.lineHeight * L.heading.maxLines +
      L.subtext.marginTop +
      L.subtext.fontSize * L.subtext.lineHeight * L.subtext.maxLines;
    expect(need).toBeLessThanOrEqual(L.body.height);
    inside(
      { x: L.padX, y: L.body.top + 1, w: L.body.width, h: L.body.height - 2 },
      A.text,
    );
    expect(L.subtext.maxWidth).toBeLessThanOrEqual(L.body.width);
  });
  it("vonscent.mn зүүн доод safe area дотор", () => {
    const h = L.footer.fontSize * 1.25;
    inside(
      { x: L.padX, y: CARD_H - L.padBottom - h, w: 11 * L.footer.fontSize * 0.6, h },
      A.footer,
    );
  });
  it("зураггүй загварын тойрог дүнгийн хэсэгт орохгүй", () => {
    const { cx, cy, outer } = L.rings;
    expect(cy - outer.r).toBeGreaterThan(A.amount.y + A.amount.h);
    expect(cx - outer.r).toBeGreaterThan(A.text.x + A.text.w);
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

describe("BACK_SAFE_AREAS", () => {
  const B = BACK_LAYOUT;
  const A = BACK_SAFE_AREAS;

  it("лого зүүн дээд safe area дотор", () => {
    const h = B.logo.height;
    inside({ x: B.padX, y: B.padY, w: Math.round(h * (233 / 240)), h }, A.logo);
  });
  it("«БЭЛГИЙН КАРТ» + 1,000,000₮ баруун дээд safe area дотор", () => {
    const eyebrowW = Math.ceil(12 * (B.eyebrow.fontSize * 0.62 + B.eyebrow.letterSpacing));
    const amountW = Math.ceil("1,000,000₮".length * B.amount.fontSize * 0.56);
    const w = Math.max(eyebrowW, amountW);
    const h = B.eyebrow.fontSize * 1.25 + B.amount.marginTop + B.amount.fontSize;
    inside({ x: CARD_W - B.padX - w, y: B.padY, w, h }, A.amount);
  });
  it("нүүр, ар хоёр баруун дээд буланг дүнд ижил үлдээнэ", () => {
    expect(A.amount).toEqual(FRONT_SAFE_AREAS.amount);
  });
  it("хаяглалт + мэндчилгээний хайрцаг letter safe area дотор", () => {
    inside(
      {
        x: B.padX,
        y: B.letter.top,
        w: B.letter.width,
        h: CARD_H - B.letter.top - B.letter.bottom,
      },
      A.letter,
    );
  });
  it("гарын үсэг signature safe area дотор", () => {
    const h = B.signature.fontSize * B.signature.lineHeight;
    inside(
      {
        x: CARD_W - B.padX - B.signature.maxWidth,
        y: CARD_H - B.signature.bottom - h,
        w: B.signature.maxWidth,
        h,
      },
      A.signature,
    );
  });
  it("vonscent.mn зүүн доод safe area дотор", () => {
    const h = B.footer.fontSize * 1.25;
    inside(
      { x: B.padX, y: CARD_H - B.padY - h, w: 11 * B.footer.fontSize * 0.6, h },
      A.footer,
    );
  });
  it("баруун талд чимэглэлийн зай үлдэнэ (letter-ийн баруун ирмэгээс ≥ 280px)", () => {
    expect(CARD_W - (A.letter.x + A.letter.w)).toBeGreaterThanOrEqual(280);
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
