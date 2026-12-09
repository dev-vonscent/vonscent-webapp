"use client";

import { ArrowUpDown } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DEFAULT_CATALOG_SORT } from "@/lib/constants";
import { cn } from "@/lib/utils";
import { useFilterQuery } from "./use-filter-query";

export const CATALOG_SORT_OPTIONS: { value: string; label: string }[] = [
  { value: "recommended", label: "Үндсэн" },
  { value: "new", label: "Шинэ нь эхэндээ" },
  { value: "price_asc", label: "Үнэ өсөхөөр" },
  { value: "price_desc", label: "Үнэ буурахаар" },
  { value: "discount", label: "Хямдралын хувиар" },
];

export function CatalogSort({
  iconOnly = false,
  labeled = false,
  className,
  options = CATALOG_SORT_OPTIONS,
}: {
  iconOnly?: boolean;
  /** Утасны каталог: icon + «Эрэмбэлэх» гэсэн тогтмол нэртэй товч. */
  labeled?: boolean;
  className?: string;
  /** Нэмэлт барааны таб өөрийн эрэмбийн жагсаалттай. */
  options?: { value: string; label: string }[];
}) {
  const { setSingle, searchParams } = useFilterQuery();
  const current = searchParams.get("sort") ?? DEFAULT_CATALOG_SORT;

  return (
    <Select
      value={current}
      onValueChange={(v) =>
        setSingle("sort", v === DEFAULT_CATALOG_SORT ? undefined : v)
      }
    >
      <SelectTrigger
        aria-label="Эрэмбэлэх"
        className={cn(
          iconOnly
            ? "relative size-10 shrink-0 justify-center p-0 before:absolute before:-inset-0.5 before:content-[''] [&>svg:last-child]:hidden"
            : labeled
              ? "justify-center gap-2 font-medium [&>svg:last-child]:hidden"
              : "w-45",
          className,
        )}
      >
        {iconOnly ? (
          <ArrowUpDown className="size-4" />
        ) : labeled ? (
          <>
            <ArrowUpDown className="size-4" />
            <span>Эрэмбэлэх</span>
          </>
        ) : (
          <SelectValue placeholder="Эрэмбэлэх" />
        )}
      </SelectTrigger>
      <SelectContent>
        {options.map((o) => (
          <SelectItem key={o.value} value={o.value}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
