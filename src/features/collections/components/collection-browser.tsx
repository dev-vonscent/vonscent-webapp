"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ArrowUpDown, PackageOpen, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import { GENDERS, GENDER_LABEL } from "@/lib/constants";
import { EmptyState } from "@/components/shared/empty-state";
import { CollectionGrid } from "./collection-grid";
import type { Collection } from "../types";
import type { Gender } from "@/db/types";
import {
  COLLECTION_SORTS,
  filterByEvent,
  parseCollectionSort,
  sortCollections,
  type CollectionSort,
} from "../browse";
import { EventFilterChip } from "@/features/sale-events/components/event-filter-chip";
import { useBundleSaleEvents } from "@/features/sale-events/components/sale-events-provider";

type GenderFilter = "all" | Gender;

/**
 * Хэдэн багцаас хойш хайлтын талбар гарах вэ.
 *
 * Нэр нь бүгд нэг дэлгэцэнд харагдаж байхад хайлт нь хэрэгсэл биш, чимэг:
 * хүн уншаад олчихно. Хайлт нь toolbar-ын өргөний тал хувийг эзэлдэг байсан
 * тул түүнийг хасахад хүйс, эрэмбэ хоёр нэг мөрөнд амархан багтдаг.
 */
const SEARCH_MIN_COLLECTIONS = 7;

/**
 * Үүнээс цөөн багцтай үед шүүлтүүрийн мөр огт гарахгүй — 1-2 багцыг хайж,
 * шүүж, эрэмбэлэх гэж дөрвөн хэрэгсэл өгөх нь хуудсыг хоосон, ажилгүй
 * харагдуулдаг. Ийм үед URL-ын шүүлтийг ч хэрэглэхгүй: хэрэглэгч засах
 * аргагүй шүүлт нь зүгээр л алга болсон багц болж харагдана.
 */
const CONTROLS_MIN_COLLECTIONS = 3;

/**
 * «Эрэгтэй»/«Эмэгтэй» багцад unisex багц ч багтана — каталогийн
 * `expandGenders`-тэй нэг логик. «Unisex»-ийг дангаар нь сонговол зөвхөн
 * unisex: тэр нь зориуд нарийсгасан асуулт.
 */
export function matchesGender(
  collectionGender: Gender,
  filter: GenderFilter,
): boolean {
  if (filter === "all") return true;
  if (filter === "unisex") return collectionGender === "unisex";
  return collectionGender === filter || collectionGender === "unisex";
}

