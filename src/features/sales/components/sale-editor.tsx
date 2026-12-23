"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Check,
  Pencil,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Square,
  Trash2,
  X,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Field } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
  ComboboxScroll,
  ComboboxTrigger,
  ComboboxValue,
} from "@/components/ui/combobox";
import { PageHeader } from "@/components/shared/page-header";
import { LoadingButton } from "@/components/shared/loading-button";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { BackLink } from "@/features/admin/components/back-link";
import { DatePicker } from "@/features/admin/components/date-picker";
import { PeriodHint } from "@/features/admin/components/period-hint";
import {
  dayEndIso,
  dayStartIso,
  ubToday,
} from "@/features/admin/lib/date-range";
import { adminFetch, mutateJson } from "@/features/admin/lib/mutate";
import { PhaseBadge } from "@/features/sale-events/components/phase-badge";
import type { SalePhase } from "@/features/products/sale";
import { GENDERS, GENDER_LABEL, ML_SIZES } from "@/lib/constants";
import { formatPrice } from "@/lib/format";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import {
  BULK_SALE_MAX_PCT,
  NAMED_SALE_NAME_MAX,
  bulkSalePrice,
} from "@/lib/validators/sale";
import type { Gender } from "@/db/types";
import {
  UNNAMED_SALE_ID,
  eventBlocks,
  formatSalePeriod,
  productsWithoutDiscount,
  samePcts,
  validPcts,
  type EventSpan,
  type ProductPcts,
  type SalePcts,
  type SaleProductRow,
} from "../lib";

const LIST_HREF = "/admin/sales";
/** Үүнээс их хувь хадгалахын өмнөх хураангуйд анхааруулга болно (алдаа биш). */
const HIGH_PCT_WARN = 50;
const ALL_BRANDS = "all";

export interface SaleEditorInitial {
  /** null = шинэ; `UNNAMED_SALE_ID` = «Нэргүй»-г нэрлэх; бусад нь uuid. */
  id: string | null;
  name: string;
  pcts: SalePcts;
  /** Бараа бүрийн тусдаа хувь (0204) — ерөнхий хувийг бүхэлд нь орлоно. */
  productPcts: ProductPcts;
  startsOn: string;
  endsOn: string;
  productIds: string[];
  phase: SalePhase | null;
}

type Filter = "all" | "selected" | "custom" | "free";
type Raw = Record<string, string>;

/** Хувийн map → input-ийн текст (хэмжээ бүр, хоосон = ""). */
function pctsToRaw(pcts: SalePcts): Raw {
  return Object.fromEntries(
    ML_SIZES.map((ml) => [
      String(ml),
      pcts[String(ml)] != null ? String(pcts[String(ml)]) : "",
    ]),
  );
}

function isTooHigh(v: string | undefined): boolean {
  return Boolean(v?.trim()) && Number(v) > BULK_SALE_MAX_PCT;
}

function rawTooHigh(raw: Raw): boolean {
  return Object.values(raw).some(isTooHigh);
}

/** `type=number` нь e / + / - / . -г зөвшөөрдөг — хувь бүхэл тоо л. */
function digitsOnly(e: React.KeyboardEvent<HTMLInputElement>) {
  if (["e", "E", "+", "-", ".", ","].includes(e.key)) e.preventDefault();
}

/** Зарагддаг (идэвхтэй, үнэтэй) хэмжээ → үнэ. */
function sellablePrices(p: SaleProductRow): Map<number, number> {
  return new Map(
    p.variants
      .filter((v) => v.isActive && v.price > 0)
      .map((v) => [v.ml, v.price]),
  );
}

/**
 * Нэртэй хямдрал үүсгэх / засах (16.2–16.6). Нэр заавал (16.2); өөр
 * дуусаагүй хямдралд орсон бараа харагдах ч сонгогдохгүй, аль хямдралд
 * байгааг хэлнэ (16.3); засахад нэр, хугацаа (сунгах), бараа, хувь өөрчлөгдөнө,
 * явж буйг одоо дуусгана (16.4); бараа бүрт дор хаяж нэг хэмжээ хямдрах ёстой
 * (16.5). Сервер (`save_sale`) бүгдийг дахин шалгана.
 *
 * Бараа бүрт тусдаа хувь өгч болно (0204): тэр барааны хувийг бүхэлд нь
 * орлоно (хоосон хэмжээ хямдрахгүй). Давхцлын дүрэм бараагаар тул хувиас
 * үл хамаарна. Хүснэгт хэмжээ бүрээр баганатай: тусдаа хувьтай мөрөнд тэр
 * баганын нүд input болно, «Хувь өөрчлөх» / «Ерөнхий хувь руу» нь үйлдлийн
 * баганад. Утсан дээр (`md`-ээс доош) мөр бүр карт болно.
 *
 * Хугацаа давхцсан арга хэмжээнд орсон бараа ч мөн адил сонгогдохгүй
 * (0200, клиентийн засвар 2026-11-21 сл.10) — хугацааг өөрчлөхөд шууд
 * дахин бодогдоно; аль хэдийн сонгосон бол улаанаар, хадгалахгүй.
 */
