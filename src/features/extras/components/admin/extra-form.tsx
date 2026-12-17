"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { LoadingButton } from "@/components/shared/loading-button";
import { BrandSelect } from "@/features/admin/components/brand-select";
import type {
  BrandOption,
  ConcentrationOption,
  ScentFamilyOption,
} from "@/lib/types";
import { adminFetch } from "@/features/admin/lib/mutate";
import { toast } from "@/lib/toast";
import {
  extraSaveSchema,
  EXTRA_DESCRIPTION_MAX,
} from "@/lib/validators/extras";
import type {
  AdminExtra,
  ExtraCategory,
  ExtraMode,
  VialOption,
} from "../../types";
import { bottleKind, isCostless } from "../../lib/bottle-kind";
import { CONDITION_FIELDS } from "../../lib/condition";
import { draftMissing } from "../../lib/readiness";
import { ExtraCard } from "../extra-card";
import {
  draftOf,
  emptyDraft,
  relistDraft,
  toSavePayload,
  type ExtraDraft,
  type ScentDraft,
  type SealedSource,
} from "./extra-draft";
import { SealedScentFields } from "./sealed-scent-fields";
import { ExtraImagesField } from "./extra-images-field";
import { ExtraLeftoverFields, leftoverMaxMl } from "./extra-leftover-fields";
import {
  ExtraLocalVariants,
  type LocalVariantKind,
} from "./extra-local-variants";
import { ExtraPublishPanel } from "./extra-publish-panel";
import { ExtraVialVariants } from "./extra-vial-variants";
import { LeftoverPerfumePicker } from "./leftover-perfume-picker";

const SECTION_TITLE: Record<ExtraDraft["mode"], string> = {
  local_quantity: "Хувилбар",
  shared_vial: "Сав ба үнэ",
  leftover_liquid: "Шил",
};

/** Zod-ийн алдааг `variants.0.price` маягийн түлхүүрээр. */
function issuesByPath(
  issues: { path: (string | number)[]; message: string }[],
) {
  const out: Record<string, string> = {};
  for (const i of issues) {
    const key = i.path.join(".");
    out[key] ??= i.message;
  }
  return out;
}

/** Маягтаас дэлгүүрийн карт — «Дэлгүүрт ингэж харагдана». */
function previewOf(d: ExtraDraft, category: ExtraCategory) {
  const priced = (p: string) => Number(p.replace(/[\s,]/g, ""));
  const prices =
    d.mode === "leftover_liquid"
      ? [priced(d.leftoverPrice)]
      : d.variants.filter((v) => v.isActive).map((v) => priced(v.price));
  const valid = prices.filter((n) => Number.isFinite(n) && n > 0);
  return {
    id: "preview",
    slug: "preview",
    name: d.name.trim() || "Барааны нэр",
    categoryName: category.name,
    categorySlug: category.slug,
    mode: d.mode,
    image: d.images[0] ?? d.leftover?.productImage ?? null,
    fromPrice: valid.length ? Math.min(...valid) : 0,
    soldOut: false,
    leftover: d.leftover
      ? {
          brand: d.leftover.productBrand,
          productName: d.leftover.productName,
          remainingMl: Number(d.leftover.remainingMl) || 0,
          fullMl: Number(d.leftover.fullMl) || 0,
        }
      : null,
    perfume: d.leftover
      ? { brand: d.leftover.productBrand, name: d.leftover.productName }
      : d.source === "custom"
        ? d.scent?.brand.trim()
          ? { brand: d.scent.brand.trim(), name: d.name }
          : null
        : d.perfume
          ? { brand: d.perfume.brand, name: d.perfume.name }
          : null,
    bottleMl: Number(d.bottleMl) > 0 ? Number(d.bottleMl) : null,
    stock: null,
    notice: "",
    requiresConsent: false,
  };
}

/**
 * Нэмэлт барааны маягт — горим бүр өөрийн урсгалтай (plan §7.2). Админ аль
 * тоо жинхэнэ нөөц болохыг бодох шаардлагагүй: энгийн бараанд тоо, грамын
 * савд зөвхөн үнэ, үлдэгдэлтэй шилэнд ml.
 */
