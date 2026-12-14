"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ChevronLeft,
  ChevronRight,
  History,
  Plus,
  Settings2,
} from "lucide-react";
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
import { SegmentedTabs } from "@/components/shared/segmented-tabs";
import { DatePicker } from "@/features/admin/components/date-picker";
import { adminFetch, mutateJson } from "@/features/admin/lib/mutate";
import {
  PACKAGING_MATERIAL_KINDS,
  PACKAGING_MATERIAL_KIND_LABEL,
  type PackagingMaterialKind,
} from "@/lib/constants";
import { formatDateTime, formatPrice } from "@/lib/format";
import { TipLabel } from "@/features/admin/components/tip-label";
import { ubToday } from "@/lib/time";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { purchaseDateBounds, purchaseDateError } from "@/lib/validators/extras";
import { packagingMaterialStatus, type PackagingMaterial } from "../../types";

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
                      className="text-muted-foreground hidden grid-cols-[1fr_7rem_7rem] gap-3 px-4 py-2 text-xs md:grid"
                    >
                      <span>Нэр</span>
                      <span className="text-right">Боломжтой</span>
                      <span className="text-right">Нэгж өртөг</span>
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
      className="hover:bg-accent grid min-h-11 w-full grid-cols-[1fr_auto] items-center gap-x-3 gap-y-0.5 px-4 py-2 text-left text-sm transition-colors md:grid-cols-[1fr_7rem_7rem]"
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
      <span className="text-muted-foreground col-span-2 text-xs tabular-nums md:col-span-1 md:text-right md:text-sm">
        <span className="md:hidden">Нэгж өртөг </span>
        {formatPrice(m.unitCost)}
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

/** Тоон нүд — баруун талд нэгж (₮ / ш) харуулна. */
function MoneyInput({
  value,
  onChange,
  unit,
  placeholder,
}: {
  value: string;
  onChange: (v: string) => void;
  unit?: "₮" | "ш";
  placeholder?: string;
}) {
  return (
    <div className="relative">
      <Input
        inputMode="numeric"
        autoComplete="off"
        value={value}
        placeholder={placeholder}
        className={cn("tabular-nums", unit && "pr-8")}
        onChange={(e) => onChange(e.target.value)}
      />
      {unit && (
        <span
          aria-hidden
          className="text-muted-foreground pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm"
        >
          {unit}
        </span>
      )}
    </div>
  );
}

const LOW_TIP =
  "Боломжтой тоо үүнээс буурвал жагсаалтад «Цөөхөн» гэж анхааруулна.";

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
  const [qty, setQty] = React.useState("0");
  const [low, setLow] = React.useState("5");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);

  async function submit() {
    const found: Record<string, string> = {};
    if (!name.trim()) found.name = "Нэр оруулна уу";
    if (!isCount(unitCost)) found.unitCost = "Нэгж өртөг оруулна уу (₮)";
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
          <Field label="Нэгж өртөг" error={errors.unitCost}>
            <MoneyInput value={unitCost} onChange={setUnitCost} unit="₮" />
          </Field>
          <Field label="Эхний нөөц" error={errors.qty}>
            <MoneyInput value={qty} onChange={setQty} unit="ш" />
          </Field>
          <Field
            label={
              <TipLabel tip={LOW_TIP} align="end">
                Доод хэмжээ
              </TipLabel>
            }
            error={errors.low}
          >
            <MoneyInput value={low} onChange={setLow} unit="ш" />
          </Field>
        </div>
        {isCount(unitCost) && isCount(qty, 1) && (
          <p className="bg-muted/40 flex justify-between rounded-md px-3 py-2 text-sm">
            <span className="text-muted-foreground">Нийт авсан үнэ</span>
            <span className="font-medium tabular-nums">
              {formatPrice(digits(unitCost) * digits(qty))}
            </span>
          </p>
        )}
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
  const [view, setView] = React.useState<
    "main" | "history" | "settings" | "back"
  >("main");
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
      description={`${PACKAGING_MATERIAL_KIND_LABEL[m.kind]} · нэгж өртөг ${formatPrice(Math.round(m.unitCost))}`}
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
      ) : view === "settings" ? (
        <div
          ref={viewRef}
          className="animate-in fade-in-0 slide-in-from-right-8 space-y-3 duration-200"
        >
          <BackButton onClick={() => setView("back")} />
          <SettingsForm m={m} onSaved={() => router.refresh()} />
        </div>
      ) : (
        <div
          ref={viewRef}
          className={cn(
            "space-y-5",
            view === "back" &&
              "animate-in fade-in-0 slide-in-from-left-8 duration-200",
          )}
        >
          {!m.isActive && (
            <p className="bg-muted/60 rounded-md px-3 py-2 text-sm">
              Идэвхгүй — энэ материалтай боолт checkout-д харагдахгүй.
              «Тохиргоо»-оос идэвхжүүлнэ.
            </p>
          )}
          <StockSummary m={m} />

          <StockForm m={m} onSaved={() => router.refresh()} />

          <div className="space-y-2">
            <NavRow
              icon={Settings2}
              label="Тохиргоо"
              hint="Нэр, төрөл, өртөг, доод хэмжээ"
              onClick={() => setView("settings")}
            />
            <NavRow
              icon={History}
              label="Хөдөлгөөний түүх"
              onClick={() => setView("history")}
            />
          </div>
        </div>
      )}
    </ResponsiveDialog>
  );
}

