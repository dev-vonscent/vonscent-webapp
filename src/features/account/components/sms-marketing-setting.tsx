"use client";

import { MessageSquareText } from "lucide-react";
import { cn } from "@/lib/utils";
import { toast } from "@/lib/toast";
import {
  useSetSmsMarketing,
  useSmsMarketing,
} from "@/features/account/use-sms-marketing";

/**
 * Профайлын «Хямдрал, урамшууллын SMS» унтраалт (туг `sms_marketing`, 0214).
 * Унтраавал WeSend-д marketing.sms=false → клиентийн илгээх сурталчилгаа
 * энэ дугаар руу явахгүй. Захиалга, купоны мэдэгдэл үүнээс хамаарахгүй.
 * Мөр нь товч биш: switch өөрөө дарагдана (Загвар мөртэй адил).
 */
export function SmsMarketingSetting() {
  const { data } = useSmsMarketing();
  const setEnabled = useSetSmsMarketing();
  if (!data) return null;

  const on = data.enabled;

  function toggle() {
    const next = !on;
    setEnabled.mutate(next, {
      onSuccess: () =>
        toast.success(
          next
            ? "Хямдрал, урамшууллын SMS асаалаа."
            : "Хямдрал, урамшууллын SMS унтраалаа.",
        ),
      onError: (err) =>
        toast.error(
          err.message === "RATE"
            ? "Хэт олон удаа солилоо. Түр хүлээгээд дахин оролдоно уу."
            : "Хадгалж чадсангүй. Дараа дахин оролдоно уу.",
        ),
    });
  }

  return (
    <div className="bg-card flex w-full items-center gap-4 rounded-xl p-4">
      <span className="bg-secondary flex size-10 shrink-0 items-center justify-center rounded-full">
        <MessageSquareText className="size-4" />
      </span>
      <span className="min-w-0">
        <span id="sms-marketing-label" className="block font-medium">
          Хямдрал, урамшууллын SMS
        </span>
        <span className="text-muted-foreground block text-xs">
          Захиалга, купоны мэдэгдэлд нөлөөлөхгүй
        </span>
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-labelledby="sms-marketing-label"
        disabled={setEnabled.isPending}
        onClick={toggle}
        className={cn(
          "focus-visible:ring-ring relative ml-auto inline-flex h-7 w-12 shrink-0 items-center rounded-full border p-0.5 transition-colors focus-visible:ring-2 focus-visible:outline-none disabled:opacity-60",
          on
            ? "bg-cta border-cta justify-end"
            : "border-foreground/20 bg-foreground/15 justify-start",
        )}
      >
        <span className="bg-background pointer-events-none size-5.5 rounded-full shadow-sm" />
      </button>
    </div>
  );
}
