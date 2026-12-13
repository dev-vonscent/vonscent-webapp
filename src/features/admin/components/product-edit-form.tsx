"use client";

import { defaultVialStyle } from "@/lib/vials";
import { useFeatureFlag } from "@/components/feature-flags";
import {
  ASSIGNABLE_BOTTLE_STYLES,
  BOTTLE_STYLE_LABEL,
  isAssignableBottleStyle,
  type BottleStyle,
} from "@/lib/constants";
import type { Gender } from "@/db/types";
import * as React from "react";
import { InfoTip } from "@/components/shared/info-tip";
import { fieldErrorClass } from "@/components/ui/form-field";
import { useRouter, useSearchParams } from "next/navigation";
import { Minus, PackageCheck, Plus, Trash2 } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Field } from "@/components/ui/field";
import { adminFetch } from "@/features/admin/lib/mutate";
import { preventEnterSubmit } from "@/features/admin/lib/form-keys";
import { Button } from "@/components/ui/button";
import { LoadingButton } from "@/components/shared/loading-button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  FEATURED_LIMIT,
  GENDERS,
  GENDER_LABEL,
  ML_SIZES,
  SEASONS,
  SEASON_LABEL,
  SILLAGES,
  SILLAGE_LABEL,
  SILLAGE_HINT,
} from "@/lib/constants";
import type { ProductStatus, Sillage } from "@/lib/constants";
import { useConfirm } from "@/components/shared/confirm-dialog";
import { toast } from "@/lib/toast";
import {
  RETURN_PARAM,
  listHref,
  useUnsavedGuard,
} from "@/features/admin/lib/return-to";
import {
  EMPTY_SALE,
  VariantPriceTable,
  unpricedActiveSizes,
  type VariantDraft,
} from "./variant-price-table";
import { MultiCheck, useToggleList } from "./multi-check";
import { CustomTagField } from "./custom-tag-field";
import { DescriptionFields } from "./description-fields";
import { ProductImageStudio } from "./product-image-studio";
import { NoteTranslationPanel } from "./note-translation-panel";
import { NoteCheckPanel, replaceNoteInText } from "./note-check-panel";
import { BrandSelect } from "./brand-select";
import { ConcentrationSelect } from "./concentration-select";
import { StockAdjustDialog, type StockMode } from "./stock-adjust-dialog";
import { ProductStatusPicker } from "./product-status-picker";
import { useLaunchProduct } from "./use-launch-product";
import { isReadyToLaunch } from "@/features/admin/lib/product-status";
import type { AdminProduct } from "@/features/admin/api";
import type { CustomTagOption } from "@/features/taxonomy/api";
import type {
  BrandOption,
  ConcentrationOption,
  ScentFamilyOption,
} from "@/lib/types";

