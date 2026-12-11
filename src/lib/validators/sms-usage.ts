import { z } from "zod";

/** Админ WeSend-ийн самбараас илгээсэн зардлаа гараар нэмэх (0217). */
export const smsUsageManualSchema = z
  .object({
    /** УБ-ын огноо, `YYYY-MM-DD`. */
    sentOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/u),
    note: z.string().trim().min(1).max(120),
    messages: z.number().int().min(1).max(1_000_000),
    /** Нийт кредит (₮) — WeSend-ийн самбарт харагдах бодит дүн. */
    credits: z.number().int().min(0).max(100_000_000),
  })
  .strict();

export type SmsUsageManual = z.infer<typeof smsUsageManualSchema>;
