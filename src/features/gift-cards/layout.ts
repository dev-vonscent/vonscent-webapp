/**
 * Бэлгийн картын байрлалын нэг эх сурвалж (gift-cards-plan §9.1, canvas
 * «00 · Safe zone»). Бүх тоо нь 1200×756 canvas-ийн px — DOM preview
 * (`cqw`) ба PNG (`next/og`, px × scale) хоёулаа үүнийг `card-render.tsx`-ээр
 * уншина. Байрлал өөрчлөх бол ЗӨВХӨН энд.
 */
import { GIFT_CARD_LIMITS } from "@/lib/constants";

export const CARD_W = 1200;
export const CARD_H = 756;

/** Лого (`public/brand/von-mark.png`, `.brand-mark`)-ийн өргөн/өндөр. */
export const BRAND_MARK_RATIO = 233 / 240;

/** Canvas-ийн px → тухайн орчны CSS урт («0.5cqw», «48px»). */
export type CardUnit = (px: number) => string;

/** Canvas дээрх тэгш өнцөгт (px). */
export interface CardRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Нүүрний safe area — дэвсгэр зурагт (admin upload, AI) эдгээр хэсэг ХООСОН
 * байх ёстой: систем зөвхөн лого, дүн, vonscent.mn-ийг энд тавина. Нүүрний
 * гарчиг/мэндчилгээ кодоор ГАРАХГҮЙ — хэрэгтэй бол зурагт өөрт нь шингэнэ.
 * `FRONT_LAYOUT`-ын элемент бүр өөрийн хэсэг дотор багтана (`layout.test.ts`),
 * admin editor-т давхарлаж харуулна, зураг үүсгэх заавар (gift-cards-plan §9.2)
 * мөн эндээс.
 */
export const FRONT_SAFE_AREAS = {
  logo: { x: 0, y: 0, w: 220, h: 180 },
  amount: { x: CARD_W - 360, y: 0, w: 360, h: 130 },
  footer: { x: 0, y: CARD_H - 88, w: 240, h: 88 },
} as const satisfies Record<string, CardRect>;

/**
 * Нүүр = загварын cover: лого, сонгосон дүн, vonscent.mn — өөр системийн бичиг
 * (шошго, гарчиг, тайлбар, V point) БАЙХГҮЙ. Хэрэглэгчийн нэр, мэндчилгээ,
 * илгээгч ч ХЭЗЭЭ Ч энд биш — ар талд.
 */
export const FRONT_LAYOUT = {
  /** Зүүн/баруун ирмэгээс — лого, дүн, footer нэг босоо шугамд. */
  padX: 60,
  /** Лого ба дүнгийн дээд ирмэг. */
  padTop: 40,
  /** Footer-ийн доод ирмэг — зургийн доод хүрээ/чимэглэлээс дээш. */
  padBottom: 50,
  /** Том лого (ар талынхтай ижил): 60…167 × 40…150 — logo safe area (220×180) дотор. */
  logo: { height: 110 },
  /**
   * Дүн: 48px-ээр «1,000,000₮» ~270px — amount safe area-ийн зүүн ирмэг
   * (840px)-ээс баруун тийш (1140 − 270 = 870). Доод ирмэг ~88px < 130.
   */
  amount: { fontSize: 48, weight: 700 },
  /** vonscent.mn: 60…~218 × ~676…706 — footer safe area (240×88) дотор. */
  footer: { fontSize: 24, weight: 500, letterSpacing: 1 },
  /**
   * Зураггүй загварын чимэглэл (`card-ornaments.tsx`): нэг төвтэй хоёр нимгэн тойрог (gradient-гүй).
   * Тойргийн төв (cx, cy) ба радиус — canvas px.
   */
  rings: {
    cx: 950,
    cy: 430,
    inner: { r: 160, stroke: 1.5 },
    outer: { r: 184, stroke: 1, opacity: 0.35 },
  },
} as const;

/** Аль тал: нүүр (загвар, дүн) эсвэл ар (мэндчилгээ). */
export const CARD_SIDES = ["front", "back"] as const;
export type CardSide = (typeof CARD_SIDES)[number];

/**
 * Ар талын дэвсгэр зураг (`back_image_path`) бүх загварт НЭГ бүтэцтэй:
 * бараан дэвсгэр дээр цайвар «захидлын цаас» самбар, зүүн дээд булан нь
 * тасархай (тэнд лого). Тоо нь admin-д оруулсан загварын зургаас хэмжсэн
 * canvas px. Текст бүр үүн дээр байрлана — зургийн бүтэц өөрчлөгдвөл ЗӨВХӨН
 * энд засна.
 */
