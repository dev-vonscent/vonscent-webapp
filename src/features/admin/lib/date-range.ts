/**
 * Date-range maths for the admin order filter, in Ulaanbaatar wall-clock time.
 *
 * The filter's URL values (`from` / `to`) stay in `YYYY-MM-DDTHH:mm` — exactly
 * what `<input type="datetime-local">` produced — so the server keeps pinning
 * `+08:00` onto them and nothing about the query changed. Only the control the
 * operator touches did.
 */
import { UB_TIMEZONE } from "@/lib/time";

/** `2026-08-29` for a Date, read in Ulaanbaatar rather than the viewer's zone. */
export function ubDateKey(d: Date): string {
  // `en-CA` is the shortest route to ISO-ordered parts.
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: UB_TIMEZONE,
  }).format(d);
}

/** Today in Ulaanbaatar, regardless of where the operator's laptop thinks it is. */
export function ubToday(now: Date = new Date()): string {
  return ubDateKey(now);
}

/** `2026-08-29` → `2026-08-29T00:00`, the shape the server already parses. */
export function startOfDayLocal(dateKey: string): string {
  return `${dateKey}T00:00`;
}

/**
 * End of day is 23:59, not the next midnight: the query uses `lte`, so
 * `T00:00` of the following day would pull in that day's first orders.
 */
export function endOfDayLocal(dateKey: string): string {
  return `${dateKey}T23:59`;
}

/** Shift a `YYYY-MM-DD` key by whole days without leaving calendar arithmetic. */
export function addDaysKey(dateKey: string, days: number): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  // UTC noon keeps the arithmetic clear of every DST edge.
  const dt = new Date(Date.UTC(y, m - 1, d, 12));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export interface Preset {
  id: string;
  label: string;
  /** `null` clears the range entirely. */
  range: (today: string) => { from: string; to: string } | null;
}

/**
 * The ranges an operator actually asks for. Typing two datetimes to see today's
 * orders was the common case going through the slowest path on the page.
 */
export const DATE_PRESETS: Preset[] = [
  { id: "all", label: "Бүх хугацаа", range: () => null },
  {
    id: "today",
    label: "Өнөөдөр",
    range: (t) => ({ from: startOfDayLocal(t), to: endOfDayLocal(t) }),
  },
  {
    id: "yesterday",
    label: "Өчигдөр",
    range: (t) => {
      const y = addDaysKey(t, -1);
      return { from: startOfDayLocal(y), to: endOfDayLocal(y) };
    },
  },
  {
    id: "7d",
    label: "7 хоног",
    range: (t) => ({
      from: startOfDayLocal(addDaysKey(t, -6)),
      to: endOfDayLocal(t),
    }),
  },
  {
    id: "30d",
    label: "30 хоног",
    range: (t) => ({
      from: startOfDayLocal(addDaysKey(t, -29)),
      to: endOfDayLocal(t),
    }),
  },
];

/**
 * Which preset the current URL represents, or `custom` when it matches none.
 * Recomputed from the URL rather than stored, so a shared link highlights the
 * right chip.
 */
export function activePreset(
  from: string | undefined,
  to: string | undefined,
  today: string,
  presets: Preset[] = DATE_PRESETS,
  /**
   * URL-ийн `preset` — хоёр preset ИЖИЛ муж гаргах үед аль нь дарагдсныг
   * хэлнэ. Жишээ нь сарын 7-нд «Энэ сар» = «7 хоног» (01–07), сарын 1-нд
   * «Энэ сар» = «Өнөөдөр»: hint-гүй бол эхний таарсан chip асч, дарсан chip
   * сонгогдоогүй мэт харагддаг байв.
   */
  hint?: string | null,
): string {
  if (!from && !to) return "all";
  const hinted = hint ? presets.find((p) => p.id === hint) : undefined;
  if (hinted) {
    const r = hinted.range(today);
    if (r && r.from === from && r.to === to) return hinted.id;
  }
  for (const p of presets) {
    const r = p.range(today);
    if (r && r.from === from && r.to === to) return p.id;
  }
  return "custom";
}

