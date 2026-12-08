import { z } from "zod";
import { NOTE_GRID_CELLS } from "@/lib/constants";

/**
 * Нотын толь (0208) — админ → Нотууд. DB-ийн check-тэй ижил: нэр, англи
 * нэр, дүрслэл нь хоёр талдаа хоосон зайгүй.
 */
const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((s) => s.replace(/\s+/g, " "));

export const NOTE_NAME_MAX = 80;
export const NOTE_VISUAL_MAX = 200;

/** Англи нэр, дүрслэл засах. */
export const noteUpdateSchema = z
  .object({
    nameEn: text(NOTE_NAME_MAX).optional(),
    visual: text(NOTE_VISUAL_MAX).optional(),
  })
  .refine((v) => v.nameEn !== undefined || v.visual !== undefined, {
    message: "Өөрчлөх талбар алга.",
  });

/** Зургийг батлах / татгалзах (олноор). */
export const noteReviewSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(500),
  status: z.enum(["approved", "rejected"]),
});

/** Зураг (дахин) үүсгэх — нэг тор. */
export const noteGenerateSchema = z.object({
  ids: z.array(z.string().uuid()).min(1).max(NOTE_GRID_CELLS),
});

/** Нэр солих / өөр нот руу нэгтгэх. */
export const noteRenameSchema = z
  .object({
    // Хуучин нэр сан дахь нэртэй яг таарах ёстой — зөвхөн trim (зай нэгтгэвэл
    // «A  B» гэх мэт нэр хэзээ ч олдохгүй).
    from: z.string().trim().min(1).max(NOTE_NAME_MAX),
    to: text(NOTE_NAME_MAX).pipe(z.string().min(1)),
  })
  .refine((v) => v.from !== v.to, {
    message: "Шинэ нэр хуучинтайгаа ижил байна.",
    path: ["to"],
  });
