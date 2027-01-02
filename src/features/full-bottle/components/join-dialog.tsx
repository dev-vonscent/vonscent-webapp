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
import { offeringLabel } from "../lib/labels";
import { bpToPercent } from "../lib/money";
import type { FbOffering, FbParticipant } from "../types";
import { DialogActions } from "./dialog-actions";
import { useFbAction } from "./use-fb-action";
import { ProductThumb } from "./variant-picker";

/** Нээсэн газраасаа тогтсон бараа — дахин сонгуулахгүй. */
function OfferingLine({ offering: o }: { offering: FbOffering }) {
  return (
    <div className="bg-muted/40 flex items-center gap-3 rounded-lg p-3">
      <ProductThumb src={o.imageUrl} className="size-12" />
      <div className="min-w-0 flex-1">
        <p className="truncate font-medium">{offeringLabel(o)}</p>
        <p className="text-muted-foreground text-sm tabular-nums">
          {formatPrice(o.price)} · ашиг {bpToPercent(o.profitBp)}%
        </p>
      </div>
    </div>
  );
}

/**
 * Оролцогчийг бараанд оруулах — үлдэгдлээс «үнэ × ширхэг» хасагдаж,
 * дарааллын төгсгөлд нэмэгдэнэ. Бараанаас нээвэл бараа, оролцогчоос нээвэл
 * оролцогч тогтсон — зөвхөн нөгөөг нь сонгоно.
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
  const activeOfferings = offerings.filter((o) => o.isActive && o.price > 0);
  const fixedParticipant = participants.find(
    (p) => p.id === initialParticipantId,
  );
  const fixedOffering = offerings.find((o) => o.id === initialOfferingId);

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
    if (!participant) return setError("Оролцогчоо сонгоно уу.");
    if (!offering) return setError("Бараагаа сонгоно уу.");
    if (offering.price < 1)
      return setError("Сайтын бараанд үнэ тавиагүй байна.");
    if (!(n >= 1 && n <= 50)) return setError("Ширхэг 1–50.");
    if (short) return setError("Үлдэгдэл хүрэлцэхгүй — эхлээд цэнэглэнэ үү.");
    const res = await run(
      {
        action: "join",
        participantId: participant.id,
        offeringId: offering.id,
        qty: n,
      },
      "Дараалалд нэмэгдлээ",
    );
    if (res.ok) onOpenChange(false);
    else setError(res.error);
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={busy ? () => {} : onOpenChange}
      title={fixedOffering ? "Оролцогч оруулах" : "Бараанд оруулах"}
    >
      <form
        noValidate
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        {fixedOffering && <OfferingLine offering={fixedOffering} />}
        {fixedParticipant ? (
          <p className="bg-muted/40 rounded-lg px-3 py-2.5 text-sm">
            <span className="font-medium">{fixedParticipant.name}</span>
            <span className="text-muted-foreground tabular-nums">
              {" "}
              · үлдэгдэл {formatPrice(fixedParticipant.balance)}
            </span>
          </p>
        ) : (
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
        )}
        {!fixedOffering && (
          <Field label="Бараа">
            <Select value={offeringId} onValueChange={setOfferingId}>
              <SelectTrigger>
                <SelectValue placeholder="Сонгох" />
              </SelectTrigger>
              <SelectContent>
                {activeOfferings.map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {offeringLabel(o)} · {formatPrice(o.price)} ·{" "}
                    {bpToPercent(o.profitBp)}%
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
        )}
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
              <dd
                className={
                  short ? "text-destructive tabular-nums" : "tabular-nums"
                }
              >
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
