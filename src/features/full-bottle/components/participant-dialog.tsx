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
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  participant: FbParticipant | null;
}) {
  const { run, busy } = useFbAction();
  const [name, setName] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [note, setNote] = React.useState("");
  const [isActive, setIsActive] = React.useState(true);
  const [error, setError] = React.useState<string>();

  React.useEffect(() => {
    if (!open) return;
    setName(participant?.name ?? "");
    setPhone(participant?.phone ?? "");
    setNote(participant?.note ?? "");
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
        isActive,
      },
      participant ? "Оролцогч хадгалагдлаа" : "Оролцогч нэмэгдлээ",
    );
    if (res.ok) onOpenChange(false);
    else setError(res.error);
  }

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
          <Input
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
          />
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
          <Input
            value={note}
            maxLength={500}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
        {participant && (
          <div className="flex items-start gap-2.5">
            <Checkbox
              id="fb-p-active"
              checked={isActive}
              onCheckedChange={(v) => setIsActive(v === true)}
              className="mt-0.5"
            />
            <Label htmlFor="fb-p-active" className="text-sm/snug font-normal">
              Идэвхтэй
            </Label>
          </div>
        )}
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
