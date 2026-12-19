/**
 * Бэлгийн картын загварын нүүрний дэвсгэр зураг (`gift_card_designs.image_path`)
 * — admin upload-ийн дүрэм. Browser (урьдчилан шалгах) ба server
 * (`/api/admin/gift-card-designs/[id]/image`, эцсийн шалгалт) хоёулаа үүнийг
 * уншина.
 *
 * Зураг нь текстгүй: лого, дүн, гарчиг, ерөнхий текст, vonscent.mn-ийг
 * renderer (`GiftCardFront`) дээр нь зурна — чимэглэлийг баруун талд байрлуул.
 */
import { MAX_IMAGE_BYTES } from "@/lib/storage/limits";
import { CARD_H, CARD_W } from "./layout";

export const DESIGN_IMAGE = {
  /** Санал болгох хэмжээ — PNG «Зураг татах» (2x) ч тод гарна. */
  width: CARD_W * 2,
  height: CARD_H * 2,
  /** Үүнээс жижиг бол 1200×756 PNG-д бүдэг гарна. */
  minWidth: CARD_W,
  minHeight: CARD_H,
  /**
   * 1200:756 (≈1.587)-аас зөрөх хүлцэл. Бага зөрүүг server төвөөс нь
   * тайрч тааруулна — AI-ийн түгээмэл 1536×1024 (1.5, −5.5%) нь дээд/доод
   * талаасаа ~28px алдана (renderer ч өмнө нь ингэж тайрдаг байсан). 16:9,
   * 4:3 мэт их зөрүү бол чимэглэл тайрагдах эрсдэлтэй тул татгалзана.
   */
  aspectTolerance: 0.06,
  types: ["image/jpeg", "image/png", "image/webp"] as readonly string[],
  /** Server-т ирэх дээд хэмжээ (Vercel-ийн 4.5MB body хязгаараас доош). */
  maxBytes: MAX_IMAGE_BYTES,
  /** Browser-т сонгох эх файлын дээд хэмжээ (дараа нь 2400px JPEG болгоно). */
  maxSourceBytes: 20 * 1024 * 1024,
} as const;

export const DESIGN_IMAGE_ACCEPT = DESIGN_IMAGE.types.join(",");

export const DESIGN_IMAGE_HINT = `JPG / PNG / WebP, ${DESIGN_IMAGE.width}×${DESIGN_IMAGE.height} (1200:756 харьцаа), текстгүй. Чимэглэл баруун талд — бичгийг систем тавина.`;

const RATIO = CARD_W / CARD_H;

/** Хэмжээ тохирохгүй бол admin-д харуулах мессеж, тохирвол null. */
export function designImageSizeError(width: number, height: number): string | null {
  if (!(width > 0 && height > 0)) return "Зургийг уншиж чадсангүй.";
  const ratio = width / height;
  if (Math.abs(ratio / RATIO - 1) > DESIGN_IMAGE.aspectTolerance) {
    return `Харьцаа ${width}×${height} байна — 1200:756 (жишээ нь ${DESIGN_IMAGE.width}×${DESIGN_IMAGE.height}) байх ёстой.`;
  }
  if (width < DESIGN_IMAGE.minWidth || height < DESIGN_IMAGE.minHeight) {
    return `${width}×${height} хэт жижиг — дор хаяж ${DESIGN_IMAGE.minWidth}×${DESIGN_IMAGE.minHeight}, санал болгох ${DESIGN_IMAGE.width}×${DESIGN_IMAGE.height}.`;
  }
  return null;
}

/**
 * Хадгалах хэмжээ: харьцааг яг 1200:756 болгож (төвөөс тайрна), өргөнийг
 * 2400-д хашна. Жижиг эхийг томруулахгүй.
 */
export function designImageTargetSize(width: number, height: number): {
  width: number;
  height: number;
} {
  const w = Math.min(DESIGN_IMAGE.width, width, Math.floor(height * RATIO));
  return { width: w, height: Math.round(w / RATIO) };
}

/**
 * Storage path: `gift-card-designs/<designId>/<version>.jpg`. Upload бүр шинэ
 * нэртэй — дарж бичихгүй тул CDN/next/image-ийн хуучин кэш асуудал үүсэхгүй.
 */
export function designImagePath(designId: string, version: string): string {
  return `gift-card-designs/${designId}/${version}.jpg`;
}

/**
 * PATCH-ийн `image_path` энэ загварынх эсэх. Хуучин ерөнхий upload-ийн
 * (`gift-cards/…`) зургууд dev дээр байгаа тул хэвээр зөвшөөрнө.
 */
export function isDesignImagePath(designId: string, path: string): boolean {
  if (path.includes("..")) return false;
  return (
    path.startsWith(`gift-card-designs/${designId}/`) ||
    /^gift-cards\/[\w-]+\.(?:webp|jpg|jpeg|png)$/u.test(path)
  );
}
