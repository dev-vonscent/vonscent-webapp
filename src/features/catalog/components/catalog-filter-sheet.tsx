"use client";

import * as React from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { CatalogFilters } from "./catalog-filters";
import type { BrandLogos } from "@/features/products/components/brand-marquee";
import { useFilterQuery } from "./use-filter-query";
import type { ScentFamilyOption } from "@/lib/types";

/** Үнэртний каталогийн утасны шүүлтүүр. */
export function CatalogFilterSheet({
  brands,
  brandLogos,
  priceBounds,
  families,
  showKind,
  showSale,
  labeled,
}: {
  brands: string[];
  brandLogos: BrandLogos;
  priceBounds: { min: number; max: number };
  families: ScentFamilyOption[];
  showKind?: boolean;
  showSale?: boolean;
  labeled?: boolean;
}) {
  return (
    <FilterSheet labeled={labeled}>
      <CatalogFilters
        brands={brands}
        brandLogos={brandLogos}
        priceBounds={priceBounds}
        families={families}
        showClear={false}
        showKind={showKind}
        showSale={showSale}
      />
    </FilterSheet>
  );
}

/**
 * Утасны шүүлтүүр — зүүнээс гулсаж, бүтэн өндрөөр (брэндийн урт жагсаалт
 * багтана). Сагс, мэдэгдэл баруунаас гардаг тул андуурагдахгүй. Сонголт
 * шууд хэрэглэгдэж, ард нь (баруун зурваст) жагсаалт солигдох нь харагдана
 * — тусдаа «харуулах» товч хэрэггүй (клиент, 2026-12).
 * `children` нь шүүлтүүр өөрөө (үнэртэн, нэмэлт бараа).
 */
export function FilterSheet({
  children,
  labeled = false,
}: {
  children: React.ReactNode;
  /** Утасны каталог: icon + «Шүүлтүүр» гэсэн нэртэй, бүтэн өргөнтэй товч. */
  labeled?: boolean;
}) {
  const { activeCount, clearAll } = useFilterQuery();
  const [open, setOpen] = React.useState(false);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          variant="secondary"
          size={labeled ? "default" : "icon"}
          className={cn(
            "relative shrink-0 lg:hidden",
            labeled
              ? "w-full"
              : "before:absolute before:-inset-0.5 before:content-['']",
          )}
          aria-label="Шүүлтүүр"
        >
          <SlidersHorizontal className="size-4" />
          {labeled && <span>Шүүлтүүр</span>}
          {activeCount > 0 && (
            <span
              className={cn(
                "bg-foreground text-background flex size-4 items-center justify-center rounded-full text-[10px] font-semibold",
                !labeled && "absolute -top-1 -right-1",
              )}
            >
              {activeCount}
            </span>
          )}
        </Button>
      </SheetTrigger>
      <SheetContent
        side="left"
        className="border-border w-[85%] max-w-sm gap-4 pb-[max(1rem,env(safe-area-inset-bottom))] lg:hidden"
      >
        {/*
          One row with the sheet's close button: that button sits at
          `top-2 right-2 size-11`, so a 44px row pulled up into the `p-6`
          padding (`-mt-4`) shares its centre line. `pr-12` keeps the clear
          button clear of it.
        */}
        <div className="-mt-4 flex h-11 shrink-0 items-center justify-between gap-2 pr-12">
          <SheetTitle className="pr-0 font-serif">Шүүлтүүр</SheetTitle>
          {activeCount > 0 && (
            <Button variant="ghost" size="sm" onClick={clearAll}>
              Цэвэрлэх ({activeCount})
            </Button>
          )}
        </div>
        <div className="no-scrollbar -mx-2 min-h-0 flex-1 overflow-y-auto px-2">
          {children}
        </div>
      </SheetContent>
    </Sheet>
  );
}
