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

export const FRONT_LAYOUT = {
  /** Хэвтээ зай (зүүн/баруун) ба дээд/доод ирмэг. */
  padX: 64,
  padY: 48,
  logo: { height: 88 },
  amount: { fontSize: 60, weight: 700 },
  points: { marginTop: 12, fontSize: 24, weight: 600 },
  body: { top: 220, width: 640 },
  /** Гарчгийн дээрх «БЭЛГИЙН КАРТ» шошго (чимэглэлийн өнгөөр). */
  eyebrow: { fontSize: 18, weight: 600, letterSpacing: 3, marginBottom: 14 },
  heading: {
    fontSize: 60,
    lineHeight: 1.05,
    weight: 600,
    letterSpacing: -1.5, // -0.025em @60
    maxLines: 2,
    maxChars: 60, // 0179 `gift_card_designs.heading`
  },
  /**
   * Нүүр нь зөвхөн cover: гарчгийн доор загварын ерөнхий текст
   * (`design.defaultMessage`, байхгүй бол `FRONT_FALLBACK_SUBTEXT`).
   * Хэрэглэгчийн нэр, мэндчилгээ, илгээгч нүүрэнд ХЭЗЭЭ Ч гарахгүй — ар талд.
   */
  subtext: {
    marginTop: 20,
    // Баруун талын чимэглэлээс зай авна; 26px-ээр 120 тэмдэгт 3 мөрөнд.
    maxWidth: 540,
    fontSize: 26,
    lineHeight: 1.45,
    maxLines: 3,
    maxChars: 120, // 0179 `gift_card_designs.default_message`
  },
  footer: { fontSize: 20, weight: 500, letterSpacing: 1 },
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
  /** Давхар нимгэн хүрээ (ирмэгээс) — захидлын цаас шиг. */
  frame: { inset: 28, radius: 36, stroke: 1.5, opacity: 0.4 },
  frameInner: { inset: 38, radius: 28, stroke: 1, opacity: 0.18 },
  logo: { height: 60 },
  /** Баруун дээд: «БЭЛГИЙН КАРТ» шошго + дүн. */
  eyebrow: { fontSize: 16, weight: 600, letterSpacing: 3 },
  amount: { marginTop: 6, fontSize: 30, weight: 700 },
  /**
   * Захидлын блок (хаяглалт + мэндчилгээ) энэ хайрцагт босоогоор голлоно —
   * богино мэндчилгээ дээд хэсэгт наалдаж доор нь хоосон үлдэхгүй.
   * Доод ирмэг (756 − 176 = 580px) нь гарын үсгийн дээд ирмэг (~641px)-ээс
   * 60px дээр — урт мэндчилгээ гарын үсэгтэй шахалдахгүй.
   */
  letter: { top: 160, bottom: 176, width: 1024 },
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
     * 120 тэмдэгт 42px-ээр (1024px өргөнд) ~2.5 мөр; 4 мөр × 1.45 = ~244px +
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
   * зүүн доод footer (~230px хүртэл)-оос зайтай.
   */
  signature: {
    fontSize: 46,
    lineHeight: 1.2,
    bottom: 54,
    maxWidth: 680,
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
