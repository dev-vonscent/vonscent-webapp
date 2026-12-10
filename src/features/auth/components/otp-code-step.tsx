"use client";

import * as React from "react";
import { ArrowLeft, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { DigitInput } from "@/components/ui/digit-input";
import { SMS_OTP } from "@/lib/constants";
import type { SmsOtp } from "@/features/auth/use-sms-otp";

/**
 * SMS кодоо оруулах алхам (туг `sms_otp`). 6 орон бүрэн болмогц автоматаар
 * шалгана. Илгээгчийн дугаарыг (WeSend: 157010, ONDO болон бусад оператор руу 72727010)
 * зориуд бичихгүй — «Vonscent:» угтвараар танина.
 */
export function OtpCodeStep({
  phone,
  otp,
  onResend,
  onChangePhone,
  footer,
}: {
  /** Харуулах дугаар (бүтэн эсвэл далдалсан). */
  phone: string;
  otp: SmsOtp;
  onResend: () => void;
  /** Байхгүй бол «Дугаар солих» харагдахгүй (нууц код солих — өөрийн дугаар). */
  onChangePhone?: () => void;
  footer?: React.ReactNode;
}) {
  const inputRef = React.useRef<HTMLInputElement>(null);
  const busy = otp.stage === "checking" || otp.stage === "sending";
  const display = phone.replace(/^(\d{4})(\d{4})$/u, "$1 $2");

  // Буруу кодын дараа талбар хоосорно — шууд дахин бичих боломжтой.
  React.useEffect(() => {
    if (otp.stage === "code" && otp.code === "") inputRef.current?.focus();
  }, [otp.stage, otp.code]);

  return (
    <div className="animate-fade-up space-y-4">
      {onChangePhone && (
        <button
          type="button"
          className="text-muted-foreground hover:text-foreground flex items-center gap-1.5 text-sm transition-colors"
          onClick={onChangePhone}
        >
          <ArrowLeft className="size-4" /> Дугаар солих
        </button>
      )}
      <div className="bg-card space-y-5 rounded-2xl p-5 text-center">
        <p className="text-muted-foreground text-sm/relaxed">
          <strong className="text-foreground font-semibold tabular-nums">
            {display}
          </strong>{" "}
          дугаарт {SMS_OTP.codeLength} оронтой код илгээлээ.
        </p>

        <div className="space-y-2">
          <Label className="text-muted-foreground text-xs tracking-widest uppercase">
            SMS код
          </Label>
          <DigitInput
            ref={inputRef}
            length={SMS_OTP.codeLength}
            value={otp.code}
            onChange={otp.setCode}
            label="SMS код"
            autoComplete="one-time-code"
            autoFocus
            disabled={busy}
            onComplete={(value) => otp.check(value)}
          />
        </div>

        <Button
          type="button"
          variant="outline"
          className="ring-foreground/15 h-11 w-full rounded-xl ring-1"
          disabled={busy || otp.resendIn > 0}
          onClick={onResend}
        >
          <RotateCw className="size-4" />
          {otp.resendIn > 0 ? (
            <span className="tabular-nums">
              Дахин илгээх ({Math.floor(otp.resendIn / 60)}:
              {String(otp.resendIn % 60).padStart(2, "0")})
            </span>
          ) : (
            "Дахин илгээх"
          )}
        </Button>

        {footer}
      </div>
    </div>
  );
}
