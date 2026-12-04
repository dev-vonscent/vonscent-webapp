import "server-only";
import sharp from "sharp";
import { isCutoutUrl } from "@/lib/packshot";
import { PACKSHOT_BG } from "./packshot-normalize";
import { env } from "@/lib/env";

/**
 * Generate a product image with OpenAI gpt-image-2 (ai-image-generation §4).
 * With a reference image → the edits endpoint (image-to-image); without one →
 * generations (text-to-image). Returns an optimised WebP buffer, or throws with
 * a readable message the job stores in `error`.
 */

/**
 * gpt-image-2 нь өөрийн WxH-ийг ч хүлээн авна (тал бүр 16-д хуваагдах).
 * 1024x1280 = 4:5 — багцын poster, card-ын харьцаа.
 */
export type ImageSize =
  | "1024x1024"
  | "1024x1280"
  | "1024x1536"
  | "1536x1024"
  | "auto";
export type ImageQuality = "low" | "medium" | "high" | "auto";

export interface GenerateOptions {
  prompt: string;
  /** Public URL of the reference perfume image (edits mode). */
  referenceUrl?: string | null;
  /**
   * Хэд хэдэн лавлах зураг (багцын poster — гишүүн бүрийн сав). Өгсөн бол
   * `referenceUrl`-ийн оронд бүгдийг нэг edits хүсэлтэд илгээнэ.
   */
  referenceUrls?: string[];
  size?: ImageSize;
  quality?: ImageQuality;
  /**
   * Тунгалаг дэвсгэр (үнэрийн төрлийн дүрс, барааны cutout). PNG-ээр
   * буцаалгана — JPEG-д alpha сувга байхгүй. `gpt-image-2` тунгалаг фоныг
   * дэмждэггүй тул edits замд `model: CUTOUT_IMAGE_MODEL`-тэй хамт өг.
   */
  background?: "transparent";
  /** Өгөөгүй бол `MODEL` (каталогийн нэг model). */
  model?: string;
}

const OPENAI = "https://api.openai.com/v1";

/**
 * One model for every image the shop generates — the app and the batch
 * scripts (`scripts/regen-product-images.ts`, `gen-note-images.ts`) move
 * together; a catalogue whose pictures come from two different models does
 * not look like one catalogue.
 */
const MODEL = "gpt-image-2";

/**
 * Барааны cutout (тунгалаг фон, feature flag `packshot_cutout`). `gpt-image-2`
 * `background=transparent`-ийг дэмждэггүй тул шинэ model. `input_fidelity`
 * илгээхгүй (`HERO_IMAGE_MODEL`-ийн тайлбарыг үз).
 */
export const CUTOUT_IMAGE_MODEL = "gpt-image-2.6-sunburst";

interface OpenAiImageResponse {
  data?: { b64_json?: string }[];
  error?: { message?: string };
}

async function callOpenAi(
  path: string,
  body: FormData | string,
  isJson: boolean,
): Promise<string> {
  const res = await fetch(`${OPENAI}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.openaiKey}`,
      ...(isJson ? { "Content-Type": "application/json" } : {}),
    },
    body,
  });
  const json = (await res
    .json()
    .catch(() => null)) as OpenAiImageResponse | null;
  if (!res.ok || !json) {
    throw new Error(json?.error?.message || `OpenAI error (${res.status})`);
  }
  const b64 = json.data?.[0]?.b64_json;
  if (!b64) throw new Error("OpenAI returned no image.");
  return b64;
}

export interface GeneratedImage {
  /** Optimised WebP, ready to store. */
  buffer: Buffer;
  /** Exactly what the model returned, for callers that must post-process. */
  raw: Buffer;
  contentType: string;
  ext: string;
}

/**
 * Лавлах зургийг edits-д илгээх Blob болгож татна. Тунгалаг cutout-ыг
 * (`/cutout-*.webp`) жишиг фон дээр буулгаж PNG болгоно: edits нь alpha-г
 * засах талбай (mask) эсвэл хар фон гэж ойлгож болзошгүй. Татаж чадаагүй бол
 * null.
 */
async function fetchReference(url: string): Promise<Blob | null> {
  const res = await fetch(url);
  if (!res.ok) return null;
  const bytes = Buffer.from(await res.arrayBuffer());
  if (isCutoutUrl(url)) {
    const png = await sharp(bytes)
      .flatten({ background: PACKSHOT_BG })
      .png()
      .toBuffer();
    return new Blob([new Uint8Array(png)], { type: "image/png" });
  }
  return new Blob([new Uint8Array(bytes)], {
    type: res.headers.get("content-type") || "image/png",
  });
}

