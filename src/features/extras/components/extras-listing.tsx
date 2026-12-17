"use client";

import * as React from "react";
import Image from "next/image";
import { SearchX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { EmptyState } from "@/components/shared/empty-state";
import { CatalogSearch } from "@/features/catalog/components/catalog-search";
import { CatalogSort } from "@/features/catalog/components/catalog-sort";
import { FilterSheet } from "@/features/catalog/components/catalog-filter-sheet";
import { Chip, Group } from "@/features/catalog/components/catalog-filters";
import { useFilterQuery } from "@/features/catalog/components/use-filter-query";
import type { BrandLogos } from "@/features/products/components/brand-marquee";
import { GENDERS, GENDER_LABEL } from "@/lib/constants";
import { cn } from "@/lib/utils";
import type { ShopExtraListItem } from "../api";
import { LEGACY_FILTER_KEYS } from "../lib/sections";
import { ExtraCard } from "./extra-card";

export const SEARCH_PLACEHOLDER = "Брэнд, нэрээр хайх";

/** Grid эхэндээ ба доош гүйлгэх бүрд нэмэх карт (100+ зургийг нэг дор биш). */
const PAGE = 24;
/** Хураасан үед харагдах брэнд (2 баганаар 5 мөр). */
const BRANDS_COLLAPSED = 10;

/**
 * Бүтэн шил, хоосон шил, үлдэгдэлтэй шил, дагалдах хэрэгсэл — бүгд НЭГ
 * карт, НЭГ багана (`ProductGrid`, `ProductGridSkeleton`-тэй ижил). Таб
 * солиход картын хэмжээ үсэрдэггүй.
 */
export const EXTRA_GRID =
  "grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5";
const GRID_SIZES =
  "(max-width: 768px) 50vw, (max-width: 1024px) 33vw, (max-width: 1280px) 25vw, (max-width: 1536px) 20vw, 280px";
/**
 * Шүүлтүүргүй (хажуу самбаргүй) grid — дагалдах хэрэгсэл. Бүтэн өргөнд
 * `EXTRA_GRID`-ийн 4 багана картыг ~2 дахин томруулдаг байв; багана нэмж
 * картын өргөнийг шүүлтүүртэй табынхтай ойролцоо (~240–280px) барина.
 */
const EXTRA_GRID_WIDE =
  "grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6";
const GRID_SIZES_WIDE =
  "(max-width: 768px) 50vw, (max-width: 1024px) 33vw, (max-width: 1280px) 20vw, 240px";

/** Шүүлтүүр цэвэрлэхэд хаях бүх түлхүүр (хуучин холбоосынх ч). */
export function clearedFilters(): Record<string, undefined> {
  return Object.fromEntries(
    ["brand", "gender", "q", "stock", ...LEGACY_FILTER_KEYS].map((k) => [
      k,
      undefined,
    ]),
  );
}

/**
 * Шүүлттэй жагсаалт — mobile-first:
 *
 *   утас:    [хайлт………………………………]
 *            [⚙ Шүүлтүүр] [⇅ Эрэмбэлэх]   ← `/catalog`-тэй ижил
 *            2 баганатай grid
 *   desktop: sidebar (хайлт + шүүлтүүр) | ……… [эрэмбэ ▾] / grid
 *
 * `panel` нь шүүлтүүрийн бүлгүүд — sidebar ба утасны sheet хоёуланд.
 */
export function FilteredListing({
  items,
  panel,
  sortOptions,
  noun,
  hasFilter,
  emptyTitle,
  emptyAction,
  resetKey,
}: {
  /** Шүүж, эрэмбэлсэн. */
  items: ShopExtraListItem[];
  panel: (opts: { showClear: boolean }) => React.ReactNode;
  sortOptions: { value: string; label: string }[];
  /** «24 шил» — тоолох нэр. */
  noun: string;
  hasFilter: boolean;
  emptyTitle: string;
  /** Хоосон үеийн нэмэлт товч (жишээ нь өөр таб руу). */
  emptyAction?: React.ReactNode;
  /** Шүүлт солигдоход grid эхний 24-өөс дахин эхэлнэ. */
  resetKey: string;
}) {
  const { setMany, isPending } = useFilterQuery();
  const clear = () => setMany(clearedFilters());

  return (
    <>
      {/* Утас: каталогтой ижил — хайлт бүтэн өргөнөөр, доор нь шүүлтүүр /
          эрэмбэ 2 баганаар нэртэй (`/catalog`-ийн mobile удирдлага). */}
      <div className="border-border mt-3 space-y-2 border-y py-3 lg:hidden">
        <CatalogSearch placeholder={SEARCH_PLACEHOLDER} />
        <div className="grid grid-cols-2 gap-2">
          <FilterSheet labeled>{panel({ showClear: false })}</FilterSheet>
          <CatalogSort labeled options={sortOptions} />
        </div>
      </div>

      <div className="mt-4 flex gap-10 lg:mt-6">
        <aside className="hidden w-64 shrink-0 lg:block xl:w-72">
          {/* «Брэнд» h3-ын өмнөх түвшин (h1 → h2 → h3). */}
          <h2 className="sr-only">Шүүлтүүр</h2>
          <CatalogSearch className="mb-6" placeholder={SEARCH_PLACEHOLDER} />
          {panel({ showClear: true })}
        </aside>

        {/* `min-w-0`: catalog/page.tsx-ийн тайлбарыг үз. */}
        <div className="min-w-0 flex-1">
          {/* Тоо харагдахгүй (клиент, 2026-12) — дэлгэц уншигчид л. */}
          <p className="sr-only" aria-live="polite">
            {items.length} {noun}
          </p>
          <div className="mb-4 hidden min-h-10 items-center justify-end lg:flex">
            <CatalogSort options={sortOptions} />
          </div>
          <div
            className={cn(
              "transition-opacity duration-200",
              isPending && "opacity-60",
            )}
          >
            {items.length === 0 ? (
              <EmptyState
                size="lg"
                icon={SearchX}
                title={emptyTitle}
                description={
                  hasFilter
                    ? "Брэнд эсвэл хайлтаа өөрчилж үзээрэй."
                    : "Удахгүй шинээр нэмэгдэнэ."
                }
                action={
                  hasFilter ? (
                    <div className="flex flex-wrap justify-center gap-2">
                      {emptyAction}
                      <Button variant="outline" onClick={clear}>
                        Шүүлтүүр цэвэрлэх
                      </Button>
                    </div>
                  ) : undefined
                }
              />
            ) : (
              <ProgressiveGrid key={resetKey} items={items} />
            )}
          </div>
        </div>
      </div>
    </>
  );
}

/**
 * Шилний шүүлтүүр — брэнд (лого), «Бүтэн шил»-д хүйс, «Зөвхөн байгаа
 * бараа». Улирал, үнэрийн төрөл, үнийн муж БАЙХГҮЙ: шилний нөөц хэлбэлзэлтэй
 * тул нарийн шүүлт хоосон илэрц руу хөтөлдөг, утсан дээр хүндэрдэг.
 */
export function BottleFilterPanel({
  brands,
  brandLogos,
  showGender = false,
  showClear,
}: {
  brands: { brand: string; count: number }[];
  /** Каталогийн «Брэнд»-тэй ижил лого; логогүй брэнд нэрээрээ. */
  brandLogos: BrandLogos;
  showGender?: boolean;
  /** Утасны sheet «Цэвэрлэх»-ийг гарчгийн мөрөндөө харуулна. */
  showClear: boolean;
}) {
  const { values, toggle, setMany, searchParams } = useFilterQuery();
  const [expanded, setExpanded] = React.useState(false);
  const picked = values("brand");
  const genders = values("gender");
  const active =
    picked.length +
    (showGender ? genders.length : 0) +
    (searchParams.get("stock") === "1" ? 1 : 0) +
    (searchParams.get("q") ? 1 : 0);
  // Хураасан үед ч сонгосон брэнд харагдана — эс бөгөөс арилгах газаргүй.
  const visible = expanded
    ? brands
    : brands.filter((b, i) => i < BRANDS_COLLAPSED || picked.includes(b.brand));
  const hidden = brands.length - visible.length;

  const clear =
    showClear && active > 0 ? (
      <button
        type="button"
        onClick={() => setMany(clearedFilters())}
        className="text-muted-foreground hover:text-foreground -my-1 rounded-sm p-1 text-xs font-medium underline-offset-4 hover:underline"
      >
        Цэвэрлэх ({active})
      </button>
    ) : null;

  return (
    <div className="space-y-4">
      {showGender && (
        <>
          <Group title="Хүйс" action={clear}>
            <div className="grid grid-cols-3 gap-2">
              {GENDERS.map((g) => (
                <Chip
                  key={g}
                  active={genders.includes(g)}
                  onClick={() => toggle("gender", g)}
                >
                  {GENDER_LABEL[g]}
                </Chip>
              ))}
            </div>
          </Group>
          <Separator />
        </>
      )}
      {brands.length > 0 && (
        <>
          <Group title="Брэнд" action={showGender ? null : clear}>
            <div id="extras-brands" className="grid grid-cols-2 gap-2">
              {visible.map((b) => (
                <Chip
                  key={b.brand}
                  active={picked.includes(b.brand)}
                  onClick={() => toggle("brand", b.brand)}
                  className="min-h-10"
                >
                  {brandLogos[b.brand] ? (
                    <span className="flex h-6 items-center justify-center">
                      <Image
                        src={brandLogos[b.brand]!}
                        alt={b.brand}
                        width={120}
                        height={24}
                        unoptimized
                        draggable={false}
                        className="brand-logo h-5 w-auto object-contain"
                      />
                    </span>
                  ) : (
                    b.brand
                  )}
                </Chip>
              ))}
            </div>
            {(hidden > 0 || expanded) && brands.length > BRANDS_COLLAPSED && (
              <Button
                variant="ghost"
                size="sm"
                className="w-full"
                aria-expanded={expanded}
                aria-controls="extras-brands"
                onClick={() => setExpanded((v) => !v)}
              >
                {expanded ? "Хураах" : `Бүх брэнд (${brands.length})`}
              </Button>
            )}
          </Group>
          <Separator />
        </>
      )}
      <InStockToggle />
    </div>
  );
}

function InStockToggle() {
  const { searchParams, setSingle } = useFilterQuery();
  const id = React.useId();
  const inStock = searchParams.get("stock") === "1";
  return (
    <div className="flex min-h-11 items-center gap-3">
      <Checkbox
        id={id}
        checked={inStock}
        onCheckedChange={(v) => setSingle("stock", v ? "1" : undefined)}
      />
      <Label htmlFor={id} className="text-sm font-medium">
        Зөвхөн байгаа бараа
      </Label>
    </div>
  );
}

/**
 * Эхний 24 картыг зурж, доош ойртоход (600px өмнө) дараагийн 24-ийг нэмнэ.
 * Бүх өгөгдөл аль хэдийн client дээр — сүлжээ хүлээхгүй, зөвхөн DOM/зураг
 * хэмнэнэ. Observer ажиллахгүй орчинд «Цааш үзэх» товч үлдэнэ.
 */
export function ProgressiveGrid({
  items,
  wide = false,
}: {
  items: ShopExtraListItem[];
  /** Хажуу самбаргүй — бүтэн өргөнд нягт багана. */
  wide?: boolean;
}) {
  const [limit, setLimit] = React.useState(PAGE);
  const sentinel = React.useRef<HTMLDivElement>(null);
  const more = items.length > limit;

  React.useEffect(() => {
    const el = sentinel.current;
    if (!more || !el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) setLimit((n) => n + PAGE);
      },
      { rootMargin: "600px 0px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [more, limit]);

  return (
    <>
      <ul className={wide ? EXTRA_GRID_WIDE : EXTRA_GRID}>
        {items.slice(0, limit).map((e) => (
          <li key={e.id}>
            <ExtraCard
              extra={e}
              href={`/extras/${e.slug}`}
              quickAdd
              sizes={wide ? GRID_SIZES_WIDE : GRID_SIZES}
            />
          </li>
        ))}
      </ul>
      {more && (
        <div ref={sentinel} className="mt-8 flex justify-center">
          <Button variant="outline" onClick={() => setLimit((n) => n + PAGE)}>
            Цааш үзэх ({items.length - limit})
          </Button>
        </div>
      )}
    </>
  );
}
