import "server-only";
import { createHash } from "node:crypto";
import { ImageToolUnavailableError } from "@/lib/storage/process-image";
import { designImageSizeError, designImageTargetSize } from "./design-image";

export type ProcessedDesignImage =
  | { ok: true; data: Buffer; width: number; height: number; version: string }
  | { ok: false; message: string };

/**
 * Admin-ий оруулсан загварын зургийг шалгаж (харьцаа, хамгийн бага хэмжээ —
 * `design-image.ts`), яг 1200:756 болгон төвөөс тайрч, 2400px хүртэл
 * багасгаад JPEG болгоно. JPEG: дэвсгэр тунгалаг биш, satori-ийн PNG route
 * (`og-background.ts`) ч JPEG болгодог.
 *
 * `version` — тайрсан зургийн sha256-ийн эхний 16 тэмдэгт (path-д).
 */
export async function processDesignImage(
  input: ArrayBuffer,
): Promise<ProcessedDesignImage> {
  let sharp: typeof import("sharp").default;
  try {
    sharp = (await import("sharp")).default;
  } catch (err) {
    throw new ImageToolUnavailableError(err);
  }
  const bad = { ok: false, message: "Зургийг уншиж чадсангүй." } as const;
  try {
    // EXIF эргэлтийг эхлээд суулгана — эргүүлсэн хэмжээгээр шалгана.
    const rotated = await sharp(Buffer.from(input), { failOn: "error" })
      .rotate()
      .toBuffer({ resolveWithObject: true });
    const { width, height } = rotated.info;
    const error = designImageSizeError(width, height);
    if (error) return { ok: false, message: error };
    const target = designImageTargetSize(width, height);
    const data = await sharp(rotated.data)
      .flatten({ background: "#ffffff" })
      .resize({ ...target, fit: "cover", position: "centre" })
      .jpeg({ quality: 88, mozjpeg: true })
      .toBuffer();
    const version = createHash("sha256")
      .update(data)
      .digest("hex")
      .slice(0, 16);
    return { ok: true, data, ...target, version };
  } catch {
    return bad;
  }
}
