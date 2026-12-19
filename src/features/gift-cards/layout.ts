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
  body: { top: 216, width: 640 },
  heading: {
    fontSize: 60,
    lineHeight: 1.05,
    weight: 600,
    letterSpacing: -1.5, // -0.025em @60
    maxLines: 2,
    maxChars: 60, // 0179 `gift_card_designs.heading`
  },
  recipient: {
    marginTop: 32,
    fontSize: 32,
    weight: 700,
    maxLines: 1,
    maxChars: GIFT_CARD_LIMITS.recipientName,
  },
  message: {
    marginTop: 12,
    // Баруун талын чимэглэлээс зай авна; 24px-ээр 120 тэмдэгт 3 мөрөнд.
    maxWidth: 540,
    fontSize: 24,
    lineHeight: 1.45,
    maxLines: 3,
    maxChars: GIFT_CARD_LIMITS.message,
  },
  from: {
    marginTop: 24,
    fontSize: 24,
    weight: 700,
    maxChars: GIFT_CARD_LIMITS.fromName,
  },
  footer: { fontSize: 22, weight: 500 },
  /**
   * Зураггүй загварын чимэглэл: нэг төвтэй хоёр нимгэн тойрог (gradient-гүй).
   * Тойргийн төв (cx, cy) ба радиус — canvas px.
   */
  rings: {
    cx: 950,
    cy: 430,
    inner: { r: 160, stroke: 1.5 },
    outer: { r: 184, stroke: 1, opacity: 0.35 },
  },
} as const;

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
