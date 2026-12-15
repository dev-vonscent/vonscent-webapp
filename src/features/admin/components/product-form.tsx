"use client";

import * as React from "react";
import { InfoTip } from "@/components/shared/info-tip";
import { fieldErrorClass } from "@/components/ui/form-field";
import { useRouter } from "next/navigation";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/field";
import { TipLabel } from "./tip-label";
import { MeterInput } from "./meter-input";
import { adminFetch } from "@/features/admin/lib/mutate";
import { preventEnterSubmit } from "@/features/admin/lib/form-keys";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { LoadingButton } from "@/components/shared/loading-button";
import { Checkbox } from "@/components/ui/checkbox";
import { Card, CardContent } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  VariantPriceTable,
  emptyVariants,
  unpricedActiveSizes,
  type VariantDraft,
} from "./variant-price-table";
import { MultiCheck, useToggleList } from "./multi-check";
import { CustomTagField } from "./custom-tag-field";
import { productErrorMessage } from "@/features/admin/lib/product-errors";
import { DescriptionFields } from "./description-fields";
import { type GalleryImage } from "./product-images";
import { ProductImageStudio } from "./product-image-studio";
import { BottleStylePicker } from "./bottle-style-picker";
import { NoteCheckPanel, replaceNoteInText } from "./note-check-panel";
import { BrandSelect } from "./brand-select";
import { ConcentrationSelect } from "./concentration-select";
import { ProductStatusPicker } from "./product-status-picker";
import {
  FEATURED_LIMIT,
  GENDERS,
  GENDER_LABEL,
  DEFAULT_CONCENTRATION,
  SEASONS,
  SEASON_LABEL,
  SILLAGES,
  SILLAGE_LABEL,
  DEFAULT_LOW_STOCK_ML,
  PRODUCT_STATUS_LABEL,
} from "@/lib/constants";
import type { BottleStyle, ProductStatus } from "@/lib/constants";
import type {
  BrandOption,
  ConcentrationOption,
  ScentFamilyOption,
} from "@/lib/types";
import type { CustomTagOption } from "@/features/taxonomy/api";

