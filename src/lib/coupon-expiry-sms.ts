/**
 * Купон дуусах сануулгын SMS-ийн текст (туг `sms_coupon_expiry`, 0215).
 *
 * ЗААВАЛ латин (GSM): нэг кирилл үсэг, «₮» ч бүх мессежийг Unicode (65
 * тэмдэгт/хэсэг) болгоно. Mobicom 2+ хэсэгтэй SMS хүргэдэггүй тул ≤ 155.
 * Тест нь хамгийн урт хувилбарыг шалгана.
 */

export const SMS_LATIN_MAX = 155;

/** WeSend-ийн латин горимын тэмдэгтүүд (docs/sms). */
export const SMS_LATIN_RE = /^[A-Za-z0-9 \n!"#$%&'()*+,\-./:;<=>?@_]*$/u;

export interface CouponExpiryDigest {
  /** Тухайн хэрэглэгчийн удахгүй дуусах купоны тоо. */
  n: number;
  /** Хамгийн түрүүнд дуусах купоных. */
  type: "percent" | "fixed";
  value: number;
  endsAt: string;
}

/** 10000 → «10,000» (Intl-ийн mn locale нь латин бус зай гаргаж болзошгүй). */
function groupDigits(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/gu, ",");
}

/** УБ-ын цагаар «12/14». */
function ubMonthDay(iso: string): string {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Ulaanbaatar",
    month: "numeric",
    day: "numeric",
  }).formatToParts(new Date(iso));
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
  return `${get("month")}/${get("day")}`;
}

export function couponExpirySmsText(d: CouponExpiryDigest): string {
  const day = ubMonthDay(d.endsAt);
  const what =
    d.type === "percent" ? `${d.value}%` : `${groupDigits(d.value)} tugrugiin`;
  const body =
    d.n === 1
      ? `Tanii ${what} hyamdraltai coupon ${day}-nd duusna.`
      : `Tanii ${d.n} coupon udahgui duusna, ehniih n ${day}-nd.`;
  // `https://` — утасны SMS апп `.mn` домэйныг схемгүйгээр линк болгохгүй байж
  // болзошгүй. ONDO, Lime линкийг хасдаг (текст линкгүйгээр ч ойлгогдоно).
  return `Vonscent: ${body} Amjij ashiglaarai! https://vonscent.mn/account/coupons`;
}
