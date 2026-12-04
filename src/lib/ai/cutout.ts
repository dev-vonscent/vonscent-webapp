import "server-only";
import { randomUUID } from "node:crypto";
import { uploadImage } from "@/lib/storage/storage";
import { CUTOUT_IMAGE_MODEL, generateProductImage } from "./generate-image";
import { CUTOUT_PROMPT } from "./cutout-prompt";
import {
  assertCutout,
  flattenPackshot,
  normalizePackshot,
} from "./packshot-normalize";

/**
 * Барааны үндсэн зураг: лавлах савнаас AI cutout (тунгалаг фон) →
 * `normalizePackshot` → хоёр файл:
 *
 *   • `cutoutUrl` — тунгалаг webp (`product_images.cutout_url`); туг
 *     `packshot_cutout` нээлттэй үед карт, галерей үүнийг `bg-packshot` дээр
 *     харуулна;
 *   • `url` — ижил зургийг `PACKSHOT_BG` дээр буулгасан (сүүдэргүй) webp; туг
 *     хаалттай карт, нотын зургийн лавлах, collection/hero, OG ашиглана.
 *
 * Сүүдэртэй packshot (хуучин `PACKSHOT_PROMPT`)-ыг бүрмөсөн орлоно. Шинэ
 * барааны урсгал (`new-product-pipeline.ts`) ба админы «Үндсэн зураг» товч
 * (`process-generation.ts`) хоёулаа үүнийг дуудна.
 *
 * Сав frame-ийн ирмэгт тулсан, эсвэл model alpha өгөөгүй бол шиднэ.
 */

/** Босоо frame — өндөр савыг тайрахгүй (`scripts/ai-cutouts.ts`-тэй ижил). */
const SIZE = "1024x1536" as const;

export interface CutoutImages {
  url: string;
  cutoutUrl: string;
}

export async function generateCutoutImages(
  slug: string,
  referenceUrl: string,
): Promise<CutoutImages> {
  const { raw } = await generateProductImage({
    prompt: CUTOUT_PROMPT,
    referenceUrl,
    model: CUTOUT_IMAGE_MODEL,
    background: "transparent",
    size: SIZE,
    quality: "high",
  });
  await assertCutout(raw);
  const { webp } = await normalizePackshot(raw);
  const flat = await flattenPackshot(webp);

  const id = randomUUID();
  const [cut, main] = await Promise.all([
    uploadImage(`products/${slug}/cutout-${id}.webp`, webp, "image/webp"),
    uploadImage(`products/${slug}/main-${id}.webp`, flat, "image/webp"),
  ]);
  if (!cut || !main) throw new Error("Storage upload failed.");
  return { url: main.url, cutoutUrl: cut.url };
}
