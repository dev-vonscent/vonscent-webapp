import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { formatNumber } from "@/lib/format";
import { LOYALTY_REASON_LABEL } from "@/lib/constants";
import type { CustomerLedgerRow } from "@/features/admin/api";
import { FilterChip } from "@/features/admin/components/filter-chip";
import {
  LEDGER_KINDS,
  LEDGER_KIND_LABEL,
  groupLedger,
  ledgerKindOf,
  type LedgerKind,
} from "@/features/admin/lib/customer-summary";
import { Delta, Empty, listClass, shortDateTime, signed } from "./shared";

/**
 * V point-ийн түүх: төрлөөр шүүнэ (URL), дараалсан хүрдний мөрийг нэгтгэнэ,
 * хязгаарт хүрвэл «Цааш үзэх».
 */
export function CustomerLedgerPanel({
  ledger,
  failed,
  hasMore,
  kind,
  kindHref,
  moreHref,
  limit,
}: {
  ledger: CustomerLedgerRow[];
  failed: boolean;
  hasMore: boolean;
  kind: LedgerKind;
  kindHref: (kind: LedgerKind) => string;
  /** null = аль хэдийн бүгдийг ачаалсан. */
  moreHref: string | null;
  limit: number;
}) {
  if (failed)
    return (
      <p role="alert" className="text-destructive text-sm">
        Гүйлгээний түүхийг ачаалж чадсангүй. Хуудсыг дахин ачаална уу.
      </p>
    );

  const counts = new Map<LedgerKind, number>([["all", ledger.length]]);
  for (const l of ledger) {
    const k = ledgerKindOf(l.reason);
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  const rows =
    kind === "all"
      ? ledger
      : ledger.filter((l) => ledgerKindOf(l.reason) === kind);
  const entries = groupLedger(rows);

  return (
    <div>
      {ledger.length > 0 && (
        <div className="-mx-1 mb-3 flex gap-1 overflow-x-auto px-1">
          {LEDGER_KINDS.filter((k) => k === "all" || counts.get(k)).map((k) => (
            <FilterChip
              key={k}
              label={LEDGER_KIND_LABEL[k]}
              href={kindHref(k)}
              active={k === kind}
              count={counts.get(k) ?? 0}
            />
          ))}
        </div>
      )}

      {rows.length === 0 ? (
        <Empty>Гүйлгээ алга.</Empty>
      ) : (
        <ul className={listClass}>
          {entries.map((e) =>
            e.kind === "row" ? (
              <LedgerItem key={e.row.id} row={e.row} />
            ) : (
              <li key={e.key} className="py-2">
                <details className="group">
                  <summary className="flex cursor-pointer list-none items-start justify-between gap-3 [&::-webkit-details-marker]:hidden">
                    <span className="min-w-0">
                      <span className="block">
                        Хүрд эргүүлсэн ×{e.spins}
                        <span className="text-muted-foreground group-open:hidden">
                          {" "}
                          · дэлгэх
                        </span>
                      </span>
                      <span className="text-muted-foreground block text-xs tabular-nums">
                        {formatNumber(e.cost)}
                        {e.wins > 0 && ` · ${e.wins} хожил ${signed(e.won)}`}
                        {" · "}
                        {shortDateTime(e.from)}
                        {shortDateTime(e.from).slice(0, 10) ===
                        shortDateTime(e.to).slice(0, 10)
                          ? `–${shortDateTime(e.to).slice(-5)}`
                          : ` – ${shortDateTime(e.to)}`}
                      </span>
                    </span>
                    <Delta value={e.net} />
                  </summary>
                  <ul className="border-border mt-2 space-y-1 border-l pl-3 text-xs">
                    {e.rows.map((r) => (
                      <li
                        key={r.id}
                        className="text-muted-foreground flex justify-between gap-3"
                      >
                        <span className="tabular-nums">
                          {LOYALTY_REASON_LABEL[r.reason] ?? r.reason}
                          {" · "}
                          {shortDateTime(r.created_at)}
                        </span>
                        <Delta value={r.delta} />
                      </li>
                    ))}
                  </ul>
                </details>
              </li>
            ),
          )}
        </ul>
      )}

      {hasMore && (
        <p className="text-muted-foreground mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span>Сүүлийн {formatNumber(limit)} гүйлгээ харагдаж байна.</span>
          {moreHref && (
            <Link
              href={moreHref}
              className="hover:text-foreground underline underline-offset-4"
            >
              Цааш үзэх
            </Link>
          )}
        </p>
      )}
    </div>
  );
}

function LedgerItem({ row: l }: { row: CustomerLedgerRow }) {
  const title =
    l.reason === "earn" && l.order?.order_type === "gift_card"
      ? "Бэлгийн карт худалдан авсны урамшуулал"
      : (LOYALTY_REASON_LABEL[l.reason] ?? l.reason);
  return (
    <li className="flex items-start justify-between gap-3 py-2">
      <span className="min-w-0">
        <span className="block">
          {title}
          {!l.released && (
            <Badge variant="outline" className="ml-2">
              Түгжээтэй
            </Badge>
          )}
        </span>
        {l.note && (
          <span className="block text-xs wrap-anywhere">«{l.note}»</span>
        )}
        <span className="text-muted-foreground block text-xs">
          {l.order && (
            <>
              <Link
                href={`/admin/orders/${l.order.id}`}
                className="hover:text-gold-strong font-mono"
              >
                {l.order.order_no}
              </Link>
              {" · "}
            </>
          )}
          {l.reason === "admin_adjust" && (
            <>
              {l.actor?.full_name || "Ажилтан"}
              {" · "}
            </>
          )}
          {l.gift_card && (
            <>
              <span className="font-mono">{l.gift_card.code}</span>
              {" · "}
            </>
          )}
          <span className="tabular-nums">{shortDateTime(l.created_at)}</span>
        </span>
      </span>
      <Delta value={l.delta} />
    </li>
  );
}
