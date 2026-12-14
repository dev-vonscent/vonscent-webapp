"use client";

import * as React from "react";
import Image from "next/image";
import { Check, Package, Plus } from "lucide-react";
import { Label } from "@/components/ui/label";
import { formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { ShopPackagingOption } from "../shop-api";

/** Checkout-д сонгосон боолт — захиалгад `{ optionId, expectedPrice }`. */
export interface SelectedPackaging {
  id: string;
  name: string;
  price: number;
}

/**
 * Төлбөрийн хуудасны «Бэлгийн боолт» (0227, туг `packaging_options`). Бараа
 * биш — захиалгын боолтын сонголт: үнэ нь захиалгын дүн дээр нэмэгдэж,
 * материалууд нь нөөцөөс хасагдана. Нэг л боолт (дахин дарвал болино).
 *
 * Сонголт нэг ч байхгүй эсвэл уншиж чадаагүй бол `fallback` (хуучин үнэгүй
 * «Бэлгийн боолт хийлгэх» chip). `reloadKey` өөрчлөгдөхөд дахин уншина
 * (захиалга «боолт дууссан» гэж буцсан үед).
 */
export function CheckoutPackaging({
  value,
  onChange,
  fallback,
  onOfferedChange,
  reloadKey = 0,
}: {
  value: SelectedPackaging | null;
  onChange: (next: SelectedPackaging | null) => void;
  fallback?: React.ReactNode;
  onOfferedChange?: (offered: boolean) => void;
  reloadKey?: number;
}) {
  // null — уншиж байна: chip анивчиж гараад алга болохгүйн тулд юу ч үгүй.
  const [options, setOptions] = React.useState<ShopPackagingOption[] | null>(
    null,
  );

  React.useEffect(() => {
    let cancelled = false;
    fetch("/api/packaging-options")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { options?: ShopPackagingOption[] } | null) => {
        if (!cancelled) setOptions(d?.options ?? []);
      })
      .catch(() => {
        if (!cancelled) setOptions([]);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const offered = options != null && options.length > 0;
  React.useEffect(() => {
    onOfferedChange?.(offered);
  }, [offered, onOfferedChange]);

  // Сонгосон боолт жагсаалтаас алга болсон (дууссан) эсвэл үнэ нь
  // шинэчлэгдсэн бол сонголтыг жагсаалттай нийцүүлнэ.
  React.useEffect(() => {
    if (!options || !value) return;
    const o = options.find((x) => x.id === value.id);
    if (!o) onChange(null);
    else if (o.price !== value.price || o.name !== value.name)
      onChange({ id: o.id, name: o.name, price: o.price });
  }, [options, value, onChange]);

  if (options == null) return null;
  if (options.length === 0) return <>{fallback}</>;

  return (
    <div className="space-y-2">
      <Label>Бэлгийн боолт хийлгэх эсэх</Label>
      <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-5">
        {options.map((o) => {
          const selected = value?.id === o.id;
          return (
            <li key={o.id}>
              <button
                type="button"
                onClick={() =>
                  onChange(
                    selected
                      ? null
                      : { id: o.id, name: o.name, price: o.price },
                  )
                }
                aria-pressed={selected}
                aria-label={`${o.name}, ${formatPrice(o.price)}`}
                className={cn(
                  "bg-secondary relative flex size-full flex-col gap-1.5 rounded-xl p-1.5 text-left select-none [-webkit-touch-callout:none]",
                  selected && "ring-foreground ring-2",
                )}
              >
                <span className="bg-card relative block aspect-square w-full overflow-hidden rounded-lg">
                  {o.imageUrl ? (
                    <Image
                      src={o.imageUrl}
                      alt=""
                      fill
                      draggable={false}
                      sizes="120px"
                      className="object-cover"
                    />
                  ) : (
                    <span className="flex size-full items-center justify-center">
                      <Package
                        className="text-muted-foreground size-5"
                        aria-hidden
                      />
                    </span>
                  )}
                  <span
                    aria-hidden
                    className={cn(
                      "absolute top-1 right-1 flex size-6 items-center justify-center rounded-full",
                      selected
                        ? "bg-cta text-cta-foreground"
                        : "bg-background/85 text-foreground backdrop-blur-sm",
                    )}
                  >
                    {selected ? (
                      <Check className="size-3.5" />
                    ) : (
                      <Plus className="size-3.5" />
                    )}
                  </span>
                </span>
                <span className="px-0.5 pb-0.5">
                  <span className="line-clamp-2 text-xs/tight font-medium">
                    {o.name}
                  </span>
                  {o.description && (
                    <span className="text-muted-foreground mt-0.5 line-clamp-2 block text-[11px]/tight">
                      {o.description}
                    </span>
                  )}
                  <span className="text-muted-foreground mt-0.5 block text-xs tabular-nums">
                    +{formatPrice(o.price)}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
