"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ClipboardCheck, Pencil, Search, ShoppingCart } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { DatePicker } from "@/features/admin/components/date-picker";
import { mutateJson } from "@/features/admin/lib/mutate";
import { formatNumber, formatPrice } from "@/lib/format";
import { matchesSearch } from "@/lib/search";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import type {
  MaterialRow,
  ProductCostRow,
  UnitCostRow,
} from "@/features/finance/api";

/** УБ-ын өнөөдөр (`YYYY-MM-DD`) — зөвхөн client дээр, үйлдлийн үед. */
function ubDay(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Ulaanbaatar",
  }).format(new Date());
}

/** Бутархай зөвшөөрөх тоон оролт (1ml-ийн өртөг г.м.). */
function decimal(v: string) {
  return v.replace(/[^\d.]/gu, "").replace(/(\..*)\./gu, "$1");
}

const PER_LABEL: Record<MaterialRow["per"], string> = {
  order: "Захиалга бүрт 1",
  item: "Үнэртэн бүрт 1",
  prize: "Гранд шагнал бүрт 1",
};

type MaterialAction = { kind: "edit" | "purchase" | "count"; row: MaterialRow };

/**
 * Материал (слайд 2, 21) — нэгжийн өртөг, үлдэгдэл, худалдан авалт,
 * тооллого. Захиалга төлөгдөхөд автоматаар хасагдана.
 */
