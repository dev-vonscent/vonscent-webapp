import * as React from "react";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/** Тоон нүд — баруун талд нэгж (₮ / ш) харуулна. */
export function UnitInput({
  value,
  onChange,
  unit,
  placeholder,
  onBlur,
}: {
  value: string;
  onChange: (v: string) => void;
  unit?: "₮" | "ш";
  placeholder?: string;
  onBlur?: () => void;
}) {
  return (
    <div className="relative">
      <Input
        inputMode="numeric"
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        className={cn("tabular-nums", unit && "pr-8")}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
      />
      {unit && (
        <span
          aria-hidden
          className="text-muted-foreground pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm"
        >
          {unit}
        </span>
      )}
    </div>
  );
}
