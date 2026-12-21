"use client";

import { useQuery } from "@tanstack/react-query";

export interface GiftCardSummary {
  total: number;
  unsent: number;
}

/**
 * Профайлын «Бэлгийн карт» мөр (`/api/account/gift-cards`). Нэвтрээгүй бол
 * ажиллахгүй. Профайл руу орох бүрт биш — 5 минут кэшлэнэ.
 */
export function useGiftCardSummary(enabled: boolean) {
  return useQuery<GiftCardSummary>({
    queryKey: ["account", "gift-cards", "summary"],
    queryFn: async () => {
      const res = await fetch("/api/account/gift-cards", { cache: "no-store" });
      if (!res.ok) throw new Error("gift_card_summary_failed");
      return (await res.json()) as GiftCardSummary;
    },
    enabled,
    staleTime: 5 * 60_000,
  });
}
