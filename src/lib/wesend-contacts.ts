import "server-only";

import * as Sentry from "@sentry/nextjs";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isFeatureEnabled } from "@/lib/feature-flags";
import {
  isWeSendConfigured,
  maskPhone,
  upsertContact,
  WeSendError,
} from "@/lib/wesend";
import { contactFromProfile, type ContactProfile } from "./wesend-contacts-lib";

/**
 * Хэрэглэгчийг WeSend-ийн харилцагчийн жагсаалттай синк хийнэ (туг
 * `sms_marketing`, 0214). Клиент сурталчилгааг WeSend-ийн dashboard-аас
 * илгээдэг тул манай үүрэг: жагсаалтыг бүрэн, татгалзлыг үнэн байлгах.
 *
 * Дуудагддаг газар: бүртгэл, утас солих (verify.mn), админ хориглох/нээх,
 * профайлын унтраалт. Одоогийн хэрэглэгчдийг `scripts/wesend-sync-contacts.ts`.
 *
 * Best-effort: WeSend-ийн алдаа үндсэн урсгалыг (бүртгэл г.м.) хэзээ ч
 * унагахгүй — Sentry руу мэдэгдээд `false` буцаана. Сан нь үнэний эх сурвалж
 * (`sms_marketing_opt_out_at`); алдсан синкийг script-ийг дахин ажиллуулж нөхнө.
 */
export async function syncWeSendContact(
  admin: SupabaseClient,
  userId: string,
  opts: { marketingOptIn?: boolean } = {},
): Promise<boolean> {
  if (!isWeSendConfigured()) return false;
  if (!(await isFeatureEnabled("sms_marketing"))) return false;

  const { data, error } = await admin
    .from("profiles")
    .select("id, full_name, phone, phone_verified, is_blocked, sms_marketing_opt_out_at")
    .eq("id", userId)
    .maybeSingle();
  if (error) {
    Sentry.captureException(
      new Error(`wesend contact: profile read failed: ${error.message}`),
    );
    return false;
  }
  const contact = contactFromProfile(data as ContactProfile | null, opts);
  if (!contact) return false;

  try {
    await upsertContact(contact);
    return true;
  } catch (err) {
    Sentry.captureException(err, {
      tags: { wesend: "contact_upsert" },
      extra: {
        phone: maskPhone(contact.phone),
        code: err instanceof WeSendError ? err.code : undefined,
        requestId: err instanceof WeSendError ? err.requestId : undefined,
      },
    });
    return false;
  }
}
