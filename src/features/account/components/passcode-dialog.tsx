"use client";

import * as React from "react";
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
 * 4 оронтой нэвтрэх кодоо солих dialog (мобайлд bottom sheet).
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
    toast("Одоогоор SMS код илгээх боломжгүй — одоогийн кодоороо солино уу.");
  }, [otp.stage, resetOtp]);

  // SMS кодоор баталгаажсан бол одоогийн кодыг асуухгүй.
  const otpVerified = smsOtp && otp.stage === "verified";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (next !== confirm) {
      toast.error("Шинэ кодууд хоорондоо таарахгүй байна.");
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
        toast.success("Нэвтрэх код солигдлоо.");
        onOpenChange(false);
      } else if (data?.error === "WRONG_PASSCODE") {
        toast.error("Одоогийн код буруу байна.");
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

  const cell = "size-12 max-w-none flex-none";
  const label =
    "text-muted-foreground block text-center text-xs tracking-widest uppercase";
  const masked = phone?.replace(/^(\d{4})\d{2}(\d{2})$/u, "$1 ••$2") ?? "";

  // ─── SMS кодын алхмууд (туг асаалттай) ────────────────────────────────────
  if (smsOtp && !otpVerified) {
    return (
      <ResponsiveDialog
        open={open}
        onOpenChange={onOpenChange}
        title="Нэвтрэх код солих"
      >
        {otp.sessionId ? (
          <OtpCodeStep
            phone={masked || "Таны"}
            otp={otp}
            onResend={() => otp.send(undefined, "change_passcode")}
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
              дугаарт баталгаажуулах код илгээнэ.
            </p>
            <div className="flex justify-end gap-3 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Болих
              </Button>
              <LoadingButton
                type="button"
                loading={otp.stage === "sending"}
                onClick={() => otp.send(undefined, "change_passcode")}
              >
                Код авах
              </LoadingButton>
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
      title="Нэвтрэх код солих"
    >
      <form onSubmit={submit} noValidate className="space-y-4">
        {!otpVerified && (
          <div className="space-y-1.5">
            <Label className={label}>Одоогийн код</Label>
            <DigitInput
              ref={currentRef}
              length={4}
              mask
              value={current}
              onChange={setCurrent}
              label="Одоогийн код"
              autoFocus
              disabled={busy}
              className="mx-auto w-fit"
              cellClassName={cell}
              onComplete={() => nextRef.current?.focus()}
            />
          </div>
        )}
        <div className="space-y-1.5">
          <Label className={label}>Шинэ код</Label>
          <DigitInput
            ref={nextRef}
            length={4}
            mask
            value={next}
            onChange={setNext}
            label="Шинэ код"
            autoFocus={otpVerified}
            disabled={busy}
            className="mx-auto w-fit"
            cellClassName={cell}
            onComplete={() => confirmRef.current?.focus()}
          />
        </div>
        <div className="space-y-1.5">
          <Label className={label}>Шинэ код давтах</Label>
          <DigitInput
            ref={confirmRef}
            length={4}
            mask
            value={confirm}
            onChange={setConfirm}
            label="Шинэ код давтах"
            disabled={busy}
            className="mx-auto w-fit"
            cellClassName={cell}
          />
        </div>
        <div className="flex justify-end gap-3 pt-2">
          <Button
            type="button"
            variant="outline"
            disabled={busy}
            onClick={() => onOpenChange(false)}
          >
            Болих
          </Button>
          <LoadingButton
            loading={busy}
            type="submit"
            disabled={
              (!otpVerified && current.length !== 4) ||
              next.length !== 4 ||
              confirm.length !== 4
            }
          >
            Солих
          </LoadingButton>
        </div>
      </form>
    </ResponsiveDialog>
  );
}
