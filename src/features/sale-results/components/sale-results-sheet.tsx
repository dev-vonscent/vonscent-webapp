"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { adminFetch } from "@/features/admin/lib/mutate";
import type { SaleResults } from "../lib";
import { SaleResultsView } from "./sale-results-view";

/** Sheet-д харуулах хямдрал: арга хэмжээ эсвэл нэртэй хямдрал. */
export interface SaleResultsTarget {
  kind: "event" | "sale";
  id: string;
  name: string;
}

function endpoint(t: SaleResultsTarget): string {
  return t.kind === "event"
    ? `/api/admin/sale-events/${t.id}/results`
    : `/api/admin/sales/named/${t.id}/results`;
}

/**
 * Жагсаалтын ⋯ → «Үр дүн». Нээх бүрт шинээр уншина (тоо явцын дунд
 * өөрчлөгддөг) — polling байхгүй.
 */
export function SaleResultsSheet({
  target,
  onOpenChange,
}: {
  target: SaleResultsTarget | null;
  onOpenChange: (open: boolean) => void;
}) {
  const [results, setResults] = React.useState<SaleResults | null>(null);
  const [state, setState] = React.useState<"loading" | "ready" | "error">(
    "loading",
  );
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!target) return;
    let cancelled = false;
    setState("loading");
    setResults(null);
    adminFetch<{ results: SaleResults | null }>(endpoint(target)).then(
      (res) => {
        if (cancelled) return;
        if (res.ok) {
          setResults(res.data?.results ?? null);
          setState("ready");
        } else {
          setError(res.error);
          setState("error");
        }
      },
    );
    return () => {
      cancelled = true;
    };
  }, [target]);

  return (
    <Sheet open={target != null} onOpenChange={onOpenChange}>
      <SheetContent
        side="right"
        className="w-full overflow-y-auto p-4 sm:w-3/4 sm:p-6"
      >
        <SheetHeader>
          <SheetTitle>Үр дүн</SheetTitle>
          <SheetDescription>
            {target?.name}
            {results?.windows.ongoing && " · одоогийн байдлаар"}
          </SheetDescription>
        </SheetHeader>

        {state === "loading" ? (
          <Loader2
            className="text-muted-foreground size-5 animate-spin"
            aria-label="Уншиж байна"
          />
        ) : state === "error" ? (
          <p className="text-destructive text-sm">{error}</p>
        ) : results ? (
          <SaleResultsView results={results} />
        ) : (
          <p className="text-muted-foreground text-sm">
            Хямдрал эхлээгүй тул үр дүн алга.
          </p>
        )}
      </SheetContent>
    </Sheet>
  );
}
