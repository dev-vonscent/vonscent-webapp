"use client";

import * as React from "react";
import { CircleCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LoadingButton } from "@/components/shared/loading-button";
import { Label } from "@/components/ui/label";
import { DigitInput } from "@/components/ui/digit-input";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { useFeatureFlag } from "@/components/feature-flags";
import { OtpCodeStep } from "@/features/auth/components/otp-code-step";
import { useSmsOtp } from "@/features/auth/use-sms-otp";
import { toast } from "@/lib/toast";

/**
 * 4 оронтой нууц кодоо солих dialog (мобайлд bottom sheet). Нэр томьёо: 4
 * оронтойг үргэлж «нууц код», 6 оронтой SMS-ийнхийг «SMS код» — хоёр «код»
 * дараалан гардаг тул андуурахгүй байх.
 *
 * Хоёр арга:
 * - туг `sms_otp` асаалттай: өөрийн дугаар руу ирсэн SMS кодоор баталгаажуулна
 *   — одоогийн кодоо мартсан ч солино (сервер утсыг сессээс авна);
 * - хаалттай, эсвэл SMS код илгээх боломжгүй үед: одоогийн кодоор.
 */
export function PasscodeDialog({
  open,
  onOpenChange,
  phone,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Зөвхөн харуулахад — кодыг сервер сессийн утас руу илгээнэ. */
  phone?: string;
}) {
  const otpEnabled = useFeatureFlag("sms_otp");
  const otp = useSmsOtp();
  // SMS код илгээх боломжгүй бол энэ удаад одоогийн кодоор.
  const [legacy, setLegacy] = React.useState(false);
  const smsOtp = otpEnabled && !legacy;

  const [current, setCurrent] = React.useState("");
  const [next, setNext] = React.useState("");
  const [confirm, setConfirm] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  const currentRef = React.useRef<HTMLInputElement>(null);
  const nextRef = React.useRef<HTMLInputElement>(null);
  const confirmRef = React.useRef<HTMLInputElement>(null);

  const { reset: resetOtp } = otp;

  // Дахин нээхэд өмнөх оролдлого үлдэхгүй.
  React.useEffect(() => {
    if (!open) return;
    setCurrent("");
    setNext("");
    setConfirm("");
    setLegacy(false);
    resetOtp();
    // Dialog нээгдэх animation дуустал Radix focus-оо өөр дээрээ авдаг тул
    // эхний нүдэнд буцааж өгнө — login/register шиг caret шууд анивчина.
    const t = setTimeout(() => currentRef.current?.focus(), 220);
    return () => clearTimeout(t);
  }, [open, resetOtp]);

  React.useEffect(() => {
    if (otp.stage !== "fallback") return;
    setLegacy(true);
    resetOtp();
    toast(
      "Одоогоор SMS код илгээх боломжгүй — одоогийн нууц кодоороо солино уу.",
    );
  }, [otp.stage, resetOtp]);

  // SMS кодоор баталгаажсан бол одоогийн кодыг асуухгүй.
  const otpVerified = smsOtp && otp.stage === "verified";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (next !== confirm) {
      toast.error("Шинэ нууц кодууд хоорондоо таарахгүй байна.");
      setConfirm("");
      confirmRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/phone/change-passcode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          otpVerified ? { sessionId: otp.sessionId, next } : { current, next },
        ),
      });
      const data = (await res.json().catch(() => null)) as {
        error?: string;
        minutes?: number;
      } | null;
      if (res.ok) {
        toast.success("Нууц код солигдлоо.");
        onOpenChange(false);
      } else if (data?.error === "WRONG_PASSCODE") {
        toast.error("Одоогийн нууц код буруу байна.");
        setCurrent("");
      } else if (data?.error === "LOCKED") {
        toast.error(
          `Олон удаа буруу оруулсан тул ${data.minutes ?? 15} минут түгжигдлээ.`,
        );
      } else if (data?.error === "NOT_VERIFIED") {
        toast.error("Баталгаажуулалт хүчингүй боллоо. Дахин код авна уу.");
        resetOtp();
      } else {
        toast.error("Алдаа гарлаа. Дахин оролдоно уу.");
      }
    } finally {
      setBusy(false);
    }
  }

  const label = "text-muted-foreground block text-center text-sm font-medium";
  // Auth хуудсуудын адил: үндсэн үйлдэл бүтэн өргөнтэй `bg-cta`, «Болих»
  // доор нь — хар theme-д `bg-primary` (#262626) sheet-ээсээ ялгардаггүй.
  const cta =
    "bg-cta text-cta-foreground hover:bg-cta/90 h-12 w-full rounded-xl tracking-wide";
  const cancel =
    "text-muted-foreground hover:text-foreground h-11 w-full rounded-xl font-normal";
  const masked = phone?.replace(/^(\d{4})\d{2}(\d{2})$/u, "$1 ••$2") ?? "";

  // ─── SMS кодын алхмууд (туг асаалттай) ────────────────────────────────────
  if (smsOtp && !otpVerified) {
    return (
      <ResponsiveDialog
        open={open}
        onOpenChange={onOpenChange}
        title="Нууц код солих"
      >
        {otp.sessionId ? (
          <OtpCodeStep
            phone={masked || "Таны"}
            otp={otp}
            onResend={() => otp.send(undefined, "change_passcode")}
            footer={
              <Button
                type="button"
                variant="ghost"
                className={cancel}
                onClick={() => onOpenChange(false)}
              >
                Болих
              </Button>
            }
          />
        ) : (
          <div className="space-y-4 text-center">
            <p className="text-muted-foreground text-sm/relaxed">
              Таны{" "}
              {masked && (
                <strong className="text-foreground font-semibold tabular-nums">
                  {masked}
                </strong>
              )}{" "}
              дугаарт SMS код илгээж баталгаажуулна.
            </p>
            <div className="space-y-2 pt-2">
              <LoadingButton
                type="button"
                className={cta}
                loading={otp.stage === "sending"}
                onClick={() => otp.send(undefined, "change_passcode")}
              >
                Код авах
              </LoadingButton>
              <Button
                type="button"
                variant="ghost"
                className={cancel}
                onClick={() => onOpenChange(false)}
              >
                Болих
              </Button>
            </div>
          </div>
        )}
      </ResponsiveDialog>
    );
  }

  // ─── Шинэ код (SMS-ээр баталгаажсан, эсвэл одоогийн кодтой) ─────────────
  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Нууц код солих"
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        {otpVerified && (
          <p className="bg-secondary flex items-center justify-center gap-2 rounded-xl px-3 py-2.5 text-sm">
            {masked && (
              <span className="font-semibold tabular-nums">{masked}</span>
            )}
            <span className="text-success flex items-center gap-1 font-semibold">
              <CircleCheck className="size-4" aria-hidden /> Баталгаажлаа
            </span>
          </p>
        )}
        {!otpVerified && (
          <div className="space-y-1.5">
            <Label className={label}>Одоогийн нууц код</Label>
            <DigitInput
              ref={currentRef}
              length={4}
              mask
              value={current}
              onChange={setCurrent}
              label="Одоогийн нууц код"
              autoFocus
              disabled={busy}
              onComplete={() => nextRef.current?.focus()}
            />
          </div>
        )}
        <div className="space-y-1.5">
          <Label className={label}>Шинэ нууц код</Label>
          <DigitInput
            ref={nextRef}
            length={4}
            mask
            value={next}
            onChange={setNext}
            label="Шинэ нууц код"
            autoFocus={otpVerified}
            disabled={busy}
            onComplete={() => confirmRef.current?.focus()}
          />
        </div>
        <div className="space-y-1.5">
          <Label className={label}>Шинэ нууц код давтах</Label>
          <DigitInput
            ref={confirmRef}
            length={4}
            mask
            value={confirm}
            onChange={setConfirm}
            label="Шинэ нууц код давтах"
            disabled={busy}
          />
        </div>
        <div className="space-y-2 pt-2">
          <LoadingButton
            loading={busy}
            type="submit"
            className={cta}
            disabled={
              (!otpVerified && current.length !== 4) ||
              next.length !== 4 ||
              confirm.length !== 4
            }
          >
            Нууц код солих
          </LoadingButton>
          <Button
            type="button"
            variant="ghost"
            className={cancel}
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            Болих
          </Button>
        </div>
      </form>
    </ResponsiveDialog>
  );
}
