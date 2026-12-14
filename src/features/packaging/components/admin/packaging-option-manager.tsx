"use client";

import * as React from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  ChevronUp,
  Copy,
  Lock,
  Package,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { TipLabel } from "@/features/admin/components/tip-label";
import { Input } from "@/components/ui/input";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LoadingButton } from "@/components/shared/loading-button";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { DatePicker } from "@/features/admin/components/date-picker";
import { adminFetch, mutate } from "@/features/admin/lib/mutate";
import { ExtraImagesField } from "@/features/extras/components/admin/extra-images-field";
import {
  PACKAGING_MATERIAL_KINDS,
  PACKAGING_MATERIAL_KIND_LABEL,
} from "@/lib/constants";
import { formatPrice } from "@/lib/format";
import { ubToday } from "@/lib/time";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import {
  OPTION_UNAVAILABLE_LABEL,
  optionAvailability,
  optionLocked,
  optionMaterialCost,
  type PackagingOption,
} from "../../options";
import type { PackagingMaterial } from "../../types";

const digits = (v: string) => Number(v.replace(/[\s,]/g, ""));

/**
 * Боолтын сонголтууд (0226, туг `packaging_options`). Үндсэн ба баярын
 * гэж хоёр хэсэг. Баярын сонголт захиалгад орсон бол засагдахгүй —
 * «Хуулбарлах»-аар шинэ хувилбар үүсгэж, хуучныг идэвхгүй болгоно.
 */
