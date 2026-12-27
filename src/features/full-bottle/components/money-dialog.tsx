"use client";

import * as React from "react";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { formatPrice } from "@/lib/format";
import { parseMoney } from "../lib/money";
import type { FbParticipant } from "../types";
import { DialogActions } from "./dialog-actions";
import { useFbAction } from "./use-fb-action";

export type MoneyKind = "deposit" | "withdrawal" | "adjustment";

const COPY: Record<MoneyKind, { title: string; submit: string; hint: string; done: string }> = {
  deposit: {
    title: "Үлдэгдэл цэнэглэх",
    submit: "Цэнэглэх",
    hint: "Оролцогчоос хүлээн авсан мөнгө.",
    done: "Цэнэглэгдлээ",
  },
  withdrawal: {
    title: "Мөнгө татсан",
    submit: "Бүртгэх",
    hint: "Оролцогчид шилжүүлсэн мөнгийг бүртгэнэ (шилжүүлгийг тусад нь хийнэ).",
    done: "Бүртгэгдлээ",
  },
  adjustment: {
    title: "Залруулга",
    submit: "Залруулах",
    hint: "Алдаатай бүртгэлийг засна. Хасах бол «-» тэмдэгтэй бичнэ.",
    done: "Залруулагдлаа",
  },
};

export function MoneyDialog({
  open,
  onOpenChange,
  participant,
  kind,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  participant: FbParticipant | null;
  kind: MoneyKind;
}) {
  const { run, busy } = useFbAction();
  const [amount, setAmount] = React.useState("");
  const [note, setNote] = React.useState("");
  const [error, setError] = React.useState<string>();
  const copy = COPY[kind];

  React.useEffect(() => {
    if (!open) return;
    setAmount(kind === "withdrawal" && participant ? String(participant.balance) : "");
    setNote("");
    setError(undefined);
  }, [open, kind, participant]);

  const parsed = parseMoney(amount);

  async function submit() {
    if (!participant) return;
    if (parsed == null || parsed === 0 || (kind !== "adjustment" && parsed < 0)) {
      return setError("Дүн оруулна уу.");
    }
    if (kind === "withdrawal" && parsed > participant.balance) {
      return setError(`Үлдэгдэл ${formatPrice(participant.balance)}.`);
    }
    if (kind === "adjustment" && !note.trim()) {
      return setError("Залруулгын шалтгаан бичнэ үү.");
    }
    const res = await run(
      { action: "money", participantId: participant.id, kind, amount: parsed, note },
      copy.done,
    );
    if (res.ok) onOpenChange(false);
    else setError(res.error);
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={busy ? () => {} : onOpenChange}
      title={copy.title}
      description={
        participant
          ? `${participant.name} · үлдэгдэл ${formatPrice(participant.balance)}`
          : undefined
      }
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field label="Дүн (₮)" hint={copy.hint}>
          <Input
            inputMode={kind === "adjustment" ? "text" : "numeric"}
            autoComplete="off"
            value={amount}
            onChange={(e) => {
              setAmount(e.target.value);
              setError(undefined);
            }}
            className="tabular-nums"
          />
        </Field>
        <Field label="Тэмдэглэл" hint={kind === "adjustment" ? "Заавал" : "Ж: Хаан банк, 12/27"}>
          <Input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <DialogActions
          busy={busy}
          error={error}
          submitLabel={copy.submit}
          onCancel={() => onOpenChange(false)}
        />
      </form>
    </ResponsiveDialog>
  );
}
