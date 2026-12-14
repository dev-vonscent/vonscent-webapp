"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, ChevronRight, History, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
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
import { LoadingButton } from "@/components/shared/loading-button";
import { DatePicker } from "@/features/admin/components/date-picker";
import { adminFetch, mutateJson } from "@/features/admin/lib/mutate";
import {
  PACKAGING_MATERIAL_KINDS,
  PACKAGING_MATERIAL_KIND_LABEL,
  type PackagingMaterialKind,
} from "@/lib/constants";
import { formatDateTime, formatPrice } from "@/lib/format";
import { ubToday } from "@/lib/time";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { purchaseDateBounds, purchaseDateError } from "@/lib/validators/extras";
import { packagingMaterialStatus, type PackagingMaterial } from "../../types";

const KIND_HINT: Record<PackagingMaterialKind, string> = {
  box: "Үндсэн хайрцаг — боолтын сонголт бүрийн суурь (босоо цаасан, хатуу дөрвөлжин г.м.).",
  wrap: "Хайрцгийг чимэх нэмэлт материал (тууз, карт, цаас г.м.).",
  seasonal:
    "Баярын үеийн гадуур боолт (Christmas уут, Валентины цаас г.м.). Баяр дуусахад идэвхгүй болгоно.",
};

const MOVE_LABEL: Record<string, string> = {
  purchase: "Худалдан авсан",
  add: "Нэмсэн",
  remove: "Хассан",
  reserve: "Захиалгад орсон",
  release: "Суллагдсан",
  commit: "Хүргэгдсэн",
  restock: "Нөөцөд буцсан",
};

const TONE: Record<ReturnType<typeof packagingMaterialStatus>["tone"], string> =
  {
    ok: "text-foreground",
    low: "text-gold-strong",
    out: "text-destructive",
    muted: "text-muted-foreground",
  };

const digits = (v: string) => Number(v.replace(/[\s,]/g, ""));
const isCount = (v: string, min = 0) => {
  const n = digits(v);
  return v.trim() !== "" && Number.isInteger(n) && n >= min;
};

/**
 * Боолтын материалын нөөц (0225, туг `packaging_options`): төрөл бүр тусдаа
 * хэсэг. Мөрийг дарахад нөөц нэмэх/хасах, тохиргоо, хөдөлгөөний түүх.
 * Checkout-ийн боолтын сонголт эдгээрээс бүрдэнэ (бараа биш).
 */
