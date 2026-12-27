"use client";

import * as React from "react";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatPrice } from "@/lib/format";
import { bpToPercent } from "../lib/money";
import type { FbOffering, FbParticipant } from "../types";
import { DialogActions } from "./dialog-actions";
import { useFbAction } from "./use-fb-action";

/**
 * Оролцогчийг бараанд оруулах — үлдэгдлээс «үнэ × ширхэг» хасагдаж,
 * дарааллын төгсгөлд нэмэгдэнэ. Бараа эсвэл оролцогчийн аль нэгээс нь
 * нээгдэх тул нөгөөг нь энд сонгоно.
 */
export function JoinDialog({
  open,
  onOpenChange,
  participants,
  offerings,
  initialParticipantId,
  initialOfferingId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  participants: FbParticipant[];
  offerings: FbOffering[];
  initialParticipantId?: string;
  initialOfferingId?: string;
}) {
  const { run, busy } = useFbAction();
  const [participantId, setParticipantId] = React.useState("");
  const [offeringId, setOfferingId] = React.useState("");
  const [qty, setQty] = React.useState("1");
  const [error, setError] = React.useState<string>();

  const activeParticipants = participants.filter((p) => p.isActive);
  const activeOfferings = offerings.filter((o) => o.isActive);

  React.useEffect(() => {
    if (!open) return;
    setParticipantId(initialParticipantId ?? "");
    setOfferingId(initialOfferingId ?? "");
    setQty("1");
    setError(undefined);
  }, [open, initialParticipantId, initialOfferingId]);

  const participant = participants.find((p) => p.id === participantId);
  const offering = offerings.find((o) => o.id === offeringId);
  const n = /^\d+$/u.test(qty.trim()) ? Number(qty) : NaN;
  const total = offering && n > 0 ? offering.price * n : null;
  const short = participant && total != null && total > participant.balance;

  async function submit() {
    if (!participant || !offering) return setError("Оролцогч, бараагаа сонгоно уу.");
    if (!(n >= 1 && n <= 50)) return setError("Ширхэг 1–50.");
    if (short) return setError("Үлдэгдэл хүрэлцэхгүй — эхлээд цэнэглэнэ үү.");
    const res = await run(
      { action: "join", participantId: participant.id, offeringId: offering.id, qty: n },
      "Дараалалд нэмэгдлээ",
    );
    if (res.ok) onOpenChange(false);
    else setError(res.error);
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={busy ? () => {} : onOpenChange}
      title="Бараанд оруулах"
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field label="Оролцогч">
          <Select value={participantId} onValueChange={setParticipantId}>
            <SelectTrigger>
              <SelectValue placeholder="Сонгох" />
            </SelectTrigger>
            <SelectContent>
              {activeParticipants.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.name} · {formatPrice(p.balance)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Бараа">
          <Select value={offeringId} onValueChange={setOfferingId}>
            <SelectTrigger>
              <SelectValue placeholder="Сонгох" />
            </SelectTrigger>
            <SelectContent>
              {activeOfferings.map((o) => (
                <SelectItem key={o.id} value={o.id}>
                  {o.name} {o.sizeMl}ml · {formatPrice(o.price)} · {bpToPercent(o.profitBp)}%
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Ширхэг">
          <Input
            inputMode="numeric"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            className="tabular-nums"
          />
        </Field>
        {total != null && participant && (
          <dl className="bg-muted/40 grid grid-cols-2 gap-2 rounded-md px-3 py-2 text-sm">
            <div>
              <dt className="text-muted-foreground text-xs">Хасагдах</dt>
              <dd className="font-medium tabular-nums">{formatPrice(total)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs">Үлдэх</dt>
              <dd className={short ? "text-destructive tabular-nums" : "tabular-nums"}>
                {formatPrice(participant.balance - total)}
              </dd>
            </div>
          </dl>
        )}
        <DialogActions
          busy={busy}
          error={error}
          submitLabel="Оруулах"
          onCancel={() => onOpenChange(false)}
        />
      </form>
    </ResponsiveDialog>
  );
}
