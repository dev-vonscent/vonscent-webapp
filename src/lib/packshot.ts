import type { ProductImage } from "@/lib/types";

/**
 * Cutout зураг (туг `packshot_cutout`, 0206) — тунгалаг сав, 4:5 canvas.
 *
 * Сагс, захиалгын мөр г.м. зөвхөн URL (string) хадгалдаг газар cutout эсэхийг
 * Storage-ийн замаас нь танина: `products/<slug>/cutout-<uuid>.webp`
 * (scripts/upload-cutouts.ts, new-product-pipeline.ts). Тийм бол тайрахгүй,
 * картын фон дээр харуулна — тунгалаг сав `bg-muted` дээр «хөвөхгүй».
 */
export const CUTOUT_URL_RE = /\/cutout-[^/]+\.webp(?:[?#]|$)/i;

export function isCutoutUrl(url: string | null | undefined): boolean {
  return !!url && CUTOUT_URL_RE.test(url);
}

/**
 * Жижиг зургийн (thumbnail) fit: cutout бол фон + бүтнээр, эс бөгөөс хуучин
 * `object-cover`.
 */
export function thumbFitClass(url: string | null | undefined): string {
  return isCutoutUrl(url) ? "bg-packshot object-contain" : "object-cover";
}

/**
 * Харуулах/хадгалах URL: туг нээлттэй, cutout байвал cutout, эс бөгөөс `url`.
 * Туг client дээр `useFeatureFlag`, server дээр `isFeatureEnabled`-ээр.
 */
export function packshotUrl(
  image: Pick<ProductImage, "url" | "cutoutUrl"> | null | undefined,
  cutoutOn: boolean,
): string | null {
  if (!image) return null;
  return (cutoutOn && image.cutoutUrl) || image.url;
}
