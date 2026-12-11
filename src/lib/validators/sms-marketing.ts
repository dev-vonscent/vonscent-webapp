import { z } from "zod";

/** `PATCH /api/account/sms-marketing` — client ба server хоёулаа. */
export const smsMarketingPatchSchema = z.object({ enabled: z.boolean() }).strict();

export type SmsMarketingPatch = z.infer<typeof smsMarketingPatchSchema>;
