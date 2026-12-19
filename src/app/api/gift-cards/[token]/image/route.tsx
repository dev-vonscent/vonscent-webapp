import { ImageResponse } from "next/og";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { getGiftCardByToken } from "@/features/gift-cards/server";
import { interFonts } from "@/features/gift-cards/og-font";
import { brandMarkDataUrl } from "@/features/gift-cards/og-logo";
import { designBackgroundDataUrl } from "@/features/gift-cards/og-background";
import {
  BRAND_MARK_RATIO,
  CARD_H,
  CARD_W,
  FRONT_LAYOUT,
  type CardUnit,
} from "@/features/gift-cards/layout";
import { GiftCardFront } from "@/features/gift-cards/components/card-render";

/**
 * GET /api/gift-cards/<token>/image — картын PNG (1200×756), имэйл, OG,
 * «Зураг татах»-д (gift-cards-plan §5.3). Зураг нь `GiftCardFront` — DOM
 * preview (`GiftCardFace`)-тэй НЭГ renderer, байрлал `layout.ts`. Энд зөвхөн
 * satori-д хамаарах зүйл: фонт, дэвсгэр (sharp → JPEG), будсан лого, кэш.
 * Код ХЭЗЭЭ Ч гарахгүй (зураг хуваалцагдана). Token нь эрх.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  if (!(await isFeatureEnabled("gift_cards"))) {
    return new Response("Not found", { status: 404 });
  }
  const { token } = await params;
  const card = await getGiftCardByToken(token, null);
  if (!card || card.status === "void") {
    return new Response("Not found", { status: 404 });
  }
  const d = card.design;
  // «Зураг татах» (`?download=1`) — хөтөч файл болгон хадгална.
  const download = new URL(req.url).searchParams.get("download") === "1";
  // Татаж авах зураг 2x (2400×1512) — утсанд томруулж харахад бичиг тод.
  // Имэйл/OG нь 1200×756 хэвээр (имэйлийн жин).
  const scale = download ? 2 : 1;
  const x = (px: number) => px * scale;
  const u: CardUnit = (px) => `${x(px)}px`;
  const markH = FRONT_LAYOUT.logo.height;
  const [fonts, mark, bg] = await Promise.all([
    interFonts(),
    brandMarkDataUrl(new URL(req.url).origin, d.textColor),
    d.imageUrl ? designBackgroundDataUrl(d.imageUrl, x(CARD_W), x(CARD_H)) : null,
  ]);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
        }}
      >
        <GiftCardFront
          design={d}
          text={card}
          u={u}
          fontFamily="Inter"
          background={
            bg ? (
              // eslint-disable-next-line @next/next/no-img-element -- satori
              <img
                src={bg}
                alt=""
                width={x(CARD_W)}
                height={x(CARD_H)}
                style={{ position: "absolute", left: 0, top: 0 }}
              />
            ) : null
          }
          logo={
            mark ? (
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
            )
          }
        />
      </div>
    ),
    {
      width: x(CARD_W),
      height: x(CARD_H),
      fonts,
      // Карт өөрчлөгддөггүй (зөвхөн төлөв) — CDN дээр удаан хадгална.
      headers: {
        "Cache-Control": "public, max-age=86400, immutable",
        ...(download && {
          "Content-Disposition": `attachment; filename="vonscent-gift-card-${card.amount}.png"`,
        }),
      },
    },
  );
}
