import { FEATURE_FLAG_SETTLED_DAYS } from "@/lib/constants";

const DAY_MS = 86_400_000;

/**
 * Дахин хөндөх шаардлагагүй туг уу — админы жагсаалтад хураагдсан бүлэгт орно.
 * Асаалттай хэвээр `FEATURE_FLAG_SETTLED_DAYS` хоносон, эсвэл болиулсан
 * (`retired`) бөгөөд хаалттай. `updatedAt` нь туг солих бүрт шинэчлэгддэг.
 */
export function isFlagSettled(
  flag: { enabled: boolean; updatedAt: string | null; retired: boolean },
  now: number,
): boolean {
  if (!flag.enabled) return flag.retired;
  if (!flag.updatedAt) return false;
  return now - Date.parse(flag.updatedAt) >= FEATURE_FLAG_SETTLED_DAYS * DAY_MS;
}
