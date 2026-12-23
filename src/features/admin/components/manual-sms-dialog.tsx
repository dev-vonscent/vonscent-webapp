"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, Pencil, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { DatePicker } from "@/features/admin/components/date-picker";
import { mutate, mutateJson } from "@/features/admin/lib/mutate";
import { formatDate, formatNumber } from "@/lib/format";
import { toast } from "@/lib/toast";
import { smsUsageManualSchema } from "@/lib/validators/sms-usage";
import type { ManualSmsEntry } from "@/features/admin/wesend-usage-lib";

/** WeSend-ийн нэг SMS хэсгийн үнэ — баярын ×2, урт текстэд админ засна. */
const CREDITS_PER_SMS = 80;

/** УБ-ын хуанлийн өдөр (`YYYY-MM-DD`). Зөвхөн client дээр, үйлдлийн үед. */
function ubDay(value: string | Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ulaanbaatar",
  }).format(new Date(value));
}

/** Диалог юу харуулах: түүх, эсвэл нэмэх/засах форм. */
export type ManualSmsView =
  | { view: "list" }
  | { view: "form"; entry?: ManualSmsEntry; fromList: boolean };

/**
 * WeSend-ийн самбараас (bulk) илгээсэн зардлыг нэмэх, засах, устгах нэг диалог
 * (туг `sms_usage`, 0217). Түүх → «засах» нь диалогийг солихгүй, агуулгыг нь
 * форм болгож «Буцах»-аар жагсаалт руу буцна.
 */
export function ManualSmsDialog({
  state,
  onStateChange,
  entries,
}: {
  state: ManualSmsView | null;
  onStateChange: (next: ManualSmsView | null) => void;
  entries: ManualSmsEntry[];
}) {
  const router = useRouter();
  const [confirm, confirmDialog] = useConfirm();
  const close = () => onStateChange(null);

  async function remove(entry: ManualSmsEntry) {
    const yes = await confirm({
      title: "Энэ мөрийг устгах уу?",
      description: `«${entry.note}» · ${formatNumber(entry.credits)}₮. Нийт зардлаас хасагдана.`,
      confirmLabel: "Устгах",
      destructive: true,
    });
    if (!yes) return;
    const ok = await mutate(
      `/api/admin/sms-usage/${entry.id}`,
      { method: "DELETE" },
      "Устгаж чадсангүй",
    );
    if (!ok) return;
    toast.success("Устгагдлаа.");
    router.refresh();
  }

  const form = state?.view === "form" ? state : null;

  return (
    <>
      <ResponsiveDialog
        open={state != null}
        onOpenChange={(open) => !open && close()}
        title={
          form
            ? form.entry
              ? "Зардал засах"
              : "Зардал нэмэх"
            : "Гараар нэмсэн зардал"
        }
        description={
          form
            ? "WeSend-ийн самбар → Мессежийн түүхээс илгээлтийн нийт кредитийг хуулна."
            : `Сүүлийн ${entries.length > 0 ? entries.length : 10} бүртгэл. Буруу оруулсныг засаж, устгаж болно.`
        }
      >
        {form ? (
          <ManualSmsForm
            key={form.entry?.id ?? "new"}
            entry={form.entry}
            onBack={
              form.fromList ? () => onStateChange({ view: "list" }) : undefined
            }
            onDone={() => {
              router.refresh();
              onStateChange(form.fromList ? { view: "list" } : null);
            }}
          />
        ) : (
          <ManualSmsList
            entries={entries}
            onAdd={() => onStateChange({ view: "form", fromList: true })}
            onEdit={(entry) =>
              onStateChange({ view: "form", entry, fromList: true })
            }
            onDelete={(entry) => void remove(entry)}
          />
        )}
      </ResponsiveDialog>
      {confirmDialog}
    </>
  );
}