export const BACK_PAPER = {
  x: 81,
  y: 79,
  w: 1058,
  h: 600,
  /** Зүүн дээд тасархай (самбарын зүүн дээд булангаас). */
  notch: { w: 176, h: 105 },
} as const;

/**
 * Ар талын (мэндчилгээ) safe area — `back_image_path` зурагт эдгээр хэсэг
 * ХООСОН (бүдэг хээ л): тасархай дахь лого, цаасны баруун дээд дүн, цаасны
 * голд «Хэнд / Хэнээс» блок + шугам + мэндчилгээ, цаасны доорх бараан
 * зурваст vonscent.mn. Чимэглэл (тууз, гялбаа) баруун ирмэг, баруун доод
 * буланд. `BACK_LAYOUT`-ын элемент бүр өөрийн хэсэг дотор (`layout.test.ts`),
 * admin editor-т давхарлаж харуулна.
 */
export const BACK_SAFE_AREAS = {
  logo: {
    x: 0,
    y: 0,
    w: BACK_PAPER.x + BACK_PAPER.notch.w,
    h: BACK_PAPER.y + BACK_PAPER.notch.h,
  },
  amount: {
    x: 760,
    y: BACK_PAPER.y,
    w: BACK_PAPER.x + BACK_PAPER.w - 760,
    h: BACK_PAPER.notch.h,
  },
  letter: { x: 160, y: 190, w: 900, h: 460 },
  footer: {
    x: 0,
    y: BACK_PAPER.y + BACK_PAPER.h,
    w: 360,
    h: CARD_H - BACK_PAPER.y - BACK_PAPER.h,
  },
} as const satisfies Record<string, CardRect>;

/** Тал бүрийн safe area (admin overlay, зураг үүсгэх заавар). */
export const SAFE_AREAS = {
  front: FRONT_SAFE_AREAS,
  back: BACK_SAFE_AREAS,
} as const;

/**
 * Ар тал — `BACK_PAPER` цаасан самбар дээрх захидал:
 *
 *   [лого — тасархайд]                         100,000₮
 *        Хэнд:      Номин
 *        Хэнээс:    Тэмүүлэн
 *        ──────────────────────────
 *        мэндчилгээ (Caveat, бага зэрэг хазайсан)
 *   vonscent.mn (цаасны доорх зурваст)
 *
 * Захидлын блок цаасан дээр хэвтээ тэнхлэгээр голлож, босоогоор цаасны
 * тасархайн доороос тогтмол байрлалд эхэлнэ; дотор нь зүүн тийш зэрэгцэнэ. Label нь
 * Inter жижиг/бүдэг, нэр нь Caveat том — нэр тод. Хоёр нэр нэг босоо
 * шугамаас (`names.labelWidth`) эхэлнэ. Илгээгч зөвхөн энэ блокт нэг удаа.
 *
 * Код, QR, token ХЭЗЭЭ Ч орохгүй: энэ тал ч PNG болж имэйл, Messenger-ээр
 * хуваалцагдана. Код+QR-тай ар тал нь зөвхөн бүртгэлийн «Миний бэлгийн карт»-д
 * (`my-gift-card.tsx`).
 */
