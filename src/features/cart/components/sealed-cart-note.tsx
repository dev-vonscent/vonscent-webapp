"use client";

import { TicketSlash } from "lucide-react";
import { useFeatureFlag } from "@/components/feature-flags";
import type { CartExtra } from "@/features/cart/store";

/**
 * Сагсны sheet-ийн анхааруулга (0238): сонгосон мөрөнд бүтэн (лацтай)
 * үнэртэн байвал купон түүнд үйлчлэхгүй. Бусад бараатай холилдсон бол
 * купон хэрхэн тооцогдохыг нэг мөрөөр нэмж хэлнэ; зөвхөн бүтэн сав бол
 * гарчиг л. Бүтэн савгүй эсвэл туг `coupon_sealed_exclusion` хаалттай үед
 * гарахгүй.
 */
export function SealedCartNote({
  extras,
  isSelected,
  otherSelected,
}: {
  extras: Pick<CartExtra, "key" | "sealed">[];
  isSelected: (key: string) => boolean;
  /** Бүтэн савнаас өөр (купонд хамрагдах) мөр сонгогдсон эсэх. */
  otherSelected: boolean;
}) {
  const on = useFeatureFlag("coupon_sealed_exclusion");
  if (!on || !extras.some((e) => e.sealed === true && isSelected(e.key))) {
    return null;
  }
  return (
    <div
      role="note"
      className="warning-callout bg-warning-surface flex gap-3 rounded-xl p-3.5"
    >
      <TicketSlash
        aria-hidden
        className="text-warning mt-0.5 size-5 shrink-0"
      />
      <div className="space-y-0.5">
        <p className="text-foreground text-sm font-medium">
          Бүтэн үнэртэнд купон үйлчлэхгүй
        </p>
        {otherSelected && (
          <p className="text-muted-foreground text-xs text-balance">
            Купоны хөнгөлөлт зөвхөн бусад бараанд тооцогдоно.
          </p>
        )}
      </div>
    </div>
  );
}
