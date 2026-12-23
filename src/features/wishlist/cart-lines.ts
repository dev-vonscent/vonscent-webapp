import type { CartCollection, CartItem } from "@/features/cart/store";
import type {
  Collection,
  CollectionPriceAtMl,
} from "@/features/collections/types";
import { toCartCollection } from "@/features/collections/to-cart";
import type { ProductDetail, Variant } from "@/lib/types";
import { packshotUrl } from "@/lib/packshot";

/**
 * «Бүгдийг сагслах»-д орох ус: одоо зарагдаж буй нь л. «Тун удахгүй» ус
 * (0125) нь `soldOut` боловч дууссан биш — ирэхийг хүлээж байгаа тул хүслийн
 * жагсаалтад тусад нь тоологдоно, сагсанд орохгүй.
 */
export function isAddable(p: ProductDetail): boolean {
  return !p.soldOut && !p.comingSoon;
}

/**
 * Хамгийн хямд ЗАРАГДАХ хэмжээ («-аас» үнэтэй ижил). Идэвхтэй ч дууссан,
 * савгүй хэмжээг сагсанд хийвэл checkout дээр л унана.
 */
export function cheapestVariant(p: ProductDetail): Variant | null {
  const sellable = p.variants.filter((v) => v.sellable);
  if (!sellable.length) return null;
  return sellable.reduce((a, b) => (b.price < a.price ? b : a));
}

/** «Бүгдийг сагслах»-ийн мөрүүд — ус бүрийн хамгийн хямд зарагдах хэмжээ. */
export function wishlistCartLines(
  items: ProductDetail[],
  cutoutOn: boolean,
): Omit<CartItem, "key" | "qty">[] {
  return items.filter(isAddable).flatMap((p) => {
    const v = cheapestVariant(p);
    if (!v) return [];
    return [
      {
        productId: p.id,
        slug: p.slug,
        name: p.name,
        brand: p.brand,
        variantId: v.id,
        ml: v.ml,
        unitPrice: v.price,
        basePrice: v.basePrice,
        saleLabel: v.saleLabel ?? null,
        image: packshotUrl(p.image, cutoutOn),
      },
    ];
  });
}

/**
 * Багцын хамгийн хямд АВЧ БОЛОХ хэмжээ («-аас» үнэтэй ижил). Аль ч хэмжээ
 * бүрдэхгүй (гишүүн дууссан) бол null — сагсанд орохгүй.
 */
export function cheapestBundlePrice(c: Collection): CollectionPriceAtMl | null {
  if (c.soldOut) return null;
  const ok = c.prices.filter((p) => p.available);
  if (!ok.length) return null;
  return ok.reduce((a, b) => (b.price < a.price ? b : a));
}

/** «Бүгдийг сагслах»-ийн багцын мөрүүд — багц бүрийн хамгийн хямд хэмжээ. */
export function wishlistBundleLines(
  bundles: Collection[],
  cutoutOn: boolean,
): Omit<CartCollection, "key" | "qty">[] {
  return bundles.flatMap((c) => {
    const row = cheapestBundlePrice(c);
    return row ? [toCartCollection(c, row, cutoutOn)] : [];
  });
}
