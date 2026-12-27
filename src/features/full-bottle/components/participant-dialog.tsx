"use client";

import * as React from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import type { FbParticipant } from "../types";
import { DialogActions } from "./dialog-actions";
import { useFbAction } from "./use-fb-action";

/** Оролцогч нэмэх / засах. Сайтын хэрэглэгчтэй холбоогүй — админ бүртгэнэ. */
export function ParticipantDialog({
  open,
  onOpenChange,
  participant,
  houseTaken,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  participant: FbParticipant | null;
  /** Vonscent оролцогч өөр мөрөнд бүртгэлтэй эсэх. */
  houseTaken: boolean;
}) {
  const { run, busy } = useFbAction();
  const [name, setName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [note, setNote] = React.useState("");
  const [isHouse, setIsHouse] = React.useState(false);
  const [autoReinvest, setAutoReinvest] = React.useState(true);
  const [isActive, setIsActive] = React.useState(true);
  const [error, setError] = React.useState<string>();

  React.useEffect(() => {
    if (!open) return;
    setName(participant?.name ?? "");
    setPhone(participant?.phone ?? "");
    setNote(participant?.note ?? "");
    setIsHouse(participant?.isHouse ?? false);
    setAutoReinvest(participant?.autoReinvest ?? true);
    setIsActive(participant?.isActive ?? true);
    setError(undefined);
  }, [open, participant]);

  async function submit() {
    if (!name.trim()) return setError("Нэр оруулна уу.");
    const res = await run(
      {
        action: "participant.save",
        id: participant?.id ?? null,
        name,
        phone,
        note,
        isHouse,
        autoReinvest,
        isActive,
      },
      participant ? "Оролцогч хадгалагдлаа" : "Оролцогч нэмэгдлээ",
    );
    if (res.ok) onOpenChange(false);
    else setError(res.error);
  }

  const checks: [string, boolean, (v: boolean) => void, string, boolean][] = [
    [
      "auto",
      autoReinvest,
      setAutoReinvest,
      "Автоматаар дахин оруулах — зарагдахад үндсэн мөнгө ижил бараанд дахин орж, ашиг нь үлдэгдэлд",
      false,
    ],
    [
      "house",
      isHouse,
      setIsHouse,
      "Vonscent өөрөө (компанийн оролцоо)",
      houseTaken && !participant?.isHouse,
    ],
    ...(participant
      ? ([["active", isActive, setIsActive, "Идэвхтэй", false]] as [
          string,
          boolean,
          (v: boolean) => void,
          string,
          boolean,
        ][])
      : []),
  ];

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={busy ? () => {} : onOpenChange}
      title={participant ? "Оролцогч засах" : "Оролцогч нэмэх"}
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field label="Нэр">
          <Input value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Утас">
          <Input
            value={phone}
            inputMode="tel"
            maxLength={20}
            onChange={(e) => setPhone(e.target.value)}
          />
        </Field>
        <Field label="Тэмдэглэл" hint="Дансны дугаар г.м.">
          <Input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <div className="space-y-3">
          {checks.map(([key, value, set, label, disabled]) => (
            <div key={key} className="flex items-start gap-2.5">
              <Checkbox
                id={`fb-p-${key}`}
                checked={value}
                disabled={disabled}
                onCheckedChange={(v) => set(v === true)}
                className="mt-0.5"
              />
              <Label htmlFor={`fb-p-${key}`} className="text-sm/snug font-normal">
                {label}
              </Label>
            </div>
          ))}
        </div>
        <DialogActions
          busy={busy}
          error={error}
          submitLabel="Хадгалах"
          onCancel={() => onOpenChange(false)}
        />
      </form>
    </ResponsiveDialog>
  );
}
