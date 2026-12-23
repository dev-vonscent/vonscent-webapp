"use client";

import * as React from "react";
import { ChartColumn, Ellipsis } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  SaleResultsSheet,
  type SaleResultsTarget,
} from "@/features/sale-results/components/sale-results-sheet";

/**
 * Хямдралын картын ⋯ цэс — «Үр дүн» sheet. Карт бүхэлдээ засах хуудасны
 * холбоос тул товч `z-10`-оор түүний дээр.
 */
export function SaleRowMenu({ id, name }: { id: string; name: string }) {
  const [target, setTarget] = React.useState<SaleResultsTarget | null>(null);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={`«${name}» — үйлдлүүд`}
            className="relative z-10 shrink-0"
          >
            <Ellipsis className="size-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            onSelect={() => setTarget({ kind: "sale", id, name })}
          >
            <ChartColumn />
            Үр дүн
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <SaleResultsSheet
        target={target}
        onOpenChange={(open) => !open && setTarget(null)}
      />
    </>
  );
}