export function ExtraForm({
  category,
  mode,
  source,
  extra,
  relistFrom,
  vials,
  brands = [],
  concentrations = [],
  families = [],
}: {
  category: ExtraCategory;
  /** Шинэ бүтэн үнэртэн: каталогийн эсэх (эхний алхмаас). */
  source?: SealedSource;
  /** Каталогт байхгүй бүтэн үнэртний сонголтууд. */
  brands?: BrandOption[];
  concentrations?: ConcentrationOption[];
  families?: ScentFamilyOption[];
  /** Зарагдсан үлдэгдэлтэй шилээс «Дахин нийтлэх» — хадгалсны дараа архивлана. */
  relistFrom?: AdminExtra | null;
  /** Шинэ барааны горим — «Шилтэй ус»-д ангиллаас биш сонголтоос. */
  mode?: ExtraMode;
  /** null = шинэ бараа. */
  extra: AdminExtra | null;
  vials: VialOption[];
}) {
  const router = useRouter();
  const initial = React.useMemo(
    () =>
      extra
        ? draftOf(extra)
        : relistFrom
          ? relistDraft(relistFrom)
          : emptyDraft(mode ?? category.modes[0]!.mode, source ?? null),
    [extra, relistFrom, mode, source, category.modes],
  );
  const [draft, setDraft] = React.useState<ExtraDraft>(initial);
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [saving, setSaving] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const messageRef = React.useRef<HTMLParagraphElement>(null);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);
  const savedVariants = React.useMemo(
    () => new Map((extra?.variants ?? []).map((v) => [v.id, v])),
    [extra],
  );
  const missing = draftMissing(draft, vials);
  const patch = (p: Partial<ExtraDraft>) => setDraft((d) => ({ ...d, ...p }));
  const patchScent = (p: Partial<ScentDraft>) =>
    setDraft((d) => (d.scent ? { ...d, scent: { ...d.scent, ...p } } : d));
  const custom = draft.source === "custom";

  React.useEffect(() => {
    if (message) messageRef.current?.focus();
  }, [message]);

  /** Хадгална; амжилттай бол барааны id. */
  async function save(): Promise<string | null> {
    setMessage(null);
    const parsed = extraSaveSchema.safeParse(
      toSavePayload(draft, {
        bottle: category.slug === "empty-bottle" || category.slug === "bottled",
      }),
    );
    let found = parsed.success ? {} : issuesByPath(parsed.error.issues);
    if (
      draft.mode === "leftover_liquid" &&
      draft.leftover &&
      Number(draft.leftover.remainingMl) >
        leftoverMaxMl(draft.leftover, extra?.leftover ?? null)
    ) {
      found = { ...found, remainingMl: found.remainingMl ?? "" };
    }
    setErrors(found);
    if (!parsed.success || Object.keys(found).length > 0) {
      setMessage(
        "Маягтад алдаа байна — улаанаар тэмдэглэсэн талбаруудыг засна уу.",
      );
      return null;
    }
    setSaving(true);
    const res = extra
      ? await adminFetch<{ id: string }>(`/api/admin/extras/${extra.id}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(parsed.data),
        })
      : await adminFetch<{ id: string }>("/api/admin/extras", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ categoryId: category.id, extra: parsed.data }),
        });
    setSaving(false);
    if (!res.ok) {
      setMessage(res.error);
      return null;
    }
    if (!extra && relistFrom && relistFrom.status !== "archived") {
      // Хуучин (зарагдсан) шил дэлгүүрээс гарна; борлуулалтын түүх үлдэнэ.
      await adminFetch(`/api/admin/extras/${relistFrom.id}/status`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: "archived" }),
      });
    }
    toast.success(
      extra ? "Хадгалагдлаа" : "Бараа нэмэгдлээ — ноорог хэлбэрээр",
    );
    if (!extra) {
      router.replace(`/admin/extras/${res.data.id}`);
    } else {
      router.refresh();
    }
    return res.data.id;
  }

  const preview = previewOf(draft, category);
  const kind = bottleKind(category.slug, draft.mode);

  /**
   * Хоосон / бүтэн шил: «Аль үнэртний шил вэ?» — холбоос хадгалагдана
   * (0159): дэлгүүрт үнэртний хуудас руу холбоос, бүтэн шилэнд тайлбар,
   * ноот. Сонгоход хоосон талбаруудыг (нэр, савны хэмжээ, зураг) бөглөнө.
   */
  async function fillFromPerfume(id: string) {
    const res = await adminFetch<{
      name: string;
      brand: string;
      bottleMl: number;
      image: string | null;
    }>(`/api/admin/extras/perfume/${id}`);
    if (!res.ok) return;
    const p = res.data;
    setDraft((d) => ({
      ...d,
      name: d.name.trim() ? d.name : `${p.brand} ${p.name}`,
      bottleMl:
        d.bottleMl.trim() || !p.bottleMl ? d.bottleMl : String(p.bottleMl),
      images: d.images.length || !p.image ? d.images : [p.image],
    }));
  }
  // Хоосон шил ба «Шилтэй ус»-ны бүтэн шил — ганц, нэргүй мөр (0227).
  const variantKind: LocalVariantKind =
    category.slug === "empty-bottle" || category.slug === "bottled"
      ? "bottle"
      : category.slug === "gift-box"
        ? "gift"
        : "plain";

  const stockCard = (
    <Card>
      <CardContent className="space-y-4 p-4 sm:p-6">
        <h2 className="font-medium">
          {/* Шил ганц мөртэй — «Хувилбар» биш. */}
          {variantKind === "bottle" ? "Үнэ ба нөөц" : SECTION_TITLE[draft.mode]}
        </h2>
        {draft.mode === "local_quantity" && (
          <ExtraLocalVariants
            kind={variantKind}
            costless={isCostless(kind)}
            productName={draft.name || category.name}
            variants={draft.variants}
            saved={savedVariants}
            errors={errors}
            onChange={(variants) => patch({ variants })}
          />
        )}
        {draft.mode === "shared_vial" && (
          <ExtraVialVariants
            vials={vials}
            variants={draft.variants}
            errors={errors}
            onChange={(variants) => patch({ variants })}
          />
        )}
        {draft.mode === "leftover_liquid" && (
          <ExtraLeftoverFields
            value={draft.leftover}
            price={draft.leftoverPrice}
            saved={extra?.leftover ?? null}
            errors={errors}
            onChange={(leftover) =>
              // Эх үнэртэн сонгогдоход хоосон нэрийг бөглөнө.
              setDraft((d) => ({
                ...d,
                leftover,
                name:
                  d.name.trim() || !leftover
                    ? d.name
                    : `${leftover.productBrand} ${leftover.productName}`,
              }))
            }
            onPriceChange={(leftoverPrice) => patch({ leftoverPrice })}
          />
        )}
      </CardContent>
    </Card>
  );

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      className="space-y-6"
    >
      {/* Хоёр багана xl-ээс: lg (1024) дээр хажуугийн цэс + 320px самбар
          маягтад ~380px л үлдээж хувилбарын хүснэгт эвдэрдэг байв. */}
      <div className="grid gap-6 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-6">
          {/* Үлдэгдэлтэй шил: эхлээд аль үнэртний шил — нэр нь түүнээс бөглөгдөнө. */}
          {draft.mode === "leftover_liquid" && stockCard}
          <Card>
            <CardContent className="space-y-4 p-4 sm:p-6">
              {custom && draft.scent && (
                <Field label="Брэнд" error={errors["scent.brand"]}>
                  <BrandSelect
                    brands={brands}
                    value={draft.scent.brand}
                    onChange={(brand) => patchScent({ brand })}
                  />
                </Field>
              )}
              {(kind === "empty" || (kind === "sealed" && !custom)) && (
                <PerfumeLink
                  kind={kind}
                  value={draft.perfume}
                  onChange={(perfume) => {
                    patch({ perfume });
                    if (perfume) void fillFromPerfume(perfume.id);
                  }}
                />
              )}
              <Field label="Нэр" error={errors["name"]}>
                <Input
                  value={draft.name}
                  maxLength={120}
                  placeholder={
                    custom
                      ? "Ж: Oud Wood"
                      : kind
                        ? "Ж: Dior Sauvage EDP"
                        : undefined
                  }
                  onChange={(e) => patch({ name: e.target.value })}
                />
              </Field>
              {/* Каталогт байхгүй үнэртэнд тайлбар биш — мэдээлэл, нот л. */}
              {!custom && (
                <Field label="Тайлбар" error={errors["description"]}>
                  <textarea
                    value={draft.description}
                    maxLength={EXTRA_DESCRIPTION_MAX}
                    rows={4}
                    onChange={(e) => patch({ description: e.target.value })}
                    className="bg-secondary field-edge w-full rounded-md px-3 py-2 text-base md:text-sm"
                  />
                </Field>
              )}
              {variantKind === "bottle" && draft.mode === "local_quantity" && (
                <Field
                  label="Бүтэн савны хэмжээ (ml)"
                  hint={(() => {
                    const ml =
                      Number(draft.bottleMl) > 0 ? draft.bottleMl : "100";
                    return kind === "empty"
                      ? `Дэлгүүрт «0/${ml}ml» гэж харагдана.`
                      : `Дэлгүүрт «${ml}/${ml}ml» гэж харагдана.`;
                  })()}
                  error={errors["bottleMl"]}
                >
                  <Input
                    inputMode="numeric"
                    autoComplete="off"
                    value={draft.bottleMl}
                    placeholder="100"
                    className="max-w-32 tabular-nums"
                    onChange={(e) => patch({ bottleMl: e.target.value })}
                  />
                </Field>
              )}
              {kind === "empty" && (
                // Тайлбар бичихийн оронд чагт (0227). Дэлгүүрт зөвхөн
                // чагтласан нь гарна — хэвийн шилэнд юу ч чагтлахгүй.
                <fieldset className="space-y-2">
                  <legend className="text-sm font-medium">Шилний нөхцөл</legend>
                  <p className="text-muted-foreground text-xs">
                    Хэвийн бол юу ч чагтлахгүй — чагтласан нь дэлгүүрт тэмдэг
                    болно.
                  </p>
                  <div className="flex flex-wrap gap-x-6 gap-y-1">
                    {CONDITION_FIELDS.map((f) => (
                      <label
                        key={f.key}
                        className="flex min-h-11 items-center gap-2 text-sm"
                        title={f.hint}
                      >
                        <Checkbox
                          checked={draft.condition[f.key]}
                          onCheckedChange={(c) =>
                            patch({
                              condition: {
                                ...draft.condition,
                                [f.key]: c === true,
                              },
                            })
                          }
                        />
                        {f.label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
            </CardContent>
          </Card>

          {/* Зураг тусдаа карт — нэр/тайлбар ба хувилбарын дунд. */}
          <Card>
            <CardContent className="space-y-3 p-4 sm:p-6">
              <div className="space-y-1">
                <h2 className="font-medium">Зураг</h2>
                <p className="text-muted-foreground text-xs">
                  {draft.mode === "leftover_liquid"
                    ? "Оруулаагүй бол эх үнэртний зураг харагдана."
                    : "Эхнийх нь картад гарна. Чирж дараалал солино."}
                </p>
              </div>
              <ExtraImagesField
                value={draft.images}
                onChange={(images) => patch({ images })}
                gridClassName="grid-cols-3 sm:grid-cols-5 xl:grid-cols-6"
              />
            </CardContent>
          </Card>

          {/* Каталогт байхгүй үнэртэн: заавал бөглөх үнэ, нөөц эхэнд —
              дараа нь заавал биш мэдээлэл, нот (урт маягтын доор нуугдахгүй). */}
          {custom && stockCard}
          {custom && draft.scent && (
            <SealedScentFields
              value={draft.scent}
              onChange={patchScent}
              concentrations={concentrations}
              families={families}
              errors={errors}
            />
          )}

          {draft.mode !== "leftover_liquid" && !custom && stockCard}
        </div>

        <aside className="grid content-start items-start gap-6 md:grid-cols-2 xl:grid-cols-1">
          <ExtraPublishPanel
            extra={extra}
            dirty={dirty}
            missing={missing}
            saving={saving}
            onSave={save}
          />
          <Card>
            <CardContent className="space-y-3 p-4 sm:p-6">
              <h2 className="font-medium">Дэлгүүрт ингэж харагдана</h2>
              <ExtraCard
                extra={preview}
                className="max-w-48 xl:max-w-none"
                sizes="(min-width: 1280px) 320px, 192px"
              />
            </CardContent>
          </Card>
        </aside>
      </div>

      {message && (
        <p
          ref={messageRef}
          role="alert"
          tabIndex={-1}
          className="bg-secondary rounded-md px-4 py-3 text-sm"
        >
          {message}
        </p>
      )}

      {/* Утсан дээр «Хадгалах» доод талд байнга (plan §7.2). */}
      <div className="bg-background/85 sticky bottom-0 -mx-4 flex items-center gap-3 px-4 py-3 backdrop-blur max-md:-mb-8 max-md:pb-[max(env(safe-area-inset-bottom),0.75rem)] md:static md:mx-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
        <LoadingButton
          loading={saving}
          type="submit"
          size="lg"
          className="flex-1 md:flex-none"
        >
          Хадгалах
        </LoadingButton>
        <Button asChild type="button" variant="secondary" size="lg">
          <Link href="/admin/extras">Болих</Link>
        </Button>
      </div>
    </form>
  );
}

/** Хоосон / бүтэн шилний «Аль үнэртний шил вэ?» (0159) — заавал биш. */
function PerfumeLink({
  kind,
  value,
  onChange,
}: {
  kind: "empty" | "sealed";
  value: { id: string; name: string; brand: string } | null;
  onChange: (next: { id: string; name: string; brand: string } | null) => void;
}) {
  return (
    <Field
      label={kind === "empty" ? "Аль үнэртний шил вэ?" : "Каталогийн үнэртэн"}
      hint={
        kind === "empty"
          ? "Заавал биш. Дэлгүүрт үнэртний хуудас руу холбоос гарна."
          : "Нот, мэдээлэл нь каталогийн үнэртнээс гарна."
      }
    >
      <LeftoverPerfumePicker
        value={value}
        onChange={(p) =>
          onChange(p ? { id: p.id, name: p.name, brand: p.brand } : null)
        }
      />
    </Field>
  );
}
