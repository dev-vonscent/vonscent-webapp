"use client";

import * as React from "react";
import { Loader2 } from "lucide-react";
import { DigitInput } from "@/components/ui/digit-input";
import { SMS_OTP } from "@/lib/constants";
import type { SmsOtp } from "@/features/auth/use-sms-otp";

/**
 * SMS кодоо оруулах алхам (туг `sms_otp`). 6 орон бүрэн болмогц автоматаар
 * шалгана. Илгээгчийн дугаарыг (WeSend: 157010, ONDO болон бусад оператор руу 72727010)
 * зориуд бичихгүй — «Vonscent:» угтвараар танина.
 *
 * Бүтэц: гарчиг → дугаар (+ Солих) → нүд → төлөвийн мөр → дахин илгээх.
 * Төлөвийн мөр нь өндрөө нөөцөлсөн тул хоосон үедээ кодын хугацааг харуулна —
 * шалгаж буй / алдаа нь яг тэр байранд (toast биш), layout shift үгүй.
 */
export function OtpCodeStep({
  phone,
  otp,
  onResend,
  onChangePhone,
  title,
  footer,
}: {
  /** Харуулах дугаар (бүтэн эсвэл далдалсан). */
  phone: string;
  otp: SmsOtp;
  onResend: () => void;
  /** Байхгүй бол «Солих» харагдахгүй (нууц код солих — өөрийн дугаар). */
  onChangePhone?: () => void;
  /** Dialog өөрийн гарчигтай тул өгөхгүй. */
  title?: string;
  footer?: React.ReactNode;
}) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const checking = otp.stage === "checking";
  const busy = checking || otp.stage === "sending";
  const display = phone.replace(/^(\d{4})(\d{4})$/u, "$1 $2");
  const ttlMin = Math.round(SMS_OTP.ttlSec / 60);
  const mm = Math.floor(otp.resendIn / 60);
  const ss = String(otp.resendIn % 60).padStart(2, "0");
  const waiting = otp.resendIn > 0;

  // Буруу кодын дараа талбар хоосорно — шууд дахин бичих боломжтой.
  React.useEffect(() => {
    if (otp.stage === "code" && otp.code === "") inputRef.current?.focus();
  }, [otp.stage, otp.code]);

  return (
    <div className="animate-fade-up space-y-6 text-center">
      <div className="space-y-1.5">
        {title && (
          <h1 className="font-serif text-2xl font-semibold tracking-tight">
            {title}
          </h1>
        )}
        <p className="text-muted-foreground text-sm">
          <span className="text-foreground font-semibold tabular-nums">
            {display}
          </span>{" "}
          дугаарт илгээлээ
          {onChangePhone && (
            <>
              <span aria-hidden className="mx-1.5">
                ·
              </span>
              <button
                type="button"
                className="text-foreground hover:text-muted-foreground -my-2 py-2 font-medium transition-colors"
                onClick={onChangePhone}
              >
                Солих
              </button>
            </>
          )}
        </p>
      </div>

      <div className="space-y-2.5">
        <DigitInput
          ref={inputRef}
          length={SMS_OTP.codeLength}
          value={otp.code}
          onChange={otp.setCode}
          label="SMS код"
          autoComplete="one-time-code"
          autoFocus
          disabled={busy}
          cellClassName={otp.error ? "field-edge-error" : undefined}
          onComplete={(value) => otp.check(value)}
        />
        <p
          role="status"
          aria-live="polite"
          className={`flex min-h-5 items-center justify-center gap-1.5 text-xs ${
            otp.error ? "text-destructive" : "text-muted-foreground"
          }`}
        >
          {checking ? (
            <>
              <Loader2 className="size-3.5 animate-spin" aria-hidden />
              Шалгаж байна…
            </>
          ) : (
            (otp.error ??
            `${SMS_OTP.codeLength} оронтой код · ${ttlMin} минут хүчинтэй`)
          )}
        </p>
      </div>

      <p className="text-muted-foreground text-sm">
        Код ирээгүй юу?{" "}
        <button
          type="button"
          disabled={busy || waiting}
          className="text-foreground decoration-foreground/30 hover:decoration-foreground disabled:text-muted-foreground -my-3 py-3 font-medium underline underline-offset-4 transition-colors disabled:cursor-default disabled:no-underline"
          onClick={onResend}
        >
          Дахин илгээх
          {waiting && (
            <span className="ml-1 tabular-nums">
              {mm}:{ss}
            </span>
          )}
        </button>
      </p>

      {footer}
    </div>
  );
}