/** Нийт / захиалгад / боломжтой — боломжтой нь төлөвийн өнгөөр томоор. */
function StockSummary({ m }: { m: PackagingMaterial }) {
  const s = packagingMaterialStatus(m);
  return (
    <dl className="bg-muted/40 grid grid-cols-3 items-end gap-2 rounded-lg px-4 py-3">
      <div>
        <dt className="text-muted-foreground text-xs">Боломжтой</dt>
        <dd
          className={cn(
            "text-2xl font-semibold tabular-nums",
            TONE[s.tone === "muted" ? "ok" : s.tone],
          )}
        >
          {m.available}
        </dd>
      </div>
      <div>
        <dt className="text-muted-foreground text-xs">Захиалгад орсон</dt>
        <dd className="text-sm tabular-nums">{m.reserved}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground text-xs">Нийт</dt>
        <dd className="text-sm tabular-nums">{m.onHand}</dd>
      </div>
    </dl>
  );
}

function NavRow({
  icon: Icon,
  label,
  hint,
  onClick,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  hint?: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="bg-secondary hover:bg-accent flex min-h-11 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors"
    >
      <Icon className="text-muted-foreground size-4 shrink-0" />
      <span className="min-w-0 flex-1">
        <span className="block font-medium">{label}</span>
        {hint && (
          <span className="text-muted-foreground block text-xs">{hint}</span>
        )}
      </span>
      <ChevronRight className="text-muted-foreground size-4 shrink-0" />
    </button>
  );
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="text-muted-foreground hover:text-foreground -ml-1 flex min-h-11 items-center gap-1 text-sm font-medium transition-colors"
    >
      <ChevronLeft className="size-4" aria-hidden />
      Буцах
    </button>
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
      <SegmentedTabs
        label="Нөөцийн үйлдэл"
        tabs={[
          { value: "add", label: "Нэмэх" },
          { value: "remove", label: "Хасах" },
        ]}
        value={mode}
        onChange={(k) => {
          setMode(k);
          setErrors({});
        }}
      />
      <div className={mode === "add" ? "grid grid-cols-2 gap-3" : "grid gap-3"}>
        <Field
          label={mode === "add" ? "Нэмэх тоо" : "Хасах тоо"}
          error={errors.qty}
        >
          <MoneyInput value={qty} onChange={setQty} unit="ш" />
        </Field>
        {mode === "add" && (
          <Field
            label={
              <TipLabel
                align="end"
                tip="Хоосон бол өртөггүй нэмэлт (олдсон, буцаалт) — дундаж өртөг өөрчлөгдөхгүй."
              >
                Нэгж авсан үнэ
              </TipLabel>
            }
            error={errors.unitCost}
          >
            <MoneyInput
              value={unitCost}
              onChange={setUnitCost}
              unit="₮"
              placeholder="Өртөггүй"
            />
          </Field>
        )}
      </div>
      {mode === "add" && hasCost && (
        <Field label="Авсан өдөр" error={errors.day}>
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
        error={errors.note}
      >
        <Input
          value={note}
          maxLength={200}
          placeholder={
            mode === "add" ? "Заавал биш" : "Ж: гэмтсэн, тооллогоор дутсан"
          }
          onChange={(e) => setNote(e.target.value)}
        />
      </Field>
      {mode === "add" && qtyOk && hasCost && isCount(unitCost) && (
        <dl className="bg-muted/40 space-y-1 rounded-md px-3 py-2 text-sm">
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Нийт авсан үнэ</dt>
            <dd className="font-medium tabular-nums">
              {formatPrice(q * digits(unitCost))}
            </dd>
          </div>
          <div className="flex justify-between">
            <dt className="text-muted-foreground">Шинэ нэгж өртөг</dt>
            <dd className="tabular-nums">
              {formatPrice(
                Math.round(
                  (m.unitCost * m.onHand + digits(unitCost) * q) /
                    (m.onHand + q),
                ),
              )}
            </dd>
          </div>
        </dl>
      )}
      {errors.form && (
        <p role="alert" className="text-destructive text-sm">
          {errors.form}
        </p>
      )}
      <LoadingButton
        type="submit"
        loading={busy}
        variant={mode === "remove" ? "destructive" : "default"}
        className="w-full"
      >
        {mode === "add"
          ? qtyOk
            ? `${q} ширхэг нэмэх`
            : "Нөөц нэмэх"
          : qtyOk
            ? `${q} ширхэг хасах`
            : "Нөөц хасах"}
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

  // Өөрчлөгдөөгүй бол «Хадгалах» идэвхгүй (submit нь ч хоосон бол юу ч илгээхгүй).
  const dirty =
    name.trim() !== m.name ||
    kind !== m.kind ||
    unitCost !== String(Math.round(m.unitCost)) ||
    low !== String(m.lowThreshold);

  function submit() {
    const found: Record<string, string> = {};
    if (!name.trim()) found.name = "Нэр оруулна уу";
    if (!isCount(unitCost)) found.unitCost = "Бүхэл тоо оруулна уу";
    if (!isCount(low)) found.low = "Бүхэл тоо оруулна уу";
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    const body: Record<string, unknown> = {};
    if (name.trim() !== m.name) body.name = name.trim();
    if (kind !== m.kind) body.kind = kind;
    // Дундаж бутархай байж болно — бүхэлчилсэн утгаа өөрчлөөгүй бол бүү илгээ.
    if (digits(unitCost) !== Math.round(m.unitCost))
      body.unitCost = digits(unitCost);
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
      className="space-y-4"
    >
      <h3 className="text-sm font-medium">Тохиргоо</h3>
      <label className="bg-muted/40 flex min-h-11 items-start gap-3 rounded-lg px-3 py-2.5 text-sm">
        <Checkbox
          className="mt-0.5"
          checked={m.isActive}
          disabled={busy}
          onCheckedChange={(c) =>
            void save(
              { isActive: c === true },
              c === true ? "Идэвхтэй боллоо" : "Идэвхгүй боллоо",
            )
          }
        />
        <span>
          <span className="block font-medium">Идэвхтэй</span>
          <span className="text-muted-foreground block text-xs">
            Дармагц шууд хадгалагдана. Идэвхгүй бол энэ материалтай боолт
            checkout-д харагдахгүй.
          </span>
        </span>
      </label>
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
      <div className="grid grid-cols-2 gap-3">
        <Field
          label={
            <TipLabel tip="Нөөц нэмэхэд авсан үнээр автоматаар дундажлагдана. Гараар зөвхөн алдаа засахад өөрчилнө.">
              Нэгж өртөг
            </TipLabel>
          }
          error={errors.unitCost}
        >
          <MoneyInput value={unitCost} onChange={setUnitCost} unit="₮" />
        </Field>
        <Field
          label={
            <TipLabel tip={LOW_TIP} align="end">
              Доод хэмжээ
            </TipLabel>
          }
          error={errors.low}
        >
          <MoneyInput value={low} onChange={setLow} unit="ш" />
        </Field>
      </div>
      <LoadingButton
        type="submit"
        loading={busy}
        disabled={!dirty}
        className="w-full"
      >
        Хадгалах
      </LoadingButton>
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
      <BackButton onClick={onBack} />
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
              <span
                className={cn(
                  "shrink-0 text-right font-medium tabular-nums",
                  mv.deltaOnHand < 0 && "text-destructive",
                  mv.deltaOnHand === 0 && "text-muted-foreground font-normal",
                )}
              >
                {mv.deltaOnHand !== 0 &&
                  `${mv.deltaOnHand > 0 ? "+" : ""}${mv.deltaOnHand}`}
                {mv.deltaOnHand === 0 &&
                  mv.deltaReserved !== 0 &&
                  `${mv.deltaReserved > 0 ? "+" : ""}${mv.deltaReserved} түгжээ`}
                {mv.cost != null && (
                  <span className="text-muted-foreground block font-normal">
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
