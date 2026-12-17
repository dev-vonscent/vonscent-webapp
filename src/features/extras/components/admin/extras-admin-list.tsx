"use client";

import * as React from "react";
import Link from "next/link";
import Image from "next/image";
import type { ColumnDef } from "@tanstack/react-table";
import { Archive, ArrowLeft, Package, PackagePlus, Plus } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { SegmentedTabs } from "@/components/shared/segmented-tabs";
import { DataTable } from "@/features/admin/components/data-table";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { AdminExtra } from "../../types";
import { CONDITION_FIELDS } from "../../lib/condition";
import { extraStockLabel, type StockTone } from "../../lib/stock";
import {
  EXTRA_TABS,
  extraTab,
  type ExtraTab,
} from "../../lib/admin-filter";
import { LeftoverMeter } from "../leftover-meter";
import { ExtraRowActions } from "./extra-row-actions";

const STATUS_LABEL: Record<AdminExtra["status"], string> = {
  draft: "Ноорог",
  published: "Нийтэлсэн",
  archived: "Архивласан",
};

const TONE_CLASS: Record<StockTone, string> = {
  ok: "text-foreground",
  low: "text-gold-strong",
  out: "text-destructive",
  muted: "text-muted-foreground",
};

function Thumb({ extra, className }: { extra: AdminExtra; className: string }) {
  const src = extra.images[0] ?? extra.leftover?.productImage ?? null;
  return (
    <Link
      href={`/admin/extras/${extra.id}`}
      className={cn(
        "bg-secondary relative block shrink-0 overflow-hidden rounded-lg",
        className,
      )}
      aria-label={`${extra.name} засах`}
      tabIndex={-1}
    >
      {src ? (
        <Image src={src} alt="" fill sizes="64px" className="object-cover" />
      ) : (
        <span className="flex size-full items-center justify-center">
          <Package className="text-muted-foreground size-5" aria-hidden />
        </span>
      )}
    </Link>
  );
}

function StockCell({ extra }: { extra: AdminExtra }) {
  const s = extraStockLabel(extra);
  return (
    <span className={cn("text-sm whitespace-nowrap", TONE_CLASS[s.tone])}>
      {s.label}
    </span>
  );
}

/** Нийтэлсэн нь хэвийн төлөв — зөвхөн ялгаатай үед badge. */
function StatusBadge({ extra }: { extra: AdminExtra }) {
  if (extra.status === "published") return null;
  return (
    <Badge variant="secondary" className="whitespace-nowrap">
      {STATUS_LABEL[extra.status]}
    </Badge>
  );
}

function PriceText({ extra }: { extra: AdminExtra }) {
  if (extra.fromPrice == null)
    return <span className="text-muted-foreground">—</span>;
  const many =
    new Set(extra.variants.filter((v) => v.isActive).map((v) => v.price)).size >
    1;
  return (
    <span className="whitespace-nowrap tabular-nums">
      {formatPrice(extra.fromPrice)}
      {many && "-өөс"}
    </span>
  );
}

/** Нэрийн доорх жижиг мөр — табаас хамаарч хамгийн хэрэгтэй мэдээлэл. */
function subline(e: AdminExtra, tab: ExtraTab): string | null {
  switch (tab) {
    case "accessory": {
      const n = e.variants.filter((v) => v.isActive).length;
      return n > 1 ? `${e.categoryName} · ${n} хувилбар` : e.categoryName;
    }
    case "leftover":
      return e.leftover?.productBrand ?? null;
    case "sealed":
    case "empty":
      return e.perfume?.brand ?? e.scent?.brand ?? null;
  }
}

/** Хоосон шилний чагтласан нөхцөл; хэвийн бол «Хэвийн». */
function ConditionText({ extra }: { extra: AdminExtra }) {
  const marked = CONDITION_FIELDS.filter((f) => extra.condition[f.key]);
  return marked.length === 0 ? (
    <span className="text-muted-foreground text-sm">Хэвийн</span>
  ) : (
    <span className="flex flex-wrap gap-1">
      {marked.map((f) => (
        <Badge key={f.key} variant="secondary" className="whitespace-nowrap">
          {f.label}
        </Badge>
      ))}
    </span>
  );
}

