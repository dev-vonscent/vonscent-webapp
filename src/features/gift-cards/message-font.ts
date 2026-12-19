import localFont from "next/font/local";

/**
 * Мэндчилгээний фонт (Caveat, OFL — `fonts/README.md`). Зөвхөн
 * `GiftCardMessageBack`-ийн мэндчилгээний текстэд; дүн, шошго, товч, код,
 * гарчиг Inter хэвээр. PNG (satori) нь ижил фонтын TTF-ийг `og-font.ts`-ээс
 * авна — хоёр тал ижил glyph.
 *
 * `preload: false` — `GiftCardFace` олон хуудсанд (админ, жагсаалт) импортлогддог;
 * фонт зөвхөн мэндчилгээ зурагдах үед татагдана.
 */
const caveat = localFont({
  src: "./fonts/Caveat-Regular.woff2",
  weight: "400",
  style: "normal",
  display: "swap",
  preload: false,
  adjustFontFallback: false,
});

/** DOM: Caveat → сайтын Inter (`--font-sans`). */
export const GIFT_MESSAGE_FONT_FAMILY = `${caveat.style.fontFamily}, var(--font-sans), system-ui, sans-serif`;
