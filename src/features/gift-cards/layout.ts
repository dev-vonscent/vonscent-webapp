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
 * байх ёстой: систем лого, дүн, гарчиг, vonscent.mn-ийг энд тавина. Зургийн
 * чимэглэл баруун талд, дүнгийн хэсэгт орохгүй. `FRONT_LAYOUT`-ын элемент бүр
 * өөрийн хэсэг дотор багтана (`layout.test.ts`), admin editor-т давхарлаж
 * харуулна, зураг үүсгэх заавар (gift-cards-plan §9.2) мөн эндээс.
 */
export const FRONT_SAFE_AREAS = {
  logo: { x: 0, y: 0, w: 220, h: 130 },
  amount: { x: CARD_W - 360, y: 0, w: 360, h: 150 },
  text: { x: 48, y: 248, w: 560, h: 260 },
  footer: { x: 0, y: CARD_H - 80, w: 240, h: 80 },
} as const satisfies Record<string, CardRect>;

export const FRONT_LAYOUT = {
  /** Зүүн/баруун ирмэгээс — лого, дүн, текст, footer нэг босоо шугамд. */
  padX: 60,
  /** Лого ба дүнгийн дээд ирмэг. */
  padTop: 40,
  /** Footer-ийн доод ирмэг — зургийн доод хүрээ/чимэглэлээс дээш. */
  padBottom: 50,
  /** Лого: 60…134 × 40…116 — logo safe area (220×130) дотор. */
  logo: { height: 76 },
  /**
   * Дүн: 48px-ээр «1,000,000₮» ~260px — amount safe area-ийн зүүн ирмэг
   * (840px)-ээс баруун тийш (1140 − 260 = 880). Доод ирмэг ~122px < 150.
   */
  amount: { fontSize: 48, weight: 700 },
  points: { marginTop: 8, fontSize: 20, weight: 600 },
  /**
   * Зүүн дунд текстийн блок — `FRONT_SAFE_AREAS.text` (48…608 × 248…508)
   * дотор босоогоор голлоно. Агуулга ~250px ≤ 260.
   */
  body: { top: 248, height: 260, width: 540 },
  /** Гарчгийн дээрх «БЭЛГИЙН КАРТ» шошго (чимэглэлийн өнгөөр). */
  eyebrow: { fontSize: 16, weight: 600, letterSpacing: 3, marginBottom: 12 },
  heading: {
    // «Сар шинэдээ сайхан» ~515px — 540px-д мөрөндөө багтана.
    fontSize: 52,
    lineHeight: 1.08,
    weight: 600,
    letterSpacing: -1.3, // -0.025em @52
    maxLines: 2,
    maxChars: 60, // 0179 `gift_card_designs.heading`
  },
  /**
   * Нүүр нь зөвхөн cover: гарчгийн доор загварын ерөнхий текст
   * (`design.defaultMessage`, байхгүй бол `FRONT_FALLBACK_SUBTEXT`).
   * Хэрэглэгчийн нэр, мэндчилгээ, илгээгч нүүрэнд ХЭЗЭЭ Ч гарахгүй — ар талд.
   */
  subtext: {
    marginTop: 14,
    // 22px-ээр 120 тэмдэгт 3 мөрөнд.
    maxWidth: 520,
    fontSize: 22,
    lineHeight: 1.45,
    maxLines: 3,
    maxChars: 120, // 0179 `gift_card_designs.default_message`
  },
  /** vonscent.mn: 60…~165 × ~684…706 — footer safe area (240×80) дотор. */
  footer: { fontSize: 18, weight: 500, letterSpacing: 1 },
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

/** Загварт `defaultMessage` байхгүй үеийн нүүрний ерөнхий текст. */
export const FRONT_FALLBACK_SUBTEXT = "Өөрт тохирох үнэрээ өөрөө сонгоорой.";

/** Аль тал: нүүр (загвар, дүн) эсвэл ар (мэндчилгээ). */
export const CARD_SIDES = ["front", "back"] as const;
export type CardSide = (typeof CARD_SIDES)[number];

/**
 * Ар талын (мэндчилгээ) safe area — `back_image_path` зурагт эдгээр хэсэг
 * ХООСОН (бүдэг хээ л): систем лого, «БЭЛГИЙН КАРТ · дүн», «Сараа танд,» +
 * мэндчилгээ, «— Болд», vonscent.mn-ийг энд тавина. Дүнгийн хэсэг нүүртэй ижил
 * (бүх карт баруун дээд буланг дүнд үлдээнэ). Чимэглэл зах, булан, баруун
 * талд (~x 900–1170, y 160–600). `BACK_LAYOUT`-ын элемент бүр өөрийн хэсэг
 * дотор (`layout.test.ts`), admin editor-т давхарлаж харуулна.
 */
export const BACK_SAFE_AREAS = {
  logo: { x: 0, y: 0, w: 220, h: 150 },
  amount: { x: CARD_W - 360, y: 0, w: 360, h: 150 },
  letter: { x: 60, y: 150, w: 820, h: 440 },
  signature: { x: 560, y: 610, w: CARD_W - 560, h: CARD_H - 610 },
  footer: { x: 0, y: CARD_H - 100, w: 260, h: 100 },
} as const satisfies Record<string, CardRect>;

/** Тал бүрийн safe area (admin overlay, зураг үүсгэх заавар). */
export const SAFE_AREAS = {
  front: FRONT_SAFE_AREAS,
  back: BACK_SAFE_AREAS,
} as const;

/**
 * Ар тал — захидал маягийн мэндчилгээ: «Сараа танд,» → мэндчилгээ → баруун
 * доод буланд «— Болд» (бүгд Caveat), дээр нь лого ба «БЭЛГИЙН КАРТ · дүн».
 * Код, QR, token ХЭЗЭЭ Ч орохгүй: энэ тал ч PNG болж имэйл, Messenger-ээр
 * хуваалцагдана. Код+QR-тай ар тал нь зөвхөн бүртгэлийн «Миний бэлгийн карт»-д
 * (`my-gift-card.tsx`).
 */
export const BACK_LAYOUT = {
  /** Дотоод хүрээ (38px)-ээс ~50px зайтай — текст зах руу шахагдахгүй. */
  padX: 88,
  padY: 60,
  /**
   * Давхар нимгэн хүрээ (ирмэгээс) — захидлын цаас шиг. Зөвхөн зураггүй үед:
   * `back_image_path` өөрөө хүрээ/чимэглэлтэй.
   */
  frame: { inset: 28, radius: 36, stroke: 1.5, opacity: 0.4 },
  frameInner: { inset: 38, radius: 28, stroke: 1, opacity: 0.18 },
  logo: { height: 60 },
  /** Баруун дээд: «БЭЛГИЙН КАРТ» шошго + дүн. */
  eyebrow: { fontSize: 16, weight: 600, letterSpacing: 3 },
  amount: { marginTop: 6, fontSize: 30, weight: 700 },
  /**
   * Захидлын блок (хаяглалт + мэндчилгээ) энэ хайрцагт босоогоор голлоно —
   * богино мэндчилгээ дээд хэсэгт наалдаж доор нь хоосон үлдэхгүй.
   * Доод ирмэг (756 − 176 = 580px) нь гарын үсгийн дээд ирмэг (~647px)-ээс
   * дээш — урт мэндчилгээ гарын үсэгтэй шахалдахгүй. Өргөн 88…848 —
   * `BACK_SAFE_AREAS.letter` дотор, баруун тал (~900+) зургийн чимэглэлд.
   */
  letter: { top: 160, bottom: 176, width: 760 },
  /** Caveat-ийн x-өндөр Inter-ээс бага — тиймээс том кегль. */
  salutation: {
    fontSize: 52,
    lineHeight: 1.2,
    maxLines: 1,
    maxChars: GIFT_CARD_LIMITS.recipientName,
  },
  message: {
    marginTop: 8,
    /**
     * 120 тэмдэгт 42px-ээр (760px өргөнд) ~3 мөр; 4 мөр × 1.45 = ~244px +
     * хаяглалт 62px + 8 = ~314px < хайрцаг (756 − 160 − 176 = 420px).
     */
    fontSize: 42,
    lineHeight: 1.45,
    weight: 400,
    maxLines: 4,
    maxChars: GIFT_CARD_LIMITS.message,
  },
  /**
   * Баруун доод — «— Болд». 40 тэмдэгт Caveat-аар хүрээ хүртэл сунадаг тул
   * 32 тэмдэгтээр «…» тасална (`clampText`), өргөн нь мөн хязгаартай —
   * `BACK_SAFE_AREAS.signature` (x ≥ 560) дотор, footer-оос зайтай.
   */
  signature: {
    fontSize: 46,
    lineHeight: 1.2,
    bottom: 54,
    maxWidth: 500,
    maxChars: 32,
  },
  footer: { fontSize: 20, weight: 500, letterSpacing: 1 },
} as const;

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
  return `${chars.slice(0, Math.max(0, maxChars - 1)).join("").trimEnd()}…`;
}

/** ₮ → «100,000₮». Карт дээр мянганы таслалтай, зайгүй. */
export function money(amount: number): string {
  return `${amount.toLocaleString("en-US")}₮`;
}
