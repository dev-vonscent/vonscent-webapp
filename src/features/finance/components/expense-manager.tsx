"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Repeat, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { mutate, mutateJson } from "@/features/admin/lib/mutate";
import { formatPrice } from "@/lib/format";
import { toast } from "@/lib/toast";
import { financeExpenseSchema } from "@/lib/validators/finance";
import {
  EXPENSE_CATEGORIES,
  EXPENSE_CATEGORY_HINT,
  EXPENSE_CATEGORY_LABEL,
  monthLabel,
  shiftMonth,
  type ExpenseCategory,
  type MonthKey,
} from "@/features/finance/lib/report";
import type { ExpenseRow } from "@/features/finance/api";

/** Тухайн сард хамаарах зардал мөн эсэх. */
function coversMonth(e: ExpenseRow, month: MonthKey) {
  return e.monthFrom <= month && (e.monthTo === null || e.monthTo >= month);
}

/**
 * Гараар оруулах зардал (слайд 3, 4, 5) — сурталчилгаа, software, туслах
 * ажилтны цалин, бусад. Software шиг давтагдах зардлыг нэг удаа «сар бүр»
 * гэж оруулна.
 */
export function ExpenseManager({
  month,
  expenses,
  canEdit,
}: {
  month: MonthKey;
  expenses: ExpenseRow[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [confirm, confirmDialog] = useConfirm();
  const [editing, setEditing] = React.useState<ExpenseRow | "new" | null>(null);
  const rows = expenses.filter((e) => coversMonth(e, month));

  async function remove(e: ExpenseRow) {
    const yes = await confirm({
      title: "Энэ зардлыг устгах уу?",
      description: `«${e.label}» · ${formatPrice(e.amount)}${
        e.monthFrom !== e.monthTo
          ? " — бүх сараас хасагдана. Өнгөрсөн сарыг хэвээр үлдээх бол «Засах»-аас дуусах сар сонгоно уу"
          : ""
      }.`,
      confirmLabel: "Устгах",
      destructive: true,
    });
    if (!yes) return;
    const ok = await mutate(
      `/api/admin/finance/expenses/${e.id}`,
      { method: "DELETE" },
      "Устгаж чадсангүй",
    );
    if (!ok) return;
    toast.success("Устгагдлаа.");
    router.refresh();
  }

  return (
    <div className="space-y-3">
      {rows.length === 0 ? (
        <p className="text-muted-foreground text-sm">
          Энэ сард гараар оруулсан зардал алга.
        </p>
      ) : (
        <ul className="-mx-2">
          {rows.map((e) => (
            <li
              key={e.id}
              className="hover:bg-muted/50 flex items-center gap-3 rounded-lg p-2"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {e.label}
                  {e.monthTo === null && (
                    <Repeat
                      className="text-muted-foreground ml-1.5 inline size-3.5"
                      aria-label="Сар бүр"
                    />
                  )}
                </p>
                <p className="text-muted-foreground text-xs">
                  {EXPENSE_CATEGORY_LABEL[e.category]}
                  {e.monthTo === null
                    ? ` · ${monthLabel(e.monthFrom)}аас сар бүр`
                    : e.monthTo !== e.monthFrom
                      ? ` · ${monthLabel(e.monthFrom)} – ${monthLabel(e.monthTo)}`
                      : ""}
                  {e.note ? ` · ${e.note}` : ""}
                </p>
              </div>
              <span className="shrink-0 text-sm font-semibold tabular-nums">
                {formatPrice(e.amount)}
              </span>
              {canEdit && (
                <div className="flex shrink-0">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="size-9"
                    aria-label={`«${e.label}»-г засах`}
                    onClick={() => setEditing(e)}
                  >
                    <Pencil />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="hover:text-destructive size-9"
                    aria-label={`«${e.label}»-г устгах`}
                    onClick={() => void remove(e)}
                  >
                    <Trash2 />
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      {canEdit && (
        <Button variant="secondary" size="sm" onClick={() => setEditing("new")}>
          <Plus /> Зардал нэмэх
        </Button>
      )}

      <ResponsiveDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        title={editing === "new" ? "Зардал нэмэх" : "Зардал засах"}
        description="Software, домэйн шиг сар бүр ижил зардлыг «Сар бүр»-ээр нэг удаа оруулна."
      >
        {editing !== null && (
          <ExpenseForm
            key={editing === "new" ? "new" : editing.id}
            entry={editing === "new" ? undefined : editing}
            month={month}
            onDone={() => {
              setEditing(null);
              router.refresh();
            }}
          />
        )}
      </ResponsiveDialog>
      {confirmDialog}
    </div>
  );
}

/** Сонгох сарууд: одоогийнхоос 24 сарын өмнөөс 12 сарын дараа хүртэл. */
function monthOptions(around: MonthKey): MonthKey[] {
  return Array.from({ length: 37 }, (_, i) => shiftMonth(around, 12 - i));
}

const ONE_MONTH = "one";
const RECURRING = "recurring";
/** «Дуусах сар»-гүй (Radix Select хоосон утга авахгүй). */
const OPEN_END = "open";

function ExpenseForm({
  entry,
  month,
  onDone,
}: {
  entry?: ExpenseRow;
  month: MonthKey;
  onDone: () => void;
}) {
  const [category, setCategory] = React.useState<ExpenseCategory>(
    entry?.category ?? "ads",
  );
  const [label, setLabel] = React.useState(entry?.label ?? "");
  const [amount, setAmount] = React.useState(entry ? String(entry.amount) : "");
  const [monthFrom, setMonthFrom] = React.useState(entry?.monthFrom ?? month);
  const [repeat, setRepeat] = React.useState(
    entry && entry.monthTo !== entry.monthFrom ? RECURRING : ONE_MONTH,
  );
  // Давтагдах зардлын сүүлийн сар — дүн өөрчлөгдөхөд хуучныг дуусгаж,
  // шинийг нэмбэл өнгөрсөн сарууд хөдлөхгүй.
  const [monthTo, setMonthTo] = React.useState<string>(
    entry && entry.monthTo !== null && entry.monthTo !== entry.monthFrom
      ? entry.monthTo
      : OPEN_END,
  );
  const [note, setNote] = React.useState(entry?.note ?? "");
  const [error, setError] = React.useState<string>();
  const [busy, setBusy] = React.useState(false);
  // Засаж буй мөрийн сарууд цонхноос гадуур байж болно (2 жилийн өмнөх г.м.).
  const options = [
    ...new Set([
      ...monthOptions(month),
      ...(entry ? [entry.monthFrom, entry.monthTo ?? entry.monthFrom] : []),
    ]),
  ].sort((a, b) => b.localeCompare(a));

  async function save(event: React.FormEvent) {
    event.preventDefault();
    const parsed = financeExpenseSchema.safeParse({
      category,
      label,
      amount: Number(amount),
      monthFrom,
      monthTo:
        repeat === ONE_MONTH
          ? monthFrom
          : monthTo === OPEN_END
            ? null
            : monthTo,
      note,
    });
    if (!parsed.success || !amount) {
      setError(
        parsed.error?.issues.some((i) => i.path[0] === "monthTo")
          ? "Дуусах сар эхлэх сараас өмнө байна."
          : "Ангилал, нэр, дүн, сараа бөглөнө үү.",
      );
      return;
    }
    setError(undefined);
    setBusy(true);
    const ok = await mutateJson(
      entry
        ? `/api/admin/finance/expenses/${entry.id}`
        : "/api/admin/finance/expenses",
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
      <Field label="Ангилал" hint={EXPENSE_CATEGORY_HINT[category]}>
        <Select
          value={category}
          onValueChange={(v) => setCategory(v as ExpenseCategory)}
        >
          <SelectTrigger>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {EXPENSE_CATEGORIES.map((c) => (
              <SelectItem key={c} value={c}>
                {EXPENSE_CATEGORY_LABEL[c]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
      <Field label="Нэр">
        <Input
          value={label}
          maxLength={120}
          placeholder="Жишээ: Meta зар, Vercel, домэйн"
          onChange={(e) => setLabel(e.target.value)}
        />
      </Field>
      <Field label="Дүн (₮)">
        <Input
          inputMode="numeric"
          className="tabular-nums"
          value={amount}
          onChange={(e) => setAmount(e.target.value.replace(/\D/gu, ""))}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={repeat === RECURRING ? "Эхлэх сар" : "Сар"}>
          <Select value={monthFrom} onValueChange={setMonthFrom}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {options.map((m) => (
                <SelectItem key={m} value={m}>
                  {monthLabel(m)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Давтамж">
          <Select value={repeat} onValueChange={setRepeat}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ONE_MONTH}>Нэг удаа</SelectItem>
              <SelectItem value={RECURRING}>Сар бүр</SelectItem>
            </SelectContent>
          </Select>
        </Field>
      </div>
      {repeat === RECURRING && (
        <Field
          label="Дуусах сар"
          hint="Дүн өөрчлөгдвөл: хуучныг өмнөх сараар дуусгаад шинээр нэмнэ — өнгөрсөн сарууд хөдлөхгүй."
        >
          <Select value={monthTo} onValueChange={setMonthTo}>
            <SelectTrigger>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={OPEN_END}>Хугацаагүй</SelectItem>
              {options
                .filter((m) => m > monthFrom)
                .reverse()
                .map((m) => (
                  <SelectItem key={m} value={m}>
                    {monthLabel(m)}
                  </SelectItem>
                ))}
            </SelectContent>
          </Select>
        </Field>
      )}
      <Field label="Тэмдэглэл (заавал биш)">
        <Input
          value={note}
          maxLength={300}
          placeholder="Жишээ: $20 × 3,450₮"
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
      {error && (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      )}
      <div className="flex justify-end pt-1">
        <Button type="submit" disabled={busy}>
          {busy ? "Хадгалж байна…" : "Хадгалах"}
        </Button>
      </div>
    </form>
  );
}
