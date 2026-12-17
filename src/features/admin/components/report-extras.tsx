import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { formatNumber, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import { vialName } from "@/lib/vials";
import {
  daysOfCover,
  vialAvailable,
  vialStockState,
  vialUsed,
  type ReportExtraCategory,
  type ReportVial,
  type VialStockState,
} from "../lib/report-finance";

/**
 * «Нэмэлт бараа» хэсэг (extras-shop-plan §18.6) — ангилал бүрээр.
 *
 * Админ эндээс «юу хэр зарагдав» гэдгийг л хайдаг: хөдөлгөөнгүй ангилал нэг
 * мөрөнд эвхэгдэнэ, тэг нүд «—». Худалдан авалтын нийт дүн нь дээрх ашгийн
 * задаргаанд (`financeLines`-ийн `parts`) — энд давтахгүй.
 *
 * «Орлого − зарлага» нь бэлэн мөнгөний зөрүү (худалдан авалт авсан өдрөөр),
 * нэг бүрчилсэн маржин биш — тиймээс «ашиг» гэж нэрлэхгүй.
 */
export function ReportExtras({
  categories,
  summary,
  packagingHref,
}: {
  categories: ReportExtraCategory[];
  summary: string;
  /** Бэлгийн боолтын тайлан өөр хуудсанд — «Гоёмсог бэлгийн сав»-тай андуурахгүйн тулд. */
  packagingHref?: string;
}) {
  const active = categories.filter(
    (c) => c.sales || c.soldQty || c.purchases || c.purchasedQty,
  );
  const idle = categories.filter((c) => !active.includes(c));

  return (
    <div className="space-y-4">
      {active.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Энэ хугацаанд нэмэлт бараа зарагдаагүй, худалдан аваагүй.
        </p>
      ) : (
        <>
          {/* Утас: мөр бүр жагсаалт — хүснэгт хажуу тийш гүйж «Зөрүү»
              багана нуугддаг байв. */}
          <ul className="divide-border divide-y text-sm sm:hidden">
            {active.map((c) => (
              <li key={c.slug} className="space-y-0.5 py-2.5">
                <div className="flex items-baseline justify-between gap-3">
                  <CategoryLink category={c} />
                  <span className="font-medium tabular-nums">
                    {formatPrice(c.sales)}
                  </span>
                </div>
                <p className="text-muted-foreground text-xs tabular-nums">
                  Зарсан {formatNumber(c.soldQty)} ш
                  {c.purchasedQty > 0 &&
                    ` · Авсан ${formatNumber(c.purchasedQty)} ш (${formatPrice(c.purchases)})`}
                  {" · "}
                  <Diff value={c.sales - c.purchases} />
                </p>
              </li>
            ))}
          </ul>

          <table className="hidden w-full text-sm sm:table">
            <caption className="sr-only">
              Нэмэлт бараа ангилал бүрээр — {summary}
            </caption>
            <thead className="text-muted-foreground text-left text-xs">
              <tr>
                <th scope="col" className="pb-2 font-medium">
                  Ангилал
                </th>
                <th scope="col" className="pb-2 text-right font-medium">
                  Зарсан
                </th>
                <th scope="col" className="pb-2 text-right font-medium">
                  Борлуулалт
                </th>
                <th scope="col" className="pb-2 text-right font-medium">
                  Авсан
                </th>
                <th scope="col" className="pb-2 text-right font-medium">
                  Худалдан авалт
                </th>
                <th scope="col" className="pb-2 text-right font-medium">
                  Орлого − зарлага
                </th>
              </tr>
            </thead>
            <tbody>
              {active.map((c) => (
                <tr key={c.slug} className="even:bg-muted/40">
                  <th scope="row" className="py-2 text-left font-medium">
                    <CategoryLink category={c} />
                  </th>
                  <td className="py-2 text-right tabular-nums">
                    <Count n={c.soldQty} suffix=" ш" />
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    <Money n={c.sales} />
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    <Count n={c.purchasedQty} suffix=" ш" />
                  </td>
                  <td className="py-2 text-right tabular-nums">
                    <Money n={c.purchases} />
                  </td>
                  <td className="py-2 text-right font-medium tabular-nums">
                    <Diff value={c.sales - c.purchases} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </>
      )}

      {idle.length > 0 && active.length > 0 && (
        <p className="text-muted-foreground text-xs">
          Хөдөлгөөнгүй: {idle.map((c) => c.name).join(", ")}
        </p>
      )}

      <details className="text-muted-foreground text-xs">
        <summary className="hover:text-foreground w-fit cursor-pointer">
          Хэрхэн тооцдог вэ?
        </summary>
        <p className="mt-1 max-w-prose">
          Борлуулалт нь купоноос өмнөх дүн. Худалдан авалт нь бараа авсан өдрөөр
          бүтэн дүнгээрээ зарлага болно, тиймээс «Орлого − зарлага» нь тухайн
          хугацааны мөнгөн урсгал. Нэг ширхгийн ашиг биш: өмнөх сард авсан
          барааг энэ сард зарвал бүхэлдээ эерэг гарна.
        </p>
      </details>

      {packagingHref && (
        <p className="text-muted-foreground text-xs">
          Бэлгийн боолт энд ороогүй —{" "}
          <Link
            href={packagingHref}
            className="text-foreground underline underline-offset-2"
          >
            боолтын тайлан
          </Link>
          .
        </p>
      )}
    </div>
  );
}

/**
 * «Сав» хэсэг — захиалах шийдвэрт: юу дуусах гэж байна, хэдэн хоног хүрэх.
 * Өнгөөр бүлэглэнэ; бага / дууссан сав нь дээр шошготой жагсана.
 */
export function ReportVials({
  vials,
  rangeDays,
  summary,
}: {
  vials: ReportVial[];
  /** Мужид өнгөрсөн өдөр (хоног хүрэх тооцоонд); Бүх хугацаа бол null. */
  rangeDays: number | null;
  summary: string;
}) {
  // Идэвхгүй сав зөвхөн хөдөлгөөн гарсан бол.
  const shown = vials.filter(
    (v) => v.isActive || vialUsed(v) > 0 || v.purchasedQty > 0,
  );
  const rows = shown.map((v) => {
    const available = vialAvailable(v);
    const used = vialUsed(v);
    return {
      v,
      available,
      used,
      state: v.isActive ? vialStockState(v) : ("ok" as VialStockState),
      cover: daysOfCover(available, used, rangeDays),
    };
  });
  const attention = rows.filter((r) => r.state === "out" || r.state === "low");
  // Өнгөөр бүлэглэнэ: өнгөгүй 1/2ml эхэнд, дараа нь Хар / Ягаан / Мөнгөлөг
  // тус бүр 5 → 10 → 20ml. Админ савыг өнгөөр нь захиалж, өнгөөр нь
  // тоолдог тул нэг өнгийн хэмжээнүүд зэрэгцэх нь уншихад ойлгомжтой.
  // Бүлэг доторх дараалал нь RPC-ийн ml эрэмбэ.
  const groups = VIAL_GROUP_ORDER.map((style) => ({
    key: style ?? "plain",
    rows: rows.filter((r) => r.v.style === style),
  })).filter((g) => g.rows.length > 0);

  return (
    <div className="space-y-4">
      {attention.length > 0 && (
        <ul className="flex flex-wrap gap-2 text-xs">
          {attention.map(({ v, available }) => (
            <li key={v.id}>
              <Link
                href="/admin/bottles"
                className="bg-destructive/10 text-destructive hover:bg-destructive/15 inline-flex min-h-9 items-center rounded-full px-3 font-medium"
              >
                {vialName(v)} ·{" "}
                {available === 0 ? "Дууссан" : `${available} үлдсэн`}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <ul className="space-y-4 text-sm sm:hidden">
        {groups.map((g) => (
          <li key={g.key}>
            <ul className="divide-border divide-y">
              {g.rows.map((r) => (
                <li key={r.v.id} className="space-y-0.5 py-2">
                  <div className="flex items-center justify-between gap-3">
                    <span className="flex items-center gap-2 font-medium">
                      {vialName(r.v)}
                      <StateBadge state={r.state} />
                    </span>
                    <Available available={r.available} state={r.state} />
                  </div>
                  {(r.used > 0 || r.v.reserved > 0) && (
                    <p className="text-muted-foreground text-xs tabular-nums">
                      {[
                        r.used > 0 && `Хэрэглээ ${formatNumber(r.used)}`,
                        r.v.reserved > 0 &&
                          `Захиалгад ${formatNumber(r.v.reserved)}`,
                        r.cover != null && `≈ ${r.cover} хоног`,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>

      <table className="hidden w-full text-sm sm:table">
        <caption className="sr-only">Сав — {summary}</caption>
        <thead className="text-muted-foreground text-left text-xs">
          <tr>
            <th
              scope="col"
              rowSpan={2}
              className="pb-2 align-bottom font-medium"
            >
              Сав
            </th>
            <th
              scope="col"
              rowSpan={2}
              className="pb-2 text-right align-bottom font-medium"
            >
              Авсан
            </th>
            <th
              scope="colgroup"
              colSpan={3}
              className="border-border border-b pb-1 text-center font-medium"
            >
              Хэрэглээ (хүргэгдсэн)
            </th>
            <th
              scope="col"
              rowSpan={2}
              className="pb-2 text-right align-bottom font-medium"
            >
              Захиалгад
            </th>
            <th
              scope="col"
              rowSpan={2}
              className="pb-2 text-right align-bottom font-medium"
            >
              Үлдэгдэл
            </th>
            <th
              scope="col"
              rowSpan={2}
              className="pb-2 text-right align-bottom font-medium"
            >
              Хүрэх
            </th>
          </tr>
          <tr>
            <th scope="col" className="pt-1 pb-2 text-right font-medium">
              Үнэртэнтэй
            </th>
            <th scope="col" className="pt-1 pb-2 text-right font-medium">
              Бэлгийн дээж
            </th>
            <th scope="col" className="pt-1 pb-2 text-right font-medium">
              Дангаар
            </th>
          </tr>
        </thead>
        {groups.map((g) => (
          // Өнгө бүр тусдаа бүлэг — нэр нь өнгөө агуулдаг тул гарчиг
          // давхардна, зураасаар л тусгаарлана.
          <tbody
            key={g.key}
            className="border-border border-t first-of-type:border-t-0"
          >
            {g.rows.map((r) => (
              <tr key={r.v.id} className="even:bg-muted/40">
                <th scope="row" className="py-2 text-left font-medium">
                  <span className="flex items-center gap-2">
                    {vialName(r.v)}
                    <StateBadge state={r.state} />
                  </span>
                </th>
                <td className="py-2 text-right tabular-nums">
                  <Count n={r.v.purchasedQty} />
                </td>
                <td className="py-2 text-right tabular-nums">
                  <Count n={r.v.usedPerfume} />
                </td>
                <td className="py-2 text-right tabular-nums">
                  <Count n={r.v.usedGift} />
                </td>
                <td className="py-2 text-right tabular-nums">
                  <Count n={r.v.soldStandalone} />
                </td>
                <td className="py-2 text-right tabular-nums">
                  <Count n={r.v.reserved} />
                </td>
                <td className="py-2 text-right">
                  <Available available={r.available} state={r.state} />
                </td>
                <td
                  className={cn(
                    "py-2 text-right tabular-nums",
                    r.state !== "ok" && r.cover != null && "text-destructive",
                  )}
                >
                  {r.cover == null ? (
                    <span className="text-muted-foreground">—</span>
                  ) : (
                    `≈ ${r.cover} хоног`
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>

      <details className="text-muted-foreground text-xs">
        <summary className="hover:text-foreground w-fit cursor-pointer">
          Хэрхэн тооцдог вэ?
        </summary>
        <p className="mt-1 max-w-prose">
          Хэрэглээ нь энэ хугацаанд хүргэгдсэн захиалгаар тоологдоно —
          хүргэгдээгүй захиалгын сав «Захиалгад» баганад. Үлдэгдэл нь одоогийнх,
          захиалгад түгжигдсэнийг хассан. «Хүрэх» нь одоогийн үлдэгдэл энэ
          хугацааны өдрийн дундаж хэрэглээгээр хэдэн хоног хүрэхийг заана.
          Үнэртэн, бэлгийн дээжтэй гарсан сав орлогогүй — авсан үнэ нь зарлага.
        </p>
      </details>
    </div>
  );
}

const VIAL_GROUP_ORDER: ReportVial["style"][] = [
  null,
  "black",
  "pink",
  "silver",
];

/** Ангиллын нэр → админы «Нэмэлт бараа»-гийн харгалзах таб. */
function CategoryLink({ category }: { category: ReportExtraCategory }) {
  const tab =
    category.slug === "empty-bottle"
      ? "empty"
      : category.slug === "bottled"
        ? "sealed"
        : "accessory";
  return (
    <Link
      href={`/admin/extras?tab=${tab}`}
      className="underline-offset-2 hover:underline"
    >
      {category.name}
    </Link>
  );
}

function Count({ n, suffix = "" }: { n: number; suffix?: string }) {
  return n === 0 ? (
    <span className="text-muted-foreground">—</span>
  ) : (
    <>
      {formatNumber(n)}
      {suffix}
    </>
  );
}

function Money({ n }: { n: number }) {
  return n === 0 ? (
    <span className="text-muted-foreground">—</span>
  ) : (
    <>{formatPrice(n)}</>
  );
}

function Diff({ value }: { value: number }) {
  return (
    <span className={cn(value < 0 && "text-destructive")}>
      {value < 0 ? `−${formatPrice(-value)}` : formatPrice(value)}
    </span>
  );
}

function StateBadge({ state }: { state: VialStockState }) {
  if (state === "out") return <Badge variant="sale">Дууссан</Badge>;
  if (state === "low") return <Badge variant="sale">Бага</Badge>;
  return null;
}

function Available({
  available,
  state,
}: {
  available: number | null;
  state: VialStockState;
}) {
  if (available == null) {
    return <span className="text-muted-foreground text-xs">Тоолоогүй</span>;
  }
  return (
    <span
      className={cn(
        "font-medium tabular-nums",
        (state === "out" || state === "low") && "text-destructive",
      )}
    >
      {formatNumber(available)}
    </span>
  );
}