export const BACK_LAYOUT = {
  /**
   * Давхар нимгэн хүрээ (ирмэгээс) — захидлын цаас шиг. Зөвхөн зураггүй үед:
   * `back_image_path` өөрөө самбар/чимэглэлтэй.
   */
  frame: { inset: 28, radius: 36, stroke: 1.5, opacity: 0.4 },
  frameInner: { inset: 38, radius: 28, stroke: 1, opacity: 0.18 },
  /**
   * Том лого тасархайн голд: 74…181 × 37…147 (тасархай 0…257 × 0…184).
   */
  logo: { height: 110, left: 104, top: 37 },
  /**
   * Дүн — цаасны баруун дээд, тасархайн өндрийн (79…184) голд: баруун ирмэг
   * нь цаасны ирмэгээс 56px.
   */
  amount: { fontSize: 34, weight: 700, right: 56, top: 114 },
  /**
   * Захидлын блок: цаасны голд 840px өргөн (190…1030 — баруун ирмэгийн
   * туузнаас зайтай), 205…640 хайрцгийн дээд талаас тогтмол — бичих явцад
   * нэрс хөдлөхгүй, мэндчилгээ доошоо урсана (5 мөр хайрцгийг дүүргэнэ).
   */
  letter: { left: 190, width: 840, top: 205, bottom: CARD_H - 640 },
  /** «Хэнд» / «Хэнээс» мөр — label (Inter) + нэр (Caveat), baseline-аар. */
  names: {
    /** Label-ийн багана — хоёр нэр нэг x-ээс эхэлнэ. */
    labelWidth: 128,
    rowGap: 4,
    label: { fontSize: 22, weight: 500, letterSpacing: 0.5, opacity: 0.72 },
    /** Caveat-ийн x-өндөр Inter-ээс бага — тиймээс том кегль. */
    name: {
      fontSize: 50,
      lineHeight: 1.15,
      maxChars: GIFT_CARD_LIMITS.recipientName,
    },
  },
  /** Нэрсийн доорх нимгэн хөндлөн шугам (захидлын өргөнөөр). */
  divider: { marginTop: 16, stroke: 1.5 },
  message: {
    marginTop: 22,
    /**
     * 150 тэмдэгт 42px-ээр (840px өргөнд) ~4 мөр; хэрэглэгчийн мөр
     * шилжилттэй бол 5 мөр хүртэл (`layout.test.ts`: хайрцагт багтана).
     */
    fontSize: 42,
    lineHeight: 1.3,
    weight: 400,
    maxLines: 5,
    maxChars: GIFT_CARD_LIMITS.message,
    /**
     * Гараар бичсэн мэт бага зэрэг өгсүүлж хазайлгана (зүүн дээд булангаас
     * эргэнэ — мөр таслалт эргэлтээс өмнө тул DOM, satori ижил). 840px
     * өргөнд баруун үзүүр ~22px дээш.
     */
    rotate: -1.5,
  },
  /** vonscent.mn — цаасны доорх бараан зурваст, цаасны зүүн ирмэгтэй нэг шугамд. */
  footer: {
    fontSize: 24,
    weight: 500,
    letterSpacing: 1,
    left: BACK_PAPER.x,
    bottom: 28,
  },
} as const;

/**
 * Кодоор давхарлаж зурагддаг элемент бүрийн өнгө — загвар тус бүрт, тал
 * тусдаа (`gift_card_designs.overlay_colors`, 0233). Нэг элементийн өнгийг
 * солиход бусад нь хөдлөхгүй; нүүр ба ар бие биеэ дагахгүй.
 *
 * «Хэнд» / «Хэнээс» мөрийн өнгө нь label ба нэр хоёуланд үйлчилнэ.
 */
export const OVERLAY_COLOR_KEYS = {
  front: ["logo", "amount", "footer"],
  back: ["logo", "amount", "to", "from", "divider", "message", "footer"],
} as const;

export type FrontOverlayKey = (typeof OVERLAY_COLOR_KEYS.front)[number];
export type BackOverlayKey = (typeof OVERLAY_COLOR_KEYS.back)[number];

/** Бүрэн шийдэгдсэн өнгө (renderer уншина). */
export interface OverlayColors {
  front: Record<FrontOverlayKey, string>;
  back: Record<BackOverlayKey, string>;
}

/** Санд хадгалсан хэлбэр — түлхүүр бүр заавал биш (null/орхисон → fallback). */
export interface StoredOverlayColors {
  front?: Partial<Record<FrontOverlayKey, string>>;
  back?: Partial<Record<BackOverlayKey, string>>;
}

/** Админы өнгө сонгогчийн нэр. */
export const OVERLAY_COLOR_LABELS: {
  front: Record<FrontOverlayKey, string>;
  back: Record<BackOverlayKey, string>;
} = {
  front: { logo: "Лого", amount: "Дүн", footer: "vonscent.mn" },
  back: {
    logo: "Лого",
    amount: "Дүн",
    to: "«Хэнд» мөр",
    from: "«Хэнээс» мөр",
    divider: "Тусгаарлах шугам",
    message: "Мэндчилгээ",
    footer: "vonscent.mn",
  },
};

export const HEX_COLOR = /^#[0-9a-fA-F]{6}$/u;

/**
 * Сангийн `overlay_colors` (jsonb, итгэлгүй) → зөвхөн мэдэгдэх түлхүүр ба
 * зөв HEX. Буруу/хоосон бол null — fallback ажиллана.
 */
export function parseOverlayColors(raw: unknown): StoredOverlayColors | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const out: StoredOverlayColors = {};
  for (const side of CARD_SIDES) {
    const src = (raw as Record<string, unknown>)[side];
    if (!src || typeof src !== "object" || Array.isArray(src)) continue;
    const picked: Record<string, string> = {};
    for (const key of OVERLAY_COLOR_KEYS[side]) {
      const v = (src as Record<string, unknown>)[key];
      if (typeof v === "string" && HEX_COLOR.test(v)) picked[key] = v;
    }
    if (Object.keys(picked).length > 0) out[side] = picked;
  }
  return out.front || out.back ? out : null;
}

