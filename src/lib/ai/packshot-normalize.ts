import sharp from "sharp";

/**
 * Cutout (тунгалаг фонтой сав) → картын 4:5 frame-д тогтсон найруулга.
 *
 * Image model хэмжээ, суурийн шугамыг тогтмол барьж чаддаггүй тул AI /
 * segmentation зөвхөн савыг ялгаж, найруулгыг энд код хийнэ
 * (`Claude outputs/packshot-cutout-plan.md` §3.4):
 *
 *   1. alpha > `ALPHA_MIN`-ээр bbox олж trim;
 *   2. `CANVAS` хэмжээтэй ТУНГАЛАГ canvas;
 *   3. харьцааг хадгалж `BOX`-д багтаана (өндөр ≤ 60%, өргөн ≤ 64%);
 *   4. савны ёроол = `BASELINE` шугам, хэвтээгээр голлуулна;
 *   5. alpha-тай webp. Фон, сүүдэр нэмэхгүй — өнгийг картын CSS шийднэ.
 *
 * Pure (сан, сүлжээ хөндөхгүй) — script (`upload-cutouts.ts`) ба шинэ барааны
 * урсгал хоёулаа ашиглана.
 */

export const PACKSHOT_CANVAS = { width: 1024, height: 1280 } as const;
/** Савны хайрцаг — canvas-ийн хувиар (картын дээр туршиж тааруулах утга). */
export const PACKSHOT_BOX = { height: 0.6, width: 0.64 } as const;
/** Савны ёроолын шугам, canvas-ийн өндрийн хувиар. */
export const PACKSHOT_BASELINE = 0.86;
/**
 * Картын фон — `globals.css`-ийн `--packshot`-тэй ИЖИЛ байх ёстой.
 * `flattenPackshot` cutout-ыг үүн дээр буулгаж галерейн `url` болгоно
 * (туг хаалттай карт, нотын зургийн лавлах, collection/hero, OG).
 */
export const PACKSHOT_BG = "#e7e5e2";
/** Үүнээс бүдэг alpha-г (сүүдрийн үлдэгдэл, шуугиан) bbox-д тоолохгүй. */
const ALPHA_MIN = 8;

export class PackshotError extends Error {}

export interface NormalizedPackshot {
  webp: Buffer;
  /** Canvas дээрх савны байрлал (px) — тест ба лог. */
  placed: { left: number; top: number; width: number; height: number };
}

/** Alpha сувгаас `ALPHA_MIN`-ээс тод пикселийн bbox. Тунгалаг пиксел байхгүй бол null. */
export async function alphaBounds(input: Buffer): Promise<{
  left: number;
  top: number;
  width: number;
  height: number;
  imageWidth: number;
  imageHeight: number;
  hasTransparency: boolean;
} | null> {
  const img = sharp(input).ensureAlpha();
  const { data, info } = await img
    .extractChannel(3)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = info;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  let transparent = 0;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const a = data[row + x];
      if (a <= ALPHA_MIN) {
        transparent++;
        continue;
      }
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) return null;
  return {
    left: minX,
    top: minY,
    width: maxX - minX + 1,
    height: maxY - minY + 1,
    imageWidth: w,
    imageHeight: h,
    // Хүрээний 1%-иас бага нь тунгалаг бол фоныг арилгаагүй гэж үзнэ.
    hasTransparency: transparent > w * h * 0.01,
  };
}

/**
 * Cutout-ыг шалгана — model-оос ирсэн PNG-д alpha байхгүй, эсвэл сав нь
 * frame-ийн ирмэгт тулсан (тайрагдсан) бол `PackshotError`.
 */
export async function assertCutout(input: Buffer): Promise<void> {
  const b = await alphaBounds(input);
  if (!b) throw new PackshotError("зураг бүхэлдээ тунгалаг — сав олдсонгүй");
  if (!b.hasTransparency) {
    throw new PackshotError("тунгалаг фон алга (alpha суваггүй)");
  }
  const touches =
    b.left === 0 ||
    b.top === 0 ||
    b.left + b.width === b.imageWidth ||
    b.top + b.height === b.imageHeight;
  if (touches)
    throw new PackshotError(
      "сав frame-ийн ирмэгт тулсан (тайрагдсан байж магадгүй)",
    );
}

export async function normalizePackshot(
  input: Buffer,
): Promise<NormalizedPackshot> {
  const b = await alphaBounds(input);
  if (!b) throw new PackshotError("зураг бүхэлдээ тунгалаг — сав олдсонгүй");

  const { width: cw, height: ch } = PACKSHOT_CANVAS;
  const scale = Math.min(
    (ch * PACKSHOT_BOX.height) / b.height,
    (cw * PACKSHOT_BOX.width) / b.width,
  );
  const width = Math.max(1, Math.round(b.width * scale));
  const height = Math.max(1, Math.round(b.height * scale));
  const left = Math.round((cw - width) / 2);
  const top = Math.round(ch * PACKSHOT_BASELINE) - height;

  const bottle = await sharp(input)
    .ensureAlpha()
    .extract({ left: b.left, top: b.top, width: b.width, height: b.height })
    .resize(width, height, { fit: "fill", kernel: "lanczos3" })
    .png()
    .toBuffer();

  const webp = await sharp({
    create: {
      width: cw,
      height: ch,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([{ input: bottle, left, top }])
    .webp({ quality: 86, alphaQuality: 100 })
    .toBuffer();

  return { webp, placed: { left, top, width, height } };
}

/**
 * Normalize хийсэн cutout-ыг `PACKSHOT_BG` дээр буулгасан тунгалаг биш webp.
 * Сүүдэргүй — карт дээрх cutout-тай яг адил харагдана.
 */
export async function flattenPackshot(cutoutWebp: Buffer): Promise<Buffer> {
  return sharp(cutoutWebp)
    .flatten({ background: PACKSHOT_BG })
    .webp({ quality: 86 })
    .toBuffer();
}
