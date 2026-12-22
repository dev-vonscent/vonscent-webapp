import type * as React from "react";
import { cn } from "@/lib/utils";
import { formatGiftAmount } from "../lib";
import { BACK_LAYOUT, FRONT_LAYOUT, type CardUnit } from "../layout";
import type { GiftCardDesign, GiftCardFaceText } from "../types";
import { GIFT_MESSAGE_FONT_FAMILY } from "../message-font";
import { GiftCardFront, GiftCardMessageBack } from "./card-render";
import { CardBackground, CardImageLoader } from "./card-image-loader";

/** Canvas px → контейнерийн өргөний хувь: `u(64)` = 64px @1200. */
const u: CardUnit = (px) => `${(px / 12).toFixed(3)}cqw`;

/**
 * 1200×756 харьцаатай `@container` (хэмжээ нь контейнерийн өргөнөөс, `cqw`),
 * булан/сүүдэр, хүртээмжийн нэр — хоёр тал ижил хүрээтэй.
 *
 * Дэвсгэр зурагтай бол зураг ирэх хүртэл skeleton (`CardImageLoader`) —
 * загварын `bgColor` ачааллын үеэр харагдахгүй. Зураггүй загвар цул өнгөөрөө.
 */
function CardFrame({
  bgColor,
  hasImage,
  label,
  className,
  children,
}: {
  bgColor: string;
  hasImage: boolean;
  label: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div
      className={cn(
        "@container relative aspect-1200/756 w-full overflow-hidden rounded-2xl select-none",
        className,
      )}
      style={hasImage ? undefined : { backgroundColor: bgColor }}
      role="img"
      aria-label={label}
    >
      {hasImage ? <CardImageLoader>{children}</CardImageLoader> : children}
    </div>
  );
}

/** Сайтын лого (`.brand-mark`, CSS mask + `currentColor`). */
function BrandMark({ height }: { height: number }) {
  return (
    <span
      className="brand-mark block aspect-233/240"
      style={{ height: u(height) }}
    />
  );
}

/**
 * Бэлгийн картын нүүр (gift-cards-plan §9.1) — DOM wrapper. Загварын cover:
 * лого, дүн, гарчиг, ерөнхий текст, чимэглэл. Хэрэглэгчийн нэр, мэндчилгээ,
 * илгээгч ЭНД ГАРАХГҮЙ — ар тал (`GiftCardMessageBackFace`).
 *
 * Зураг нь `GiftCardFront` (`card-render.tsx`) — PNG route-тэй НЭГ renderer,
 * байрлал нь `layout.ts`. Энд зөвхөн DOM-д хамаарах зүйл: хүрээ,
 * `next/image` дэвсгэр, `.brand-mark` лого.
 *
 * Preview, жагсаалт, хүлээн авагчийн хуудас, админ бүгд үүнийг ашиглана.
 * Код энд ХЭЗЭЭ Ч гарахгүй: карт хуваалцагдана, код нь нууц (§5.3).
 */
export function GiftCardFace({
  design,
  text,
  className,
  priority = false,
}: {
  design: GiftCardDesign;
  /** Нүүр нь cover — зөвхөн дүн (нэр/мэндчилгээ нь `GiftCardMessageBackFace`). */
  text: Pick<GiftCardFaceText, "amount">;
  className?: string;
  priority?: boolean;
}) {
  return (
    <CardFrame
      bgColor={design.bgColor}
      hasImage={Boolean(design.imageUrl)}
      className={className}
      label={`Vonscent бэлгийн карт, ${formatGiftAmount(text.amount)}, ${design.heading}`}
    >
      <GiftCardFront
        design={design}
        text={text}
        u={u}
        background={
          design.imageUrl ? (
            <CardBackground src={design.imageUrl} priority={priority} />
          ) : null
        }
        logo={<BrandMark height={FRONT_LAYOUT.logo.height} />}
      />
    </CardFrame>
  );
}

/**
 * Картын ар тал — мэндчилгээ (Хэнд / Хэнээс / Мэндчилгээ), PNG-ийн
 * `?side=back`-тай НЭГ renderer. Дэвсгэр нь `design.backImageUrl`. Код, QR энд байхгүй (бүртгэлийн код+QR-тай
 * ар тал нь `my-gift-card.tsx`-ийн `GiftCardBack`).
 */
export function GiftCardMessageBackFace({
  design,
  text,
  className,
}: {
  design: GiftCardDesign;
  text: GiftCardFaceText;
  className?: string;
}) {
  const recipient = text.recipientName.trim();
  const from = text.fromName.trim();
  const message = text.message.trim() || design.defaultMessage || "";
  const label = [
    "Бэлгийн картын мэндчилгээ",
    recipient && `Хэнд: ${recipient}`,
    from && `Хэнээс: ${from}`,
    message,
  ]
    .filter(Boolean)
    .join(". ");
  return (
    <CardFrame
      bgColor={design.bgColor}
      hasImage={Boolean(design.backImageUrl)}
      className={className}
      label={label}
    >
      <GiftCardMessageBack
        design={design}
        text={text}
        u={u}
        background={
          design.backImageUrl ? (
            <CardBackground src={design.backImageUrl} />
          ) : null
        }
        messageFontFamily={GIFT_MESSAGE_FONT_FAMILY}
        logo={<BrandMark height={BACK_LAYOUT.logo.height} />}
      />
    </CardFrame>
  );
}