/**
 * Энэ preset-ийн муж өнөөдөр өөр preset-тэй давхцаж байна уу. Давхцвал л URL-д
 * `preset` бичнэ — бусад үед URL цэвэр хэвээр.
 */
export function presetIsAmbiguous(
  id: string,
  today: string,
  presets: Preset[],
): boolean {
  const self = presets.find((p) => p.id === id)?.range(today);
  if (!self) return false;
  return presets.some((p) => {
    if (p.id === id) return false;
    const r = p.range(today);
    return !!r && r.from === self.from && r.to === self.to;
  });
}

/** `2026-08-29T14:30` → `2026-08-29`; anything unparseable → `""`. */
export function dateKeyOf(local: string | undefined): string {
  return local && /^\d{4}-\d{2}-\d{2}/.test(local) ? local.slice(0, 10) : "";
}

/** `2026-08-29T14:30` → `14:30`. */
export function timeOf(local: string | undefined, fallback: string): string {
  return local && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(local)
    ? local.slice(11, 16)
    : fallback;
}

export const MONTH_NAMES = [
  "1-р сар",
  "2-р сар",
  "3-р сар",
  "4-р сар",
  "5-р сар",
  "6-р сар",
  "7-р сар",
  "8-р сар",
  "9-р сар",
  "10-р сар",
  "11-р сар",
  "12-р сар",
];

/** Mongolian weeks start on Monday. */
export const WEEKDAY_NAMES = ["Да", "Мя", "Лх", "Пү", "Ба", "Бя", "Ня"];

/**
 * The cells of one month grid, Monday-first, padded with `null` so the first
 * of the month lands under its real weekday.
 */
export function monthGrid(year: number, month: number): (string | null)[] {
  const first = new Date(Date.UTC(year, month, 1, 12));
  // getUTCDay: 0 = Sunday. Monday-first means Sunday is the 7th column.
  const lead = (first.getUTCDay() + 6) % 7;
  const daysInMonth = new Date(Date.UTC(year, month + 1, 0, 12)).getUTCDate();
  const cells: (string | null)[] = Array(lead).fill(null);
  for (let d = 1; d <= daysInMonth; d++) {
    const mm = String(month + 1).padStart(2, "0");
    const dd = String(d).padStart(2, "0");
    cells.push(`${year}-${mm}-${dd}`);
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

/**
 * `2026-08-29T14:30` (UB хананы цаг) → `2026-08-29T14:30:00+08:00`.
 *
 * Багана нь `timestamptz` тул +08:00-г ЗААВАЛ энд наана — эс бөгөөс
 * серверийн цагийн бүс (Vercel дээр UTC) шийдэж, «өнөөдөр» нь 8 цагаар
 * гулсана. Захиалгын хуудсанд хувийн хуулбар байсныг энд нэгтгэв.
 */
export function ubIso(local: string | undefined): string | undefined {
  if (!local) return undefined;
  const v = local.length === 16 ? `${local}:00` : local;
  return `${v}+08:00`;
}

/**
 * Мужийн дээд хилийг EXCLUSIVE болгоно: `2026-08-31T23:59` → 23:59-ийн
 * ДАРААГИЙН минут (`2026-08-31T16:00:00.000Z` = 09-01 00:00 УБ).
 *
 * URL нь минутын нарийвчлалтай тул `<= 23:59:00` гэж шүүвэл 23:59:00–23:59:59
 * хооронд үүссэн захиалга аль ч өдөр, сарын мужид ордоггүй байв. Тайлангийн
 * SQL (0111) нь `created_at < p_to` гэж шүүнэ.
 */
export function ubIsoEnd(local: string | undefined): string | undefined {
  const iso = ubIso(local);
  if (!iso) return undefined;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? undefined : new Date(t + 60_000).toISOString();
}

/** `2026-09` → `2026-09-01`. */
function firstOfMonth(dateKey: string): string {
  return `${dateKey.slice(0, 7)}-01`;
}

/** Тухайн сарын сүүлчийн өдөр. */
function lastOfMonth(dateKey: string): string {
  const [y, m] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0, 12)).toISOString().slice(0, 10);
}

