import { z } from "zod";
import { PACKAGING_MATERIAL_KINDS } from "@/lib/constants";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/u);
/** Мөнгөн дүн — integer ₮. */
const money = z.number().int().min(0).max(10_000_000);
const qty = z.number().int().min(1).max(1_000_000);

/** Боолтын материал үүсгэх (0225 `packaging_materials`). */
export const packagingMaterialCreateSchema = z
  .object({
    name: z.string().trim().min(1).max(60),
    kind: z.enum(PACKAGING_MATERIAL_KINDS),
    /** Нэгж өртөг — эхний нөөцтэй хамт бол худалдан авалт болж бичигдэнэ. */
    unitCost: money,
    /** Сонголтод нэмэгдэх үнийн санал. */
    price: money,
    lowThreshold: z.number().int().min(0).max(1_000_000).default(5),
    /** Эхний нөөц; 0 = дараа нь нэмнэ. */
    initialQty: z.number().int().min(0).max(1_000_000).default(0),
    note: z.string().trim().max(300).default(""),
  })
  .strict();

export type PackagingMaterialCreateInput = z.infer<
  typeof packagingMaterialCreateSchema
>;

/**
 * Тохиргоо засах. Нэгж өртгийг гараар засах нь худалдан авалтгүй үед
 * (анхны утга буруу) — дараагийн худалдан авалт дунджийг үүнээс тооцно.
 */
export const packagingMaterialUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(60).optional(),
    kind: z.enum(PACKAGING_MATERIAL_KINDS).optional(),
    unitCost: money.optional(),
    price: money.optional(),
    lowThreshold: z.number().int().min(0).max(1_000_000).optional(),
    isActive: z.boolean().optional(),
    note: z.string().trim().max(300).optional(),
  })
  .strict()
  .refine((v) => Object.keys(v).length > 0);

/**
 * Нөөц нэмэх / хасах. `add` + нэгж өртөг = худалдан авалт (дундаж өртөг
 * шинэчлэгдэнэ); `remove` = гэмтсэн, алга болсон г.м. (шалтгаан заавал).
 */
export const packagingStockSchema = z.discriminatedUnion("mode", [
  z
    .object({
      mode: z.literal("add"),
      qty,
      unitCost: money.nullable(),
      /** УБ огноо; null = өнөөдөр. Зөвхөн нээлттэй сар (0153). */
      purchasedOn: day.nullable(),
      note: z.string().trim().max(200).default(""),
    })
    .strict(),
  z
    .object({
      mode: z.literal("remove"),
      qty,
      note: z.string().trim().min(1).max(200),
    })
    .strict(),
]);

export type PackagingStockInput = z.infer<typeof packagingStockSchema>;