export function PackagingMaterialManager({
  materials,
}: {
  materials: PackagingMaterial[];
}) {
  const [openId, setOpenId] = React.useState<string | null>(null);
  const [creating, setCreating] = React.useState<PackagingMaterialKind | null>(
    null,
  );
  const open = materials.find((m) => m.id === openId);

  return (
    <div className="space-y-6">
      {PACKAGING_MATERIAL_KINDS.map((kind) => {
        const rows = materials.filter((m) => m.kind === kind);
        return (
          <section key={kind} className="space-y-2">
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <h2 className="font-medium">
                  {PACKAGING_MATERIAL_KIND_LABEL[kind]}
                </h2>
                <p className="text-muted-foreground text-xs">
                  {KIND_HINT[kind]}
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="shrink-0"
                onClick={() => setCreating(kind)}
              >
                <Plus className="size-4" aria-hidden />
                Нэмэх
              </Button>
            </div>
            <Card>
              <CardContent className="p-0">
                {rows.length === 0 ? (
                  <p className="text-muted-foreground px-4 py-3 text-sm">
                    Материал алга.
                  </p>
                ) : (
                  <ul className="divide-border divide-y">
                    <li
                      aria-hidden
                      className="text-muted-foreground hidden grid-cols-[1fr_7rem_7rem_7rem] gap-3 px-4 py-2 text-xs md:grid"
                    >
                      <span>Нэр</span>
                      <span className="text-right">Боломжтой</span>
                      <span className="text-right">Нэгж өртөг</span>
                      <span className="text-right">Санал зарах үнэ</span>
                    </li>
                    {rows.map((m) => (
                      <li key={m.id}>
                        <MaterialRow m={m} onOpen={() => setOpenId(m.id)} />
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </section>
        );
      })}

      {open && <MaterialDialog m={open} onClose={() => setOpenId(null)} />}
      {creating && (
        <CreateDialog kind={creating} onClose={() => setCreating(null)} />
      )}
    </div>
  );
}

function MaterialRow({
  m,
  onOpen,
}: {
  m: PackagingMaterial;
  onOpen: () => void;
}) {
  const s = packagingMaterialStatus(m);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="hover:bg-accent grid min-h-11 w-full grid-cols-[1fr_auto] items-center gap-x-3 gap-y-0.5 px-4 py-2 text-left text-sm transition-colors md:grid-cols-[1fr_7rem_7rem_7rem]"
    >
      <span className="min-w-0 font-medium">
        <span className="block truncate">{m.name}</span>
        {m.reserved > 0 && (
          <span className="text-muted-foreground block text-xs font-normal">
            Нийт {m.onHand} · захиалгад {m.reserved}
          </span>
        )}
      </span>
      <span className={cn("text-right font-medium tabular-nums", TONE[s.tone])}>
        {s.text}
      </span>
      <span className="text-muted-foreground text-xs tabular-nums md:text-right md:text-sm">
        <span className="md:hidden">Өртөг </span>
        {formatPrice(m.unitCost)}
      </span>
      <span className="text-muted-foreground text-right text-xs tabular-nums md:text-sm">
        <span className="md:hidden">Үнэ </span>
        {formatPrice(m.price)}
      </span>
    </button>
  );
}

function KindSelect({
  value,
  onChange,
  id,
}: {
  value: PackagingMaterialKind;
  onChange: (v: PackagingMaterialKind) => void;
  id?: string;
}) {
  return (
    <Select
      value={value}
      onValueChange={(v) => onChange(v as PackagingMaterialKind)}
    >
      <SelectTrigger id={id} className="h-11">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {PACKAGING_MATERIAL_KINDS.map((k) => (
          <SelectItem key={k} value={k}>
            {PACKAGING_MATERIAL_KIND_LABEL[k]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

function MoneyInput({
  value,
  onChange,
}: {
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <Input
      inputMode="numeric"
      autoComplete="off"
      value={value}
      className="tabular-nums"
      onChange={(e) => onChange(e.target.value)}
    />
  );
}

function CreateDialog({
  kind: initialKind,
  onClose,
}: {
  kind: PackagingMaterialKind;
  onClose: () => void;
}) {
  const router = useRouter();
  const [name, setName] = React.useState("");
  const [kind, setKind] = React.useState(initialKind);
  const [unitCost, setUnitCost] = React.useState("");
  const [price, setPrice] = React.useState("0");
  const [qty, setQty] = React.useState("0");
  const [low, setLow] = React.useState("5");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);

  async function submit() {
    const found: Record<string, string> = {};
    if (!name.trim()) found.name = "Нэр оруулна уу";
    if (!isCount(unitCost)) found.unitCost = "Нэгж өртөг оруулна уу (₮)";
    if (!isCount(price)) found.price = "Үнэ оруулна уу (үнэгүй бол 0)";
    if (!isCount(qty)) found.qty = "Тоо оруулна уу (0 байж болно)";
    if (!isCount(low)) found.low = "Тоо оруулна уу";
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    const res = await adminFetch("/api/admin/packaging/materials", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: name.trim(),
        kind,
        unitCost: digits(unitCost),
        price: digits(price),
        initialQty: digits(qty),
        lowThreshold: digits(low),
      }),
    });
    setBusy(false);
    if (!res.ok) {
      setErrors({ form: res.error });
      return;
    }
    toast.success("Материал нэмэгдлээ");
    router.refresh();
    onClose();
  }

  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && !busy && onClose()}
      title="Материал нэмэх"
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="space-y-3"
      >
        <Field
          label="Нэр"
          hint="Ж: Хатуу дөрвөлжин хайрцаг"
          error={errors.name}
        >
          <Input
            value={name}
            maxLength={60}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field label="Төрөл">
          <KindSelect value={kind} onChange={setKind} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Нэгж өртөг (₮)" error={errors.unitCost}>
            <MoneyInput value={unitCost} onChange={setUnitCost} />
          </Field>
          <Field
            label="Санал болгох зарах үнэ (₮)"
            hint="Боолтын үнийг автоматаар бөглөхөд л хэрэглэгдэнэ"
            error={errors.price}
          >
            <MoneyInput value={price} onChange={setPrice} />
          </Field>
          <Field
            label="Эхний нөөц"
            hint="Өртөгтэй худалдан авалт болж бичигдэнэ"
            error={errors.qty}
          >
            <MoneyInput value={qty} onChange={setQty} />
          </Field>
          <Field label="Цөөхөн гэж анхааруулах" error={errors.low}>
            <MoneyInput value={low} onChange={setLow} />
          </Field>
        </div>
        {errors.form && (
          <p role="alert" className="text-destructive text-sm">
            {errors.form}
          </p>
        )}
        <LoadingButton type="submit" loading={busy} className="w-full">
          Хадгалах
        </LoadingButton>
      </form>
    </ResponsiveDialog>
  );
}

interface Move {
  id: number;
  kind: string;
  deltaOnHand: number;
  deltaReserved: number;
  note: string;
  at: string;
  orderNo: string | null;
  cost: number | null;
}

type StockMode = "add" | "remove";

function MaterialDialog({
  m,
  onClose,
}: {
  m: PackagingMaterial;
  onClose: () => void;
}) {
  const router = useRouter();
  const [view, setView] = React.useState<"main" | "history" | "back">("main");
  const [moves, setMoves] = React.useState<Move[] | null>(null);
  const viewRef = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const scroller = viewRef.current?.parentElement;
    if (scroller) scroller.scrollTop = 0;
  }, [view]);

  React.useEffect(() => {
    let cancelled = false;
    adminFetch<{ items: Move[] }>(
      `/api/admin/packaging/materials/${m.id}/movements`,
    ).then((r) => {
      if (!cancelled) setMoves(r.ok ? r.data.items : []);
    });
    return () => {
      cancelled = true;
    };
  }, [m.id, m.updatedAt]);

  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={m.name}
      footer={
        <Button
          type="button"
          variant="secondary"
          className="w-full"
          onClick={onClose}
        >
          Хаах
        </Button>
      }
    >
      {view === "history" ? (
        <MoveHistory
          ref={viewRef}
          moves={moves}
          onBack={() => setView("back")}
        />
      ) : (
        <div
          ref={viewRef}
          className={cn(
            "space-y-5",
            view === "back" &&
              "animate-in fade-in-0 slide-in-from-left-8 duration-200",
          )}
        >
          <dl className="bg-muted/40 grid grid-cols-3 gap-2 rounded-md px-3 py-2 text-sm">
            <div>
              <dt className="text-muted-foreground text-xs">Нийт</dt>
              <dd className="tabular-nums">{m.onHand}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs">Захиалгад орсон</dt>
              <dd className="tabular-nums">{m.reserved}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground text-xs">Боломжтой</dt>
              <dd className="font-medium tabular-nums">{m.available}</dd>
            </div>
          </dl>

          <StockForm m={m} onSaved={() => router.refresh()} />

          <SettingsForm m={m} onSaved={() => router.refresh()} />

          <button
            type="button"
            onClick={() => setView("history")}
            className="bg-secondary hover:bg-accent flex min-h-11 w-full items-center gap-2 rounded-lg px-3 text-sm font-medium transition-colors"
          >
            <History className="text-muted-foreground size-4" aria-hidden />
            <span className="flex-1 text-left">Хөдөлгөөний түүх</span>
            <ChevronRight
              className="text-muted-foreground size-4"
              aria-hidden
            />
          </button>
        </div>
      )}
    </ResponsiveDialog>
  );
}

/**
 * Нөөц нэмэх (нэгж өртөгтэй бол худалдан авалт — дундаж өртөг шинэчлэгдэнэ)
 * эсвэл хасах (гэмтсэн, алга болсон — шалтгаан заавал).
 */
function StockForm({
  m,
  onSaved,
}: {
  m: PackagingMaterial;
  onSaved: () => void;
}) {
  const [mode, setMode] = React.useState<StockMode>("add");
  const [qty, setQty] = React.useState("");
  const [unitCost, setUnitCost] = React.useState("");
  const [day, setDay] = React.useState(() => ubToday());
  const [note, setNote] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);

  const q = digits(qty);
  const qtyOk = isCount(qty, 1);
  const hasCost = unitCost.trim() !== "";

  async function submit() {
    const found: Record<string, string> = {};
    if (!qtyOk) found.qty = "Ширхэг оруулна уу";
    if (mode === "add") {
      if (hasCost && !isCount(unitCost))
        found.unitCost = "Бүхэл тоо оруулна уу";
      const dateErr = hasCost
        ? day
          ? purchaseDateError(day)
          : "Авсан өдрөө сонгоно уу"
        : null;
      if (dateErr) found.day = dateErr;
    } else {
      if (!note.trim()) found.note = "Хассан шалтгаанаа бичнэ үү";
      else if (qtyOk && q > m.available)
        found.qty = `Боломжтой ${m.available} ширхэгээс их хасах боломжгүй`;
    }
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    const body =
      mode === "add"
        ? {
            mode,
            qty: q,
            unitCost: hasCost ? digits(unitCost) : null,
            purchasedOn: hasCost ? day : null,
            note: note.trim(),
          }
        : { mode, qty: q, note: note.trim() };
    const res = await adminFetch(
      `/api/admin/packaging/materials/${m.id}/stock`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
    );
    setBusy(false);
    if (!res.ok) {
      setErrors({ form: res.error });
      return;
    }
    setQty("");
    setUnitCost("");
    setNote("");
    setErrors({});
    toast.success(
      mode === "add" ? `${q} ширхэг нэмэгдлээ` : `${q} ширхэг хасагдлаа`,
    );
    onSaved();
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="space-y-3"
    >
      <div className="bg-secondary grid grid-cols-2 gap-1 rounded-lg p-1">
        {(["add", "remove"] as const).map((k) => (
          <button
            key={k}
            type="button"
            aria-pressed={mode === k}
            onClick={() => {
              setMode(k);
              setErrors({});
            }}
            className={cn(
              "min-h-11 rounded-md text-sm font-medium transition-colors",
              mode === k
                ? "bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {k === "add" ? "Нөөц нэмэх" : "Нөөц хасах"}
          </button>
        ))}
      </div>
      <div className={mode === "add" ? "grid grid-cols-2 gap-3" : "grid gap-3"}>
        <Field
          label={mode === "add" ? "Нэмэх ширхэг" : "Хасах ширхэг"}
          error={errors.qty}
        >
          <MoneyInput value={qty} onChange={setQty} />
        </Field>
        {mode === "add" && (
          <Field
            label="Нэгж авсан үнэ (₮)"
            hint="Хоосон = өртөггүй нэмэлт"
            error={errors.unitCost}
          >
            <MoneyInput value={unitCost} onChange={setUnitCost} />
          </Field>
        )}
      </div>
      {mode === "add" && hasCost && (
        <Field
          label="Авсан өдөр"
          hint="Өмнөх сарын тайлан хаагдсан тул сонгох боломжгүй."
          error={errors.day}
        >
          <DatePicker
            value={day}
            onChange={setDay}
            clearable={false}
            {...purchaseDateBounds()}
          />
        </Field>
      )}
      <Field
        label={mode === "add" ? "Тэмдэглэл" : "Шалтгаан"}
        hint={
          mode === "add"
            ? "Ж: Нийлүүлэгч, ачаа"
            : "Ж: Гэмтсэн, тооллогоор дутсан"
        }
        error={errors.note}
      >
        <Input
          value={note}
          maxLength={200}
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
      {mode === "add" && qtyOk && hasCost && isCount(unitCost) && (
        <p className="text-muted-foreground text-xs">
          Нийт авсан үнэ {formatPrice(q * digits(unitCost))} · нэгж өртөг
          дунджаар шинэчлэгдэнэ.
        </p>
      )}
      {errors.form && (
        <p role="alert" className="text-destructive text-sm">
          {errors.form}
        </p>
      )}
      <LoadingButton type="submit" loading={busy} className="w-full">
        {mode === "add" ? "Нөөц нэмэх" : "Нөөц хасах"}
      </LoadingButton>
    </form>
  );
}

function SettingsForm({
  m,
  onSaved,
}: {
  m: PackagingMaterial;
  onSaved: () => void;
}) {
  const [name, setName] = React.useState(m.name);
  const [kind, setKind] = React.useState(m.kind);
  const [unitCost, setUnitCost] = React.useState(
    String(Math.round(m.unitCost)),
  );
  const [price, setPrice] = React.useState(String(m.price));
  const [low, setLow] = React.useState(String(m.lowThreshold));
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);

  async function save(body: Record<string, unknown>, done: string) {
    setBusy(true);
    const ok = await mutateJson(
      `/api/admin/packaging/materials/${m.id}`,
      "PATCH",
      body,
      "Хадгалж чадсангүй",
    );
    setBusy(false);
    if (ok) {
      toast.success(done);
      onSaved();
    }
  }

  function submit() {
    const found: Record<string, string> = {};
    if (!name.trim()) found.name = "Нэр оруулна уу";
    if (!isCount(unitCost)) found.unitCost = "Бүхэл тоо оруулна уу";
    if (!isCount(price)) found.price = "Бүхэл тоо оруулна уу";
    if (!isCount(low)) found.low = "Бүхэл тоо оруулна уу";
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    const body: Record<string, unknown> = {};
    if (name.trim() !== m.name) body.name = name.trim();
    if (kind !== m.kind) body.kind = kind;
    // Дундаж бутархай байж болно — бүхэлчилсэн утгаа өөрчлөөгүй бол бүү илгээ.
    if (digits(unitCost) !== Math.round(m.unitCost))
      body.unitCost = digits(unitCost);
    if (digits(price) !== m.price) body.price = digits(price);
    if (digits(low) !== m.lowThreshold) body.lowThreshold = digits(low);
    if (Object.keys(body).length === 0) return;
    void save(body, "Хадгалагдлаа");
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="border-border space-y-3 border-t pt-4"
    >
      <h3 className="text-sm font-medium">Тохиргоо</h3>
      <Field label="Нэр" error={errors.name}>
        <Input
          value={name}
          maxLength={60}
          onChange={(e) => setName(e.target.value)}
        />
      </Field>
      <Field label="Төрөл">
        <KindSelect value={kind} onChange={setKind} />
      </Field>
      <div className="grid grid-cols-3 gap-3">
        <Field
          label="Нэгж өртөг"
          hint="Худалдан авалтаар дундажлагдана"
          error={errors.unitCost}
        >
          <MoneyInput value={unitCost} onChange={setUnitCost} />
        </Field>
        <Field label="Санал зарах үнэ" error={errors.price}>
          <MoneyInput value={price} onChange={setPrice} />
        </Field>
        <Field label="Анхааруулах" error={errors.low}>
          <MoneyInput value={low} onChange={setLow} />
        </Field>
      </div>
      <div className="flex items-center justify-between gap-3">
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <Checkbox
            checked={m.isActive}
            disabled={busy}
            onCheckedChange={(c) =>
              void save(
                { isActive: c === true },
                c === true ? "Идэвхтэй боллоо" : "Идэвхгүй боллоо",
              )
            }
          />
          Идэвхтэй
        </label>
        <LoadingButton type="submit" loading={busy} variant="secondary">
          Хадгалах
        </LoadingButton>
      </div>
      {!m.isActive && (
        <p className="text-muted-foreground -mt-2 text-xs">
          Идэвхгүй материалтай боолтын сонголт checkout-д харагдахгүй.
        </p>
      )}
    </form>
  );
}

function MoveHistory({
  ref,
  moves,
  onBack,
}: {
  ref: React.Ref<HTMLDivElement>;
  moves: Move[] | null;
  onBack: () => void;
}) {
  return (
    <div
      ref={ref}
      className="animate-in fade-in-0 slide-in-from-right-8 space-y-3 duration-200"
    >
      <button
        type="button"
        onClick={onBack}
        className="text-muted-foreground hover:text-foreground -ml-1 flex min-h-11 items-center gap-1 text-sm font-medium transition-colors"
      >
        <ChevronLeft className="size-4" aria-hidden />
        Буцах
      </button>
      <h3 className="text-sm font-medium">Сүүлийн 20 хөдөлгөөн</h3>
      {moves == null ? (
        <p className="text-muted-foreground text-xs">Уншиж байна…</p>
      ) : moves.length === 0 ? (
        <p className="text-muted-foreground text-xs">Хөдөлгөөн алга.</p>
      ) : (
        <ul className="divide-border divide-y text-xs">
          {moves.map((mv) => (
            <li key={mv.id} className="flex items-start gap-3 py-2">
              <span className="min-w-0 flex-1">
                <span className="block">
                  {MOVE_LABEL[mv.kind] ?? mv.kind}
                  {mv.orderNo && ` · ${mv.orderNo}`}
                  {mv.note && !mv.orderNo && ` · ${mv.note}`}
                </span>
                <span className="text-muted-foreground block tabular-nums">
                  {formatDateTime(mv.at)}
                </span>
              </span>
              <span className="shrink-0 text-right tabular-nums">
                {mv.deltaOnHand !== 0 &&
                  `${mv.deltaOnHand > 0 ? "+" : ""}${mv.deltaOnHand}`}
                {mv.deltaOnHand === 0 &&
                  mv.deltaReserved !== 0 &&
                  `${mv.deltaReserved > 0 ? "+" : ""}${mv.deltaReserved} түгжээ`}
                {mv.cost != null && (
                  <span className="text-muted-foreground block">
                    {formatPrice(mv.cost)}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