/**
 * Тайлангийн presets.
 *
 * Захиалгын жагсаалтынхаас (`DATE_PRESETS`) өөр: тайланг «өчигдөр» гэж
 * хардаггүй, «энэ сар / өнгөрсөн сар / энэ жил» гэж хардаг. Гэхдээ URL-ийн
 * гэрээ нь ижил (`from`/`to` нь `YYYY-MM-DDTHH:mm`) тул нэг компонент
 * хоёуланг нь үйлчилнэ.
 */
export const REPORT_DATE_PRESETS: Preset[] = [
  { id: "all", label: "Бүх хугацаа", range: () => null },
  {
    id: "today",
    label: "Өнөөдөр",
    range: (t) => ({ from: startOfDayLocal(t), to: endOfDayLocal(t) }),
  },
  {
    id: "7d",
    label: "7 хоног",
    range: (t) => ({
      from: startOfDayLocal(addDaysKey(t, -6)),
      to: endOfDayLocal(t),
    }),
  },
  {
    id: "30d",
    label: "30 хоног",
    range: (t) => ({
      from: startOfDayLocal(addDaysKey(t, -29)),
      to: endOfDayLocal(t),
    }),
  },
  {
    id: "month",
    label: "Энэ сар",
    range: (t) => ({
      from: startOfDayLocal(firstOfMonth(t)),
      to: endOfDayLocal(t),
    }),
  },
  {
    id: "prev-month",
    label: "Өнгөрсөн сар",
    range: (t) => {
      // Сарын 1-нээс нэг өдөр ухрах нь өмнөх сарын сүүлчийн өдөр — 31/30/28
      // хоногийн ялгаа, өндөр жил бүгд өөрөө шийдэгдэнэ.
      const prev = addDaysKey(firstOfMonth(t), -1);
      return {
        from: startOfDayLocal(firstOfMonth(prev)),
        to: endOfDayLocal(lastOfMonth(prev)),
      };
    },
  },
  {
    id: "year",
    label: "Энэ жил",
    range: (t) => ({
      from: startOfDayLocal(`${t.slice(0, 4)}-01-01`),
      to: endOfDayLocal(t),
    }),
  },
];

/**
 * Графикийн бүлэглэлт: богино мужид сараар бүлэглэвэл нэг багана үлдэнэ.
 * Хоёр сар хүртэлх мужийг өдрөөр, түүнээс уртыг сараар.
 */
export const DAY_BUCKET_MAX_DAYS = 62;

