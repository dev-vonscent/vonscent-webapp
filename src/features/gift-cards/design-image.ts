/**
 * Бэлгийн картын загварын дэвсгэр зураг — нүүр (`gift_card_designs.image_path`)
 * ба мэндчилгээний ар тал (`back_image_path`), admin upload-ийн дүрэм. Browser
 * (урьдчилан шалгах) ба server (`/api/admin/gift-card-designs/[id]/image`,
 * эцсийн шалгалт) хоёулаа үүнийг уншина.
 *
 * Зураг нь статик дэвсгэр: нүүрэнд renderer (`card-render.tsx`) зөвхөн лого,
 * дүн, vonscent.mn-ийг давхарлана (гарчиг/мэндчилгээ хэрэгтэй бол зурагт
 * өөрт нь); ард лого, дүн, Хэнд / Хэнээс, шугам,
 * мэндчилгээ, vonscent.mn. Код, QR, token зурагт ч, PNG-д ч ХЭЗЭЭ Ч орохгүй.
 */
import { MAX_IMAGE_BYTES } from "@/lib/storage/limits";
import { CARD_H, CARD_W, type CardSide } from "./layout";

export const DESIGN_IMAGE = {
  /** Санал болгох хэмжээ — «Зураг татах» (2x JPEG) ч тод гарна. */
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

/** Хоёр талд нийтлэг шаардлага (upload талбар бүрийн доор). */
export const DESIGN_IMAGE_HINT = `JPG / PNG / WebP, санал болгох ${DESIGN_IMAGE.width}×${DESIGN_IMAGE.height} (1200:756 харьцаа, ±6% — 1536×1024 ч болно, төвөөс тайрна). Зурагт лого, дүн, вэб хаяг, нэр, код, QR, товч БҮҮ оруул — систем тавина. Зүүн дээд (лого), баруун дээд (дүн), зүүн доод (вэб хаяг) хоосон.`;

/** Тал тус бүрийн нэмэлт safe area (`FRONT_SAFE_AREAS` / `BACK_SAFE_AREAS`). */
export const DESIGN_IMAGE_SIDE_HINT: Record<CardSide, string> = {
  front:
    "Нүүр: систем зөвхөн лого, дүн, вэб хаягийг тавина — гарчиг, мэндчилгээ хэрэгтэй бол зурагт өөрт нь оруулж болно (дээрх гурван хэсгээс гадна).",
  back: "Ар: бүх загварт ижил бүтэц — бараан дэвсгэр дээр цайвар цаасан самбар (≈ x 81–1139, y 79–679 @1200×756), зүүн дээд булан нь тасархай (лого). Цаасны гол хэсэг (Хэнд / Хэнээс + мэндчилгээ), баруун дээд (дүн), цаасны доорх зурвас (вэб хаяг) хоосон. Чимэглэл баруун ирмэг, баруун доод буланд.",
};

const RATIO = CARD_W / CARD_H;

/** Хэмжээ тохирохгүй бол admin-д харуулах мессеж, тохирвол null. */
export function designImageSizeError(
  width: number,
  height: number,
): string | null {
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
export function designImageTargetSize(
  width: number,
  height: number,
): {
  width: number;
  height: number;
} {
  const w = Math.min(DESIGN_IMAGE.width, width, Math.floor(height * RATIO));
  return { width: w, height: Math.round(w / RATIO) };
}

const HASH = "[0-9a-f]{16}";

/**
 * Storage path: `gift-card-designs/<designId>/<side>-<sha16>.jpg`. Upload бүр
 * шинэ нэртэй — дарж бичихгүй (CDN/next/image-ийн хуучин кэш асуудалгүй),
 * хуучин файлыг устгахгүй.
 */
export function designImagePath(
  designId: string,
  side: CardSide,
  version: string,
): string {
  return `gift-card-designs/${designId}/${side}-${version}.jpg`;
}

/**
 * PATCH-ийн зам энэ загварын тухайн талынх эсэх — өөр хавтсын (бараа,
 * баннер) эсвэл нөгөө талын зургийг хүлээн авахгүй.
 *
 * Нүүрэнд хуучин хоёр хэлбэрийг ч зөвшөөрнө (хадгалсан загварыг дахин
 * хадгалахад унахгүй): ерөнхий upload-ийн `gift-cards/<x>.<ext>` (dev санд
 * байгаа), #396-ийн угтваргүй `gift-card-designs/<id>/<sha16>.jpg`.
 */
export function isDesignImagePath(
  designId: string,
  side: CardSide,
  path: string,
): boolean {
  if (!/^[a-z0-9-]{2,40}$/u.test(designId)) return false;
  const own = new RegExp(
    `^gift-card-designs/${designId}/${side}-${HASH}\\.jpg$`,
    "u",
  );
  if (own.test(path)) return true;
  if (side === "back") return false;
  return (
    new RegExp(`^gift-card-designs/${designId}/${HASH}\\.jpg$`, "u").test(
      path,
    ) || /^gift-cards\/[\w-]+\.(?:webp|jpg|jpeg|png)$/u.test(path)
  );
}