export async function generateProductImage(
  opts: GenerateOptions,
): Promise<GeneratedImage> {
  if (!env.openaiKey) throw new Error("OPENAI_API_KEY тохируулаагүй байна.");

  const size = opts.size ?? "1024x1536";
  const quality = opts.quality ?? "medium";
  let b64: string;

  const refUrls = opts.referenceUrls?.length
    ? opts.referenceUrls
    : opts.referenceUrl
      ? [opts.referenceUrl]
      : [];

  if (refUrls.length) {
    // image-to-image: fetch the reference bytes and send as multipart.
    const refs = await Promise.all(
      refUrls.map(async (url) => {
        const blob = await fetchReference(url);
        if (!blob) throw new Error("Лавлах зургийг татаж чадсангүй.");
        return blob;
      }),
    );

    const form = new FormData();
    form.append("model", opts.model ?? MODEL);
    // Нэг зураг бол `image`, олон бол `image[]` — OpenAI edits-ийн хэлбэр.
    const field = refs.length === 1 ? "image" : "image[]";
    refs.forEach((blob, i) => form.append(field, blob, `reference-${i}.png`));
    form.append("prompt", opts.prompt);
    form.append("size", size);
    form.append("quality", quality);
    if (opts.background === "transparent") {
      form.append("background", "transparent");
      form.append("output_format", "png");
    }
    form.append("n", "1");
    b64 = await callOpenAi("/images/edits", form, false);
  } else {
    b64 = await callOpenAi(
      "/images/generations",
      JSON.stringify({
        model: opts.model ?? MODEL,
        prompt: opts.prompt,
        size,
        quality,
        n: 1,
        ...(opts.background === "transparent"
          ? { background: "transparent", output_format: "png" }
          : {}),
      }),
      true,
    );
  }

  // Optimise to WebP so gallery pages stay light (same as uploaded images).
  const raw = Buffer.from(b64, "base64");
  const buffer = await sharp(raw).webp({ quality: 82 }).toBuffer();
  return { buffer, raw, contentType: "image/webp", ext: "webp" };
}

/**
 * Нүүрний hero (docs/campaigns/plan.md §8.2, prompts/hero.md §2). Барааны
 * зургаас гурван зүйлээр ялгаатай тул тусдаа функц:
 *   · custom хэмжээ (3584×1280 = 2.8:1, 2048×1536 = 4:3) — `ImageSize`-д байхгүй;
 *   · `HERO_IMAGE_MODEL` — барааны зургаас тусдаа model (клиент сонгосон);
 *   · PNG-ээр буцаана (lossless мастер) — webp-д «Ашиглах» үед л хувиргана.
 * Үргэлж edits (reference заавал): hero бол өмнөх зургийн restyle.
 */
/**
 * Hero-гийн model (2026-11-13, клиент playground-оос сонгосон). Барааны
 * зургууд `MODEL`-оор хэвээр — каталог нэг model-оор нэг хэв маягтай үлдэнэ.
 * `input_fidelity`-г ИЛГЭЭХГҮЙ: gpt-image-2 «does not support the
 * 'input_fidelity' parameter» гэж татгалздаг (шинэ model-д ч баталгаагүй).
 */
export const HERO_IMAGE_MODEL = "gpt-image-2.6-sunburst";

export async function generateHeroImage(opts: {
  prompt: string;
  referenceUrls: string[];
  /** `WxH`, тал бүр 16-ын үржвэр. */
  size: string;
}): Promise<Buffer> {
  if (!env.openaiKey) throw new Error("OPENAI_API_KEY тохируулаагүй байна.");
  if (!opts.referenceUrls.length) throw new Error("Лавлах зураг алга.");
  const refs = await Promise.all(
    opts.referenceUrls.map(async (url) => {
      const blob = await fetchReference(url);
      if (!blob) throw new Error(`Лавлах зургийг татаж чадсангүй (${url}).`);
      return blob;
    }),
  );
  const form = new FormData();
  form.append("model", HERO_IMAGE_MODEL);
  const field = refs.length === 1 ? "image" : "image[]";
  refs.forEach((blob, i) => form.append(field, blob, `reference-${i}.png`));
  form.append("prompt", opts.prompt);
  form.append("size", opts.size);
  form.append("quality", "high");
  form.append("output_format", "png");
  form.append("n", "1");
  const b64 = await callOpenAi("/images/edits", form, false);
  return Buffer.from(b64, "base64");
}
