import type { CartExtra } from "@/features/cart/store";

/**
 * Checkout-д «Бэлгийн боолт» санал болгох эсэх (клиент, 2026-12-23) — сагсаар
 * ч, «Захиалах»-аар ч нэг дүрэм:
 *
 *   Гарна    — захиалгад дор хаяж нэг үнэртэн (декант), багц, бүтэн үнэртэн
 *              эсвэл үлдэгдэлтэй шил байвал (холимог захиалга ч).
 *   Гарахгүй — зөвхөн дагалдах хэрэгсэл (хайрцаг, сав, шприц) эсвэл хоосон
 *              шил: боох зүйл байхгүй.
 *
 * Боолт нь өөрөө нөөцтэй (`getShopPackagingOptions`): дууссан төрөл checkout-д
 * харагдахгүй, бүгд дууссан бол хэсэг бүхэлдээ нуугдана.
 *
 * `sealed` тэмдэггүй мөр (тэмдэг нэмэгдэхээс өмнөх хадгалсан сагс) бүтэн
 * үнэртэн байж болох тул санал болгоно.
 */
export function canWrapOrder({
  items,
  collections,
  extras,
}: {
  items: readonly unknown[];
  collections: readonly unknown[];
  extras: readonly Pick<CartExtra, "mode" | "sealed">[];
}): boolean {
  return (
    items.length > 0 ||
    collections.length > 0 ||
    extras.some((e) => e.mode === "leftover_liquid" || e.sealed !== false)
  );
}
