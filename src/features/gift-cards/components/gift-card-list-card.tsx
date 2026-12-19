import Link from "next/link";
import { GIFT_CARD_AMOUNTS } from "@/lib/constants";
import { WishlistButton } from "@/features/wishlist/components/wishlist-button";
import { formatGiftAmount, giftDesignPath } from "../lib";
import type { GiftCardDesign } from "../types";
import { GiftCardFace } from "./gift-card-face";

const MIN_AMOUNT = GIFT_CARD_AMOUNTS[0];
const MAX_AMOUNT = GIFT_CARD_AMOUNTS[GIFT_CARD_AMOUNTS.length - 1];

/**
 * `/gift-cards` жагсаалт ба хүслийн жагсаалтын card — барааны card шиг:
 * зураг (картын нүүр), доор нэр, үнийн хүрээ, ❤.
 * Дарахад `/gift-cards/<id>` дэлгэрэнгүй (маягт).
 */
export function GiftCardListCard({
  design,
  eager = false,
}: {
  design: GiftCardDesign;
  /** Эхний дэлгэцний card — дэвсгэр зургийг lazy биш татна (LCP). */
  eager?: boolean;
}) {
  const href = giftDesignPath(design.id);
  return (
    <div className="group flex flex-col">
      <Link
        href={href}
        className="group-hover:shadow-lift block rounded-2xl transition-all duration-300 active:scale-[0.99]"
      >
        <GiftCardFace
          design={design}
          text={{ amount: MIN_AMOUNT }}
          priority={eager}
          className="shadow-none"
        />
      </Link>

      {/* ❤ зурган дээр биш: картын баруун дээд буланд дүн зурагддаг.
          -my-1.5: товч (32px) нэрийн мөрөөс (20px) өндөр — нэр, үнийн
          хоорондох зайг томруулахгүй. */}
      <div className="mt-3 flex items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <Link
            href={href}
            className="hover:text-gold-strong font-serif text-base/tight font-medium transition-colors"
          >
            {design.title}
          </Link>
        </div>
        <WishlistButton
          giftCardId={design.id}
          className="bg-secondary hover:bg-secondary/70 -my-1.5 shrink-0"
        />
      </div>
      <span className="text-foreground/70 mt-1 text-sm font-semibold tracking-tight whitespace-nowrap tabular-nums max-sm:text-xs">
        {formatGiftAmount(MIN_AMOUNT)} – {formatGiftAmount(MAX_AMOUNT)}
      </span>
    </div>
  );
}
