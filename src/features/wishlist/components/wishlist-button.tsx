"use client";

import * as React from "react";
import { Heart } from "lucide-react";
import { cn } from "@/lib/utils";
import { useWishlist } from "@/features/wishlist/store";

const EMPTY: string[] = [];

/**
 * ❤ товч — ус (`productId`), бэлэн багц (`collectionId`, 0107) эсвэл
 * бэлгийн картын загвар (`giftCardId`, 0234). Store-д тус бүр тусдаа
 * жагсаалт (`ids` / `collectionIds` / `giftCardIds`).
 */
export function WishlistButton({
  productId,
  collectionId,
  giftCardId,
  className,
}: {
  className?: string;
} & (
  | { productId: string; collectionId?: never; giftCardId?: never }
  | { collectionId: string; productId?: never; giftCardId?: never }
  | { giftCardId: string; productId?: never; collectionId?: never }
)) {
  const kind =
    giftCardId != null
      ? "gift"
      : collectionId != null
        ? "collection"
        : "product";
  const id = (giftCardId ?? collectionId ?? productId) as string;
  const list = useWishlist((s) =>
    kind === "gift"
      ? (s.giftCardIds ?? EMPTY)
      : kind === "collection"
        ? (s.collectionIds ?? EMPTY)
        : s.ids,
  );
  const toggleProduct = useWishlist((s) => s.toggle);
  const toggleCollection = useWishlist((s) => s.toggleCollection);
  const toggleGiftCard = useWishlist((s) => s.toggleGiftCard);
  const toggle =
    kind === "gift"
      ? toggleGiftCard
      : kind === "collection"
        ? toggleCollection
        : toggleProduct;
  const [mounted, setMounted] = React.useState(false);
  React.useEffect(() => setMounted(true), []);

  const active = mounted && list.includes(id);

  return (
    <button
      type="button"
      aria-label="Хүслийн жагсаалтад нэмэх"
      aria-pressed={active}
      onClick={() => toggle(id)}
      className={cn(
        "bg-background/80 text-foreground hover:bg-background relative flex size-8 items-center justify-center rounded-full backdrop-blur transition-colors before:absolute before:top-1/2 before:left-1/2 before:size-11 before:-translate-1/2 before:content-['']",
        className,
      )}
    >
      <Heart className={cn("size-4", active && "fill-red-500 text-red-500")} />
    </button>
  );
}
