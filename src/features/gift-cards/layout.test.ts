import { describe, expect, it } from "vitest";
import {
  BACK_LAYOUT,
  BACK_PAPER,
  BACK_SAFE_AREAS,
  CARD_H,
  CARD_W,
  FRONT_LAYOUT,
  FRONT_SAFE_AREAS,
  type CardRect,
  clampText,
  codeSideColors,
  contrastRatio,
  money,
  ornamentColor,
  parseOverlayColors,
  resolveOverlayColors,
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
    inside(
      { x: L.padX, y: L.padTop, w: Math.round(h * (233 / 240)), h },
      A.logo,
    );
  });
  it("дүн баруун дээд safe area дотор (1,000,000₮ ~0.56em/тэмдэгт)", () => {
    const w = Math.ceil("1,000,000₮".length * L.amount.fontSize * 0.56);
    inside(
      { x: CARD_W - L.padX - w, y: L.padTop, w, h: L.amount.fontSize },
      A.amount,
    );
  });
  it("нүүр зөвхөн лого, дүн, вэб хаягийн safe area-тай (гарчиг/текст байхгүй)", () => {
    expect(Object.keys(A).sort()).toEqual(["amount", "footer", "logo"]);
  });
  it("vonscent.mn зүүн доод safe area дотор", () => {
    const h = L.footer.fontSize * 1.25;
    inside(
      {
        x: L.padX,
        y: CARD_H - L.padBottom - h,
        w: 11 * L.footer.fontSize * 0.6,
        h,
      },
      A.footer,
    );
  });
  it("зураггүй загварын тойрог дүнгийн хэсэгт орохгүй", () => {
    const { cx, cy, outer } = L.rings;
    expect(cy - outer.r).toBeGreaterThan(A.amount.y + A.amount.h);
    expect(cx - outer.r).toBeGreaterThan(A.logo.x + A.logo.w);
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
      ornamentColor({
        bgColor: "#C2245C",
        textColor: "#FFFFFF",
        accentColor: "#0E0E0E",
      }),
    ).toBe("#FFFFFF");
  });
  it("дэвсгэртэй уусах өргөлт эсвэл null → текстийн өнгө", () => {
    expect(ornamentColor({ ...base, accentColor: "#14234A" })).toBe("#FFFFFF");
    expect(ornamentColor({ ...base, accentColor: null })).toBe("#FFFFFF");
  });
});

describe("codeSideColors", () => {
  it("bg = text (Үндсэн загвар) → уншигдах цагаан, muted нь text-ээс", () => {
    const c = codeSideColors({
      bgColor: "#0E1B3B",
      textColor: "#0E1B3B",
      mutedColor: "#0E1B3B",
    });
    expect(c.text).toBe("#FFFFFF");
    expect(c.muted).toBe("#FFFFFFbf");
    expect(contrastRatio(c.text, c.bg)).toBeGreaterThanOrEqual(4.5);
  });
  it("цайвар дэвсгэр дээр хар", () => {
    expect(
      codeSideColors({
        bgColor: "#F5EFE6",
        textColor: "#F5EFE6",
        mutedColor: "#EEEEEE",
      }).text,
    ).toBe("#111111");
  });
  it("тод өнгө тохируулсан бол хэвээр", () => {
    expect(
      codeSideColors({
        bgColor: "#0E1B3B",
        textColor: "#F5E6C8",
        mutedColor: "#B8A57A",
      }),
    ).toEqual({ bg: "#0E1B3B", text: "#F5E6C8", muted: "#B8A57A" });
  });
});