export function seriesBucket(
  from: string | undefined,
  to: string | undefined,
): "day" | "month" {
  const a = dateKeyOf(from);
  const b = dateKeyOf(to);
  if (!a || !b) return "month";
  const days =
    (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000 +
    1;
  return days <= DAY_BUCKET_MAX_DAYS ? "day" : "month";
}

/**
 * Мужид хэдэн хуанлийн өдөр өнгөрсөн бэ (хоёр захаа оруулаад). Дээд хил нь
 * өнөөдрөөс хэтэрвэл өнөөдрөөр таслана — «Энэ сар»-ын үлдсэн өдрүүд хараахан
 * болоогүй. Эхлэлгүй муж (Бүх хугацаа) → null.
 */
export function elapsedRangeDays(
  from: string | undefined,
  to: string | undefined,
  today: string,
): number | null {
  const a = dateKeyOf(from);
  if (!a) return null;
  const rawB = dateKeyOf(to) || today;
  const b = rawB > today ? today : rawB;
  if (b < a) return null;
  return (
    (Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000 +
    1
  );
}

/**
 * Өдрөөр бүлэглэсэн цувааны хоосон өдрүүдийг 0-ээр нөхнө. SQL зөвхөн
 * борлуулалттай өдрийг буцаадаг тул график шугам хоосон өдрүүдийг алгасаж,
 * 7 хоног зарагдаагүйг харуулахын оронд жигд муруй зурдаг байв.
 * `rows` нь хуучнаас шинэ рүү, `bucket` нь `YYYY-MM-DD`.
 */
export function fillDaySeries<T extends { bucket: string }>(
  rows: T[],
  from: string | undefined,
  to: string | undefined,
  today: string,
  empty: (bucket: string) => T,
): T[] {
  const a = dateKeyOf(from) || rows[0]?.bucket;
  const rawB = dateKeyOf(to) || today;
  const b = rawB > today ? today : rawB;
  if (!a || b < a) return rows;
  const byDay = new Map(rows.map((r) => [r.bucket, r]));
  const out: T[] = [];
  for (let d = a; d <= b; d = addDaysKey(d, 1)) {
    out.push(byDay.get(d) ?? empty(d));
  }
  return out;
}

/** `2026-09` → «9-р сар», `2026-09-13` → «9/13». Графикийн тэнхлэгт. */
export function bucketLabel(bucket: string): string {
  const parts = bucket.split("-");
  if (parts.length >= 3) return `${Number(parts[1])}/${Number(parts[2])}`;
  return `${Number(parts[1])}-р сар`;
}

/** Сонгосон мужийн монгол тайлбар («Бүх хугацаа», «2026-09-01 — 2026-09-13»). */
export function rangeSummary(from?: string, to?: string): string {
  const a = dateKeyOf(from);
  const b = dateKeyOf(to);
  if (!a && !b) return "Бүх хугацаа";
  if (a && b) return a === b ? a : `${a} — ${b}`;
  return a ? `${a}-с хойш` : `${b} хүртэл`;
}

/**
 * Өдрөөр сонгодог хугацаа (хямдрал, 0166): эхлэх өдөр = тэр өдрийн 00:00,
 * дуусах өдөр = тэр өдрийг БҮТНЭЭР нь хамарна (дараагийн өдрийн 00:00 УБ,
 * exclusive — `sale_ends_at > now()`). Хоосон бол null.
 */
export function dayStartIso(day: string): string | null {
  return ubIso(day ? startOfDayLocal(day) : undefined) ?? null;
}

export function dayEndIso(day: string): string | null {
  return ubIsoEnd(day ? endOfDayLocal(day) : undefined) ?? null;
}

/**
 * Дуусах өдрийн СҮҮЛЧИЙН секунд (23:59:59 УБ) — INCLUSIVE хилтэй багананд
 * (`coupons.ends_at`: SQL `now() > ends_at` бол дууссан). Кампанит купон
 * (0136) ч ийм хэлбэрээр хадгалдаг тул хэрэглэгчид харагдах огноо
 * (`formatDate`) нь сонгосон өдөр хэвээр — `dayEndIso` (дараагийн 00:00)
 * бол нэг өдрөөр хойш харагдана. `isoEndToDay` хоёуланг нь уншина.
 */
export function dayLastSecondIso(day: string): string | null {
  const end = dayEndIso(day);
  return end ? new Date(Date.parse(end) - 1000).toISOString() : null;
}

/** `dayStartIso`-ийн урвуу: ISO → `YYYY-MM-DD` (УБ). Хоосон бол "". */
export function isoToDay(iso: string | null | undefined): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  return Number.isNaN(t) ? "" : ubDateKey(new Date(t));
}

/** `dayEndIso`-ийн урвуу — exclusive хилээс нэг мөч ухарч өдрийг нь авна. */
export function isoEndToDay(iso: string | null | undefined): string {
  if (!iso) return "";
  const t = Date.parse(iso);
  return Number.isNaN(t) ? "" : ubDateKey(new Date(t - 1));
}