export function MaterialsManager({
  rows,
  canEdit,
}: {
  rows: MaterialRow[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [action, setAction] = React.useState<MaterialAction | null>(null);
  const done = () => {
    setAction(null);
    router.refresh();
  };

  return (
    <>
      <div className="relative overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">Материалын нөөц ба өртөг</caption>
          <thead className="text-muted-foreground text-left text-xs">
            <tr>
              <th scope="col" className="pb-2 font-medium">
                Материал
              </th>
              <th scope="col" className="pb-2 text-right font-medium">
                Нэгж өртөг
              </th>
              <th scope="col" className="pb-2 text-right font-medium">
                Үлдэгдэл
              </th>
              {canEdit && (
                <th scope="col" className="sr-only">
                  Үйлдэл
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => {
              const low = m.onHand !== null && m.onHand <= m.lowThreshold;
              return (
                <tr
                  key={m.key}
                  className={cn(
                    "even:bg-muted/40",
                    !m.isActive && "opacity-60",
                  )}
                >
                  <th scope="row" className="py-2 pr-3 text-left font-normal">
                    <span className="font-medium">{m.name}</span>
                    <span className="text-muted-foreground block text-xs">
                      {PER_LABEL[m.per]}
                      {!m.isActive && " · идэвхгүй"}
                    </span>
                  </th>
                  <td className="py-2 pl-2 text-right whitespace-nowrap tabular-nums">
                    {formatPrice(m.unitCost)}
                  </td>
                  <td
                    className={cn(
                      "py-2 text-right tabular-nums",
                      low && "text-destructive font-medium",
                    )}
                  >
                    {m.onHand === null ? (
                      <span className="text-muted-foreground text-xs">
                        тоолоогүй
                      </span>
                    ) : (
                      formatNumber(m.onHand)
                    )}
                  </td>
                  {canEdit && (
                    <td className="py-1 pl-2 text-right whitespace-nowrap">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-9"
                        aria-label={`${m.name} — худалдан авалт`}
                        onClick={() => setAction({ kind: "purchase", row: m })}
                      >
                        <ShoppingCart />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-9"
                        aria-label={`${m.name} — тооллого`}
                        onClick={() => setAction({ kind: "count", row: m })}
                      >
                        <ClipboardCheck />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-9"
                        aria-label={`${m.name} — засах`}
                        onClick={() => setAction({ kind: "edit", row: m })}
                      >
                        <Pencil />
                      </Button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <ResponsiveDialog
        open={action !== null}
        onOpenChange={(open) => !open && setAction(null)}
        title={
          action
            ? `${action.row.name} — ${
                action.kind === "purchase"
                  ? "худалдан авалт"
                  : action.kind === "count"
                    ? "тооллого"
                    : "засах"
              }`
            : ""
        }
        description={
          action?.kind === "purchase"
            ? "Нөөц нэмэгдэж, нэгжийн өртөг дунджаар шинэчлэгдэнэ."
            : action?.kind === "count"
              ? "Бодит тоолсон тоог оруулна."
              : undefined
        }
      >
        {action?.kind === "purchase" && (
          <MaterialPurchaseForm row={action.row} onDone={done} />
        )}
        {action?.kind === "count" && (
          <MaterialCountForm row={action.row} onDone={done} />
        )}
        {action?.kind === "edit" && (
          <MaterialEditForm row={action.row} onDone={done} />
        )}
      </ResponsiveDialog>
    </>
  );
}

function FormError({ error }: { error?: string }) {
  return error ? (
    <p role="alert" className="text-destructive text-sm">
      {error}
    </p>
  ) : null;
}

function SubmitRow({ busy }: { busy: boolean }) {
  return (
    <div className="flex justify-end pt-1">
      <Button type="submit" disabled={busy}>
        {busy ? "Хадгалж байна…" : "Хадгалах"}
      </Button>
    </div>
  );
}

function MaterialPurchaseForm({
  row,
  onDone,
}: {
  row: MaterialRow;
  onDone: () => void;
}) {
  const today = ubDay();
  const [qty, setQty] = React.useState("");
  const [unitCost, setUnitCost] = React.useState(
    String(Math.round(row.unitCost)),
  );
  const [day, setDay] = React.useState(today);
  const [error, setError] = React.useState<string>();
  const [busy, setBusy] = React.useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!Number(qty) || unitCost === "") {
      setError("Тоо ширхэг, нэгжийн үнээ оруулна уу.");
      return;
    }
    setError(undefined);
    setBusy(true);
    const ok = await mutateJson(
      `/api/admin/finance/materials/${row.key}/purchase`,
      "POST",
      {
        qty: Number(qty),
        unitCost: Number(unitCost),
        purchasedOn: day,
        note: "",
      },
      "Хадгалж чадсангүй",
    );
    setBusy(false);
    if (!ok) return;
    toast.success("Худалдан авалт бүртгэгдлээ.");
    onDone();
  }

  return (
    <form className="space-y-4" onSubmit={(e) => void save(e)}>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Тоо ширхэг">
          <Input
            inputMode="numeric"
            className="tabular-nums"
            value={qty}
            onChange={(e) => setQty(e.target.value.replace(/\D/gu, ""))}
          />
        </Field>
        <Field label="Нэгжийн үнэ (₮)">
          <Input
            inputMode="numeric"
            className="tabular-nums"
            value={unitCost}
            onChange={(e) => setUnitCost(e.target.value.replace(/\D/gu, ""))}
          />
        </Field>
      </div>
      <Field label="Авсан огноо" hint="Зөвхөн энэ сарын огноо">
        <DatePicker
          value={day}
          onChange={setDay}
          clearable={false}
          min={`${today.slice(0, 7)}-01`}
          max={today}
        />
      </Field>
      {Number(qty) > 0 && unitCost !== "" && (
        <p className="text-muted-foreground text-sm">
          Нийт {formatPrice(Number(qty) * Number(unitCost))}
        </p>
      )}
      <FormError error={error} />
      <SubmitRow busy={busy} />
    </form>
  );
}

function MaterialCountForm({
  row,
  onDone,
}: {
  row: MaterialRow;
  onDone: () => void;
}) {
  const [count, setCount] = React.useState(
    row.onHand === null ? "" : String(row.onHand),
  );
  const [error, setError] = React.useState<string>();
  const [busy, setBusy] = React.useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (count === "") {
      setError("Тоолсон тоогоо оруулна уу.");
      return;
    }
    setError(undefined);
    setBusy(true);
    const ok = await mutateJson(
      `/api/admin/finance/materials/${row.key}/count`,
      "POST",
      { count: Number(count), note: "" },
      "Хадгалж чадсангүй",
    );
    setBusy(false);
    if (!ok) return;
    toast.success("Тооллого хадгалагдлаа.");
    onDone();
  }

  return (
    <form className="space-y-4" onSubmit={(e) => void save(e)}>
      <Field label="Тоолсон тоо">
        <Input
          inputMode="numeric"
          className="tabular-nums"
          value={count}
          onChange={(e) => setCount(e.target.value.replace(/\D/gu, ""))}
        />
      </Field>
      <FormError error={error} />
      <SubmitRow busy={busy} />
    </form>
  );
}

function MaterialEditForm({
  row,
  onDone,
}: {
  row: MaterialRow;
  onDone: () => void;
}) {
  const [name, setName] = React.useState(row.name);
  const [unitCost, setUnitCost] = React.useState(String(row.unitCost));
  const [low, setLow] = React.useState(String(row.lowThreshold));
  const [active, setActive] = React.useState(row.isActive);
  const [error, setError] = React.useState<string>();
  const [busy, setBusy] = React.useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim() || unitCost === "" || low === "") {
      setError("Бүх талбарыг бөглөнө үү.");
      return;
    }
    setError(undefined);
    setBusy(true);
    const ok = await mutateJson(
      `/api/admin/finance/materials/${row.key}`,
      "PATCH",
      {
        name: name.trim(),
        unitCost: Number(unitCost),
        lowThreshold: Number(low),
        isActive: active,
      },
      "Хадгалж чадсангүй",
    );
    setBusy(false);
    if (!ok) return;
    toast.success("Хадгалагдлаа.");
    onDone();
  }

  return (
    <form className="space-y-4" onSubmit={(e) => void save(e)}>
      <Field label="Нэр">
        <Input
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Нэгж өртөг (₮)" hint="Дараагийн захиалгаас">
          <Input
            inputMode="decimal"
            className="tabular-nums"
            value={unitCost}
            onChange={(e) => setUnitCost(decimal(e.target.value))}
          />
        </Field>
        <Field label="Сэрэмжлүүлэх доод тоо">
          <Input
            inputMode="numeric"
            className="tabular-nums"
            value={low}
            onChange={(e) => setLow(e.target.value.replace(/\D/gu, ""))}
          />
        </Field>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox
          checked={active}
          onCheckedChange={(v) => setActive(v === true)}
        />
        Идэвхтэй — захиалгын материалын зардалд орно
      </label>
      <FormError error={error} />
      <SubmitRow busy={busy} />
    </form>
  );
}

/**
 * Сав, нэмэлт барааны үндсэн нэгжийн өртөг. Худалдан авалт бүртгэгдсэн бол
 * түүний дундаж давуу; энэ нь бүртгэлгүй үеийн утга.
 */
export function UnitCostList({
  rows,
  canEdit,
}: {
  rows: UnitCostRow[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = React.useState<UnitCostRow | null>(null);
  const [value, setValue] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setBusy(true);
    const ok = await mutateJson(
      "/api/admin/finance/unit-cost",
      "PATCH",
      {
        target: editing.target,
        id: editing.id,
        unitCost: value === "" ? null : Number(value),
      },
      "Хадгалж чадсангүй",
    );
    setBusy(false);
    if (!ok) return;
    toast.success("Хадгалагдлаа.");
    setEditing(null);
    router.refresh();
  }

  if (rows.length === 0) {
    return (
      <p className="text-muted-foreground text-sm">Сав, нэмэлт бараа алга.</p>
    );
  }
  return (
    <>
      <ul className="divide-border divide-y text-sm">
        {rows.map((r) => (
          <li
            key={`${r.target}-${r.id}`}
            className="flex items-center gap-3 py-1.5"
          >
            <span className="min-w-0 flex-1 truncate">{r.label}</span>
            <span
              className={cn(
                "shrink-0 tabular-nums",
                r.unitCost === null && "text-muted-foreground text-xs",
              )}
            >
              {r.unitCost === null ? "оруулаагүй" : formatPrice(r.unitCost)}
            </span>
            {canEdit && (
              <Button
                variant="ghost"
                size="icon"
                className="size-9 shrink-0"
                aria-label={`${r.label} — өртөг засах`}
                onClick={() => {
                  setEditing(r);
                  setValue(r.unitCost === null ? "" : String(r.unitCost));
                }}
              >
                <Pencil />
              </Button>
            )}
          </li>
        ))}
      </ul>
      <ResponsiveDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        title={editing ? `${editing.label} — өртөг` : ""}
        description="Худалдан авалт бүртгэгдээгүй үед барааны зардалд энэ дүнгээр орно. Хоосон = 0."
      >
        <form className="space-y-4" onSubmit={(e) => void save(e)}>
          <Field label="Нэгжийн өртөг (₮)">
            <Input
              inputMode="decimal"
              className="tabular-nums"
              value={value}
              onChange={(e) => setValue(decimal(e.target.value))}
            />
          </Field>
          <SubmitRow busy={busy} />
        </form>
      </ResponsiveDialog>
    </>
  );
}

/**
 * Үнэртний 1ml-ийн өртөг ба тооллого (слайд 7, 24). Шинэ тайланг эхлүүлэхийн
 * өмнө бараа бүрийн тоолсон үлдэгдэл ба өртгийг оруулна.
 */
export function ProductCostTable({
  rows,
  canEdit,
}: {
  rows: ProductCostRow[];
  canEdit: boolean;
}) {
  const router = useRouter();
  const [query, setQuery] = React.useState("");
  const [editing, setEditing] = React.useState<ProductCostRow | null>(null);
  const shown = rows.filter((r) =>
    matchesSearch(`${r.brand} ${r.name}`, query),
  );
  const value = rows.reduce((s, r) => s + r.onHandMl * r.costMl, 0);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-xs">
          <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
          <Input
            className="pl-9"
            placeholder="Бараа хайх"
            aria-label="Бараа хайх"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <p className="text-muted-foreground text-sm">
          Нийт үлдэгдлийн өртөг{" "}
          <span className="text-foreground font-semibold tabular-nums">
            {formatPrice(value)}
          </span>
        </p>
      </div>
      <div className="relative overflow-x-auto">
        <table className="w-full text-sm">
          <caption className="sr-only">
            Үнэртний 1ml-ийн өртөг ба үлдэгдэл
          </caption>
          <thead className="text-muted-foreground text-left text-xs">
            <tr>
              <th scope="col" className="pb-2 font-medium">
                Бараа
              </th>
              <th scope="col" className="pb-2 text-right font-medium">
                Үлдэгдэл
              </th>
              <th scope="col" className="pb-2 text-right font-medium">
                1ml өртөг
              </th>
              {/* Утсан дээр нуух — нийт дүн нь хүснэгтийн дээр. */}
              <th
                scope="col"
                className="hidden pb-2 text-right font-medium sm:table-cell"
              >
                Өртөг
              </th>
              {canEdit && (
                <th scope="col" className="sr-only">
                  Үйлдэл
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {shown.map((r) => (
              <tr key={r.productId} className="even:bg-muted/40">
                <th scope="row" className="py-1.5 pr-3 text-left font-normal">
                  <span className="font-medium">{r.brand}</span> — {r.name}
                </th>
                <td className="py-1.5 pl-2 text-right whitespace-nowrap tabular-nums">
                  {r.onHandMl}ml
                </td>
                <td className="py-1.5 pl-2 text-right whitespace-nowrap tabular-nums">
                  {formatPrice(r.costMl)}
                  {r.fromBottle && (
                    <span className="text-muted-foreground block text-xs">
                      эх савнаас
                    </span>
                  )}
                </td>
                <td className="hidden py-1.5 text-right tabular-nums sm:table-cell">
                  {formatPrice(r.onHandMl * r.costMl)}
                </td>
                {canEdit && (
                  <td className="py-1 pl-2 text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-9"
                      aria-label={`${r.brand} ${r.name} — тооллого`}
                      onClick={() => setEditing(r)}
                    >
                      <ClipboardCheck />
                    </Button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ResponsiveDialog
        open={editing !== null}
        onOpenChange={(open) => !open && setEditing(null)}
        title={editing ? `${editing.brand} — ${editing.name}` : ""}
        description="Тоолсон үлдэгдэл ба 1ml-ийн өртөг. Нийт өртгөөр оруулбал 1ml-ийнх нь өөрөө бодогдоно."
      >
        {editing && (
          <ProductCostForm
            key={editing.productId}
            row={editing}
            onDone={() => {
              setEditing(null);
              router.refresh();
            }}
          />
        )}
      </ResponsiveDialog>
    </div>
  );
}

function ProductCostForm({
  row,
  onDone,
}: {
  row: ProductCostRow;
  onDone: () => void;
}) {
  const [onHand, setOnHand] = React.useState(String(row.onHandMl));
  const [costMl, setCostMl] = React.useState(
    String(Math.round(row.costMl * 100) / 100),
  );
  const [total, setTotal] = React.useState("");
  const [error, setError] = React.useState<string>();
  const [busy, setBusy] = React.useState(false);
  const ml = Number(onHand);

  function fromTotal(v: string) {
    setTotal(v);
    if (ml > 0 && v !== "")
      setCostMl(String(Math.round((Number(v) / ml) * 100) / 100));
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (onHand === "" || costMl === "") {
      setError("Үлдэгдэл ба өртгөө оруулна уу.");
      return;
    }
    if (ml < row.reservedMl) {
      setError(
        `Захиалгад ${row.reservedMl}ml түгжигдсэн — үүнээс бага байж болохгүй.`,
      );
      return;
    }
    setError(undefined);
    setBusy(true);
    const ok = await mutateJson(
      "/api/admin/finance/product-cost",
      "POST",
      {
        productId: row.productId,
        onHandMl: ml === row.onHandMl ? null : ml,
        costMl: Number(costMl),
      },
      "Хадгалж чадсангүй",
    );
    setBusy(false);
    if (!ok) return;
    toast.success("Тооллого хадгалагдлаа.");
    onDone();
  }

  return (
    <form className="space-y-4" onSubmit={(e) => void save(e)}>
      <Field
        label="Тоолсон үлдэгдэл (ml)"
        hint={
          row.reservedMl
            ? `${row.reservedMl}ml захиалгад түгжигдсэн`
            : undefined
        }
      >
        <Input
          inputMode="numeric"
          className="tabular-nums"
          value={onHand}
          onChange={(e) => setOnHand(e.target.value.replace(/\D/gu, ""))}
        />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="1ml-ийн өртөг (₮)">
          <Input
            inputMode="decimal"
            className="tabular-nums"
            value={costMl}
            onChange={(e) => {
              setCostMl(decimal(e.target.value));
              setTotal("");
            }}
          />
        </Field>
        <Field label="Эсвэл нийт өртөг (₮)">
          <Input
            inputMode="numeric"
            className="tabular-nums"
            value={total}
            placeholder={formatNumber(Math.round(ml * Number(costMl || 0)))}
            onChange={(e) => fromTotal(e.target.value.replace(/\D/gu, ""))}
          />
        </Field>
      </div>
      <FormError error={error} />
      <SubmitRow busy={busy} />
    </form>
  );
}
