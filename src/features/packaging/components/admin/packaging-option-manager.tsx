"use client";

import * as React from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { History, Package, Pencil, Plus, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { LoadingButton } from "@/components/shared/loading-button";
import { SegmentedTabs } from "@/components/shared/segmented-tabs";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { DatePicker } from "@/features/admin/components/date-picker";
import {
  BackButton,
  NavRow,
  StockStats,
  deltaClass,
} from "@/features/admin/components/stock-dialog-parts";
import { TipLabel } from "@/features/admin/components/tip-label";
import { UnitInput } from "@/features/admin/components/unit-input";
import { adminFetch, mutate } from "@/features/admin/lib/mutate";
import { ExtraImagesField } from "@/features/extras/components/admin/extra-images-field";
import { formatDateTime, formatPrice } from "@/lib/format";
import { ubToday } from "@/lib/time";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import {
  OPTION_UNAVAILABLE_LABEL,
  optionAvailability,
  packagingStockStatus,
  type PackagingOption,
} from "../../options";

const MOVE_LABEL: Record<string, string> = {
  add: "Нэмсэн",
  remove: "Хассан",
  reserve: "Захиалгад орсон",
  release: "Суллагдсан",
  commit: "Хүргэгдсэн",
};

const TONE: Record<ReturnType<typeof packagingStockStatus>["tone"], string> = {
  ok: "text-foreground",
  low: "text-gold-strong",
  out: "text-destructive",
};

const LOW_TIP =
  "Боломжтой тоо үүнээс буурвал жагсаалтад «Цөөхөн» гэж анхааруулна.";

const digits = (v: string) => Number(v.replace(/[\s,]/g, ""));
const isCount = (v: string, min = 0) => {
  const n = digits(v);
  return v.trim() !== "" && Number.isInteger(n) && n >= min;
};

/**
 * Бэлгийн боолтууд (0225, туг `packaging_options`). Боолт бүр өөрийн нэгж
 * өртөг, зарах үнэ, нөөцтэй — материалаар задлахгүй. Үндсэн ба баярын гэж
 * хоёр хэсэг. Нөөц дууссан боолт checkout-д харагдахгүй, нэмэхэд дахин
 * харагдана.
 */
export function PackagingOptionManager({
  options,
}: {
  options: PackagingOption[];
}) {
  const [openId, setOpenId] = React.useState<string | null>(null);
  const [creating, setCreating] = React.useState(false);
  const today = ubToday();
  const open = options.find((o) => o.id === openId);

  const sections = [
    {
      title: "Үндсэн боолт",
      hint: null,
      rows: options.filter((o) => !o.isSeasonal),
    },
    {
      title: "Баярын боолт",
      hint: "Шинэ жил, Валентин, Мартын 8 зэрэг баярын боолт. Баяр ойртоход нэмж, харагдах хугацааг нь тохируулна. Дууссаныг идэвхгүй болгоно.",
      rows: options.filter((o) => o.isSeasonal),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Button type="button" onClick={() => setCreating(true)}>
          <Plus className="size-4" aria-hidden />
          Боолт нэмэх
        </Button>
      </div>

      {sections.map((s) => (
        <section key={s.title} className="space-y-2">
          <h2 className="font-medium">
            <TipLabel tip={s.hint}>{s.title}</TipLabel>
          </h2>
          <Card className="overflow-hidden">
            <CardContent className="p-0">
              {s.rows.length === 0 ? (
                <p className="text-muted-foreground px-4 py-3 text-sm">
                  Боолт алга.
                </p>
              ) : (
                <ul className="divide-border divide-y">
                  {s.rows.map((o) => (
                    <li key={o.id}>
                      <OptionRow
                        o={o}
                        today={today}
                        onOpen={() => setOpenId(o.id)}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </section>
      ))}

      {open && <OptionDialog o={open} onClose={() => setOpenId(null)} />}
      {creating && (
        <ResponsiveDialog
          open
          onOpenChange={(v) => !v && setCreating(false)}
          title="Боолт нэмэх"
        >
          <OptionForm option={null} onDone={() => setCreating(false)} />
        </ResponsiveDialog>
      )}
    </div>
  );
}

function OptionThumb({ src }: { src: string | null }) {
  return (
    <span className="bg-secondary relative block size-12 shrink-0 overflow-hidden rounded-lg">
      {src ? (
        <Image src={src} alt="" fill sizes="48px" className="object-cover" />
      ) : (
        <span className="flex size-full items-center justify-center">
          <Package className="text-muted-foreground size-5" aria-hidden />
        </span>
      )}
    </span>
  );
}

function OptionRow({
  o,
  today,
  onOpen,
}: {
  o: PackagingOption;
  today: string;
  onOpen: () => void;
}) {
  const a = optionAvailability(o, today);
  const s = packagingStockStatus(o);
  return (
    <button
      type="button"
      onClick={onOpen}
      className="hover:bg-accent flex w-full items-center gap-3 px-4 py-3 text-left transition-colors"
    >
      <OptionThumb src={o.imageUrl} />
      <span className="min-w-0 flex-1 space-y-1">
        <span className="flex flex-wrap items-center gap-2 text-sm font-medium">
          {o.name}
          {a.ok ? (
            <Badge variant="secondary">Checkout-д харагдана</Badge>
          ) : (
            a.reason !== "sold_out" && (
              <Badge variant="outline" className="text-muted-foreground">
                {OPTION_UNAVAILABLE_LABEL[a.reason]}
              </Badge>
            )
          )}
        </span>
        <span className="block text-xs tabular-nums">
          {formatPrice(o.price)}
          <span className="text-muted-foreground">
            {" "}
            · өртөг {formatPrice(o.unitCost)} · ашиг{" "}
            {formatPrice(o.price - o.unitCost)}
            {(o.visibleFrom || o.visibleTo) &&
              ` · ${o.visibleFrom ?? "…"} – ${o.visibleTo ?? "…"}`}
          </span>
        </span>
      </span>
      <span className="shrink-0 text-right">
        <span className={cn("block font-medium tabular-nums", TONE[s.tone])}>
          {s.text}
        </span>
        {o.reserved > 0 && (
          <span className="text-muted-foreground block text-xs tabular-nums">
            захиалгад {o.reserved}
          </span>
        )}
      </span>
    </button>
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
}

/** Мөрийг дарахад: нөөц нэмэх/хасах, мэдээлэл засах, хөдөлгөөний түүх. */
function OptionDialog({
  o,
  onClose,
}: {
  o: PackagingOption;
  onClose: () => void;
}) {
  const router = useRouter();
  const [view, setView] = React.useState<"main" | "edit" | "history" | "back">(
    "main",
  );
  const [moves, setMoves] = React.useState<Move[] | null>(null);
  const [confirm, confirmDialog] = useConfirm();
  const viewRef = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => {
    const scroller = viewRef.current?.parentElement;
    if (scroller) scroller.scrollTop = 0;
  }, [view]);

  React.useEffect(() => {
    let cancelled = false;
    adminFetch<{ items: Move[] }>(
      `/api/admin/packaging/options/${o.id}/movements`,
    ).then((r) => {
      if (!cancelled) setMoves(r.ok ? r.data.items : []);
    });
    return () => {
      cancelled = true;
    };
  }, [o.id, o.updatedAt]);

  async function remove() {
    const ok = await confirm({
      title: `«${o.name}»-г устгах уу?`,
      description: "Захиалгад ороогүй тул бүрэн устгагдана.",
      confirmLabel: "Устгах",
      destructive: true,
    });
    if (!ok) return;
    if (
      await mutate(
        `/api/admin/packaging/options/${o.id}`,
        { method: "DELETE" },
        "Устгаж чадсангүй",
      )
    ) {
      toast.success("Устгагдлаа");
      onClose();
      router.refresh();
    }
  }

  return (
    <ResponsiveDialog
      open
      onOpenChange={(v) => !v && onClose()}
      title={o.name}
      description={`Зарах үнэ ${formatPrice(o.price)} · нэгж өртөг ${formatPrice(o.unitCost)}`}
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
      ) : view === "edit" ? (
        <div
          ref={viewRef}
          className="animate-in fade-in-0 slide-in-from-right-8 space-y-3 duration-200"
        >
          <BackButton onClick={() => setView("back")} />
          <OptionForm option={o} onDone={() => setView("back")} />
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
          {!o.isActive && (
            <p className="bg-muted/60 rounded-md px-3 py-2 text-sm">
              Идэвхгүй — checkout-д харагдахгүй. «Мэдээлэл засах»-аас
              идэвхжүүлнэ.
            </p>
          )}
          <StockStats
            available={o.available}
            reserved={o.reserved}
            onHand={o.onHand}
            toneClass={TONE[packagingStockStatus(o).tone]}
          />

          <StockForm o={o} onSaved={() => router.refresh()} />

          <div className="space-y-2">
            <NavRow
              icon={Pencil}
              label="Мэдээлэл засах"
              hint="Нэр, зураг, үнэ, нэгж өртөг, хугацаа"
              onClick={() => setView("edit")}
            />
            <NavRow
              icon={History}
              label="Хөдөлгөөний түүх"
              onClick={() => setView("history")}
            />
            {o.orderCount === 0 && (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive w-full"
                onClick={() => void remove()}
              >
                <Trash2 className="size-4" aria-hidden />
                Устгах
              </Button>
            )}
          </div>
        </div>
      )}
      {confirmDialog}
    </ResponsiveDialog>
  );
}

/** Нөөц нэмэх эсвэл хасах (гэмтсэн, алга болсон — шалтгаан заавал). */
function StockForm({
  o,
  onSaved,
}: {
  o: PackagingOption;
  onSaved: () => void;
}) {
  const [mode, setMode] = React.useState<"add" | "remove">("add");
  const [qty, setQty] = React.useState("");
  const [note, setNote] = React.useState("");
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);

  const q = digits(qty);
  const qtyOk = isCount(qty, 1);

  async function submit() {
    const found: Record<string, string> = {};
    if (!qtyOk) found.qty = "Ширхэг оруулна уу";
    if (mode === "remove") {
      if (!note.trim()) found.note = "Хассан шалтгаанаа бичнэ үү";
      else if (qtyOk && q > o.available)
        found.qty = `Боломжтой ${o.available} ширхэгээс их хасах боломжгүй`;
    }
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    const res = await adminFetch(`/api/admin/packaging/options/${o.id}/stock`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ mode, qty: q, note: note.trim() }),
    });
    setBusy(false);
    if (!res.ok) {
      setErrors({ form: res.error });
      return;
    }
    setQty("");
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
      <div className="grid grid-cols-2 gap-3">
        <Field
          label={mode === "add" ? "Нэмэх тоо" : "Хасах тоо"}
          error={errors.qty}
        >
          <UnitInput value={qty} onChange={setQty} unit="ш" />
        </Field>
        <Field
          label={mode === "add" ? "Тэмдэглэл" : "Шалтгаан"}
          error={errors.note}
        >
          <Input
            value={note}
            maxLength={200}
            placeholder={mode === "add" ? "Заавал биш" : "Ж: гэмтсэн"}
            onChange={(e) => setNote(e.target.value)}
          />
        </Field>
      </div>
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

/** Боолт үүсгэх (эхний нөөцтэй) эсвэл мэдээллийг нь засах. */
function OptionForm({
  option,
  onDone,
}: {
  option: PackagingOption | null;
  onDone: () => void;
}) {
  const router = useRouter();
  const [name, setName] = React.useState(option?.name ?? "");
  const [image, setImage] = React.useState<string[]>(
    option?.imageUrl ? [option.imageUrl] : [],
  );
  const [price, setPrice] = React.useState(option ? String(option.price) : "");
  const [unitCost, setUnitCost] = React.useState(
    option ? String(option.unitCost) : "",
  );
  const [qty, setQty] = React.useState("0");
  const [low, setLow] = React.useState(String(option?.lowThreshold ?? 5));
  const [isSeasonal, setIsSeasonal] = React.useState(
    option?.isSeasonal ?? false,
  );
  const [visibleFrom, setVisibleFrom] = React.useState(
    option?.visibleFrom ?? "",
  );
  const [visibleTo, setVisibleTo] = React.useState(option?.visibleTo ?? "");
  const [isActive, setIsActive] = React.useState(option?.isActive ?? true);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);

  const p = isCount(price) ? digits(price) : null;
  const c = isCount(unitCost) ? digits(unitCost) : null;

  async function submit() {
    const found: Record<string, string> = {};
    if (!name.trim()) found.name = "Нэр оруулна уу";
    if (p == null) found.price = "Зарах үнэ оруулна уу (үнэгүй бол 0)";
    if (c == null) found.unitCost = "Нэгж өртөг оруулна уу";
    if (!option && !isCount(qty)) found.qty = "Тоо оруулна уу (0 байж болно)";
    if (!isCount(low)) found.low = "Тоо оруулна уу";
    if (visibleFrom && visibleTo && visibleTo < visibleFrom)
      found.visibleTo = "Дуусах өдөр эхлэхээс өмнө байна";
    setErrors(found);
    if (Object.keys(found).length > 0) return;

    setBusy(true);
    const res = await adminFetch(
      option
        ? `/api/admin/packaging/options/${option.id}`
        : "/api/admin/packaging/options",
      {
        method: option ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          imageUrl: image[0] ?? null,
          price: p,
          unitCost: c,
          lowThreshold: digits(low),
          isSeasonal,
          visibleFrom: visibleFrom || null,
          visibleTo: visibleTo || null,
          isActive,
          sort: option?.sort ?? 0,
          ...(option ? {} : { initialQty: digits(qty) }),
        }),
      },
    );
    setBusy(false);
    if (!res.ok) {
      setErrors({ form: res.error });
      return;
    }
    toast.success(option ? "Хадгалагдлаа" : "Боолт нэмэгдлээ");
    router.refresh();
    onDone();
  }

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      className="space-y-4"
    >
      <Field label="Нэр" error={errors.name}>
        <Input
          value={name}
          maxLength={60}
          placeholder="Ж: Энгийн боолт"
          onChange={(e) => setName(e.target.value)}
        />
      </Field>

      <div className="space-y-1">
        <p className="text-sm font-medium">Зураг</p>
        <div className="w-28">
          <ExtraImagesField value={image} onChange={setImage} max={1} />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <Field
          label={
            <TipLabel tip="Нэг боолтын авсан үнэ. Захиалга бүрт энэ өртөг санхүүгийн тайланд бичигдэнэ.">
              Нэгж өртөг
            </TipLabel>
          }
          error={errors.unitCost}
        >
          <UnitInput
            value={unitCost}
            onChange={setUnitCost}
            unit="₮"
            placeholder="300"
          />
        </Field>
        <Field
          label={
            <TipLabel
              align="end"
              tip="Хэрэглэгч энэ боолтыг сонгоход захиалгын дүн дээр нэмэгдэнэ."
            >
              Зарах үнэ
            </TipLabel>
          }
          error={errors.price}
        >
          <UnitInput
            value={price}
            onChange={setPrice}
            unit="₮"
            placeholder="3900"
          />
        </Field>
      </div>
      {p != null && c != null && (
        <p className="bg-muted/40 flex justify-between rounded-md px-3 py-2 text-sm">
          <span className="text-muted-foreground">Нэг боолтын ашиг</span>
          <span
            className={cn(
              "font-medium tabular-nums",
              p < c && "text-destructive",
            )}
          >
            {formatPrice(p - c)}
          </span>
        </p>
      )}

      <div className="grid grid-cols-2 gap-3">
        {!option && (
          <Field label="Эхний нөөц" error={errors.qty}>
            <UnitInput value={qty} onChange={setQty} unit="ш" />
          </Field>
        )}
        <Field
          label={
            <TipLabel tip={LOW_TIP} align={option ? "start" : "end"}>
              Доод хэмжээ
            </TipLabel>
          }
          error={errors.low}
        >
          <UnitInput value={low} onChange={setLow} unit="ш" />
        </Field>
      </div>

      <label className="flex min-h-11 items-center gap-2 text-sm">
        <Checkbox
          checked={isSeasonal}
          onCheckedChange={(v) => setIsSeasonal(v === true)}
        />
        <TipLabel tip="Шинэ жил, Валентин зэрэг баярын боолт — жагсаалтад тусдаа хэсэгт харагдана. Харагдах хугацааг тохируулж болно.">
          Баярын боолт
        </TipLabel>
      </label>

      <div className="grid grid-cols-2 gap-3">
        <Field
          label={
            <TipLabel tip="Хоосон бол хадгалмагц шууд харагдана (идэвхтэй, нөөцтэй үед). Өдөр сонговол тэр өдрийн 00:00-ээс (УБ).">
              Харагдах эхлэх өдөр
            </TipLabel>
          }
        >
          <DatePicker value={visibleFrom} onChange={setVisibleFrom} />
        </Field>
        <Field
          label={
            <TipLabel
              align="end"
              tip="Хоосон бол хугацаагүй. Өдөр сонговол тэр өдрийн 23:59 хүртэл харагдана (УБ)."
            >
              Дуусах өдөр
            </TipLabel>
          }
          error={errors.visibleTo}
        >
          <DatePicker value={visibleTo} onChange={setVisibleTo} />
        </Field>
      </div>

      <label className="flex min-h-11 items-center gap-2 text-sm">
        <Checkbox
          checked={isActive}
          onCheckedChange={(v) => setIsActive(v === true)}
        />
        Идэвхтэй (нөөцтэй үед checkout-д харагдана)
      </label>

      {errors.form && (
        <p role="alert" className="text-destructive text-sm">
          {errors.form}
        </p>
      )}
      <LoadingButton type="submit" loading={busy} className="w-full">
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
              <span className={deltaClass(mv.deltaOnHand)}>
                {mv.deltaOnHand !== 0 &&
                  `${mv.deltaOnHand > 0 ? "+" : ""}${mv.deltaOnHand}`}
                {mv.deltaOnHand === 0 &&
                  mv.deltaReserved !== 0 &&
                  `${mv.deltaReserved > 0 ? "+" : ""}${mv.deltaReserved} түгжээ`}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
