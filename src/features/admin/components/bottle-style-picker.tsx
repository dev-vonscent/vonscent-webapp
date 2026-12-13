"use client";

import Image from "next/image";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  ASSIGNABLE_BOTTLE_STYLES,
  BOTTLE_STYLE_LABEL,
  BOTTLE_STYLE_PREVIEW,
  type BottleStyle,
} from "@/lib/constants";

/**
 * Савны өнгийг зургаар сонгоно (шинэ бараа, багц; засах хуудасны «Сав»).
 * «Нэмэхгүй» нь анхдагч — сав бүтээгдэхүүн бүрт тохирохгүй тул админ өөрөө
 * шийднэ; `includeNone={false}` бол зөвхөн өнгөнүүд.
 *
 * Сонгогдсон хавтан нь theme-ийн `--border` (transparent) биш `ring`-ээр
 * хүрээлэгдэж, булан дээрээ ✓ тэмдэгтэй — хар, цагаан хоёр theme-д ижил
 * тод ялгарна. Сонгогдоогүй нь бүдэг, hover-оор л тодорно.
 */
export function BottleStylePicker({
  value,
  onChange,
  disabled = false,
  includeNone = true,
  label = "Савны зураг",
  captions,
}: {
  /** `undefined` — аль нь ч сонгогдоогүй (галерейн савны зураг танигдаагүй). */
  value: BottleStyle | null | undefined;
  onChange: (v: BottleStyle | null) => void;
  disabled?: boolean;
  includeNone?: boolean;
  /** radiogroup-ийн нэр (дэлгэц уншигч, e2e). */
  label?: string;
  /** Нэрийн доорх жижиг тайлбар — жишээ нь «Хүйсээр». */
  captions?: Partial<Record<BottleStyle, string>>;
}) {
  const options: { value: BottleStyle | null; label: string }[] = [
    ...(includeNone ? [{ value: null, label: "Нэмэхгүй" }] : []),
    ...ASSIGNABLE_BOTTLE_STYLES.map((s) => ({
      value: s,
      label: BOTTLE_STYLE_LABEL[s],
    })),
  ];

  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-3">
      {options.map((o) => {
        const active = o.value === value;
        const caption = o.value ? captions?.[o.value] : undefined;
        return (
          <button
            key={o.value ?? "none"}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(o.value)}
            className={cn(
              "group relative flex w-24 flex-col items-center gap-1.5 rounded-lg p-1.5 text-sm",
              "focus-visible:ring-ring focus-visible:ring-offset-card outline-none focus-visible:ring-2 focus-visible:ring-offset-2",
              active
                ? "ring-foreground ring-offset-card bg-secondary ring-2 ring-offset-2"
                : "ring-field-edge hover:bg-accent ring-1",
              disabled && "cursor-wait opacity-60",
            )}
          >
            <span
              className={cn(
                "bg-muted relative flex aspect-square w-full items-center justify-center overflow-hidden rounded-md",
                !active && "opacity-70 group-hover:opacity-100",
              )}
            >
              {o.value ? (
                <Image
                  src={BOTTLE_STYLE_PREVIEW[o.value]}
                  alt=""
                  fill
                  sizes="96px"
                  className="object-cover"
                />
              ) : (
                <span aria-hidden className="text-muted-foreground text-xs">
                  —
                </span>
              )}
            </span>
            {active && (
              <span
                aria-hidden
                className="bg-foreground text-background absolute -top-2 -right-2 flex size-5 items-center justify-center rounded-full"
              >
                <Check className="size-3.5" strokeWidth={3} />
              </span>
            )}
            <span
              className={cn(
                "leading-tight",
                active
                  ? "text-foreground font-semibold"
                  : "text-muted-foreground",
              )}
            >
              {o.label}
            </span>
            {caption && (
              <span className="text-muted-foreground -mt-1 text-xs/tight">
                {caption}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