function ManualSmsList({
  entries,
  onAdd,
  onEdit,
  onDelete,
}: {
  entries: ManualSmsEntry[];
  onAdd: () => void;
  onEdit: (entry: ManualSmsEntry) => void;
  onDelete: (entry: ManualSmsEntry) => void;
}) {
  if (entries.length === 0) {
    return (
      <div className="flex flex-col items-center gap-4 py-8 text-center">
        <p className="text-muted-foreground max-w-xs text-sm text-pretty">
          Гараар нэмсэн зардал алга. WeSend-ийн самбараас сурталчилгаа илгээсэн
          бол энд оруулж нийт зардалдаа нэмнэ.
        </p>
        <Button onClick={onAdd}>
          <Plus /> Зардал нэмэх
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <ul className="-mx-2">
        {entries.map((e) => (
          <li
            key={e.id}
            className="hover:bg-muted/50 flex items-center gap-3 rounded-lg px-2 py-2.5 transition-colors"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{e.note}</p>
              <p className="text-muted-foreground text-xs tabular-nums">
                {formatDate(e.created_at)} · {formatNumber(e.messages)} SMS
              </p>
            </div>
            <span className="shrink-0 text-sm font-semibold tabular-nums">
              {formatNumber(e.credits)}₮
            </span>
            <div className="flex shrink-0">
              <Button
                variant="ghost"
                size="icon"
                className="size-9"
                aria-label={`«${e.note}»-г засах`}
                onClick={() => onEdit(e)}
              >
                <Pencil />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="hover:text-destructive size-9"
                aria-label={`«${e.note}»-г устгах`}
                onClick={() => onDelete(e)}
              >
                <Trash2 />
              </Button>
            </div>
          </li>
        ))}
      </ul>
      <Button variant="secondary" className="w-full" onClick={onAdd}>
        <Plus /> Зардал нэмэх
      </Button>
    </div>
  );
}

function ManualSmsForm({
  entry,
  onBack,
  onDone,
}: {
  entry?: ManualSmsEntry;
  onBack?: () => void;
  onDone: () => void;
}) {
  const today = ubDay();
  const [sentOn, setSentOn] = React.useState(
    entry ? ubDay(entry.created_at) : today,
  );
  const [note, setNote] = React.useState(entry?.note ?? "");
  const [messages, setMessages] = React.useState(
    entry ? String(entry.messages) : "",
  );
  const [credits, setCredits] = React.useState(
    entry ? String(entry.credits) : "",
  );
  const [error, setError] = React.useState<string>();
  const [busy, setBusy] = React.useState(false);

  const count = Number(messages);
  const estimate = count > 0 ? count * CREDITS_PER_SMS : 0;

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const parsed = smsUsageManualSchema.safeParse({
      sentOn,
      note,
      messages: count,
      credits: Number(credits),
    });
    if (!parsed.success) {
      setError("Огноо, тайлбар, SMS-ийн тоо, кредитээ бүгдийг нь бөглөнө үү.");
      return;
    }
    setError(undefined);
    setBusy(true);
    const ok = await mutateJson(
      entry ? `/api/admin/sms-usage/${entry.id}` : "/api/admin/sms-usage",
      entry ? "PATCH" : "POST",
      parsed.data,
      entry ? "Засаж чадсангүй" : "Зардал нэмж чадсангүй",
    );
    setBusy(false);
    if (!ok) return;
    toast.success(entry ? "Засагдлаа." : "Зардал нэмэгдлээ.");
    onDone();
  }

  return (
    <form className="space-y-4" onSubmit={(e) => void save(e)}>
      <Field label="Илгээсэн огноо">
        <DatePicker
          value={sentOn}
          onChange={setSentOn}
          clearable={false}
          max={today}
        />
      </Field>
      <Field label="Тайлбар">
        <Input
          value={note}
          maxLength={120}
          placeholder="Жишээ: Шинэ жилийн хямдрал"
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="SMS-ийн тоо">
          <Input
            inputMode="numeric"
            className="tabular-nums"
            value={messages}
            onChange={(e) => setMessages(e.target.value.replace(/\D/gu, ""))}
          />
        </Field>
        <Field label="Нийт кредит (₮)">
          <Input
            inputMode="numeric"
            className="tabular-nums"
            value={credits}
            onChange={(e) => setCredits(e.target.value.replace(/\D/gu, ""))}
          />
        </Field>
      </div>
      {estimate > 0 && String(estimate) !== credits && (
        <button
          type="button"
          className="text-muted-foreground hover:text-foreground -mt-1 text-xs underline-offset-4 hover:underline"
          onClick={() => setCredits(String(estimate))}
        >
          {formatNumber(count)} × {CREDITS_PER_SMS} = {formatNumber(estimate)}₮
          гэж бөглөх
        </button>
      )}
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
      <div className="flex items-center gap-2 pt-1">
        {onBack && (
          <Button type="button" variant="ghost" onClick={onBack}>
            <ArrowLeft /> Буцах
          </Button>
        )}
        <Button type="submit" className="ml-auto" disabled={busy}>
          {busy ? "Хадгалж байна…" : "Хадгалах"}
        </Button>
      </div>
    </form>
  );
}
