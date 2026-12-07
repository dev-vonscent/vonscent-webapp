import { formatPrice } from "@/lib/format";
import type { ProductDetail } from "@/lib/types";

/** Google хайлтын үр дүн ~160 тэмдэгтээс хойш тасалдаг. */
const DESCRIPTION_MAX = 160;

type SeoProduct = Pick<
  ProductDetail,
  "name" | "brand" | "description" | "variants" | "startingPrice" | "comingSoon"
>;

/**
 * Админы идэвхжүүлсэн хэмжээнүүд «2/5/10/20ml» хэлбэрээр. Үлдэгдэл (`inStock`)
 * биш `isActive`-ээр шүүнэ — нөөц хэлбэлзэх бүрт хайлтын гарчиг солигдохгүй.
 */
export function seoSizes(variants: SeoProduct["variants"]): string | null {
  const sizes = [
    ...new Set(variants.filter((v) => v.isActive).map((v) => v.ml)),
  ].sort((a, b) => a - b);
  return sizes.length ? `${sizes.join("/")}ml` : null;
}

/** Үгийн дундуур таслахгүй, тасалсан бол «…» нэмнэ. */
function clip(text: string, max: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(" ");
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:—-]+$/, "")}…`;
}

/**
 * Барааны хуудасны `<title>` ба meta description. Хайлтын үр дүнд хүмүүсийн
 * хайдаг «үнэ», хэмжээ, ₮ шууд харагдахаар (GSC: «үнэ», «price», «5ml»
 * хайлт олон, барааны хуудасны CTR бага). «үнэ»-г хэмжээнээс өмнө тавьсан
 * — урт нэр ~60 тэмдэгтээс давахад хэмжээ нь л тасарна.
 *
 * Зөвхөн өгөгдлөөс тогтмол бодогдоно (огноо/санамсаргүй утгагүй) — ISR.
 */
export function productSeoMeta(product: SeoProduct): {
  title: string;
  description: string;
} {
  const sizes = seoSizes(product.variants);
  const title = `${product.name} — ${product.brand} үнэ${sizes ? `, ${sizes}` : ""}`;

  const offer = product.comingSoon
    ? "Тун удахгүй."
    : product.startingPrice > 0
      ? `${formatPrice(product.startingPrice)}-өөс.`
      : "";
  const lead = [
    `${product.name} (${product.brand}) сүрчгийг ${sizes ? `${sizes} ` : ""}decant-аар.`,
    offer,
  ]
    .filter(Boolean)
    .join(" ");

  return {
    title,
    description: clip(`${lead} ${product.description}`, DESCRIPTION_MAX),
  };
}