function SearchInput({
  value,
  onChange,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  className?: string;
}) {
  return (
    <div className={cn("relative", className)}>
      <Search className="text-muted-foreground pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2" />
      <Input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="Багц хайх"
        aria-label="Хайх"
        className="px-9 [&::-webkit-search-cancel-button]:hidden"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Цэвэрлэх"
          // Дүрс нь 16px хэвээр, харин хүрэх талбай нь бүтэн 44px.
          className="text-muted-foreground hover:text-foreground absolute top-1/2 right-0 flex size-11 -translate-y-1/2 items-center justify-center"
        >
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

/**
 * Хүйсний шүүлтүүр — segmented control.
 *
 * Өмнө нь дөрвөн салангид chip байсан: «нэгийг нь л сонгоно» гэдэг нь
 * хэлбэрээсээ уншигдахгүй, сонгогдсон нь бүдэг саарал (`bg-muted-foreground`)
 * тул хажуугийнхаасаа бараг ялгардаггүй байв. Нэг гадаргуу дотор хуваасан
 * хэсгүүд нь тэр хоёуланг нь шийднэ: багц нь «нэг сонголт» гэдгийг харуулж,
 * сонгогдсон нь цул өнгөөр (`bg-foreground`) тодорно — сайтын бусад
 * сонголттой (хэмжээний товч, багцын хуудас) ижил хэл.
 */
function GenderSegmented({
  value,
  onChange,
  className,
}: {
  value: GenderFilter;
  onChange: (g: GenderFilter) => void;
  className?: string;
}) {
  const opts: GenderFilter[] = ["all", ...GENDERS];
  const index = Math.max(0, opts.indexOf(value));
  return (
    <div
      role="radiogroup"
      aria-label="Хүйс"
      // `repeat(4,1fr)` — багана нь бичгээсээ нарийсахгүй. `grid-cols-4`
      // (minmax(0,1fr)) үед «Эрэгтэй», «Эмэгтэй» нь «Эрэгт…» болж тасардаг байв.
      // `rounded-md` — хажуугийн хайлт, эрэмбийн select-тэй ижил радиус.
      className={cn(
        "bg-secondary relative grid grid-cols-[repeat(4,1fr)] rounded-md p-1",
        className,
      )}
    >
      {/*
        Сонголтын цул pill нэг л элемент бөгөөд сонгосон багана руу гулсана.
        Багана тэнцүү өргөнтэй тул `translateX(index * 100%)` нь яг давхцана.
      */}
      <span
        aria-hidden
        className="bg-foreground absolute inset-y-1 inset-s-1 rounded-sm transition-transform duration-200 ease-out motion-reduce:transition-none"
        style={{
          width: `calc((100% - 0.5rem) / ${opts.length})`,
          transform: `translateX(${index * 100}%)`,
        }}
      />
      {opts.map((g) => (
        <button
          key={g}
          type="button"
          role="radio"
          aria-checked={value === g}
          onClick={() => onChange(g)}
          className={cn(
            "relative rounded-sm px-2.5 py-1.5 text-center text-sm font-medium whitespace-nowrap transition-colors duration-200",
            value === g
              ? "text-background"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {g === "all" ? "Бүгд" : GENDER_LABEL[g]}
        </button>
      ))}
    </div>
  );
}

export function CollectionBrowser({
  collections,
  customEnabled,
}: {
  collections: Collection[];
  /** Өөрөө багц үүсгэх боломж нээлттэй эсэх (хоосон төлөвийн санал). */
  customEnabled: boolean;
}) {
  /*
    Шүүлт нь URL-д амьдарна. Өмнө нь зөвхөн `useState` байсан тул нэг багц
    нээгээд «буцах» дармагц шүүлт нь тэглэгддэг байв — утсан дээр тап →
    буцах нь үзэх гол хэв маяг учир шүүлт бүрийг дахин хийлгэдэг байсан.
  */
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const showControls = collections.length >= CONTROLS_MIN_COLLECTIONS;
  const showSearch = collections.length >= SEARCH_MIN_COLLECTIONS;

  const [q, setQ] = React.useState(() => params.get("q") ?? "");
  const [gender, setGender] = React.useState<GenderFilter>(() => {
    const g = params.get("gender");
    return GENDERS.includes(g as Gender) ? (g as Gender) : "all";
  });
  // Хуучин `sort=saved` (₮-ээр) → «Хямдралын хувиар» (хувиар).
  const [sort, setSort] = React.useState<CollectionSort>(() =>
    parseCollectionSort(params.get("sort")),
  );
  // LIVE, бэлэн багцтай арга хэмжээ (16.7) — каталогийн «Багц» табын chip-тэй
  // ижил өгөгдөл. Туг `sale_event_bundles` хаалттай бол хоосон → chip үгүй.
  const bundleEvents = useBundleSaleEvents();
  const liveSlugs = React.useMemo(
    () => bundleEvents.map((e) => e.slug),
    [bundleEvents],
  );
  const [event, setEvent] = React.useState<string | null>(() =>
    params.get("event"),
  );

  const shown = React.useMemo(() => {
    // Хяналт харагдахгүй үед URL-ын шүүлт ч хэрэглэгдэхгүй — хэрэглэгчийн
    // засах аргагүй шүүлт нь зүгээр л «багц алга» болж харагдана.
    if (!showControls) {
      return [...collections].sort(
        (a, b) => Number(b.isFeatured) - Number(a.isFeatured),
      );
    }
    const list = filterByEvent(collections, event, liveSlugs).filter((c) => {
      if (!matchesGender(c.gender, gender)) return false;
      if (
        showSearch &&
        q &&
        !`${c.name} ${c.description}`.toLowerCase().includes(q.toLowerCase())
      )
        return false;
      return true;
    });
    return sortCollections(list, sort);
  }, [
    collections,
    q,
    gender,
    sort,
    event,
    liveSlugs,
    showControls,
    showSearch,
  ]);

  React.useEffect(() => {
    const next = new URLSearchParams();
    if (q) next.set("q", q);
    if (gender !== "all") next.set("gender", gender);
    if (sort !== "featured") next.set("sort", sort);
    if (event) next.set("event", event);
    const qs = next.toString();
    if (qs === params.toString()) return;
    // Бичих бүрд биш — бичиж дуусахад. Слайдер чирэхэд ч мөн адил.
    const t = setTimeout(() => {
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    }, 300);
    return () => clearTimeout(t);
  }, [q, gender, sort, event, params, pathname, router]);

  function clearAll() {
    setQ("");
    setGender("all");
    setEvent(null);
  }

  const sortSelect = (
    <Select value={sort} onValueChange={(v) => setSort(v as CollectionSort)}>
      {/* Каталогийн утасны товчтой ижил: icon + «Эрэмбэлэх» (`CatalogSort labeled`). */}
      <SelectTrigger
        aria-label="Эрэмбэлэх"
        className="w-auto shrink-0 justify-center gap-2 font-medium [&>svg:last-child]:hidden"
      >
        <ArrowUpDown className="size-4" />
        <span>Эрэмбэлэх</span>
      </SelectTrigger>
      <SelectContent>
        {COLLECTION_SORTS.map((s) => (
          <SelectItem key={s.value} value={s.value}>
            {s.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );

  return (
    <div>
      {/*
        Нэг мөрийн toolbar — багцын тооноос үл хамааран үргэлж дээр.
        Өмнө нь 7+ багцтай үед десктоп дээр 320px-ийн хажуугийн багана руу
        шилждэг байв: хүйс, үнэ, эрэмбэ гэсэн гурван хяналтад дэлгэцийн
        дөрөвний нэгийг зарцуулж, «Эрэгтэй»/«Эмэгтэй» нь тэнд тасардаг байсан.
        Хүйс зүүн талдаа, хайлт ба эрэмбэ баруун талдаа. Үнийн гулсуур
        байхгүй — хэдхэн багцад «Үнэ өсөхөөр» эрэмбэ нь хангалттай.
      */}
      {showControls && (
        <div className="border-border flex flex-wrap items-center gap-x-6 gap-y-3 border-y py-3">
          <h2 className="sr-only">Шүүлтүүр</h2>
          <GenderSegmented
            value={gender}
            onChange={setGender}
            className="w-full sm:w-auto"
          />
          {/* LIVE арга хэмжээ (Black Friday …) — бэлэн багцтай үед л. Нэг л
              сонгогдоно; каталогийн «Багц» табын chip-тэй ижил төрх. Утсан
              дээр тусдаа мөр — хайлт, эрэмбийн мөрийг шахахгүй. */}
          {bundleEvents.length > 0 && (
            <div className="flex w-full flex-wrap gap-2 sm:w-auto">
              {bundleEvents.map((e) => (
                <EventFilterChip
                  key={e.slug}
                  theme={e.tickerTheme}
                  active={event === e.slug}
                  onClick={() => setEvent(event === e.slug ? null : e.slug)}
                  // Утсан дээр мөрийг бүтэн дүүргэнэ (олон бол тэнцүү хуваана).
                  className="flex-1 sm:flex-none"
                >
                  {e.name}
                </EventFilterChip>
              ))}
            </div>
          )}
          <div className="ms-auto flex flex-1 items-center justify-end gap-2 sm:flex-none">
            {showSearch && (
              <SearchInput
                value={q}
                onChange={setQ}
                className="min-w-0 flex-1 sm:w-56 sm:flex-none"
              />
            )}
            {sortSelect}
          </div>
        </div>
      )}

      <div className="mt-4">
        {shown.length === 0 ? (
          <EmptyState
            icon={PackageOpen}
            title="Тохирох багц олдсонгүй"
            description="Шүүлтүүрээ өөрчилж, дахин хайж үзээрэй."
            action={
              // Толгойн панель гүйлгээний дээр үлдсэн ч, шүүлтээрээ юу ч
              // олоогүй хүн яг энэ мөчид тэр гарцыг дахин сонсох ёстой.
              <div className="flex flex-col gap-3 sm:flex-row">
                <Button onClick={clearAll}>Шүүлтүүр цэвэрлэх</Button>
                {customEnabled && (
                  <Button asChild variant="secondary">
                    <Link href="/collections/build">Багц үүсгэх</Link>
                  </Button>
                )}
              </div>
            }
          />
        ) : (
          <CollectionGrid collections={shown} />
        )}
      </div>
    </div>
  );
}
