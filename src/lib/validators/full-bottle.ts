import { z } from "zod";

/**
 * Бүтэн үнэртний сан (0243) — `/api/admin/full-bottles`-ийн бичих үйлдлүүд.
 * Нэг route, `action`-аар ялгана; SQL RPC бүр дахин шалгана.
 */

const uuid = z.string().uuid();
const note = z.string().trim().max(500).default("");
const leadDays = z.number().int().min(0).max(365).nullable();

export const fbParticipantSchema = z
  .object({
    action: z.literal("participant.save"),
    id: uuid.nullable().default(null),
    name: z.string().trim().min(1, "Нэр оруулна уу.").max(80),
    phone: z.string().trim().max(20).default(""),
    note,
    isActive: z.boolean().default(true),
  })
  .strict();

/**
 * Бараа: нэр, хэмжээ, үнэ нь «Нэмэлт бараа»-ны хувилбараас (0244) тул энд
 * зөвхөн сайтын бараа (үүсгэхэд), ашгийн хувь, ирэх хугацаа, идэвх, дараалал.
 */
export const fbOfferingSchema = z
  .object({
    action: z.literal("offering.save"),
    id: uuid.nullable().default(null),
    /** Үүсгэхэд заавал; дараа нь солигдохгүй (холбоогүй бол л холбоно). */
    extraVariantId: uuid.nullable().default(null),
    /** Ашгийн хувь × 100 (15% = 1500). */
    profitBp: z.number().int().min(0).max(10000),
    leadDaysMin: leadDays,
    leadDaysMax: leadDays,
    isActive: z.boolean().default(true),
    /** Засахад: дарааллын бүх мөрийн id шинэ дарааллаар (өөрчилсөн үед л). */
    queue: z.array(uuid).max(1000).optional(),
  })
  .strict()
  .refine(
    (v) =>
      v.leadDaysMin == null ||
      v.leadDaysMax == null ||
      v.leadDaysMax >= v.leadDaysMin,
    { message: "Дээд хугацаа доодоос бага байна.", path: ["leadDaysMax"] },
  )
  .refine((v) => v.id != null || v.extraVariantId != null, {
    message: "Сайтын бүтэн үнэртнээ сонгоно уу.",
    path: ["extraVariantId"],
  })
  .refine((v) => v.queue == null || new Set(v.queue).size === v.queue.length, {
    message: "Дараалал давхардсан байна.",
    path: ["queue"],
  });

/** Цэнэглэлт, татах (эерэг дүн), залруулга (±, тэмдэглэл заавал). */
export const fbMoneySchema = z
  .object({
    action: z.literal("money"),
    participantId: uuid,
    kind: z.enum(["deposit", "withdrawal", "adjustment"]),
    amount: z.number().int().min(-1_000_000_000).max(1_000_000_000),
    note,
  })
  .strict()
  .superRefine((v, ctx) => {
    if (v.kind === "adjustment") {
      if (v.amount === 0)
        ctx.addIssue({
          code: "custom",
          path: ["amount"],
          message: "Дүн оруулна уу.",
        });
      if (!v.note)
        ctx.addIssue({
          code: "custom",
          path: ["note"],
          message: "Залруулгын шалтгаан бичнэ үү.",
        });
    } else if (v.amount <= 0) {
      ctx.addIssue({
        code: "custom",
        path: ["amount"],
        message: "Дүн оруулна уу.",
      });
    }
  });

export const fbJoinSchema = z
  .object({
    action: z.literal("join"),
    participantId: uuid,
    offeringId: uuid,
    qty: z.number().int().min(1).max(50),
  })
  .strict();

export const fbPositionsSchema = z
  .object({
    action: z.literal("positions"),
    ids: z.array(uuid).min(1).max(200),
    op: z.enum(["ordered", "waiting", "cancel"]),
  })
  .strict();

/** Дараалал засах: үлдэх мөрүүд шинэ дарааллаар, бусад нь гарч мөнгө нь буцна. */
export const fbQueueSchema = z
  .object({
    action: z.literal("queue"),
    offeringId: uuid,
    keep: z
      .array(uuid)
      .max(500)
      .refine((ids) => new Set(ids).size === ids.length, "Давхардсан мөр."),
  })
  .strict();

export const fbSaleSchema = z
  .object({
    action: z.literal("sale"),
    offeringId: uuid,
    qty: z.number().int().min(1).max(50),
    soldPrice: z.number().int().min(0).max(1_000_000_000),
    note,
  })
  .strict();

export const fbSyncSchema = z.object({ action: z.literal("sync") }).strict();

export const fbActionSchema = z.union([
  fbParticipantSchema,
  fbOfferingSchema,
  fbMoneySchema,
  fbJoinSchema,
  fbPositionsSchema,
  fbQueueSchema,
  fbSaleSchema,
  fbSyncSchema,
]);

export type FbAction = z.infer<typeof fbActionSchema>;
export type FbParticipantInput = z.infer<typeof fbParticipantSchema>;
export type FbOfferingInput = z.infer<typeof fbOfferingSchema>;
