"use client";

import { Input } from "@/components/ui/input";
import { PROJECTION_INPUT_RE } from "@/lib/validators/product";

/**
 * Үнэрийн тархалт (0224) — админ зөвхөн тоо бичнэ («1–2», «0.5»), «м» нэгж
 * input дотор байнга харагдана (checkout-ийн V point input-тэй адил).
 * Дэлгүүрт «1–2 метр» гэж нэгжтэй нь гарна.
 */
export function MeterInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <div className="relative">
      <Input
        value={value}
        inputMode="decimal"
        maxLength={20}
        placeholder="1–2"
        className="pr-9 tabular-nums"
        onChange={(e) => {
          // Тоо, цэг, зураас л үлдэнэ: «м»-ийг дахин бичих шаардлагагүй.
          const next = e.target.value.replace(/[^0-9.,\-– ]/g, "");
          if (PROJECTION_INPUT_RE.test(next)) onChange(next);
        }}
      />
      <span
        aria-hidden
        className="text-muted-foreground pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm"
      >
        м
      </span>
    </div>
  );
}