export function ProductForm({
  families,
  brands,
  concentrations,
  customTagPool = [],
  aiEnabled = false,
}: {
  families: ScentFamilyOption[];
  brands: BrandOption[];
  /** Админы удирддаг үнэртний төрлүүд (0085). */
  concentrations: ConcentrationOption[];
  customTagPool?: CustomTagOption[];
  /** `isImageGenConfigured` — server-only env, handed down by the page. */
  aiEnabled?: boolean;
}) {
  const router = useRouter();
  // «EDP» бол дэлгүүрийн хамгийн түгээмэл төрөл, гэхдээ админ түүнийг
  // жагсаалтаас хассан байж болох тул байгаа эсэхийг шалгана.
  const defaultConcentration =
    concentrations.find((c) => c.code === DEFAULT_CONCENTRATION)?.code ??
    concentrations[0]?.code ??
    DEFAULT_CONCENTRATION;
  const [submitting, setSubmitting] = React.useState(false);
  // Амжилттай болсны дараа навигаци дуустал товч «бэлэн» рүү буцахгүй —
  // үгүй бол хэрэглэгч дуусаагүй гэж бодоод дахин дардаг.
  const [leaving, setLeaving] = React.useState(false);
  const pending = submitting || leaving;
  const [result, setResult] = React.useState<string | null>(null);

  const [nameError, setNameError] = React.useState<string>();
  const nameRef = React.useRef<HTMLInputElement>(null);
  const [form, setForm] = React.useState({
    name: "",
    brand: "",
    gender: "unisex",
    concentration: defaultConcentration,
    // Үнэрийн хүч (0078) — quiz-ийн эрчмийн асуулт үүнийг уншина.
    sillage: "medium",
    // Үнэр барилт (0083) — чөлөөт текст, хоосон эхэлнэ.
    longevity: "",
    // Үнэрийн тархалт (0224) — чөлөөт текст, хоосон эхэлнэ.
    projection: "",
    notesTop: "",
    notesHeart: "",
    notesBase: "",
    description: "",
    notesDescription: "",
    usageDescription: "",
    originCountry: "",
    releaseYear: "",
    bottlePrice: "",
    onHandMl: "100",
    lowStockMl: String(DEFAULT_LOW_STOCK_ML),
  });

  const [variants, setVariants] = React.useState<VariantDraft[]>(emptyVariants);
  const [showVariantErrors, setShowVariantErrors] = React.useState(false);
  const [customTags, toggleCustomTag] = useToggleList([]);
  const [status, setStatus] = React.useState<ProductStatus>("active");
  const [comingSoonNote, setComingSoonNote] = React.useState("");
  const [isFeatured, setIsFeatured] = React.useState(false);
  const [scentFamilies, toggleFamily] = useToggleList([]);
  const [seasons, toggleSeason] = useToggleList(["all"], { exclusive: "all" });
  // Uploaded to a staging folder before the product row exists; the create
  // route attaches them to the new product.
  const [images, setImages] = React.useState<GalleryImage[]>([]);
  // The bottle photo the AI works from — staged the same way, but kept apart
  // from the gallery because customers never see it.
  // Choosing a reference *is* the intent to generate — there is no second
  // "and do it" checkbox to forget to tick.
  const [referenceUrl, setReferenceUrl] = React.useState<string | null>(null);
  // Галерейд нэмэх савны зураг — AI-тай бол 3 дахь, гараар бол хамгийн ард.
  const [bottleStyle, setBottleStyle] = React.useState<BottleStyle | null>(
    null,
  );

  // Сервер англи нэргүй нотоор хадгалахаас татгалзахад нэмэгдэнэ — «Нот
  // шалгах» самбар өөрөө нээгдэнэ.
  const [noteCheckSignal, setNoteCheckSignal] = React.useState(0);
  const notes = React.useMemo(
    () => ({
      top: splitNotes(form.notesTop),
      heart: splitNotes(form.notesHeart),
      base: splitNotes(form.notesBase),
    }),
    [form.notesTop, form.notesHeart, form.notesBase],
  );
  const allNotes = React.useMemo(
    () => [...notes.top, ...notes.heart, ...notes.base],
    [notes],
  );

  function set<K extends keyof typeof form>(key: K, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form.name.trim()) {
      setNameError("Нэр оруулна уу.");
      nameRef.current?.focus();
      nameRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
      return;
    }
    // A product with no picture at all is not sellable, and nothing downstream
    // can invent one — say so here rather than publishing an empty card.
    if (images.length === 0 && !referenceUrl) {
      setResult(
        "Зураг байхгүй байна. Галерейд зураг оруулах, эсвэл AI-д лавлах зураг өгнө үү.",
      );
      return;
    }
    // Төрлийг жагсаалтаас устгавал талбар хоосрох тул серверийн FK алдаа
    // хүлээхгүйгээр энд хэлнэ.
    if (!form.concentration.trim()) {
      setResult("Үнэртний төрлөө сонгоно уу.");
      return;
    }
    // Sizes now arrive unticked (variant-price-table.tsx), so a product can be
    // created with no size on sale at all — say so rather than publishing a
    // product nobody can buy.
    if (!variants.some((v) => v.active)) {
      setShowVariantErrors(true);
      setResult(
        "Ядаж нэг хэмжээг «Зарна» болгож, үнийг нь оруулна уу — эс бөгөөс энэ барааг хэн ч авч чадахгүй.",
      );
      return;
    }
    // A ticked size with no price would publish a free decant against real ml.
    const unpriced = unpricedActiveSizes(variants);
    if (unpriced.length > 0) {
      setShowVariantErrors(true);
      setResult(
        `${unpriced.join(", ")}ml зарахаар тэмдэглэсэн ч үнэгүй байна. Үнэ оруулах эсвэл «Зарна»-г авна уу.`,
      );
      return;
    }
    setSubmitting(true);
    setResult(null);
    try {
      const payload = {
        ...form,
        scentFamilies,
        seasons,
        variants,
        customTags,
        status,
        comingSoonNote: status === "coming_soon" ? comingSoonNote : null,
        isFeatured,
        referenceUrl,
        generateImage: Boolean(referenceUrl),
        bottleStyle,
        images: images.map((img) => ({
          url: img.url,
          alt: img.alt,
          visible: img.visible,
        })),
        releaseYear: form.releaseYear ? Number(form.releaseYear) : null,
        bottlePrice: Number(form.bottlePrice) || 0,
        onHandMl: Number(form.onHandMl),
        lowStockMl: Number(form.lowStockMl),
        notesTop: notes.top,
        notesHeart: notes.heart,
        notesBase: notes.base,
      };
      const res = await adminFetch<{
        status?: ProductStatus;
        missing?: string[];
      }>("/api/admin/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        // Сервер бодит төлөвийг буцаана — AI зураг хүлээж буй бараа сонголтоос
        // үл хамааран нуугдана, тэр тохиолдолд админд хэлэх ёстой.
        const saved = res.data?.status ?? status;
        toast.success(
          saved === "hidden" && status !== "hidden"
            ? referenceUrl && images.length === 0
              ? `«${form.name}» нэмэгдлээ. Зураг бэлэн болоогүй тул «Нуусан» төлөвөөр хадгаллаа — зураг гарсны дараа засах хуудаснаас «${PRODUCT_STATUS_LABEL[status]}» болгоно уу.`
              : `«${form.name}» нэмэгдсэн ч «Нуусан» төлөвтэй үлдлээ — засах хуудаснаас төлөвийг нь дахин сонгоно уу.`
            : saved === "coming_soon"
              ? `«${form.name}» нэмэгдлээ. Сайтад «Тун удахгүй» гэж харагдана, захиалах боломжгүй.`
              : `«${form.name}» нэмэгдлээ.`,
        );
        // `refresh()` нь `push()`-ээс ӨМНӨ байх ёстой. `staleTimes.dynamic`
        // (next.config.ts) нь client router cache-ийг 30 секунд санадаг тул
        // шинэ бараа нэмээд жагсаалт руу залхуу шилжвэл түүнийг эндээс
        // харагдахгүй. `refresh()` нь cache-ийг бүхэлд хүчингүй болгодог тул
        // үүний ДАРААХ push нь шинээр татна; дараа нь хийвэл хуучин жагсаалт
        // нэг хором харагдаад дараа нь залруулагдана.
        setLeaving(true);
        router.refresh();
        router.push("/admin/products");
      } else if (res.demo) {
        setResult(
          "Demo горим: Supabase холбогдсоны дараа бараа бодитоор хадгалагдана.",
        );
      } else if (res.error === "NOTES_WITHOUT_IMAGE") {
        // Шинэ нотын зургийг админ «Нот шалгах»-аас оруулна (0208).
        setResult(
          `Зураггүй шинэ нот: ${(res.data?.missing ?? []).join(", ")}. «Үнэрийн нот» хэсгийн «Нот шалгах»-д зургийг нь оруулаад дахин «Хадгалах» дарна уу.`,
        );
        setNoteCheckSignal((n) => n + 1);
      } else if (res.error === "NOTES_UNTRANSLATED") {
        // AI зураг хадгалмагц үүснэ — англи нэргүй нот түүнд орохгүй тул
        // эхлээд бөглүүлнэ.
        setResult(
          `Англи нэргүй нот байна: ${(res.data?.missing ?? []).join(", ")}. «Үнэрийн нот» хэсэгт англи нэрийг нь бөглөж хадгалаад, дахин «Хадгалах» дарна уу.`,
        );
        setNoteCheckSignal((n) => n + 1);
      } else {
        // "Алдаа гарлаа." after thirty filled fields tells the operator
        // nothing — pass the server's own reason through.
        setResult(productErrorMessage(res.error));
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      onKeyDown={preventEnterSubmit}
      noValidate
      className="space-y-6"
    >
      {/* First: the picture is what the operator has in hand when they start,
          and on the AI path it is what decides whether the product can even
          publish — so it leads the form rather than sitting between the notes
          and the price table. */}
      <ProductImageStudio
        aiEnabled={aiEnabled}
        onImagesChange={setImages}
        onReferenceChange={setReferenceUrl}
      />

      <Card>
        <CardContent className="space-y-4 p-6">
          <div className="flex items-center gap-1.5">
            <h2 className="font-serif text-lg font-semibold">Савны зураг</h2>
            <InfoTip label="Савны зургийн тайлбар">
              Сонгосон савны зураг галерейд нэмэгдэнэ: AI-аар зураг үүсгэвэл 3
              дахь зураг, гараар оруулсан бол хамгийн сүүлийн зураг болно.
            </InfoTip>
          </div>
          <BottleStylePicker value={bottleStyle} onChange={setBottleStyle} />
        </CardContent>
      </Card>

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
            <Field label="Үнэрийн мөр">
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
              label={
                <TipLabel tip="Ж: «4-6 цаг», «8+ цаг», «өдөржин». Хоосон орхивол дэлгүүрт харагдахгүй.">
                  Үнэр барилт
                </TipLabel>
              }
            >
              <Input
                value={form.longevity}
                maxLength={60}
                placeholder="4-6 цаг"
                onChange={(e) => set("longevity", e.target.value)}
              />
            </Field>
            {/* Үнэрийн тархалт (0224) — зөвхөн тоо (метр), «м»-ийг MeterInput харуулна.
                Хоосон бол дэлгүүрийн «Барааны мэдээлэл»-д мөр гарахгүй. */}
            <Field
              label={
                <TipLabel tip="Арьснаас хэр хол мэдрэгдэх вэ — метрээр, зөвхөн тоо. Ж: 1–2, 0.5. Хоосон орхивол дэлгүүрт харагдахгүй.">
                  Үнэрийн тархалт
                </TipLabel>
              }
            >
              <MeterInput
                value={form.projection}
                onChange={(v) => set("projection", v)}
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
              placeholder="Бергамот, Чинжүү"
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
          <NoteCheckPanel
            notes={allNotes}
            openSignal={noteCheckSignal}
            onReplace={(from, to) =>
              setForm((f) => ({
                ...f,
                notesTop: replaceNoteInText(f.notesTop, from, to),
                notesHeart: replaceNoteInText(f.notesHeart, from, to),
                notesBase: replaceNoteInText(f.notesBase, from, to),
              }))
            }
          />
        </CardContent>
      </Card>

      <Card>
        <CardContent className="space-y-4 p-6">
          <h2 className="font-serif text-lg font-semibold">Үнэ</h2>
          <VariantPriceTable
            variants={variants}
            onChange={setVariants}
            showErrors={showVariantErrors}
            idPrefix="new"
          />
          <Separator />
          <h2 className="font-serif text-lg font-semibold">
            Эх сав ба үлдэгдэл
          </h2>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Эх савны үнэ (₮)">
              <Input
                type="number"
                value={form.bottlePrice}
                onChange={(e) => set("bottlePrice", e.target.value)}
              />
            </Field>
            <Field
              label={
                <TipLabel
                  tip={
                    status === "coming_soon"
                      ? "Ус хараахан ирээгүй бол 0. Ирэхэд нь «Нөөц нэмэх»-ээр бүртгэвэл худалдаанд гаргах эсэхийг асууна."
                      : undefined
                  }
                >
                  Эх савны үлдэгдэл (ml)
                </TipLabel>
              }
            >
              <Input
                type="number"
                value={form.onHandMl}
                onChange={(e) => set("onHandMl", e.target.value)}
              />
            </Field>
            <Field label="Доод хязгаар (ml)">
              <Input
                type="number"
                value={form.lowStockMl}
                onChange={(e) => set("lowStockMl", e.target.value)}
              />
            </Field>
          </div>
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
            onChange={setStatus}
            note={comingSoonNote}
            onNoteChange={setComingSoonNote}
          />
          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <Checkbox
              checked={isFeatured}
              onCheckedChange={(v) => {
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

      {/* Үргэлж харагдах footer: ~30 талбарын доор байсан тул хадгалах гэж
          бүтэн формыг доош гүйлгэдэг байв. Алдааг товчны яг дээр нь харуулна —
          формын дунд гарвал админ анзаардаггүй. */}
      <div className="bg-background/90 sticky bottom-0 z-10 -mx-4 space-y-3 border-t px-4 py-3 backdrop-blur max-md:-mb-8 max-md:pb-[max(env(safe-area-inset-bottom),0.75rem)] lg:-mx-8 lg:px-8">
        {result && (
          // role="alert" so a save failure is announced, not just painted.
          <p
            role="alert"
            className="bg-destructive/10 text-destructive rounded-md px-4 py-3 text-sm"
          >
            {result}
          </p>
        )}
        <div className="flex gap-3">
          <LoadingButton
            loading={pending}
            type="submit"
            size="lg"
            className="flex-1 md:flex-none"
          >
            Бараа хадгалах
          </LoadingButton>
          <Button
            type="button"
            variant="secondary"
            size="lg"
            onClick={() => router.push("/admin/products")}
          >
            Болих
          </Button>
        </div>
      </div>
    </form>
  );
}

/** «Бергамот, Чинжүү» → ["Бергамот", "Чинжүү"]. */
function splitNotes(value: string): string[] {
  return value
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}
