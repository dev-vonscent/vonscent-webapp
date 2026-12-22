"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Mail, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadingButton } from "@/components/shared/loading-button";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { FieldError, fieldErrorProps } from "@/components/ui/form-field";
import { rateLimitMessage } from "@/lib/rate-limit-client";
import { toast } from "@/lib/toast";
import { GENERIC_ERROR } from "../messages";
import { formatSendAt } from "../email-docs";

/**
 * Картаа имэйлээр илгээх / дахин илгээх / буруу хаягаа засах
 * (gift-cards-plan §2.2). Ашиглагдаагүй картад л харагдана. «Илгээх» нь яг
 * одоо илгээнэ (cron хүлээхгүй); товлосон картад цонх нь «Илгээлтийн
 * тохиргоо»: «Зөвхөн хаягаа засах» нь товлосон өдрийг хэвээр үлдээнэ,
 * «Одоо илгээх» нь яг одоо илгээнэ. Цонх нээхэд юу ч илгээгдэхгүй; товлосон
 * үед Enter нь хаяг засахыг (илгээхгүй) сонгоно.
 */
export function GiftCardSendButton({
  cardId,
  currentEmail,
  sent,
  scheduledFor: sendAt = null,
  size,
  className,
  label,
  variant = "secondary",
  icon: Icon = Mail,
}: {
  cardId: string;
  currentEmail: string | null;
  sent: boolean;
  /** Хараахан илгээгээгүй, ирээдүйд товлосон бол тэр мөч (ISO). */
  scheduledFor?: string | null;
  /** Жагсаалтын товчнуудын мөрөнд `sm`. */
  size?: "sm";
  className?: string;
  /** Товчны бичиг — өгөөгүй бол «Дахин илгээх» / «Имэйлээр илгээх». */
  label?: string;
  variant?: "secondary" | "ghost" | "default";
  icon?: LucideIcon;
}) {
  const inputId = React.useId();
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  // Товлосон цаг өнгөрсөн эсэхийг цонх НЭЭХ мөчид шийднэ (render-д
  // `Date.now()` бүү дууд — react-hooks/purity).
  const [scheduledFor, setScheduledFor] = React.useState<string | null>(null);
  const openDialog = () => {
    setScheduledFor(
      sendAt && new Date(sendAt).getTime() > Date.now() ? sendAt : null,
    );
    setOpen(true);
  };
  const [email, setEmail] = React.useState(currentEmail ?? "");
  const [pending, setPending] = React.useState<"now" | "keep" | null>(null);
  const [error, setError] = React.useState<string | undefined>();

  async function submit(keepSchedule: boolean) {
    setPending(keepSchedule ? "keep" : "now");
    setError(undefined);
    try {
      const res = await fetch(`/api/gift-cards/cards/${cardId}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, keepSchedule }),
      });
      const limited = await rateLimitMessage(res);
      if (limited) {
        setError(limited);
        return;
      }
      const data = (await res.json().catch(() => null)) as {
        ok?: boolean;
        email?: string;
        scheduled?: string | null;
        message?: string;
      } | null;
      if (!res.ok || !data?.ok) {
        setError(data?.message ?? GENERIC_ERROR);
        return;
      }
      setOpen(false);
      if (data.scheduled) {
        toast.success(
          `${formatSendAt(data.scheduled)}-д ${data.email} руу илгээгдэнэ.`,
          "Хаяг шинэчлэгдлээ",
        );
      } else {
        toast.success(`${data.email} руу илгээлээ.`, "Бэлгийн карт илгээгдлээ");
      }
      router.refresh();
    } catch {
      setError(GENERIC_ERROR);
    } finally {
      setPending(null);
    }
  }

  // Товлосон үед Enter нь «Зөвхөн хаягаа засах» — санамсаргүй шууд илгээхгүй.
  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    void submit(Boolean(scheduledFor));
  }

  const defaultLabel = sent ? "Дахин илгээх" : "Имэйлээр илгээх";

  return (
    <>
      <Button
        type="button"
        variant={variant}
        size={size}
        className={cn(!size && "w-full", className)}
        onClick={openDialog}
        aria-haspopup="dialog"
      >
        <Icon className="size-4" aria-hidden="true" />
        {label ?? defaultLabel}
      </Button>
      <ResponsiveDialog
        open={open}
        onOpenChange={setOpen}
        title={scheduledFor ? "Илгээлтийн тохиргоо" : defaultLabel}
        description={
          scheduledFor
            ? `${formatSendAt(scheduledFor)}-д илгээхээр товлосон.`
            : "Код, заавар, QR бүхий имэйл хүлээн авагч руу яг одоо очно."
        }
      >
        <form onSubmit={onSubmit} noValidate className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor={inputId}>Хүлээн авагчийн имэйл</Label>
            <Input
              type="email"
              inputMode="email"
              autoComplete="off"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="saraa@gmail.com"
              {...fieldErrorProps(inputId, error)}
            />
            <FieldError id={inputId} message={error} />
          </div>
          {scheduledFor ? (
            <>
              <div className="space-y-1">
                <LoadingButton
                  type="submit"
                  variant="secondary"
                  loading={pending === "keep"}
                  disabled={pending !== null}
                  className="w-full"
                >
                  Зөвхөн хаягаа засах
                </LoadingButton>
                <p className="text-muted-foreground text-xs">
                  Имэйл товлосон цагтаа илгээгдэнэ.
                </p>
              </div>
              <div className="space-y-1">
                <LoadingButton
                  type="button"
                  loading={pending === "now"}
                  disabled={pending !== null}
                  className="w-full"
                  onClick={() => void submit(false)}
                >
                  Одоо илгээх
                </LoadingButton>
                <p className="text-muted-foreground text-xs">
                  Товлосон цагийг хүлээлгүй яг одоо илгээнэ.
                </p>
              </div>
            </>
          ) : (
            <LoadingButton
              type="submit"
              loading={pending === "now"}
              disabled={pending !== null}
              className="w-full"
            >
              Илгээх
            </LoadingButton>
          )}
        </form>
      </ResponsiveDialog>
    </>
  );
}
