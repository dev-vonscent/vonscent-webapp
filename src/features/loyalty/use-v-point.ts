"use client";

import { useQuery } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/browser";
import type { LoyaltyLedgerRow } from "@/db/types";
import {
  parseLoyaltyRules,
  reviewPointsOf,
  type LoyaltyRules,
} from "@/lib/loyalty";

export const V_POINT_QUERY_KEY = ["account", "v-point"] as const;

export interface VPointSummary {
  /** Зарцуулж болох оноо. */
  points: number;
  /** Түгжээтэй оноо (0222-оос хойш захиалгын оноо төлбөрөөр шууд нээгдэнэ — ихэвчлэн 0). */
  pending: number;
  /** `settings.loyalty` — хуримтлуулах хувь, 1V = ₮. */
  rules: LoyaltyRules;
  /** Сэтгэгдлийн урамшуулал; 0 = унтраалттай. */
  reviewPoints: number;
}

/**
 * Үлдэгдэл + V point-ийн дүрэм. Нэвтрээгүй / Supabase тохируулаагүй (demo)
 * үед `null` — хуудас хоосон үлдэгдэлтэй харагдана.
 */
export function useVPointSummary() {
  return useQuery<VPointSummary | null>({
    queryKey: [...V_POINT_QUERY_KEY, "summary"],
    queryFn: async () => {
      const supabase = createClient();
      if (!supabase) return null;
      const { data } = await supabase.auth.getUser();
      if (!data.user) return null;
      const [{ data: profile }, { data: setting }] = await Promise.all([
        supabase
          .from("profiles")
          .select("loyalty_points, pending_points")
          .eq("id", data.user.id)
          .maybeSingle(),
        supabase
          .from("settings")
          .select("value")
          .eq("key", "loyalty")
          .maybeSingle(),
      ]);
      const p = profile as {
        loyalty_points?: number;
        pending_points?: number;
      } | null;
      const value = (setting as { value?: unknown } | null)?.value;
      return {
        points: p?.loyalty_points ?? 0,
        pending: p?.pending_points ?? 0,
        rules: parseLoyaltyRules(value),
        reviewPoints: reviewPointsOf(value),
      };
    },
    staleTime: 30_000,
  });
}

/**
 * Түүхийн мөр + холбогдсон захиалгын төрөл — бэлгийн карт худалдан авсны
 * `earn`-ийг барааныхаас ялгаж нэрлэхэд (RLS: өөрийн захиалгаа л уншина).
 */
export type VPointHistoryEntry = LoyaltyLedgerRow & {
  order: { order_type: "goods" | "gift_card" } | null;
};

/** Онооны түүх — зөвхөн «Түүх харах» нээгдсэн үед татна. */
export function useVPointHistory(enabled: boolean) {
  return useQuery<VPointHistoryEntry[]>({
    queryKey: [...V_POINT_QUERY_KEY, "history"],
    queryFn: async () => {
      const supabase = createClient();
      if (!supabase) return [];
      const { data } = await supabase.auth.getUser();
      if (!data.user) return [];
      const { data: ledger } = await supabase
        .from("loyalty_ledger")
        .select("*, order:orders!loyalty_ledger_order_id_fkey(order_type)")
        .eq("user_id", data.user.id)
        .order("created_at", { ascending: false });
      return (ledger as VPointHistoryEntry[] | null) ?? [];
    },
    enabled,
    staleTime: 30_000,
  });
}