/**
 * Элемент бүрийн өнгө. Тохируулаагүй түлхүүр нь өмнөх (0233-аас өмнөх)
 * дүрмээрээ: лого/дүн/нэр/мэндчилгээ = текстийн өнгө, vonscent.mn = бүдэг,
 * ар талын шошго/шугам = чимэглэлийн өнгө — хуучин загвар өөрчлөгдөхгүй.
 */
export function resolveOverlayColors(design: {
  bgColor: string;
  textColor: string;
  mutedColor: string;
  accentColor: string | null;
  overlayColors?: StoredOverlayColors | null;
}): OverlayColors {
  const text = design.textColor;
  const muted = design.mutedColor;
  const ink = ornamentColor(design);
  const saved = design.overlayColors ?? {};
  return {
    front: {
      logo: text,
      amount: text,
      footer: muted,
      ...saved.front,
    },
    back: {
      logo: text,
      amount: text,
      to: text,
      from: text,
      divider: ink,
      message: text,
      footer: muted,
      ...saved.back,
    },
  };
}

/** sRGB харьцангуй гэрэлтэлт (WCAG). `#RRGGBB` л хүлээн авна. */
function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  const ch = [n >> 16, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

/** Хоёр өнгөний WCAG тодролын харьцаа (1–21). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [
    number,
    number,
  ];
  return (hi + 0.05) / (lo + 0.05);
}

/**
 * Бүртгэлийн «Код» талын өнгө (`my-gift-card.tsx`). Тэр тал зураггүй, цул
 * `bgColor` дээр код, QR, хуулах товч — тиймээс overlay өнгө биш, дэвсгэр
 * дээр ЗААВАЛ уншигдах өнгө. Хуучин `textColor` нь админ overlay өнгөнд
 * шилжсэнээс хойш засагдахаа больсон (жишээ нь «Үндсэн» загварт bg = text =
 * #0E1B3B байж код огт харагдахгүй байв).
 *
 * text: `textColor` 4.5:1-ээс тод бол түүнийг, эс бөгөөс цагаан/хар-аас
 * тод нь. muted: `mutedColor` 3:1 бол түүнийг, эс бөгөөс text-ийн 75%.
 */
export function codeSideColors(design: {
  bgColor: string;
  textColor: string;
  mutedColor: string;
}): { bg: string; text: string; muted: string } {
  const bg = HEX_COLOR.test(design.bgColor) ? design.bgColor : "#0E1B3B";
  const pick = (c: string, min: number) =>
    HEX_COLOR.test(c) && contrastRatio(c, bg) >= min ? c : null;
  const text =
    pick(design.textColor, 4.5) ??
    (contrastRatio("#FFFFFF", bg) >= contrastRatio("#111111", bg)
      ? "#FFFFFF"
      : "#111111");
  const muted = pick(design.mutedColor, 3) ?? `${text}bf`;
  return { bg, text, muted };
}

/**
 * Чимэглэлийн (тойрог, дүрс, хүрээ) өнгө: өргөлтийн өнгө дэвсгэр дээр хангалттай
 * тод бөгөөд хэт хүнд биш бол түүнийг, эс бөгөөс текстийн өнгө. Админ өнгө
 * сольсон ч дүрс алга болохгүй, хар өргөлт өнгөлөг дэвсгэрийг дарахгүй.
 */
export function ornamentColor(design: {
  bgColor: string;
  textColor: string;
  accentColor: string | null;
}): string {
  const accent = design.accentColor;
  if (!accent) return design.textColor;
  const ratio = contrastRatio(accent, design.bgColor);
  // Хар/цагаан шахам өргөлт (luminance < 0.02 эсвэл > 0.9) нь шугаман дүрсэд
  // хэт ширүүн — текстийн өнгө илүү зөөлөн.
  const lum = luminance(accent);
  return ratio >= 2 && lum > 0.02 && lum < 0.9 ? accent : design.textColor;
}

/**
 * Тэмдэгтийн дээд хязгаараар таслах (grapheme биш — кирилл, латин, тоо нь
 * нэг code point). Хэтэрвэл «…»-аар төгсгөнө. CSS-ийн мөрийн clamp нь
 * үүний ард хоёр дахь хамгаалалт.
 */
export function clampText(text: string, maxChars: number): string {
  const t = text.trim();
  const chars = Array.from(t);
  if (chars.length <= maxChars) return t;
  return `${chars
    .slice(0, Math.max(0, maxChars - 1))
    .join("")
    .trimEnd()}…`;
}

/** ₮ → «100,000₮». Карт дээр мянганы таслалтай, зайгүй. */
export function money(amount: number): string {
  return `${amount.toLocaleString("en-US")}₮`;
}
