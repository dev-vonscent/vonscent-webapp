import { z } from "zod";

/**
 * Бүтэн үнэртний сан (0243) — `/api/admin/full-bottles`-ийн бичих үйлдлүүд.
 * Нэг route, `action`-аар ялгана; SQL RPC бүр дахин шалгана.
 */

const uuid = z.string().uuid();
/** Мөнгөн дүн — integer ₮. */
const money = z.number().int().min(1).max(1_000_000_000);
const note = z.string().trim().max(500).default("");
const leadDays = z.number().int().min(0).max(365).nullable();

export const fbParticipantSchema = z
  .object({
    action: z.literal("participant.save"),
    id: uuid.nullable().default(null),
    name: z.string().trim().min(1, "Нэр оруулна уу.").max(80),
    phone: z.string().trim().max(20).default(""),
    note,
    isHouse: z.boolean().default(false),
    autoReinvest: z.boolean().default(true),
    isActive: z.boolean().default(true),
  })
  .strict();

export const fbOfferingSchema = z
  .object({
    action: z.literal("offering.save"),
    id: uuid.nullable().default(null),
    name: z.string().trim().min(1, "Нэр оруулна уу.").max(120),
    sizeMl: z.number().int().min(1).max(1000),
    price: money,
    /** Ашгийн хувь × 100 (15% = 1500). */
    profitBp: z.number().int().min(0).max(10000),
    leadDaysMin: leadDays,
    leadDaysMax: leadDays,
    proposedBy: uuid.nullable().default(null),
    extraVariantId: uuid.nullable().default(null),
    isActive: z.boolean().default(true),
    sort: z.number().int().min(0).max(10000).default(0),
  })
  .strict()
  .refine(
    (v) =>
      v.leadDaysMin == null ||
      v.leadDaysMax == null ||
      v.leadDaysMax >= v.leadDaysMin,
    { message: "Дээд хугацаа доодоос бага байна.", path: ["leadDaysMax"] },
  );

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
        ctx.addIssue({ code: "custom", path: ["amount"], message: "Дүн оруулна уу." });
      if (!v.note)
        ctx.addIssue({ code: "custom", path: ["note"], message: "Залруулгын шалтгаан бичнэ үү." });
    } else if (v.amount <= 0) {
      ctx.addIssue({ code: "custom", path: ["amount"], message: "Дүн оруулна уу." });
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
  fbSaleSchema,
  fbSyncSchema,
]);

export type FbAction = z.infer<typeof fbActionSchema>;
export type FbParticipantInput = z.infer<typeof fbParticipantSchema>;
export type FbOfferingInput = z.infer<typeof fbOfferingSchema>;