export function PackagingOptionManager({
  options,
  materials,
}: {
  options: PackagingOption[];
  materials: PackagingMaterial[];
}) {
  const router = useRouter();
  const [editing, setEditing] = React.useState<PackagingOption | "new" | null>(
    null,
  );
  const [confirm, confirmDialog] = useConfirm();
  const today = ubToday();

  async function duplicate(o: PackagingOption) {
    const res = await adminFetch<{ id: string }>(
      `/api/admin/packaging/options/${o.id}/duplicate`,
      { method: "POST" },
    );
    if (!res.ok) {
      toast.error(res.error, "Хуулбарлаж чадсангүй");
      return;
    }
    toast.success("Хуулбар үүслээ — нэр, хугацаагаа засаад идэвхжүүлнэ үү");
    router.refresh();
  }

  /** Хэсэг дотор нэг алхам зөөнө — бүх мөрийн `sort`-ийг 0..n болгож хадгална. */
  async function move(rows: PackagingOption[], index: number, delta: number) {
    const next = index + delta;
    if (next < 0 || next >= rows.length) return;
    const ids = rows.map((r) => r.id);
    [ids[index], ids[next]] = [ids[next], ids[index]];
    if (
      await mutate(
        "/api/admin/packaging/options/reorder",
        { method: "POST", body: JSON.stringify({ ids }) },
        "Дараалал хадгалагдсангүй",
      )
    ) {
      router.refresh();
    }
  }

  async function remove(o: PackagingOption) {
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
      router.refresh();
    }
  }

  const sections = [
    {
      title: "Үндсэн боолт",
      hint: null,
      rows: options.filter((o) => !o.isSeasonal),
    },
    {
      title: "Баярын боолт",
      hint: "Christmas, Валентин, Мартын 8 г.м. Баяр бүр, жил бүр тусдаа хувилбар — өмнөхийг «Хуулбарлах»-аар үүсгэж, дууссаныг идэвхгүй болгоно.",
      rows: options.filter((o) => o.isSeasonal),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex justify-end">
        <Button type="button" onClick={() => setEditing("new")}>
          <Plus className="size-4" aria-hidden />
          Боолт нэмэх
        </Button>
      </div>

      {sections.map((s) => (
        <section key={s.title} className="space-y-2">
          <div>
            <h2 className="font-medium">
              <TipLabel tip={s.hint}>{s.title}</TipLabel>
            </h2>
          </div>
          <Card>
            <CardContent className="p-0">
              {s.rows.length === 0 ? (
                <p className="text-muted-foreground px-4 py-3 text-sm">
                  Боолт алга.
                </p>
              ) : (
                <ul className="divide-border divide-y">
                  {s.rows.map((o, i) => (
                    <li key={o.id}>
                      <OptionRow
                        o={o}
                        today={today}
                        onUp={
                          i > 0 ? () => void move(s.rows, i, -1) : undefined
                        }
                        onDown={
                          i < s.rows.length - 1
                            ? () => void move(s.rows, i, 1)
                            : undefined
                        }
                        onEdit={() => setEditing(o)}
                        onDuplicate={() => void duplicate(o)}
                        onDelete={() => void remove(o)}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </section>
      ))}

      {editing && (
        <OptionDialog
          option={editing === "new" ? null : editing}
          materials={materials}
          onClose={() => setEditing(null)}
          onDuplicate={
            editing === "new"
              ? undefined
              : () => {
                  void duplicate(editing);
                  setEditing(null);
                }
          }
        />
      )}
      {confirmDialog}
    </div>
  );
}

function OptionRow({
  o,
  today,
  onUp,
  onDown,
  onEdit,
  onDuplicate,
  onDelete,
}: {
  o: PackagingOption;
  today: string;
  onUp?: () => void;
  onDown?: () => void;
  onEdit: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const a = optionAvailability(o, today);
  const cost = optionMaterialCost(o.materials);
  return (
    <div className="flex items-start gap-3 px-4 py-3">
      <div className="-my-1 flex shrink-0 flex-col">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-7"
          disabled={!onUp}
          onClick={onUp}
          aria-label={`${o.name} дээш`}
        >
          <ChevronUp className="size-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="size-7"
          disabled={!onDown}
          onClick={onDown}
          aria-label={`${o.name} доош`}
        >
          <ChevronDown className="size-4" />
        </Button>
      </div>
      <span className="bg-secondary relative block size-12 shrink-0 overflow-hidden rounded-lg">
        {o.imageUrl ? (
          <Image
            src={o.imageUrl}
            alt=""
            fill
            sizes="48px"
            className="object-cover"
          />
        ) : (
          <span className="flex size-full items-center justify-center">
            <Package className="text-muted-foreground size-5" aria-hidden />
          </span>
        )}
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
          {o.name}
          {a.ok ? (
            <Badge variant="secondary">Checkout-д харагдана</Badge>
          ) : (
            <Badge variant="outline" className="text-muted-foreground">
              {OPTION_UNAVAILABLE_LABEL[a.reason]}
            </Badge>
          )}
          {optionLocked(o) && (
            <Lock
              className="text-muted-foreground size-3.5"
              aria-label="Захиалгад орсон — засагдахгүй"
            />
          )}
        </p>
        <p className="text-muted-foreground text-xs">
          {o.materials.map((m) => `${m.name} ×${m.qty}`).join(" + ") ||
            "Материалгүй"}
        </p>
        <p className="text-xs tabular-nums">
          {formatPrice(o.price)}
          <span className="text-muted-foreground">
            {" "}
            · өртөг {formatPrice(cost)} · ашиг {formatPrice(o.price - cost)}
            {(o.visibleFrom || o.visibleTo) &&
              ` · ${o.visibleFrom ?? "…"} – ${o.visibleTo ?? "…"}`}
            {o.orderCount > 0 && ` · ${o.orderCount} захиалга`}
          </span>
        </p>
      </div>
      <div className="flex shrink-0 gap-1">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onEdit}
          aria-label={`${o.name} засах`}
        >
          <Pencil className="size-4" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={onDuplicate}
          aria-label={`${o.name} хуулбарлах`}
        >
          <Copy className="size-4" />
        </Button>
        {o.orderCount === 0 && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onDelete}
            aria-label={`${o.name} устгах`}
          >
            <Trash2 className="size-4" />
          </Button>
        )}
      </div>
    </div>
  );
}

interface RecipeRow {
  key: number;
  materialId: string;
  qty: string;
}

function OptionDialog({
  option,
  materials,
  onClose,
  onDuplicate,
}: {
  option: PackagingOption | null;
  materials: PackagingMaterial[];
  onClose: () => void;
  onDuplicate?: () => void;
}) {
  const router = useRouter();
  const locked = option ? optionLocked(option) : false;
  // Эхний мөрүүд 0..n-1 түлхүүртэй; шинэ мөр n-ээс үргэлжилнэ.
  const nextKey = React.useRef(option?.materials.length ?? 0);
  const [name, setName] = React.useState(option?.name ?? "");
  const [description, setDescription] = React.useState(
    option?.description ?? "",
  );
  const [image, setImage] = React.useState<string[]>(
    option?.imageUrl ? [option.imageUrl] : [],
  );
  const [price, setPrice] = React.useState(option ? String(option.price) : "");
  const [isSeasonal, setIsSeasonal] = React.useState(
    option?.isSeasonal ?? false,
  );
  const [visibleFrom, setVisibleFrom] = React.useState(
    option?.visibleFrom ?? "",
  );
  const [visibleTo, setVisibleTo] = React.useState(option?.visibleTo ?? "");
  const [isActive, setIsActive] = React.useState(option?.isActive ?? true);
  const [rows, setRows] = React.useState<RecipeRow[]>(() =>
    (option?.materials ?? []).map((m, i) => ({
      key: i,
      materialId: m.materialId,
      qty: String(m.qty),
    })),
  );
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [busy, setBusy] = React.useState(false);

  const byId = new Map(materials.map((m) => [m.id, m]));
  const recipe = rows.flatMap((r) => {
    const m = byId.get(r.materialId);
    const q = digits(r.qty);
    return m && Number.isInteger(q) && q >= 1
      ? [{ qty: q, unitCost: m.unitCost }]
      : [];
  });
  const cost = optionMaterialCost(recipe);
  const p = price.trim() === "" ? NaN : digits(price);

  async function submit() {
    const found: Record<string, string> = {};
    if (!name.trim()) found.name = "Нэр оруулна уу";
    if (rows.length === 0) found.recipe = "Ядаж нэг материал нэмнэ үү";
    else if (rows.some((r) => !r.materialId))
      found.recipe = "Материалаа сонгоно уу";
    else if (
      rows.some(
        (r) =>
          !Number.isInteger(digits(r.qty)) ||
          digits(r.qty) < 1 ||
          digits(r.qty) > 20,
      )
    )
      found.recipe = "Тоо 1–20 байна";
    else if (new Set(rows.map((r) => r.materialId)).size !== rows.length)
      found.recipe = "Нэг материал хоёр удаа орсон байна";
    if (!Number.isInteger(p) || p < 0)
      found.price = "Зарах үнээ оруулна уу (үнэгүй бол 0)";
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
          description: description.trim(),
          imageUrl: image[0] ?? null,
          price: p,
          isSeasonal,
          visibleFrom: visibleFrom || null,
          visibleTo: visibleTo || null,
          isActive,
          sort: option?.sort ?? 0,
          materials: rows.map((r) => ({
            materialId: r.materialId,
            qty: digits(r.qty),
          })),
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
    onClose();
  }

  return (
    <ResponsiveDialog
      open
      onOpenChange={(o) => !o && !busy && onClose()}
      title={option ? option.name : "Боолт нэмэх"}
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="space-y-4"
      >
        {locked && (
          <div className="bg-muted/60 space-y-2 rounded-md px-3 py-2 text-sm">
            <p className="flex items-start gap-2">
              <Lock className="mt-0.5 size-4 shrink-0" aria-hidden />
              Энэ баярын боолт {option!.orderCount} захиалгад орсон тул нэр,
              үнэ, тайлбар, зураг, материалыг засахгүй. Идэвх, харагдах хугацааг
              л өөрчилнө. Шинэ баярт хуулбар үүсгэнэ үү.
            </p>
            {onDuplicate && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={onDuplicate}
              >
                <Copy className="size-4" aria-hidden />
                Хуулбарлах
              </Button>
            )}
          </div>
        )}

        <Field label="Нэр" error={errors.name}>
          <Input
            value={name}
            maxLength={60}
            disabled={locked}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>

        <label className="flex min-h-11 items-center gap-2 text-sm">
          <Checkbox
            checked={isSeasonal}
            disabled={locked}
            onCheckedChange={(c) => setIsSeasonal(c === true)}
          />
          <TipLabel tip="Захиалгад орсны дараа нэр, үнэ, материал нь түгжигдэнэ. Дараагийн баярт «Хуулбарлах»-аар шинэ хувилбар үүсгэнэ.">
            Баярын боолт
          </TipLabel>
        </label>

        <div className="space-y-2">
          <p className="text-sm font-medium">
            <TipLabel tip="Нэг боолтод орох материал ба тоо (ширхэг). Захиалгад сонгогдоход нөөцөөс энэ тоогоор хасагдана.">
              Материал
            </TipLabel>
          </p>
          <ul className="space-y-2">
            {rows.map((r) => (
              <li
                key={r.key}
                className="grid grid-cols-[1fr_4.5rem_auto] gap-2"
              >
                <MaterialSelect
                  materials={materials}
                  value={r.materialId}
                  disabled={locked}
                  onChange={(v) =>
                    setRows((rs) =>
                      rs.map((x) =>
                        x.key === r.key ? { ...x, materialId: v } : x,
                      ),
                    )
                  }
                />
                <div className="relative">
                  <Input
                    inputMode="numeric"
                    autoComplete="off"
                    aria-label="Нэг боолтод орох тоо (ширхэг)"
                    value={r.qty}
                    disabled={locked}
                    className="pr-7 tabular-nums"
                    onChange={(e) =>
                      setRows((rs) =>
                        rs.map((x) =>
                          x.key === r.key ? { ...x, qty: e.target.value } : x,
                        ),
                      )
                    }
                  />
                  <span
                    aria-hidden
                    className="text-muted-foreground pointer-events-none absolute inset-y-0 right-3 flex items-center text-sm"
                  >
                    ш
                  </span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  disabled={locked}
                  aria-label="Материал хасах"
                  onClick={() =>
                    setRows((rs) => rs.filter((x) => x.key !== r.key))
                  }
                >
                  <X className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
          {!locked && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() =>
                setRows((rs) => [
                  ...rs,
                  { key: nextKey.current++, materialId: "", qty: "1" },
                ])
              }
            >
              <Plus className="size-4" aria-hidden />
              Материал нэмэх
            </Button>
          )}
          {errors.recipe && (
            <p role="alert" className="text-destructive text-sm">
              {errors.recipe}
            </p>
          )}
        </div>

        <Field
          label={
            <TipLabel tip="Хэрэглэгч энэ боолтыг сонгоход захиалгын дүн дээр нэмэгдэнэ.">
              Зарах үнэ (₮)
            </TipLabel>
          }
          error={errors.price}
        >
          <Input
            inputMode="numeric"
            autoComplete="off"
            value={price}
            placeholder="5000"
            disabled={locked}
            className="tabular-nums"
            onChange={(e) => setPrice(e.target.value)}
          />
        </Field>
        <dl className="bg-muted/40 grid grid-cols-3 gap-2 rounded-md px-3 py-2 text-sm">
          <div>
            <dt className="text-muted-foreground text-xs">Үнэ</dt>
            <dd className="tabular-nums">
              {Number.isInteger(p) ? formatPrice(p) : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs">Материалын өртөг</dt>
            <dd className="tabular-nums">{formatPrice(cost)}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground text-xs">Ашиг</dt>
            <dd
              className={cn(
                "font-medium tabular-nums",
                Number.isInteger(p) && p < cost && "text-destructive",
              )}
            >
              {Number.isInteger(p) ? formatPrice(p - cost) : "—"}
            </dd>
          </div>
        </dl>

        <Field label="Тайлбар">
          <Input
            value={description}
            maxLength={300}
            disabled={locked}
            onChange={(e) => setDescription(e.target.value)}
          />
        </Field>

        <div
          className={cn(
            "space-y-1",
            locked && "pointer-events-none opacity-60",
          )}
        >
          <p className="text-sm font-medium">Зураг</p>
          <div className="w-28">
            <ExtraImagesField value={image} onChange={setImage} max={1} />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Харагдах эхлэх өдөр">
            <DatePicker value={visibleFrom} onChange={setVisibleFrom} />
          </Field>
          <Field label="Дуусах өдөр" error={errors.visibleTo}>
            <DatePicker value={visibleTo} onChange={setVisibleTo} />
          </Field>
        </div>

        <label className="flex min-h-11 items-center gap-2 text-sm">
          <Checkbox
            checked={isActive}
            onCheckedChange={(c) => setIsActive(c === true)}
          />
          Идэвхтэй (checkout-д харагдана)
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
    </ResponsiveDialog>
  );
}

function MaterialSelect({
  materials,
  value,
  onChange,
  disabled,
}: {
  materials: PackagingMaterial[];
  value: string;
  onChange: (v: string) => void;
  disabled?: boolean;
}) {
  return (
    <Select
      value={value || undefined}
      onValueChange={onChange}
      disabled={disabled}
    >
      <SelectTrigger className="h-11" aria-label="Материал">
        <SelectValue placeholder="Материал сонгох" />
      </SelectTrigger>
      <SelectContent>
        {PACKAGING_MATERIAL_KINDS.map((kind) => {
          const list = materials.filter((m) => m.kind === kind);
          if (list.length === 0) return null;
          return (
            <SelectGroup key={kind}>
              <p className="text-muted-foreground px-2 py-1 text-xs">
                {PACKAGING_MATERIAL_KIND_LABEL[kind]}
              </p>
              {list.map((m) => (
                <SelectItem key={m.id} value={m.id}>
                  {m.name}
                  {!m.isActive && " (идэвхгүй)"}
                </SelectItem>
              ))}
            </SelectGroup>
          );
        })}
      </SelectContent>
    </Select>
  );
}
