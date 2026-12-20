import { ImageResponse } from "next/og";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { getGiftCardByToken } from "@/features/gift-cards/server";
import {
  GIFT_MESSAGE_OG_FONT_FAMILY,
  caveatFonts,
  interFonts,
} from "@/features/gift-cards/og-font";
import { brandMarkDataUrl } from "@/features/gift-cards/og-logo";
import { designBackgroundDataUrl } from "@/features/gift-cards/og-background";
import {
  BRAND_MARK_RATIO,
  CARD_H,
  CARD_W,
  BACK_LAYOUT,
  CARD_SIDES,
  FRONT_LAYOUT,
  resolveOverlayColors,
  type CardSide,
  type CardUnit,
} from "@/features/gift-cards/layout";
import {
  GiftCardFront,
  GiftCardMessageBack,
} from "@/features/gift-cards/components/card-render";

/**
 * GET /api/gift-cards/<token>/image — картын PNG (1200×756), имэйл, OG,
 * «Зураг татах»-д (gift-cards-plan §5.3). Зураг нь `GiftCardFront` — DOM
 * preview (`GiftCardFace`)-тэй НЭГ renderer, байрлал `layout.ts`. Энд зөвхөн
 * satori-д хамаарах зүйл: фонт, дэвсгэр (sharp → JPEG), будсан лого, кэш.
 * `?download=1` — 2x, JPEG файл (утсанд хөнгөн).
 *
 * `?side=front` (анхдагч) — нүүр; `?side=back` — мэндчилгээ (Хэнд / Хэнээс /
 * Мэндчилгээ). Код, QR, token аль ч талд ХЭЗЭЭ Ч гарахгүй (зураг
 * хуваалцагдана). Token нь эрх.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  if (!(await isFeatureEnabled("gift_cards"))) {
    return new Response("Not found", { status: 404 });
  }
  const { token } = await params;
  const search = new URL(req.url).searchParams;
  const sideParam = search.get("side") ?? "front";
  if (!(CARD_SIDES as readonly string[]).includes(sideParam)) {
    return new Response("Bad request", { status: 400 });
  }
  const side = sideParam as CardSide;
  const card = await getGiftCardByToken(token, null);
  if (!card || card.status === "void") {
    return new Response("Not found", { status: 404 });
  }
  const d = card.design;
  // «Зураг татах» (`?download=1`) — хөтөч файл болгон хадгална.
  const download = search.get("download") === "1";
  // Татаж авах зураг 2x (2400×1512) — утсанд томруулж харахад бичиг тод.
  // Имэйл/OG нь 1200×756 хэвээр (имэйлийн жин).
  const scale = download ? 2 : 1;
  const x = (px: number) => px * scale;
  const u: CardUnit = (px) => `${x(px)}px`;
  const bgUrl = side === "back" ? d.backImageUrl : d.imageUrl;
  const markH =
    side === "back" ? BACK_LAYOUT.logo.height : FRONT_LAYOUT.logo.height;
  const [inter, caveat, mark, bg] = await Promise.all([
    interFonts(),
    // Мэндчилгээний фонт зөвхөн ар талд.
    side === "back" ? caveatFonts() : [],
    // Лого тал бүрт өөрийн өнгөөр (`overlay_colors.<side>.logo`).
    brandMarkDataUrl(new URL(req.url).origin, resolveOverlayColors(d)[side].logo),
    // Тал бүр өөрийн дэвсгэртэй: нүүр `imageUrl`, ар `backImageUrl`;
    // байхгүй бол загварын цул өнгө (+ чимэглэл/хүрээ).
    bgUrl ? designBackgroundDataUrl(bgUrl, x(CARD_W), x(CARD_H)) : null,
  ]);
  const fonts = [...inter, ...caveat];

  const background = bg ? (
    // eslint-disable-next-line @next/next/no-img-element -- satori
    <img
      src={bg}
      alt=""
      width={x(CARD_W)}
      height={x(CARD_H)}
      style={{ position: "absolute", left: 0, top: 0 }}
    />
  ) : null;
  const logo = mark ? (
    // eslint-disable-next-line @next/next/no-img-element -- satori
    <img
      src={mark}
      alt=""
      height={x(markH)}
      width={Math.round(x(markH) * BRAND_MARK_RATIO)}
    />
  ) : (
    <div
      style={{
        marginTop: u(12),
        fontSize: u(22),
        fontWeight: 700,
        letterSpacing: u(8),
        display: "flex",
      }}
    >
      VONSCENT
    </div>
  );

  const image = new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
      }}
    >
      {side === "back" ? (
        <GiftCardMessageBack
          design={d}
          text={card}
          u={u}
          fontFamily="Inter"
          messageFontFamily={GIFT_MESSAGE_OG_FONT_FAMILY}
          background={background}
          logo={logo}
        />
      ) : (
        <GiftCardFront
          design={d}
          text={card}
          u={u}
          fontFamily="Inter"
          background={background}
          logo={logo}
        />
      )}
    </div>,
    {
      width: x(CARD_W),
      height: x(CARD_H),
      fonts,
      // Карт өөрчлөгддөггүй (зөвхөн төлөв) — CDN дээр удаан хадгална.
      headers: { "Cache-Control": CACHE_CONTROL },
    },
  );
  if (!download) return image;

  // «Зураг татах»: 2x PNG нь ~6MB (зурагтай дэвсгэр) — утсанд хүнд, удаан.
  // JPEG q88 нь ~0.5–1MB, бичиг тод хэвээр. Картад тунгалаг хэсэг байхгүй.
  const png = Buffer.from(await image.arrayBuffer());
  const sharp = (await import("sharp")).default;
  const jpg = await sharp(png).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
  const name = `vonscent-gift-card-${card.amount}${side === "back" ? "-message" : ""}.jpg`;
  return new Response(new Uint8Array(jpg), {
    headers: {
      "Content-Type": "image/jpeg",
      "Content-Length": String(jpg.length),
      "Cache-Control": CACHE_CONTROL,
      "Content-Disposition": `attachment; filename="${name}"`,
    },
  });
}

const CACHE_CONTROL = "public, max-age=86400, immutable";