export function ProductEditForm({
  product,
  families,
  brands,
  concentrations,
  customTagPool = [],
  aiEnabled = false,
  untranslatedNotes = [],
  vialStyle = null,
}: {
  product: AdminProduct;
  families: ScentFamilyOption[];
  brands: BrandOption[];
  /** Админы удирддаг үнэртний төрлүүд (0085). */
  concentrations: ConcentrationOption[];
  customTagPool?: CustomTagOption[];
  /** `isImageGenConfigured` — server-only env, handed down by the page. */
  aiEnabled?: boolean;
  /** Хадгалсан нотуудаас англи нэргүй нь (0102) — зураг үүсгэхэд хэрэгтэй. */
  untranslatedNotes?: string[];
  /** Цутгах сав (0145); null = хүйсээр. */
  vialStyle?: BottleStyle | null;
}) {
  const router = useRouter();
  const params = useSearchParams();
  // «Цутгах сав» — савны тоон нөөц (vial_inventory) нээлттэй үед л.
  const vialsOn = useFeatureFlag("vial_inventory");
  // «Нот шалгах» (толь + ойролцоо нэр) нь нотын толь (0208) дээр тулгуурлана.
  const noteImagesOn = useFeatureFlag("note_images");
  const [noteCheckSignal, setNoteCheckSignal] = React.useState(0);
  // The list's own `?q/status/sort`, carried in so saving returns to the exact
  // view the operator was working through (return-to.ts).
  const backHref = listHref(params.get(RETURN_PARAM));
  const [confirm, confirmDialog] = useConfirm();
  const [busy, setBusy] = React.useState(false);
  // Амжилттай болсны дараа навигаци дуустал товч «бэлэн» рүү буцахгүй —
  // үгүй бол хэрэглэгч дуусаагүй гэж бодоод дахин дардаг.
  const [leaving, setLeaving] = React.useState(false);
  const pending = busy || leaving;
  const [msg, setMsg] = React.useState<string | null>(null);
  const [showVariantErrors, setShowVariantErrors] = React.useState(false);
  const [dirty, setDirty] = React.useState(false);
  const errorRef = React.useRef<HTMLParagraphElement | null>(null);
  const [nameError, setNameError] = React.useState<string>();
  const nameRef = React.useRef<HTMLInputElement>(null);
  const [form, setForm] = React.useState({
    name: product.name,
    brand: product.brand,
    gender: product.gender,
    concentration: product.concentration,
    sillage: product.sillage as string,
    longevity: product.longevity,
    description: product.description,
    notesDescription: product.notesDescription,
    usageDescription: product.usageDescription,
    notesTop: product.notesTop.join(", "),
    notesHeart: product.notesHeart.join(", "),
    notesBase: product.notesBase.join(", "),
    originCountry: product.originCountry ?? "",
    releaseYear: product.releaseYear ? String(product.releaseYear) : "",
    bottlePrice: String(product.bottlePrice),
    lowStockMl: String(product.lowStockMl),
    // Сонгох боломжгүй болсон өнгө (мөнгөлөг) → хүйсээр; хадгалахад цэвэрлэгдэнэ.
    vialStyle: isAssignableBottleStyle(vialStyle) ? vialStyle : "auto",
  });
  const [scentFamilies, rawToggleFamily] = useToggleList(product.scentFamilies);
  const [seasons, rawToggleSeason] = useToggleList(product.seasons, {
    exclusive: "all",
  });
  // Every store size gets a row — sizes the product doesn't sell yet start
  // inactive at 0₮, and saving them upserts the missing variant. (2ml is an
  // ordinary size like the rest, not a sample: the monthly 1ml gift is a
  // separate concept entirely.)
  const [variants, setVariants] = React.useState<VariantDraft[]>(() =>
    ML_SIZES.map((ml) => {
      const v = product.variants.find((x) => x.ml === ml);
      return v
        ? {
            ml,
            price: v.price,
            salePrice: v.salePrice,
            saleStartsAt: v.saleStartsAt,
            saleEndsAt: v.saleEndsAt,
            active: v.isActive,
          }
        : { ml, ...EMPTY_SALE, price: 0, active: false };
    }),
  );
  const [customTags, rawToggleCustomTag] = useToggleList(product.customTags);
  const [status, setStatus] = React.useState<ProductStatus>(product.status);
  const [comingSoonNote, setComingSoonNote] = React.useState(
    product.comingSoonNote ?? "",
  );
  const [isFeatured, setIsFeatured] = React.useState(product.isFeatured);
  const { launch, launching } = useLaunchProduct();
  const [stockMode, setStockMode] = React.useState<StockMode | null>(null);

  useUnsavedGuard(dirty);

  // Bring a rejection into view and announce it. Without this the message
  // renders far below the sticky footer the operator just pressed.
  React.useEffect(() => {
    if (!msg) return;
    errorRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    errorRef.current?.focus();
  }, [msg]);

  /** Every edit path has to mark the form dirty, or the guard lies. */
  function markDirty<T extends (...args: never[]) => void>(fn: T): T {
    return ((...args: Parameters<T>) => {
      setDirty(true);
      fn(...args);
    }) as T;
  }
  const toggleFamily = markDirty(rawToggleFamily);
  const toggleSeason = markDirty(rawToggleSeason);
  const toggleCustomTag = markDirty(rawToggleCustomTag);

  function set<K extends keyof typeof form>(k: K, v: string) {
    setDirty(true);
    setForm((f) => ({ ...f, [k]: v }));
  }

  /** «Болих» throws away ~30 fields, so it asks first once anything changed. */
  async function cancel() {
    if (dirty) {
      const ok = await confirm({
        title: "Хадгалаагүй өөрчлөлт байна",
        description:
          "Одоо гарвал энэ барааны хийсэн засвар бүрэн алдагдана. Гарах уу?",
        confirmLabel: "Гарах",
        cancelLabel: "Үргэлжлүүлэх",
        destructive: true,
      });
      if (!ok) return;
    }
    setLeaving(true);
    router.push(backHref);
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) {
      setNameError("Нэр оруулна уу.");
      nameRef.current?.focus();
      nameRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    // Төрлийг жагсаалтаас устгавал талбар хоосрох тул серверийн FK алдаа
    // хүлээхгүйгээр энд хэлнэ.
    if (!form.concentration.trim()) {
      setMsg("Үнэртний төрлөө сонгоно уу.");
      return;
    }
    // A ticked size with no price publishes a free decant against real ml
    // stock — refuse before the request, and point at the rows.
    const unpriced = unpricedActiveSizes(variants);
    if (unpriced.length > 0) {
      setShowVariantErrors(true);
      setMsg(
        `${unpriced.join(", ")}ml зарахаар тэмдэглэсэн ч үнэгүй байна. Үнэ оруулах эсвэл «Зарна»-г авна уу.`,
      );
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const res = await adminFetch<{ missing?: string[] }>(
        `/api/admin/products/${product.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: form.name,
            brand: form.brand,
            gender: form.gender,
            concentration: form.concentration,
            sillage: form.sillage,
            // Талбар харагдаагүй (туг хаалттай) бол хадгалсан өнгийг хөндөхгүй.
            ...(vialsOn
              ? {
                  vialStyle:
                    form.vialStyle === "auto"
                      ? null
                      : (form.vialStyle as BottleStyle),
                }
              : {}),
            longevity: form.longevity,
            scentFamilies,
            seasons,
            description: form.description,
            notesDescription: form.notesDescription,
            usageDescription: form.usageDescription,
            notesTop: split(form.notesTop),
            notesHeart: split(form.notesHeart),
            notesBase: split(form.notesBase),
            originCountry: form.originCountry || null,
            releaseYear: form.releaseYear ? Number(form.releaseYear) : null,
            bottlePrice: Number(form.bottlePrice),
            lowStockMl: Number(form.lowStockMl),
            variants,
            // Зөвхөн сольсон үед: хадгалах бүрт илгээвэл энэ хооронд өөр
            // дэлгэцээс гаргасан барааг хуучин төлөвөөр нь буцааж дарна.
            ...(status !== product.status && { status }),
            ...(status === "coming_soon" && { comingSoonNote }),
            isFeatured,
            customTags,
          }),
        },
      );
      if (res.ok) {
        setDirty(false);
        // Хадгалсан өөрчлөлт хэрэглэгчид шууд харагдана гэдгийг хэлнэ. Үнэ
        // сольсон эсэхээс үл хамаарна — нот, тайлбар засахад «Шинэ үнэ» гэх нь
        // төөрөгдүүлдэг (үнэ дан засах цонх: quick-price-dialog).
        toast.success(
          status === "active"
            ? `«${form.name}» хадгалагдлаа. Өөрчлөлт сайтад шууд харагдана.`
            : status === "coming_soon"
              ? `«${form.name}» хадгалагдлаа. Сайтад «Тун удахгүй» гэж харагдана, захиалах боломжгүй.`
              : `«${form.name}» хадгалагдлаа. Бараа сайтад харагдахгүй байна.`,
        );
        // `refresh()` нь `push()`-ээс ӨМНӨ: `staleTimes.dynamic` (next.config.ts)
        // client router cache-ийг 30 секунд санадаг тул үүнгүйгээр оператор
        // өөрийнхөө засварыг жагсаалтад хараагүй хэвээр буцна. `backHref` нь
        // шүүлттэй жагсаалтын URL — cache-ийн яг тэр л түлхүүр.
        setLeaving(true);
        router.refresh();
        router.push(backHref);
        return;
      }
      if (res.error === "NOTES_WITHOUT_IMAGE") {
        // Шинэ нотын зургийг админ «Нот шалгах»-аас оруулна (0208).
        setMsg(
          `Зураггүй шинэ нот: ${(res.data?.missing ?? []).join(", ")}. «Нот шалгах» хэсэгт зургийг нь оруулаад дахин хадгална уу.`,
        );
        setNoteCheckSignal((n) => n + 1);
        return;
      }
      // The server's reason, not a content-free "Алдаа гарлаа."
      setMsg(`Хадгалж чадсангүй: ${res.error}`);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    const ok = await confirm({
      title: `«${product.name}» барааг устгах уу?`,
      description:
        "Бараа, түүний ml багц, үлдэгдэл, зураг бүгд устна. Буцаах боломжгүй.",
      confirmLabel: "Устгах",
      destructive: true,
    });
    if (!ok) return;
    setBusy(true);
    try {
      const res = await adminFetch(`/api/admin/products/${product.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setDirty(false);
        toast.success(`«${product.name}» устгагдлаа.`);
        // Устгасны дараа энэ нь ялангуяа чухал: cache-тай жагсаалт нь устсан
        // барааг байгаа юм шиг харуулна (дээрх save-ийн тайлбарыг үзнэ үү).
        setLeaving(true);
        router.refresh();
        router.push(backHref);
        return;
      }
      setMsg(`Устгаж чадсангүй: ${res.error}`);
    } finally {
      setBusy(false);
    }
  }

  /**
   * Ус ирээд үлдэгдэл нэмсэн ч «Тун удахгүй» хэвээр — гаргахад бэлэн. Хуудасны
   * хамгийн дээр: нөөц нэмэх үеийн асуултад «Дараа» дарсныг энд л сануулна.
   * Товч нь зөвхөн «Таг ба төлөв» хэсэгт — хоёр газар байвал давхардана.
   */
  const ready = isReadyToLaunch({
    status: product.status,
    availableMl: product.availableMl,
  });

  async function launchNow() {
    if (await launch(product.id, product.name)) {
      // Дэлгэцийн сонголт ч дагана — үгүй бол дараагийн «Хадгалах» нь
      // хуучин «Тун удахгүй»-г илгээж, сервер ALREADY_LAUNCHED гэж татгалзана.
      setStatus("active");
    }
  }

  return (
    <form
      onSubmit={save}
      onKeyDown={preventEnterSubmit}
      noValidate
      className="space-y-6"
    >
      {confirmDialog}
      {ready && status === "coming_soon" && (
        <p className="bg-success/10 flex items-start gap-2 rounded-lg px-4 py-3 text-sm">
          <PackageCheck className="text-success mt-0.5 size-4 shrink-0" />
          <span>
            {product.availableMl}ml үлдэгдэлтэй — худалдаанд гаргахад бэлэн.
            Доорх «Таг ба төлөв» хэсгээс гаргана.
          </span>
        </p>
      )}
      {/* The picture leads: it is the one part of a product an operator comes
          back to edit on its own, and the AI controls belong beside the gallery
          they feed rather than in a dialog on another screen. */}
      <ProductImageStudio
        productId={product.id}
        initialImages={product.images.map((img) => ({
          id: img.id,
          url: img.url,
          alt: img.alt ?? "",
          visible: img.is_visible,
          cutoutUrl: img.cutout_url ?? null,
        }))}
        initialReference={product.referenceImageUrl}
        initialStatus={product.imageStatus}
        initialError={product.imageError}
        aiEnabled={aiEnabled}
      />

      <Card>
        <CardContent className="space-y-4 p-6">
          <h2 className="font-serif text-lg font-semibold">Үндсэн мэдээлэл</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Нэр" error={nameError}>
              <Input
                ref={nameRef}
                value={form.name}
                className={fieldErrorClass(nameError)}
                onChange={(e) => {
                  set("name", e.target.value);
                  setNameError(undefined);
                }}
              />
            </Field>
            <Field label="Брэнд">
              <BrandSelect
                brands={brands}
                value={form.brand}
                onChange={(v) => set("brand", v)}
              />
            </Field>
            <Field label="Хүйс">
              <Select
                value={form.gender}
                onValueChange={(v) => set("gender", v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {GENDERS.map((g) => (
                    <SelectItem key={g} value={g}>
                      {GENDER_LABEL[g]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Төрөл">
              <ConcentrationSelect
                options={concentrations}
                value={form.concentration}
                onChange={(v) => set("concentration", v)}
              />
            </Field>
            {vialsOn && (
              <Field
                label="Цутгах сав"
                hint="Декантыг аль өнгийн саванд цутгах вэ. Савны тоон нөөц энэ өнгөөр хасагдана."
              >
                <Select
                  value={form.vialStyle}
                  onValueChange={(v) => set("vialStyle", v)}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto">
                      Хүйсээр (
                      {
                        BOTTLE_STYLE_LABEL[
                          defaultVialStyle(form.gender as Gender)
                        ]
                      }
                      )
                    </SelectItem>
                    {ASSIGNABLE_BOTTLE_STYLES.map((s) => (
                      <SelectItem key={s} value={s}>
                        {BOTTLE_STYLE_LABEL[s]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}
            <Field
              label="Үнэртэх зай"
              hint={SILLAGE_HINT[form.sillage as Sillage]}
            >
              <Select
                value={form.sillage}
                onValueChange={(v) => set("sillage", v)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {SILLAGES.map((s) => (
                    <SelectItem key={s} value={s}>
                      {SILLAGE_LABEL[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            {/* Эрчим ба барилт хос: «хэр хол» ба «хэр удаан» гэсэн хоёр
                өөр асуулт тул зэрэгцүүлж тавьсан. Барилт нь хаалттай
                жагсаалтгүй — админ барааны бодит тайланг уншаад өөрөө бичнэ. */}
            <Field
              label="Үнэр барилт"
              hint="Ж: «4-6 цаг», «8+ цаг», «өдөржин». Хоосон орхивол дэлгүүрт харагдахгүй."
            >
              <Input
                value={form.longevity}
                maxLength={60}
                placeholder="4-6 цаг"
                onChange={(e) => set("longevity", e.target.value)}
              />
            </Field>
            <Field label="Гаргасан он">
              <Input
                type="number"
                value={form.releaseYear}
                onChange={(e) => set("releaseYear", e.target.value)}
              />
            </Field>
          </div>

          <MultiCheck
            label="Үнэрийн төрөл (олон сонголт)"
            options={families.map((f) => ({ value: f.slug, label: f.label }))}
            selected={scentFamilies}
            onToggle={toggleFamily}
            empty="Каталог → Үнэрийн төрөл хэсэгт эхлээд төрөл нэмнэ үү."
          />
          <MultiCheck
            label="Улирал (олон сонголт)"
            options={SEASONS.map((s) => ({ value: s, label: SEASON_LABEL[s] }))}
            selected={seasons}
            onToggle={toggleSeason}
          />
          <Field label="Гарал үүсэл (улс)">
            <Input
              value={form.originCountry}
              onChange={(e) => set("originCountry", e.target.value)}
            />
          </Field>
        </CardContent>
      </Card>

      <DescriptionFields
        value={form}
        onChange={(k, v) => set(k as keyof typeof form, v)}
      />

      <Card>
        <CardContent className="space-y-4 p-6">
          <h2 className="font-serif text-lg font-semibold">Үнэрийн нот</h2>
          <Field label="Дээд нот (таслалаар)">
            <Input
              value={form.notesTop}
              onChange={(e) => set("notesTop", e.target.value)}
            />
          </Field>
          <Field label="Зүрх нот">
            <Input
              value={form.notesHeart}
              onChange={(e) => set("notesHeart", e.target.value)}
            />
          </Field>
          <Field label="Суурь нот">
            <Input
              value={form.notesBase}
              onChange={(e) => set("notesBase", e.target.value)}
            />
          </Field>
          {noteImagesOn && (
            <NoteCheckPanel
              openSignal={noteCheckSignal}
              notes={[
                ...split(form.notesTop),
                ...split(form.notesHeart),
                ...split(form.notesBase),
              ]}
              onReplace={(from, to) => {
                setDirty(true);
                setForm((f) => ({
                  ...f,
                  notesTop: replaceNoteInText(f.notesTop, from, to),
                  notesHeart: replaceNoteInText(f.notesHeart, from, to),
                  notesBase: replaceNoteInText(f.notesBase, from, to),
                }));
              }}
            />
          )}
          <NoteTranslationPanel notes={untranslatedNotes} />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-6">
          <h2 className="font-serif text-lg font-semibold">Үнэ ба үлдэгдэл</h2>

          {variants.length > 0 && (
            <div className="space-y-2">
              <Label>Хэмжээ тус бүрийн үнэ</Label>
              <VariantPriceTable
                variants={variants}
                onChange={(v) => {
                  setDirty(true);
                  setVariants(v);
                }}
                showErrors={showVariantErrors}
                idPrefix={`edit-${product.id}`}
              />
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Эх савны үнэ (₮)">
              <Input
                type="number"
                value={form.bottlePrice}
                onChange={(e) => set("bottlePrice", e.target.value)}
              />
            </Field>
            <Field label="Доод хязгаар (ml)">
              <Input
                type="number"
                value={form.lowStockMl}
                onChange={(e) => set("lowStockMl", e.target.value)}
              />
            </Field>
            {/* Үлдэгдэл энэ формоор хадгалагдахгүй — restock_log-т шалтгаан,
                өртөгтэй мөр үлдэх ёстой тул нөөцийн цонхоор л өөрчлөгдөнө.
                Талбар шиг харагдуулбал оператор тоог нь засаад «Хадгалах»
                дарна, юу ч болохгүй. Тиймээс тоо + хоёр товч. */}
            <div className="space-y-1.5">
              <Label>Эх савны үлдэгдэл</Label>
              <div className="flex h-10 items-center gap-2">
                <span className="flex-1 text-lg font-semibold tabular-nums">
                  {product.onHandMl}ml
                </span>
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  aria-label="Үлдэгдэл хасах"
                  disabled={product.onHandMl - product.reservedMl <= 0}
                  onClick={() => setStockMode("correction")}
                >
                  <Minus className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  aria-label="Нөөц нэмэх"
                  onClick={() => setStockMode("restock")}
                >
                  <Plus className="size-4" />
                </Button>
              </div>
              {/* Жагсаалтын «Боломжит»-оос зөрөх цорын ганц шалтгаан. */}
              {product.reservedMl > 0 && (
                <p className="text-muted-foreground text-xs">
                  {product.reservedMl}ml нь захиалгад түгжигдсэн
                </p>
              )}
            </div>
          </div>
          {stockMode !== null && (
            <StockAdjustDialog
              open
              onOpenChange={(o) => !o && setStockMode(null)}
              mode={stockMode}
              productId={product.id}
              productLabel={`${product.brand} — ${product.name}`}
              onHandMl={product.onHandMl}
              reservedMl={product.reservedMl}
              productName={product.name}
              comingSoon={
                status === "coming_soon" && product.status === "coming_soon"
              }
              onLaunched={() => setStatus("active")}
            />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-6">
          <div className="flex items-center gap-1.5">
            <h2 className="font-serif text-lg font-semibold">Таг ба төлөв</h2>
            <InfoTip label="Тагийн тайлбар">
              Тагийг гараар тавихгүй, өөрөө шинэчлэгдэнэ: хамгийн сүүлд
              худалдаанд гарсан 12 ус «Шинэ», хамгийн их зарагдсан 12 ус
              «Эрэлттэй», аль нэг хэмжээндээ хямдралын үнэтэй ус «Хямдрал»
              болно.
            </InfoTip>
          </div>
          <ProductStatusPicker
            value={status}
            onChange={(v) => {
              setDirty(true);
              setStatus(v);
            }}
            launchedAt={product.launchedAt}
            note={comingSoonNote}
            onNoteChange={(v) => {
              setDirty(true);
              setComingSoonNote(v);
            }}
            // Сан дээр «Тун удахгүй» бөгөөд энд гаргаагүй бол: PATCH нь
            // `coming_soon → active`-ийг 409 болгодог тул сонголтыг хааж
            // launch endpoint-ийн товчийг харуулна.
            launch={
              product.status === "coming_soon" && status !== "active"
                ? { onLaunch: () => void launchNow(), launching }
                : undefined
            }
          />
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <Checkbox
              checked={isFeatured}
              onCheckedChange={(v) => {
                setDirty(true);
                setIsFeatured(Boolean(v));
              }}
            />
            <span>Онцлох бараа</span>
          </label>
          <p className="text-muted-foreground -mt-2 text-xs">
            Нүүрний «Онцлох»-д үнэртэн, багц нийлээд сүүлд онцлох болгосон{" "}
            {FEATURED_LIMIT} гарна. Хэтэрвэл хамгийн эрт онцлох болсон нь
            автоматаар хасагдана.
          </p>
          <CustomTagField
            pool={customTagPool}
            selected={customTags}
            onToggle={toggleCustomTag}
          />
        </CardContent>
      </Card>

      {msg && (
        // role="alert" so a save failure is announced, not just painted. The
        // ref is what brings it on screen: this sits ~2000px below the fold,
        // so a rejected save used to look like nothing had happened at all.
        <p
          ref={errorRef}
          role="alert"
          tabIndex={-1}
          className="bg-secondary rounded-md px-4 py-3 text-sm"
        >
          {msg}
        </p>
      )}

      {/* Sticky on a phone — see product-form.tsx. */}
      <div className="bg-background/85 sticky bottom-0 -mx-4 flex items-center justify-between gap-3 px-4 py-3 backdrop-blur max-md:-mb-8 max-md:pb-[max(env(safe-area-inset-bottom),0.75rem)] md:static md:mx-0 md:bg-transparent md:p-0 md:backdrop-blur-none">
        <div className="flex flex-1 gap-3 md:flex-none">
          <LoadingButton
            loading={pending}
            type="submit"
            size="lg"
            className="flex-1 md:flex-none"
          >
            Хадгалах
          </LoadingButton>
          <Button type="button" variant="secondary" size="lg" onClick={cancel}>
            Болих
          </Button>
        </div>
        <Button
          type="button"
          variant="ghost"
          onClick={remove}
          disabled={pending}
        >
          <Trash2 className="size-4" /> Устгах
        </Button>
      </div>
    </form>
  );
}

function split(s: string) {
  return s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}
