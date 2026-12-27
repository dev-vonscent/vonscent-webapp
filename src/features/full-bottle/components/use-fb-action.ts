"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import type { z } from "zod";
import { adminFetch } from "@/features/admin/lib/mutate";
import { toast } from "@/lib/toast";
import type { fbActionSchema } from "@/lib/validators/full-bottle";

export type FbActionBody = z.input<typeof fbActionSchema>;

/**
 * `/api/admin/full-bottles`-ийн нэг бичих зам. Амжилттай бол toast + серверийн
 * өгөгдлийг дахин уншина; алдааг дуудагч маягт доороо харуулна.
 */
export function useFbAction() {
  const router = useRouter();
  const [busy, setBusy] = React.useState(false);

  const run = React.useCallback(
    async (
      body: FbActionBody,
      success: string,
    ): Promise<{ ok: true; result: unknown } | { ok: false; error: string }> => {
      setBusy(true);
      const res = await adminFetch<{ result: unknown }>(
        "/api/admin/full-bottles",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
      );
      setBusy(false);
      if (!res.ok) return { ok: false, error: res.error };
      toast.success(success);
      router.refresh();
      return { ok: true, result: res.data.result };
    },
    [router],
  );

  return { run, busy };
}
