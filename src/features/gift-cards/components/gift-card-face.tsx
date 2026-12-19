import Image from "next/image";
import { cn } from "@/lib/utils";
import { formatGiftAmount } from "../lib";
import { FRONT_LAYOUT, type CardUnit } from "../layout";
import type { GiftCardDesign, GiftCardFaceText } from "../types";
import { GiftCardFront } from "./card-render";

/** Canvas px → контейнерийн өргөний хувь: `u(64)` = 64px @1200. */
const u: CardUnit = (px) => `${(px / 12).toFixed(3)}cqw`;

/**
 * Бэлгийн картын нүүр (gift-cards-plan §9.1) — DOM wrapper.
 *
 * Зураг нь `GiftCardFront` (`card-render.tsx`) — PNG route-тэй НЭГ renderer,
 * байрлал нь `layout.ts`. Энд зөвхөн DOM-д хамаарах зүйл: 1200×756 харьцаатай
 * `@container` (хэмжээ нь контейнерийн өргөнөөс, `cqw`), булан/сүүдэр,
 * `next/image` дэвсгэр, `.brand-mark` лого, хүртээмжийн нэр.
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
  text: GiftCardFaceText;
  className?: string;
  priority?: boolean;
}) {
  const recipient = text.recipientName.trim();

  return (
    <div
      className={cn(
        "@container relative aspect-1200/756 w-full overflow-hidden rounded-2xl shadow-sm select-none",
        className,
      )}
      style={{ backgroundColor: design.bgColor }}
      role="img"
      aria-label={`Vonscent бэлгийн карт, ${formatGiftAmount(text.amount)}${recipient ? `, ${recipient}-д` : ""}`}
    >
      <GiftCardFront
        design={design}
        text={text}
        u={u}
        background={
          design.imageUrl ? (
            <Image
              src={design.imageUrl}
              alt=""
              fill
              sizes="(min-width: 768px) 600px, 100vw"
              priority={priority}
              className="object-cover"
            />
          ) : null
        }
        logo={
          <span
            className="brand-mark block aspect-233/240"
            style={{ height: u(FRONT_LAYOUT.logo.height) }}
          />
        }
      />
    </div>
  );
}