describe("BACK_SAFE_AREAS", () => {
  const B = BACK_LAYOUT;
  const A = BACK_SAFE_AREAS;
  const P = BACK_PAPER;
  const rowH = B.names.name.fontSize * B.names.name.lineHeight;
  /** Хамгийн урт (5 мөр) захидлын өндөр. */
  const letterH =
    rowH * 2 +
    B.names.rowGap +
    B.divider.marginTop +
    B.divider.stroke +
    B.message.marginTop +
    B.message.fontSize * B.message.lineHeight * B.message.maxLines;
  const box = CARD_H - B.letter.top - B.letter.bottom;

  it("том лого цаасны тасархай дотор", () => {
    const h = B.logo.height;
    inside(
      { x: B.logo.left, y: B.logo.top, w: Math.round(h * (233 / 240)), h },
      A.logo,
    );
    expect(h).toBeGreaterThanOrEqual(100);
  });
  it("дүн цаасны баруун дээд, тасархайн өндөрт", () => {
    const w = Math.ceil("1,000,000₮".length * B.amount.fontSize * 0.56);
    const right = P.x + P.w - B.amount.right;
    inside(
      { x: right - w, y: B.amount.top, w, h: B.amount.fontSize },
      A.amount,
    );
    expect(right).toBeLessThan(P.x + P.w);
  });
  it("нүүр, ар хоёр дүнгээ баруун дээд буланд", () => {
    expect(A.amount.x).toBeGreaterThan(CARD_W / 2);
    expect(FRONT_SAFE_AREAS.amount.x).toBeGreaterThan(CARD_W / 2);
  });
  it("захидлын блок цаасан дээр хэвтээ тэнхлэгээр голлосон", () => {
    const center = B.letter.left + B.letter.width / 2;
    expect(center).toBe(P.x + P.w / 2);
  });
  it("захидлын хайрцаг тасархайн доор, цаасан дотор, letter safe area дотор", () => {
    expect(B.letter.top).toBeGreaterThan(P.y + P.notch.h);
    expect(CARD_H - B.letter.bottom).toBeLessThan(P.y + P.h);
    inside(
      { x: B.letter.left, y: B.letter.top, w: B.letter.width, h: box },
      A.letter,
    );
    inside(A.letter, { x: P.x, y: P.y, w: P.w, h: P.h });
  });
  it("5 мөр мэндчилгээ + хазайлт хайрцагт багтана", () => {
    const lift =
      B.letter.width * Math.tan((Math.abs(B.message.rotate) * Math.PI) / 180);
    expect(letterH).toBeLessThanOrEqual(box);
    // Дээд талаас эхэлдэг тул 5 мөр ч хайрцгийн доод ирмэгийг давахгүй; баруун үзүүр өгсөнө.
    expect(lift).toBeLessThan(B.message.marginTop + B.divider.marginTop);
  });
  it("нэрс label-ийн баганаас хойш нэг x-ээс эхэлнэ, label багтана", () => {
    // «Хэнээс:» ~7 тэмдэгт × 0.62em.
    const labelW = 7 * B.names.label.fontSize * 0.62;
    expect(labelW).toBeLessThan(B.names.labelWidth);
    // Нэр label-аас тод: том кегль.
    expect(B.names.name.fontSize).toBeGreaterThan(B.names.label.fontSize * 2);
  });
  it("vonscent.mn цаасны доорх зурваст, safe area дотор", () => {
    const h = B.footer.fontSize * 1.25;
    const y = CARD_H - B.footer.bottom - h;
    expect(y).toBeGreaterThan(P.y + P.h);
    inside(
      { x: B.footer.left, y, w: 11 * B.footer.fontSize * 0.6, h },
      A.footer,
    );
  });
  it("баруун ирмэгийн чимэглэлд (тууз) ≥ 100px зай", () => {
    expect(P.x + P.w - (B.letter.left + B.letter.width)).toBeGreaterThanOrEqual(
      100,
    );
  });
  it("баруун доод илгээгчийн (гарын үсэг) хэсэг байхгүй", () => {
    expect(Object.keys(A)).not.toContain("signature");
  });
});

describe("BACK_LAYOUT", () => {
  it("тэмдэгтийн хязгаар нь DB check-тэй ижил (0235)", () => {
    expect(BACK_LAYOUT.message.maxChars).toBe(150);
    expect(BACK_LAYOUT.names.name.maxChars).toBe(40);
  });
});

describe("overlay өнгө", () => {
  const legacy = {
    bgColor: "#0E1B3B",
    textColor: "#FFFFFF",
    mutedColor: "#B8C0D6",
    accentColor: "#C9A86A",
  };

  it("тохируулаагүй загвар хуучин өнгөөрөө (fallback)", () => {
    const c = resolveOverlayColors({ ...legacy, overlayColors: null });
    expect(c.front).toEqual({
      logo: "#FFFFFF",
      amount: "#FFFFFF",
      footer: "#B8C0D6",
    });
    expect(c.back).toEqual({
      logo: "#FFFFFF",
      amount: "#FFFFFF",
      to: "#FFFFFF",
      from: "#FFFFFF",
      divider: "#C9A86A",
      message: "#FFFFFF",
      footer: "#B8C0D6",
    });
  });

  it("нүүрний логоны өнгө зөвхөн нүүрний логод — ар, дүн, мэндчилгээ хөдлөхгүй", () => {
    const base = resolveOverlayColors(legacy);
    const c = resolveOverlayColors({
      ...legacy,
      overlayColors: { front: { logo: "#FF0000" } },
    });
    expect(c.front.logo).toBe("#FF0000");
    expect({ ...c.front, logo: base.front.logo }).toEqual(base.front);
    expect(c.back).toEqual(base.back);
  });

  it("ар талын элемент тус бүр бие даасан", () => {
    const base = resolveOverlayColors(legacy);
    const c = resolveOverlayColors({
      ...legacy,
      overlayColors: { back: { to: "#111111", divider: "#222222" } },
    });
    expect(c.back.to).toBe("#111111");
    expect(c.back.from).toBe(base.back.from);
    expect(c.back.divider).toBe("#222222");
    expect(c.back.message).toBe(base.back.message);
    expect(c.front).toEqual(base.front);
  });

  it("parseOverlayColors: буруу HEX, мэдэгдэхгүй түлхүүр, буруу бүтцийг хаяна", () => {
    expect(parseOverlayColors(null)).toBeNull();
    expect(parseOverlayColors([])).toBeNull();
    expect(parseOverlayColors({ front: "#FFFFFF" })).toBeNull();
    expect(
      parseOverlayColors({
        front: { logo: "#ABCDEF", amount: "red", x: "#000000" },
        back: { to: "#000000" },
        side: { logo: "#000000" },
      }),
    ).toEqual({ front: { logo: "#ABCDEF" }, back: { to: "#000000" } });
  });
});
