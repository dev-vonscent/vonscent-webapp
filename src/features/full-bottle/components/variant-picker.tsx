"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { ExternalLink, Package } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Combobox,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxScroll,
  ComboboxTrigger,
  ComboboxValue,
} from "@/components/ui/combobox";
import { PickerPopup } from "@/features/admin/components/customer-picker";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { FbSealedVariant } from "../types";

const STATUS_LABEL: Partial<Record<FbSealedVariant["status"], string>> = {
  draft: "Нийтлээгүй",
  archived: "Архивласан",
};

/** Нэмэлт барааны зураг — байхгүй бол хайрцагны дүрс. */
export function ProductThumb({
  src,
  className,
}: {
  src: string | null;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "bg-secondary relative block shrink-0 overflow-hidden rounded-lg",
        className,
      )}
    >
      {src ? (
        <Image src={src} alt="" fill sizes="64px" className="object-cover" />
      ) : (
        <span className="flex size-full items-center justify-center">
          <Package className="text-muted-foreground size-5" aria-hidden />
        </span>
      )}
    </span>
  );
}

/** «Creed · 100ml · 2 ширхэг» — брэнд, шил, сайт дээрх үлдэгдэл. */
export function variantMeta(
  v: Pick<FbSealedVariant, "brand" | "sizeMl" | "available">,
) {
  return [
    v.brand,
    v.sizeMl ? `${v.sizeMl}ml` : null,
    v.available > 0 ? `${v.available} ширхэг` : "Нөөцгүй",
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * Сонгосон / холбогдсон сайтын бараа — зураг, нэр, брэнд, шил, үнэ. Нэр, үнийг
 * «Нэмэлт бараа»-наас засна (холбоос). `onClear` өгвөл (шинэ бараа) «Солих».
 */
export function VariantSummary({
  variant: v,
  onClear,
}: {
  variant: FbSealedVariant;
  onClear?: () => void;
}) {
  const status = STATUS_LABEL[v.status];
  return (
    <div className="bg-muted/40 flex items-center gap-3 rounded-lg p-3">
      <ProductThumb src={v.imageUrl} className="size-14" />
      <div className="min-w-0 flex-1 space-y-0.5">
        <p className="line-clamp-2 font-medium">{v.name}</p>
        <p className="text-muted-foreground truncate text-xs">
          {variantMeta(v)}
        </p>
        <p className="flex flex-wrap items-center gap-x-2 text-sm tabular-nums">
          {formatPrice(v.price)}
          {status && (
            <Badge variant="outline" className="text-xs">
              {status}
            </Badge>
          )}
        </p>
      </div>
      <Link
        href={`/admin/extras/${v.extraId}`}
        target="_blank"
        className="text-muted-foreground hover:text-foreground shrink-0 p-2"
        aria-label={`${v.name} — нэмэлт бараанд засах (шинэ цонх)`}
        title="Нэр, үнийг «Нэмэлт бараа»-наас засна"
      >
        <ExternalLink className="size-4" aria-hidden />
      </Link>
      {onClear && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="shrink-0"
          onClick={onClear}
        >
          Солих
        </Button>
      )}
    </div>
  );
}

const search = (v: FbSealedVariant) =>
  [v.brand, v.name].filter(Boolean).join(" ");

/**
 * «Нэмэлт бараа → Бүтэн үнэртэн»-ээс хайж сонгоно. Өөр бараатай холбогдсон нь
 * харагдах боловч сонгогдохгүй.
 */
export function SealedVariantPicker({
  variants,
  value,
  onChange,
  takenIds,
}: {
  variants: FbSealedVariant[];
  value: FbSealedVariant | null;
  onChange: (next: FbSealedVariant | null) => void;
  takenIds: Set<string>;
}) {
  return (
    <Combobox
      items={variants}
      value={value}
      onValueChange={(next: FbSealedVariant | null) => onChange(next ?? null)}
      itemToStringLabel={search}
      isItemEqualToValue={(a: FbSealedVariant, b: FbSealedVariant) =>
        a.id === b.id
      }
    >
      <ComboboxTrigger>
        <ComboboxValue placeholder="Бүтэн үнэртэн сонгох" />
      </ComboboxTrigger>
      <PickerPopup>
        <ComboboxInput
          placeholder="Нэр эсвэл брэндээр"
          aria-label="Бүтэн үнэртэн хайх"
        />
        <ComboboxScroll>
          <ComboboxEmpty>Ийм бүтэн үнэртэн олдсонгүй.</ComboboxEmpty>
          <ComboboxList>
            {(v: FbSealedVariant) => {
              const taken = takenIds.has(v.id);
              const status = STATUS_LABEL[v.status];
              return (
                <ComboboxItem
                  key={v.id}
                  value={v}
                  disabled={taken}
                  className="gap-3 py-2"
                >
                  <ProductThumb src={v.imageUrl} className="size-10" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{v.name}</span>
                    <span className="text-muted-foreground block truncate text-xs">
                      {taken ? "Санд аль хэдийн нэмэгдсэн" : variantMeta(v)}
                      {!taken && status && ` · ${status}`}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm tabular-nums">
                    {formatPrice(v.price)}
                  </span>
                </ComboboxItem>
              );
            }}
          </ComboboxList>
        </ComboboxScroll>
      </PickerPopup>
    </Combobox>
  );
}
