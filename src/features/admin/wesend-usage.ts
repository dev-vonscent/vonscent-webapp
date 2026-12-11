import "server-only";

import { unstable_cache } from "next/cache";
import * as Sentry from "@sentry/nextjs";
import { CACHE_TAG_WESEND } from "@/lib/cache-tags";
import { createAdminClient } from "@/lib/supabase/admin";
import { callRpc } from "@/lib/supabase/rpc";
import { ubToday } from "@/lib/time";
import {
  getBalance,
  getPricing,
  type WeSendBalance,
  type WeSendHoliday,
} from "@/lib/wesend";
import {
  upcomingHoliday,
  ubMonthStart,
  type ManualSmsEntry,
  type SmsUsageRow,
} from "./wesend-usage-lib";

/**
 * Админы самбарын WeSend карт (туг `sms_usage`, 0216).
 *
 * WeSend-ийн API-г 5 минутад нэгээс олон дуудахгүй (`unstable_cache`): самбар
 * хэдэн ч удаа нээгдсэн WeSend-ийн GET 10/с хязгаарт ойртохгүй. Шидэгдсэн алдааг
 * `unstable_cache` кэшлэдэггүй тул түр алдаа 5 минут гацахгүй.
 */
/** Гараар нэмсэн түүхийн диалогт харагдах мөрийн тоо. */
const MANUAL_HISTORY_LIMIT = 10;
/** «Бүх хугацаа»-ны доод хил — sms_log (0216)-аас өмнө юу ч байхгүй. */
const SMS_LOG_EPOCH = "2026-01-01T00:00:00+08:00";

const fetchWeSendStatus = unstable_cache(
  async () => {
    const [balance, pricing] = await Promise.all([getBalance(), getPricing()]);
    return { balance, holidays: pricing.holidays ?? [] };
  },
  ["wesend-status"],
  { revalidate: 300, tags: [CACHE_TAG_WESEND] },
);

export interface WeSendUsage {
  balance: WeSendBalance | null;
  holiday: WeSendHoliday | null;
  month: SmsUsageRow[];
  /** Бүх хугацааны зардал, төрлөөр. */
  allTime: SmsUsageRow[];
  /** Гараар нэмсэн сүүлийн мөрүүд (шинэ нь эхэнд, `MANUAL_HISTORY_LIMIT`). */
  manual: ManualSmsEntry[];
}

export async function getWeSendUsage(): Promise<WeSendUsage> {
  const today = ubToday();

  let balance: WeSendBalance | null = null;
  let holiday: WeSendHoliday | null = null;
  try {
    const status = await fetchWeSendStatus();
    balance = status.balance;
    holiday = upcomingHoliday(status.holidays, today);
  } catch (err) {
    Sentry.captureException(err, { tags: { wesend: "balance" } });
  }

  let month: SmsUsageRow[] = [];
  let allTime: SmsUsageRow[] = [];
  let manual: ManualSmsEntry[] = [];
  const admin = createAdminClient();
  if (admin) {
    const [summary, total, entries] = await Promise.all([
      callRpc<SmsUsageRow[]>(admin, "sms_usage_summary", {
        p_from: ubMonthStart(today),
      }),
      callRpc<SmsUsageRow[]>(admin, "sms_usage_summary", { p_from: SMS_LOG_EPOCH }),
      admin
        .from("sms_log")
        .select("id, note, messages, credits, created_at")
        .eq("kind", "manual")
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(MANUAL_HISTORY_LIMIT),
    ]);
    for (const [label, res] of [
      ["month", summary],
      ["all", total],
    ] as const) {
      if (res.error) {
        Sentry.captureException(
          new Error(`sms_usage_summary(${label}): ${res.error.message}`),
        );
      }
    }
    month = summary.data ?? [];
    allTime = total.data ?? [];
    if (entries.error) {
      Sentry.captureException(new Error(`sms_log manual: ${entries.error.message}`));
    } else {
      manual = (entries.data ?? []) as ManualSmsEntry[];
    }
  }

  return { balance, holiday, month, allTime, manual };
}