export function SaleEditor({
  initial,
  products,
  busy,
  eventSpans = {},
  results = null,
}: {
  initial: SaleEditorInitial;
  products: SaleProductRow[];
  /** productId → тэр барааг эзэмшиж буй өөр (дуусаагүй) хямдралын нэр. */
  busy: Record<string, string>;
  /** productId → идэвхтэй, дуусаагүй арга хэмжээнүүд (туг `sale_events`). */
  eventSpans?: Record<string, EventSpan[]>;
  /** Эхэлсэн хямдралын «Үр дүн» карт (сервер). */
  results?: React.ReactNode;
}) {
  const router = useRouter();
  const [confirm, confirmDialog] = useConfirm();
  const rootRef = React.useRef<HTMLDivElement>(null);
  const isNew = initial.id == null;
  const isUnnamed = initial.id === UNNAMED_SALE_ID;

  const [name, setName] = React.useState(isUnnamed ? "" : initial.name);
  const [pctRaw, setPctRaw] = React.useState<Raw>(() =>
    pctsToRaw(initial.pcts),
  );
  /** productId → тусдаа хувийн input-ууд. Зөвхөн сонгосон бараанд;
   *  сонголтоос хасахад арилна («Буцаах» toast-оор сэргээнэ). */
  const [ownRaw, setOwnRaw] = React.useState<Record<string, Raw>>(() =>
    Object.fromEntries(
      Object.entries(initial.productPcts).map(([id, p]) => [id, pctsToRaw(p)]),
    ),
  );
  /** Засаж буй (баталгаажаагүй) тусдаа хувь — «Хэрэглэх»-ээр `ownRaw` руу.
   *  Бичих зуур алдаа гаргахгүй; шалгалт «Хэрэглэх» дарахад л. */
  const [drafts, setDrafts] = React.useState<Record<string, Raw>>({});
  const [draftErr, setDraftErr] = React.useState<Record<string, string>>({});
  const [startsOn, setStartsOn] = React.useState(initial.startsOn);
  const [endsOn, setEndsOn] = React.useState(initial.endsOn);
  const [selected, setSelected] = React.useState<Set<string>>(
    () => new Set(initial.productIds),
  );
  const [conflicts, setConflicts] = React.useState<Record<string, string>>({});
  const [showErrors, setShowErrors] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  const [q, setQ] = React.useState("");
  const [gender, setGender] = React.useState<Gender | "all">("all");
  const [brand, setBrand] = React.useState(ALL_BRANDS);
  const [filter, setFilter] = React.useState<Filter>("all");

  const today = ubToday();
  const pcts = validPcts(pctRaw, BULK_SALE_MAX_PCT);
  const productPcts: ProductPcts = Object.fromEntries(
    Object.entries(ownRaw)
      .filter(([id]) => selected.has(id))
      .map(([id, raw]) => [id, validPcts(raw, BULK_SALE_MAX_PCT)]),
  );
  const customCount = Object.keys(productPcts).length;
  const pctsOf = (id: string) => productPcts[id] ?? pcts;
  /** «Бүх хэмжээнд»: 4 хэмжээ ижил үед л тэр утгыг харуулна (хуучирдаггүй). */
  const allSizesValue = ML_SIZES.every(
    (ml) => pctRaw[String(ml)] === pctRaw[String(ML_SIZES[0])],
  )
    ? (pctRaw[String(ML_SIZES[0])] ?? "")
    : "";

  const eventBlocked = React.useMemo(
    () =>
      eventBlocks(eventSpans, {
        startsAt: startsOn ? dayStartIso(startsOn) : null,
        endsAt: endsOn ? dayEndIso(endsOn) : null,
      }),
    [eventSpans, startsOn, endsOn],
  );
  const blockedBy = React.useMemo(
    () => ({ ...busy, ...eventBlocked, ...conflicts }),
    [busy, eventBlocked, conflicts],
  );
  /** Сонгосон ч хадгалж болохгүй (сервер буцаасан / хугацаа давхцсан). */
  const isClash = (id: string) =>
    Boolean(conflicts[id]) || Boolean(eventBlocked[id]);

  const brands = React.useMemo(
    () => [...new Set(products.map((p) => p.brand))].sort(),
    [products],
  );
  const brandItems = React.useMemo(() => [ALL_BRANDS, ...brands], [brands]);
  const visible = React.useMemo(() => {
    const term = q.trim().toLowerCase();
    return products.filter((p) => {
      if (gender !== "all" && p.gender !== gender) return false;
      if (brand !== ALL_BRANDS && p.brand !== brand) return false;
      if (filter === "selected" && !selected.has(p.id)) return false;
      if (filter === "custom" && !(selected.has(p.id) && ownRaw[p.id]))
        return false;
      if (filter === "free" && blockedBy[p.id]) return false;
      return !term || `${p.brand} ${p.name}`.toLowerCase().includes(term);
    });
  }, [products, q, gender, brand, filter, selected, blockedBy, ownRaw]);
  const selectable = visible.filter((p) => !blockedBy[p.id]);
  const allVisibleSelected =
    selectable.length > 0 && selectable.every((p) => selected.has(p.id));

  // ── Шалгалт (сервер ч дахин) ──────────────────────────────────────────
  const pctTooHigh = rawTooHigh(pctRaw);
  const ownTooHigh = new Set(
    Object.keys(productPcts).filter((id) => rawTooHigh(ownRaw[id])),
  );
  const bare = productsWithoutDiscount(products, selected, pcts, productPcts);
  // Ерөнхий хувь хоосон байж болно — бүх сонгосон бараа тусдаа хувьтай бол.
  const needsDefault = [...selected].some((id) => !productPcts[id]);
  const clashCount = [...selected].filter(isClash).length;
  const errors = {
    name: name.trim() ? undefined : "Хямдралын нэр оруулна уу.",
    pcts: pctTooHigh
      ? `Хувь ${BULK_SALE_MAX_PCT}%-иас ихгүй.`
      : Object.keys(pcts).length === 0 && needsDefault
        ? "Дор хаяж нэг хэмжээнд хувь оруулна уу (эсвэл бүх сонгосон бараанд тусдаа хувь өгнө)."
        : undefined,
    endsOn: !endsOn
      ? "Дуусах өдөр сонгоно уу."
      : startsOn && endsOn < startsOn
        ? "Дуусах өдөр эхлэхээс өмнө байж болохгүй."
        : isNew && endsOn < today
          ? "Дуусах өдөр өнгөрсөн байна."
          : undefined,
    products:
      selected.size === 0
        ? "Дор хаяж нэг бараа сонгоно уу."
        : ownTooHigh.size + bare.length + clashCount > 0
          ? `${ownTooHigh.size + bare.length + clashCount} бараанд алдаа байна — улаан мөр бүрт шалтгаан нь бичигдсэн.`
          : undefined,
  };
  const hasError = Object.values(errors).some(Boolean);
  const bareIds = new Set(bare.map((p) => p.id));

  /** Мөрийн алдаа — тэр мөрөнд шууд бичигдэнэ. */
  function rowError(id: string): string | undefined {
    if (!selected.has(id)) return undefined;
    if (draftErr[id]) return draftErr[id];
    if (isClash(id))
      return "Өөр хямдрал эсвэл хугацаа давхцсан арга хэмжээнд орсон — хасах эсвэл хугацааг өөрчилнө үү.";
    if (!showErrors) return undefined;
    if (ownTooHigh.has(id)) return `Хувь ${BULK_SALE_MAX_PCT}%-иас ихгүй.`;
    if (bareIds.has(id))
      return ownRaw[id]
        ? "Аль ч хэмжээ хямдрахгүй байна — хувь оруулах эсвэл «Ерөнхий хувь руу»."
        : "Ерөнхий хувь энэ барааны зарагддаг хэмжээнд хүрэхгүй байна — тусдаа хувь өгөх эсвэл хасна уу.";
    return undefined;
  }

  // ── Үйлдэл ───────────────────────────────────────────────────────────

  function dropKeys<T>(obj: Record<string, T>, ids: string[]) {
    const next = { ...obj };
    for (const id of ids) delete next[id];
    return next;
  }

  /** Тусдаа хувь нээх / засах — одоогийн (эсвэл ерөнхий) хувиар эхэлж,
   *  эхний input-д focus. */
  function startOwn(p: SaleProductRow) {
    setDrafts((prev) => ({
      ...prev,
      [p.id]: ownRaw[p.id] ?? pctsToRaw(pcts),
    }));
    const first = ML_SIZES.find((ml) => sellablePrices(p).has(ml));
    if (first != null)
      requestAnimationFrame(() =>
        document.getElementById(ownInputId(p.id, first))?.focus(),
      );
  }

  function setDraft(id: string, ml: number, value: string) {
    setDrafts((prev) => ({
      ...prev,
      [id]: { ...prev[id], [String(ml)]: value },
    }));
    if (draftErr[id]) setDraftErr((prev) => dropKeys(prev, [id]));
  }

  function cancelDraft(id: string) {
    setDrafts((prev) => dropKeys(prev, [id]));
    setDraftErr((prev) => dropKeys(prev, [id]));
  }

  /** «Хэрэглэх»: шалгаад `ownRaw` руу. Ерөнхийтэй ижил бол тусдаа биш. */
  function applyDraft(p: SaleProductRow) {
    const raw = drafts[p.id];
    if (!raw) return;
    const fail = (msg: string) => {
      setDraftErr((prev) => ({ ...prev, [p.id]: msg }));
      const bad =
        ML_SIZES.find((ml) => isTooHigh(raw[String(ml)])) ??
        ML_SIZES.find((ml) => sellablePrices(p).has(ml));
      if (bad != null) document.getElementById(ownInputId(p.id, bad))?.focus();
    };
    if (rawTooHigh(raw)) return fail(`Хувь ${BULK_SALE_MAX_PCT}%-иас ихгүй.`);
    const valid = validPcts(raw, BULK_SALE_MAX_PCT);
    const prices = sellablePrices(p);
    if (!ML_SIZES.some((ml) => prices.has(ml) && valid[String(ml)] != null))
      return fail(
        "Дор хаяж нэг зарагддаг хэмжээнд хувь оруулна уу — эсвэл «Болих».",
      );
    cancelDraft(p.id);
    setOwnRaw((prev) =>
      samePcts(valid, pcts)
        ? dropKeys(prev, [p.id])
        : { ...prev, [p.id]: pctsToRaw(valid) },
    );
  }

  function clearOwn(p: SaleProductRow) {
    const prev = ownRaw[p.id];
    cancelDraft(p.id);
    setOwnRaw((cur) => dropKeys(cur, [p.id]));
    if (prev)
      toast.undo(`«${p.name}» ерөнхий хувь руу буцлаа.`, () =>
        setOwnRaw((cur) => ({ ...cur, [p.id]: prev })),
      );
  }

  /** Сонголтоос хасахад тусдаа хувь нь арилна — «Буцаах»-аар сэргээнэ. */
  function deselect(ids: string[]) {
    const dropped = Object.fromEntries(
      ids.filter((id) => ownRaw[id]).map((id) => [id, ownRaw[id]]),
    );
    setSelected((prev) => {
      const next = new Set(prev);
      for (const id of ids) next.delete(id);
      return next;
    });
    setDrafts((prev) => dropKeys(prev, ids));
    setDraftErr((prev) => dropKeys(prev, ids));
    const n = Object.keys(dropped).length;
    if (n === 0) return;
    setOwnRaw((cur) => {
      const next = { ...cur };
      for (const id of Object.keys(dropped)) delete next[id];
      return next;
    });
    toast.undo(
      n === 1
        ? "Тусдаа хувьтай бараа сонголтоос хасагдлаа."
        : `Тусдаа хувьтай ${n} бараа сонголтоос хасагдлаа.`,
      () => {
        setSelected((prev) => new Set([...prev, ...Object.keys(dropped)]));
        setOwnRaw((cur) => ({ ...cur, ...dropped }));
      },
    );
  }

  function toggle(id: string) {
    if (selected.has(id)) return deselect([id]);
    if (blockedBy[id]) return;
    setSelected((prev) => new Set(prev).add(id));
  }

  function toggleAll() {
    if (allVisibleSelected) return deselect(selectable.map((p) => p.id));
    setSelected((prev) => {
      const next = new Set(prev);
      for (const p of selectable) next.add(p.id);
      return next;
    });
  }

  /** Алдаатай анхны талбар / мөр рүү гүйлгэж focus өгнө. */
  function focusFirstError() {
    requestAnimationFrame(() => {
      const el = rootRef.current?.querySelector<HTMLElement>(
        '[aria-invalid="true"], [data-row-error]',
      );
      if (!el) return;
      el.scrollIntoView({ block: "center", behavior: "smooth" });
      const target = el.matches("input, button")
        ? el
        : el.querySelector<HTMLElement>(
            'input[aria-invalid="true"], input, button',
          );
      target?.focus({ preventScroll: true });
    });
  }

  /** Хадгалахын өмнөх хураангуй — үнэ шууд өөрчлөгдөх тул нэг харцаар батлах. */
  function summary(): React.ReactNode {
    const ids = [...selected];
    const used = ids.flatMap((id) =>
      Object.values(pctsOf(id)).filter((v): v is number => v != null),
    );
    const min = Math.min(...used);
    const max = Math.max(...used);
    const high = products.filter(
      (p) =>
        selected.has(p.id) &&
        Object.values(pctsOf(p.id)).some((v) => (v ?? 0) > HIGH_PCT_WARN),
    );
    const period = formatSalePeriod(
      startsOn ? dayStartIso(startsOn) : null,
      dayEndIso(endsOn),
    );
    return (
      <>
        <span className="block">
          {ids.length} бараа
          {customCount > 0 && ` · ${customCount} нь тусдаа хувьтай`}
        </span>
        <span className="block">
          Хувь: {min === max ? `${min}%` : `${min}–${max}%`}
        </span>
        <span className="block">{period} (Улаанбаатарын цагаар)</span>
        {high.length > 0 && (
          <span className="text-destructive mt-2 block">
            {HIGH_PCT_WARN}%-иас их хямдралтай:{" "}
            {high
              .slice(0, 5)
              .map((p) => p.name)
              .join(", ")}
            {high.length > 5 && ` г.м. ${high.length}`}. Зөв эсэхийг шалгана уу.
          </span>
        )}
      </>
    );
  }

  async function save() {
    setShowErrors(true);
    const open = Object.keys(drafts).filter((id) => selected.has(id));
    if (open.length > 0) {
      setDraftErr((prev) => ({
        ...prev,
        ...Object.fromEntries(
          open.map((id) => [
            id,
            prev[id] ??
              "Тусдаа хувийг «Хэрэглэх» эсвэл «Болих»-оор дуусгана уу.",
          ]),
        ),
      }));
      toast.error("Баталгаажуулаагүй тусдаа хувь байна.");
      focusFirstError();
      return;
    }
    if (hasError) {
      toast.error("Улаанаар тэмдэглэсэн талбаруудыг засна уу.");
      focusFirstError();
      return;
    }
    const ok = await confirm({
      title: isNew ? "Хямдрал үүсгэх үү?" : "Өөрчлөлтийг хадгалах уу?",
      description: summary(),
      confirmLabel: isNew ? "Үүсгэх" : "Хадгалах",
    });
    if (!ok) return;
    setSaving(true);
    const body = {
      name: name.trim(),
      pcts,
      productPcts,
      startsOn,
      endsOn,
      productIds: [...selected],
      adoptUnnamed: isUnnamed,
    };
    const res = await adminFetch<{
      id?: string;
      conflicts?: { productId: string; sale: string }[];
    }>(
      isNew || isUnnamed
        ? "/api/admin/sales/named"
        : `/api/admin/sales/named/${initial.id}`,
      {
        method: isNew || isUnnamed ? "POST" : "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      },
    );
    setSaving(false);
    if (!res.ok) {
      // 16.3: хадгалах зуур өөр админ барааг авсан бол мөрийг улаанаар.
      const list = res.data?.conflicts ?? [];
      if (list.length) {
        setConflicts(
          Object.fromEntries(list.map((c) => [c.productId, c.sale])),
        );
        focusFirstError();
      }
      toast.error(res.error, "Хямдрал хадгалагдсангүй");
      return;
    }
    toast.success(`«${body.name}» хадгалагдлаа.`);
    router.push(LIST_HREF);
    router.refresh();
  }

  async function endNow() {
    const ok = await confirm({
      title: `«${initial.name}»-г одоо дуусгах уу?`,
      description:
        "Бүх барааны үнэ яг одоо үндсэн үнэ рүүгээ буцна. Хямдрал жагсаалтад «Дууссан» болж үлдэнэ.",
      confirmLabel: "Дуусгах",
      destructive: true,
    });
    if (!ok) return;
    const done = await mutateJson(
      `/api/admin/sales/named/${initial.id}/end`,
      "POST",
      {},
      "Дуусгаж чадсангүй",
    );
    if (!done) return;
    toast.success(`«${initial.name}» дууслаа.`);
    router.push(LIST_HREF);
    router.refresh();
  }

  async function remove() {
    const ok = await confirm({
      title: `«${initial.name}»-г устгах уу?`,
      description:
        "Хямдрал бүрэн устаж, түүнд орсон бараанууд энгийн үнэ рүүгээ буцна.",
      confirmLabel: "Устгах",
      destructive: true,
    });
    if (!ok) return;
    const done = await mutateJson(
      `/api/admin/sales/named/${initial.id}`,
      "DELETE",
      {},
      "Устгасангүй",
    );
    if (!done) return;
    toast.success("Хямдрал устлаа.");
    router.push(LIST_HREF);
    router.refresh();
  }

  const err = (e: string | undefined) => (showErrors ? e : undefined);
  const title = isNew
    ? "Шинэ хямдрал"
    : isUnnamed
      ? "Нэргүй хямдрал"
      : initial.name;
  const filtered =
    q || gender !== "all" || brand !== ALL_BRANDS || filter !== "all";

  return (
    <div ref={rootRef} className="space-y-6">
      {confirmDialog}
      <BackLink
        href={LIST_HREF}
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" /> Хямдрал
      </BackLink>

      <PageHeader
        title={title}
        description={
          isUnnamed
            ? "Нэргүйгээр тавьсан хуучин хямдралууд. Нэр өгч хадгалбал нэг нэртэй хямдрал болно — жагсаалтаас хассан бараа, хувьгүй хэмжээ энгийн үнэ рүүгээ буцна."
            : undefined
        }
        actions={
          initial.phase && (
            <PhaseBadge
              phase={initial.phase === "active" ? "live" : initial.phase}
            />
          )
        }
      />

      {results}

      {/* ── Нэр, хувь, хугацаа ─────────────────────────────────────────── */}
      <section className="bg-card space-y-5 rounded-lg p-4">
        <Field
          label="Хямдралын нэр"
          error={err(errors.name)}
          className="max-w-md"
        >
          <Input
            value={name}
            maxLength={NAMED_SALE_NAME_MAX}
            placeholder="Жишээ: Март 8, Намрын хямдрал"
            onChange={(e) => setName(e.target.value)}
          />
        </Field>

        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">Ерөнхий хувь</legend>
          <div className="grid grid-cols-4 gap-2 sm:flex sm:flex-wrap sm:items-end sm:gap-3">
            <label className="col-span-4 space-y-1 text-xs sm:col-span-1">
              <span className="text-muted-foreground block">Бүх хэмжээнд</span>
              <PctInput
                value={allSizesValue}
                className="sm:w-24"
                onChange={(v) =>
                  setPctRaw(
                    Object.fromEntries(ML_SIZES.map((ml) => [String(ml), v])),
                  )
                }
              />
            </label>
            {ML_SIZES.map((ml) => (
              <label key={ml} className="space-y-1 text-xs">
                <span className="text-muted-foreground block">{ml}ml (%)</span>
                <PctInput
                  value={pctRaw[String(ml)] ?? ""}
                  invalid={showErrors && isTooHigh(pctRaw[String(ml)])}
                  className="sm:w-24"
                  onChange={(v) =>
                    setPctRaw((p) => ({ ...p, [String(ml)]: v }))
                  }
                />
              </label>
            ))}
          </div>
          {err(errors.pcts) ? (
            <p className="text-destructive text-xs" role="alert">
              {errors.pcts}
            </p>
          ) : (
            <div className="text-muted-foreground space-y-0.5 text-xs">
              <p>
                Хувь нь хэмжээний үндсэн үнээс бодогдож 100₮-д тоймлогдоно.
                Хоосон хэмжээ хямдрахгүй.
              </p>
              <p className={cn(customCount > 0 && "text-foreground")}>
                {customCount > 0
                  ? `${customCount} бараа тусдаа хувьтай — ерөнхий хувийг дагахгүй.`
                  : "Бараа бүрт өөр хувь өгөх бол жагсаалтын «Хувь өөрчлөх»-г дарна."}
              </p>
            </div>
          )}
        </fieldset>

        <div className="space-y-1.5">
          <div className="flex flex-wrap items-start gap-3">
            <Field label="Эхлэх өдөр" className="w-full sm:w-56">
              <DatePicker
                value={startsOn}
                placeholder="Одооноос"
                onChange={setStartsOn}
              />
            </Field>
            <Field
              label="Дуусах өдөр"
              className="w-full sm:w-56"
              error={err(errors.endsOn)}
            >
              <DatePicker
                value={endsOn}
                placeholder="Огноо сонгох"
                clearable={false}
                min={
                  isNew
                    ? startsOn && startsOn > today
                      ? startsOn
                      : today
                    : startsOn || undefined
                }
                onChange={setEndsOn}
              />
            </Field>
          </div>
          <PeriodHint
            startsOn={startsOn}
            endsOn={endsOn}
            today={today}
            fallback="Эхлэх өдрийн 00:00-оос дуусах өдрийн 23:59 хүртэл, Улаанбаатарын цагаар."
          />
        </div>
      </section>

      {/* ── Бараа ────────────────────────────────────────────────────── */}
      <section className="bg-card space-y-3 rounded-lg p-4">
        <div className="grid grid-cols-2 gap-2 md:flex md:flex-wrap md:items-center">
          <div className="relative col-span-2">
            <Search className="text-muted-foreground absolute top-1/2 left-3 size-4 -translate-y-1/2" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Брэнд / нэр"
              aria-label="Бараа хайх"
              className="w-full pl-9 md:w-56"
            />
          </div>
          <Select
            value={gender}
            onValueChange={(v) => setGender(v as Gender | "all")}
          >
            <SelectTrigger className="w-full md:w-36" aria-label="Хүйс">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Бүх хүйс</SelectItem>
              {GENDERS.map((g) => (
                <SelectItem key={g} value={g}>
                  {GENDER_LABEL[g]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Combobox
            items={brandItems}
            value={brand}
            onValueChange={(v: string | null) => setBrand(v ?? ALL_BRANDS)}
            itemToStringLabel={(b: string) =>
              b === ALL_BRANDS ? "Бүх брэнд" : b
            }
          >
            <ComboboxTrigger className="w-full md:w-44" aria-label="Брэнд">
              <ComboboxValue />
            </ComboboxTrigger>
            <ComboboxContent>
              <ComboboxInput placeholder="Брэнд хайх" aria-label="Брэнд хайх" />
              <ComboboxScroll>
                <ComboboxEmpty>Олдсонгүй.</ComboboxEmpty>
                <ComboboxList>
                  {(b: string) => (
                    <ComboboxItem key={b} value={b}>
                      {b === ALL_BRANDS ? "Бүх брэнд" : b}
                    </ComboboxItem>
                  )}
                </ComboboxList>
              </ComboboxScroll>
            </ComboboxContent>
          </Combobox>
          <Select value={filter} onValueChange={(v) => setFilter(v as Filter)}>
            <SelectTrigger className="w-full md:w-48" aria-label="Шүүлтүүр">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Бүх бараа</SelectItem>
              <SelectItem value="selected">
                Сонгосон ({selected.size})
              </SelectItem>
              <SelectItem value="custom">
                Тусдаа хувьтай ({customCount})
              </SelectItem>
              <SelectItem value="free">Өөр хямдралгүй</SelectItem>
            </SelectContent>
          </Select>
          <div className="col-span-2 flex items-center gap-2 md:flex-1">
            {filtered && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setQ("");
                  setGender("all");
                  setBrand(ALL_BRANDS);
                  setFilter("all");
                }}
              >
                <X />
                Цэвэрлэх
              </Button>
            )}
            <span className="text-muted-foreground ml-auto text-sm tabular-nums">
              {selected.size} сонгосон
              {customCount > 0 && ` · ${customCount} тусдаа хувьтай`}
            </span>
          </div>
        </div>
        <p className="text-destructive text-sm empty:hidden" aria-live="polite">
          {err(errors.products)}
        </p>

        <div className="overflow-x-auto rounded-lg">
          <table className="w-full text-sm md:min-w-180">
            <thead className="bg-muted/50 text-muted-foreground text-left text-xs max-md:flex max-md:items-center">
              <tr className="max-md:flex max-md:w-full max-md:items-center">
                <th scope="col" className="w-10 px-3 py-2">
                  <Checkbox
                    aria-label="Харагдаж буй бүх барааг сонгох"
                    checked={allVisibleSelected}
                    onCheckedChange={toggleAll}
                  />
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  Бүгд ({visible.length})
                </th>
                {ML_SIZES.map((ml) => (
                  <th
                    key={ml}
                    scope="col"
                    className="w-28 px-3 py-2 text-right font-medium max-md:hidden"
                  >
                    {ml}ml
                  </th>
                ))}
                <th scope="col" className="w-56 px-3 py-2 max-md:hidden">
                  <span className="sr-only">Үйлдэл</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {visible.map((p) => {
                const owner = blockedBy[p.id];
                const isSelected = selected.has(p.id);
                // Өөр хямдралд байгаа, сонгоогүй бараа — харагдах ч сонгогдохгүй.
                const disabled = Boolean(owner) && !isSelected;
                const clash = isSelected && isClash(p.id);
                const own = isSelected ? ownRaw[p.id] : undefined;
                const draft = isSelected ? drafts[p.id] : undefined;
                const draftPcts = draft
                  ? validPcts(draft, BULK_SALE_MAX_PCT)
                  : undefined;
                const rowPcts = pctsOf(p.id);
                const prices = sellablePrices(p);
                const problem = rowError(p.id);
                return (
                  <tr
                    key={p.id}
                    data-row-error={problem ? "" : undefined}
                    className={cn(
                      "even:bg-muted/40 max-md:flex max-md:flex-wrap max-md:py-1",
                      disabled ? "text-muted-foreground" : "cursor-pointer",
                      isSelected && "bg-primary/10 even:bg-primary/10",
                      problem && "bg-destructive/10 even:bg-destructive/10",
                    )}
                    aria-disabled={disabled || undefined}
                    onClick={() => !disabled && toggle(p.id)}
                  >
                    <td className="w-10 px-3 py-2 align-middle max-md:flex-none max-md:pr-0">
                      <Checkbox
                        aria-label={`${p.name} сонгох`}
                        checked={isSelected}
                        disabled={disabled}
                        onClick={(e) => e.stopPropagation()}
                        onCheckedChange={() => toggle(p.id)}
                      />
                    </td>
                    <td className="px-3 py-2 align-middle max-md:min-w-0 max-md:flex-1 max-md:basis-[calc(100%-2.5rem)]">
                      <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1 font-medium">
                        {p.name}
                        {(own || draft) && (
                          <Badge variant="secondary" className="font-normal">
                            Тусдаа хувь
                          </Badge>
                        )}
                        {owner && (
                          <span
                            className={cn(
                              "text-xs font-normal",
                              clash
                                ? "text-destructive"
                                : "text-muted-foreground",
                            )}
                          >
                            — «{owner}»
                          </span>
                        )}
                      </div>
                      <div className="text-muted-foreground text-xs">
                        {p.brand} · {GENDER_LABEL[p.gender]}
                      </div>
                      {problem && (
                        <p className="text-destructive mt-1 text-xs">
                          {problem}
                        </p>
                      )}
                    </td>
                    {ML_SIZES.map((ml) => {
                      const price = prices.get(ml);
                      const pct = isSelected ? rowPcts[String(ml)] : undefined;
                      return (
                        <td
                          key={ml}
                          className={cn(
                            "px-3 py-2 text-right align-middle text-xs tabular-nums max-md:px-2 max-md:text-left",
                            draft ? "max-md:basis-1/2" : "max-md:basis-1/4",
                          )}
                        >
                          <span className="text-muted-foreground block md:hidden">
                            {ml}ml
                          </span>
                          {price == null ? (
                            <span
                              className="text-muted-foreground"
                              title="Энэ хэмжээ зарагддаггүй"
                            >
                              —
                            </span>
                          ) : draft ? (
                            <OwnPctCell
                              id={ownInputId(p.id, ml)}
                              label={`${p.name} ${ml}ml хувь`}
                              raw={draft[String(ml)] ?? ""}
                              price={price}
                              pct={draftPcts?.[String(ml)]}
                              invalid={
                                Boolean(draftErr[p.id]) &&
                                isTooHigh(draft[String(ml)])
                              }
                              onChange={(v) => setDraft(p.id, ml, v)}
                              onEnter={() => applyDraft(p)}
                              onEscape={() => cancelDraft(p.id)}
                            />
                          ) : (
                            <PriceCell price={price} pct={pct} />
                          )}
                        </td>
                      );
                    })}
                    <td className="px-3 py-2 text-right align-middle max-md:basis-full max-md:text-left">
                      {isSelected && (
                        <div
                          className={cn(
                            "flex flex-wrap gap-1 md:justify-end",
                            draft &&
                              "md:ml-auto md:w-40 md:flex-col md:items-stretch",
                            !draft && "md:flex-nowrap",
                          )}
                          onClick={(e) => e.stopPropagation()}
                        >
                          {draft ? (
                            <>
                              <Button
                                type="button"
                                size="sm"
                                className="h-11 md:h-8"
                                onClick={() => applyDraft(p)}
                              >
                                <Check className="size-3.5" />
                                Хэрэглэх
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="text-muted-foreground h-11 md:h-8"
                                onClick={() => cancelDraft(p.id)}
                              >
                                Болих
                              </Button>
                            </>
                          ) : own ? (
                            <>
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                className="h-11 md:h-8"
                                onClick={() => startOwn(p)}
                              >
                                <Pencil className="size-3.5" />
                                Засах
                              </Button>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="text-muted-foreground h-11 md:h-8"
                                aria-label="Ерөнхий хувь руу"
                                title="Ерөнхий хувь руу буцаах"
                                onClick={() => clearOwn(p)}
                              >
                                <RotateCcw className="size-3.5" />
                                Ерөнхий хувь
                              </Button>
                            </>
                          ) : (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-11 max-md:w-full md:h-8"
                              onClick={() => startOwn(p)}
                            >
                              <SlidersHorizontal className="size-3.5" />
                              Хувь өөрчлөх
                            </Button>
                          )}
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Доод action bar — бараа олон (88+) тул жагсаалтын төгсгөлд биш,
          дэлгэцэд наалдаж үргэлж харагдана (арга хэмжээний студитэй ижил хэв
          маяг, event-studio.tsx). */}
      <div
        role="toolbar"
        aria-label="Хямдралын үйлдэл"
        className="bg-card/85 shadow-lift sticky bottom-4 z-30 flex flex-wrap items-center gap-2 rounded-2xl p-2 backdrop-blur"
      >
        <span className="text-muted-foreground px-2 text-sm tabular-nums">
          {selected.size} бараа сонгосон
        </span>
        {showErrors && hasError && (
          <button
            type="button"
            className="text-destructive px-2 text-sm underline-offset-4 hover:underline"
            onClick={focusFirstError}
          >
            Алдаатай талбар байна
          </button>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {!isNew && !isUnnamed && initial.phase === "active" && (
            <Button variant="outline" onClick={endNow}>
              <Square className="size-4" />
              Одоо дуусгах
            </Button>
          )}
          {!isNew && !isUnnamed && (
            <Button
              variant="ghost"
              className="text-destructive"
              onClick={remove}
            >
              <Trash2 className="size-4" />
              Устгах
            </Button>
          )}
          <LoadingButton loading={saving} onClick={save}>
            {isNew ? "Хямдрал үүсгэх" : "Хадгалах"}
          </LoadingButton>
        </div>
      </div>
    </div>
  );
}

function ownInputId(productId: string, ml: number) {
  return `own-pct-${productId}-${ml}`;
}

/** Хувийн input — бүхэл тоо, `%` дагавартай. */
function PctInput({
  value,
  onChange,
  invalid,
  className,
  placeholder = "—",
  onKeyDown,
  ...props
}: {
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  className?: string;
  placeholder?: string;
} & Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "className"
>) {
  return (
    <Input
      type="number"
      inputMode="numeric"
      min={1}
      max={BULK_SALE_MAX_PCT}
      placeholder={placeholder}
      aria-invalid={invalid || undefined}
      className={cn(
        "h-11 w-full [appearance:textfield] tabular-nums md:h-9 [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
        invalid && "ring-destructive ring-2",
        className,
      )}
      value={value}
      onKeyDown={(e) => {
        digitsOnly(e);
        onKeyDown?.(e);
      }}
      onChange={(e) => onChange(e.target.value)}
      {...props}
    />
  );
}

/** Энгийн мөрийн үнэ: хямдралтай бол шинэ үнэ дээр, хуучин нь доор зураастай. */
function PriceCell({ price, pct }: { price: number; pct?: number }) {
  if (!pct) return <span>{formatPrice(price)}</span>;
  return (
    <>
      <span className="text-foreground block font-semibold">
        <span className="text-muted-foreground mr-1 text-[11px] font-normal">
          −{pct}%
        </span>
        {formatPrice(bulkSalePrice(price, pct))}
      </span>
      <span className="text-muted-foreground block line-through">
        {formatPrice(price)}
      </span>
    </>
  );
}

/**
 * Тусдаа хувь засах үеийн нэг хэмжээ (0204): үндсэн үнэ, хувь, үр дүнгийн
 * үнэ. Хоосон хэмжээ хямдрахгүй (ерөнхий хувиас удамшихгүй). Enter =
 * «Хэрэглэх», Esc = «Болих». Мөр дээр дарахад сонголт солигддог тул энд
 * дарсныг дээш дамжуулахгүй.
 */
function OwnPctCell({
  id,
  label,
  raw,
  price,
  pct,
  invalid,
  onChange,
  onEnter,
  onEscape,
}: {
  id: string;
  label: string;
  raw: string;
  price: number;
  pct?: number;
  invalid: boolean;
  onChange: (value: string) => void;
  onEnter: () => void;
  onEscape: () => void;
}) {
  return (
    <div
      className="space-y-1 md:ml-auto md:w-20 md:text-center"
      onClick={(e) => e.stopPropagation()}
    >
      <span className="text-muted-foreground block">{formatPrice(price)}</span>
      <PctInput
        id={id}
        aria-label={label}
        value={raw}
        invalid={invalid}
        className="text-center md:mx-auto md:h-8 md:w-16"
        onChange={onChange}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            onEnter();
          } else if (e.key === "Escape") onEscape();
        }}
      />
      {pct ? (
        <span className="text-foreground block font-semibold">
          {formatPrice(bulkSalePrice(price, pct))}
        </span>
      ) : (
        <span className="text-muted-foreground block">хямдрахгүй</span>
      )}
    </div>
  );
}
