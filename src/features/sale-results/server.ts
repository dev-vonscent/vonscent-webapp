import "server-only";
import * as Sentry from "@sentry/nextjs";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getStaffUser } from "@/lib/auth/guard";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  computeNamedSaleResults,
  computeSaleEventResults,
  type SaleEventResultsInput,
} from "./compute";
import { resultWindows, type SaleResults } from "./lib";

/**
 * Захиалга бүх хэрэглэгчийнх тул service-role хэрэгтэй — staff биш бол
 * юу ч уншихгүй (`(admin)` middleware-ийн давхар шалгалт).
 */
async function staffClient(): Promise<SupabaseClient | null> {
  const staff = await getStaffUser();
  if (!staff) return null;
  return createAdminClient();
}

/** Арга хэмжээний үр дүн (staff). Эхлээгүй / алдаатай бол null. */
export async function getSaleEventResults(
  event: SaleEventResultsInput,
): Promise<SaleResults | null> {
  if (!resultWindows(event.startsAt, event.endsAt, event.now)) return null;
  const supabase = await staffClient();
  if (!supabase) return null;
  try {
    return await computeSaleEventResults(supabase, event);
  } catch (e) {
    Sentry.captureException(e);
    return null;
  }
}

/** Нэртэй хямдралын үр дүн (staff). Эхлээгүй / алдаатай бол null. */
export async function getNamedSaleResults(
  id: string,
  now: number,
): Promise<SaleResults | null> {
  const supabase = await staffClient();
  if (!supabase) return null;
  try {
    return await computeNamedSaleResults(supabase, id, now);
  } catch (e) {
    Sentry.captureException(e);
    return null;
  }
}
