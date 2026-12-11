"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useFeatureFlag } from "@/components/feature-flags";

export const SMS_MARKETING_QUERY_KEY = ["account", "sms-marketing"] as const;

interface SmsMarketingState {
  enabled: boolean;
}

/** Хямдрал, урамшууллын SMS (туг `sms_marketing`). Хаалттай бол хүсэлтгүй. */
export function useSmsMarketing() {
  const flagOn = useFeatureFlag("sms_marketing");
  return useQuery<SmsMarketingState>({
    queryKey: SMS_MARKETING_QUERY_KEY,
    queryFn: async () => {
      const res = await fetch("/api/account/sms-marketing", {
        cache: "no-store",
      });
      if (!res.ok) throw new Error("sms_marketing_failed");
      return res.json();
    },
    enabled: flagOn,
    retry: 1,
  });
}

/** Optimistic: switch шууд солигдоно, алдаа гарвал буцна. */
export function useSetSmsMarketing() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (enabled: boolean) => {
      const res = await fetch("/api/account/sms-marketing", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ enabled }),
      });
      if (!res.ok) throw new Error(res.status === 429 ? "RATE" : "SAVE");
    },
    onMutate: async (enabled) => {
      await queryClient.cancelQueries({ queryKey: SMS_MARKETING_QUERY_KEY });
      const prev = queryClient.getQueryData<SmsMarketingState>(
        SMS_MARKETING_QUERY_KEY,
      );
      queryClient.setQueryData<SmsMarketingState>(SMS_MARKETING_QUERY_KEY, {
        enabled,
      });
      return { prev };
    },
    onError: (_err, _enabled, ctx) => {
      if (ctx?.prev) {
        queryClient.setQueryData(SMS_MARKETING_QUERY_KEY, ctx.prev);
      }
    },
  });
}