function BottleMl({ extra, empty }: { extra: AdminExtra; empty: boolean }) {
  if (!extra.bottleMl) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="text-sm whitespace-nowrap tabular-nums">
      {empty ? `0/${extra.bottleMl}ml` : `${extra.bottleMl}ml`}
    </span>
  );
}

function NameCell({ extra, tab }: { extra: AdminExtra; tab: ExtraTab }) {
  const sub = subline(extra, tab);
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Thumb extra={extra} className="size-11" />
      <div className="min-w-0 space-y-0.5">
        <Link
          href={`/admin/extras/${extra.id}`}
          className="block max-w-72 truncate font-medium hover:underline"
        >
          {extra.name}
        </Link>
        {(sub || extra.status !== "published") && (
          <p className="text-muted-foreground flex items-center gap-2 truncate text-xs">
            {sub}
            <StatusBadge extra={extra} />
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * Таб бүр өөрийн баганатай — бүх төрлийг нэг «Бараа · Үнэ · Нөөц»-д шахахад
 * үлдэгдэлтэй шилний ml, хоосон шилний нөхцөл зэрэг гол мэдээлэл алга
 * болдог байв.
 */
function columnsFor(tab: ExtraTab): ColumnDef<AdminExtra, unknown>[] {
  const name: ColumnDef<AdminExtra, unknown> = {
    accessorKey: "name",
    header: "Бараа",
    cell: ({ row }) => <NameCell extra={row.original} tab={tab} />,
  };
  const price: ColumnDef<AdminExtra, unknown> = {
    accessorKey: "fromPrice",
    header: "Үнэ",
    meta: { align: "right" },
    cell: ({ row }) => <PriceText extra={row.original} />,
  };
  const stock: ColumnDef<AdminExtra, unknown> = {
    id: "stock",
    header: tab === "leftover" ? "Төлөв" : "Нөөц",
    enableSorting: false,
    cell: ({ row }) => <StockCell extra={row.original} />,
  };
  const actions: ColumnDef<AdminExtra, unknown> = {
    id: "actions",
    header: "",
    enableSorting: false,
    cell: ({ row }) => (
      <div className="flex justify-end">
        <ExtraRowActions extra={row.original} />
      </div>
    ),
  };
  switch (tab) {
    case "leftover":
      return [
        name,
        {
          id: "ml",
          header: "Үлдсэн",
          enableSorting: false,
          cell: ({ row }) =>
            row.original.leftover ? (
              <LeftoverMeter
                remainingMl={row.original.leftover.remainingMl}
                fullMl={row.original.leftover.fullMl}
                className="w-48"
              />
            ) : null,
        },
        price,
        stock,
        actions,
      ];
    case "empty":
      return [
        name,
        {
          id: "condition",
          header: "Нөхцөл",
          enableSorting: false,
          cell: ({ row }) => <ConditionText extra={row.original} />,
        },
        {
          id: "bottle",
          header: "Шил",
          enableSorting: false,
          cell: ({ row }) => <BottleMl extra={row.original} empty />,
        },
        price,
        stock,
        actions,
      ];
    case "sealed":
      return [
        name,
        {
          id: "bottle",
          header: "Шил",
          enableSorting: false,
          cell: ({ row }) => <BottleMl extra={row.original} empty={false} />,
        },
        price,
        stock,
        actions,
      ];
    case "accessory":
      return [name, price, stock, actions];
  }
}

/** Утсан дээрх карт — нэр, дараа нь табын гол мэдээлэл нэг мөрөнд. */
function ExtraCardRow({ extra: e, tab }: { extra: AdminExtra; tab: ExtraTab }) {
  const sub = subline(e, tab);
  return (
    <div className="flex items-start gap-3">
      <Thumb extra={e} className="size-14" />
      <div className="min-w-0 flex-1 space-y-1">
        {sub && <p className="text-muted-foreground truncate text-xs">{sub}</p>}
        <Link
          href={`/admin/extras/${e.id}`}
          className="line-clamp-2 leading-snug font-medium"
        >
          {e.name}
        </Link>
        {tab === "leftover" && e.leftover && (
          <LeftoverMeter
            remainingMl={e.leftover.remainingMl}
            fullMl={e.leftover.fullMl}
            className="max-w-48"
          />
        )}
        {tab === "empty" && <ConditionText extra={e} />}
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <PriceText extra={e} />
          <StockCell extra={e} />
          <StatusBadge extra={e} />
        </p>
      </div>
      <ExtraRowActions extra={e} />
    </div>
  );
}

/** Үлдэгдэлтэй шил: зарагдаж буй → захиалгад → зарагдсан. */
const LOCK_ORDER = ["listed", "reserved", null, "committed"] as const;
function sortForTab(list: AdminExtra[], tab: ExtraTab) {
  if (tab !== "leftover") return list;
  const rank = (e: AdminExtra) => {
    const i = LOCK_ORDER.indexOf(
      (e.leftover?.lockState ?? null) as (typeof LOCK_ORDER)[number],
    );
    return i < 0 ? LOCK_ORDER.length : i;
  };
  return [...list].sort((a, b) => rank(a) - rank(b));
}

/**
 * Админ → Каталог → Нэмэлт бараа. Дөрвөн таб (Бүтэн үнэртэн · Хоосон шил ·
 * Үлдэгдэлтэй шил · Дагалдах хэрэгсэл), «Бүгд» байхгүй, анхдагч нь «Бүтэн
 * үнэртэн». Таб клиент дээр шилжинэ (серверт хүсэлтгүй), URL-ийг
 * `replaceState`-ээр (буцахад тухайн таб). «… нэмэх» товч нь идэвхтэй табын маягт руу шууд.
 * Архивласан бараа тусдаа харагдана — идэвхтэй жагсаалтыг бөглөхгүй.
 */
export function ExtrasAdmin({
  extras,
  initialTab,
}: {
  extras: AdminExtra[];
  initialTab: ExtraTab;
}) {
  const [tab, setTab] = React.useState<ExtraTab>(initialTab);
  const [archived, setArchived] = React.useState(false);
  const meta = EXTRA_TABS.find((t) => t.value === tab)!;

  const inTab = extras.filter((e) => extraTab(e) === tab);
  const archivedCount = inTab.filter((e) => e.status === "archived").length;
  const shown = sortForTab(
    inTab.filter((e) => (e.status === "archived") === archived),
    tab,
  );
  const columns = React.useMemo(() => columnsFor(tab), [tab]);

  function change(next: ExtraTab) {
    setTab(next);
    setArchived(false);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.replaceState(null, "", url);
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Нэмэлт бараа"
        actions={
          <Button asChild>
            <Link href={meta.addHref}>
              <Plus className="size-4" /> {meta.addLabel}
            </Link>
          </Button>
        }
      />
      <SegmentedTabs
        label="Барааны төрөл"
        size="md"
        className="md:max-w-2xl"
        tabs={EXTRA_TABS.map((t) => ({
          value: t.value,
          label: t.label,
          short: t.short,
          count: extras.filter(
            (e) => extraTab(e) === t.value && e.status !== "archived",
          ).length,
        }))}
        value={tab}
        onChange={change}
      />

      {archived && (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-muted-foreground text-sm">
            Архивласан {meta.label.toLowerCase()} — дэлгүүрт харагдахгүй.
          </p>
          <Button variant="ghost" size="sm" onClick={() => setArchived(false)}>
            <ArrowLeft className="size-4" /> Идэвхтэй бараа
          </Button>
        </div>
      )}

      {shown.length === 0 && !archived ? (
        <EmptyState
          surface="card"
          icon={PackagePlus}
          title={`${meta.label} алга байна.`}
          action={
            <Button asChild>
              <Link href={meta.addHref}>{meta.addLabel}</Link>
            </Button>
          }
        />
      ) : (
        <DataTable
          key={`${tab}:${archived}`}
          columns={columns}
          data={shown}
          label={`${meta.label} — жагсаалт`}
          searchPlaceholder="Нэрээр хайх…"
          emptyText="Хайлтад тохирох бараа алга."
          rowHref={(e) => `/admin/extras/${e.id}`}
          renderCard={(e) => <ExtraCardRow extra={e} tab={tab} />}
        />
      )}

      {!archived && archivedCount > 0 && (
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground"
          onClick={() => setArchived(true)}
        >
          <Archive className="size-4" /> Архивласан {archivedCount}
        </Button>
      )}
    </div>
  );
}
