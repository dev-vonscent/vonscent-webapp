import type { ProductDetail } from "@/lib/types";
import { GENDER_LABEL, SEASON_LABEL, SILLAGE_LABEL } from "@/lib/constants";

/**
 * «Барааны мэдээлэл» — брэнд, төрөл, хүйс, барилт, тархалт, мөр, гарал,
 * он, үнэрийн төрөл, улирал. Барааны хуудас ба бүтэн / үлдэгдэлтэй шилний
 * хуудас (`/extras/[slug]`) хоёулаа энийг харуулна — нэг л хэлбэр.
 */
export function ProductInfoRows({
  product,
  familyLabels,
  showBrand = true,
}: {
  product: Pick<
    ProductDetail,
    | "brand"
    | "concentration"
    | "gender"
    | "longevity"
    | "projection"
    | "sillage"
    | "originCountry"
    | "releaseYear"
    | "seasons"
  >;
  /** Админы `scent_families`-ийн нэр (устгагдсан бол slug). */
  familyLabels: string[];
  /** Шилний хуудас: брэнд гарчгийн дээр аль хэдийн байна — давтахгүй. */
  showBrand?: boolean;
}) {
  return (
    <dl className="space-y-1.5">
      {showBrand && <Row label="Брэнд" value={product.brand} />}
      <Row label="Төрөл" value={product.concentration} />
      <Row label="Хүйс" value={GENDER_LABEL[product.gender]} />
      {/* Үнэр барилт (0083) — админ гараар бичсэн үед л гарна.
          Хоосон утгыг «мэдэгдэхгүй» болгож дүүргэхгүй: бичээгүй
          мөр огт байхгүй нь худал баталгаанаас дээр. */}
      {product.longevity && (
        <Row label="Үнэр барилт" value={product.longevity} />
      )}
      {/* Тархалт (projection, 0224) — админ тоогоор (метр) бичсэн үед л
          гарна. Мөр (sillage, 0078) — quiz-ийн эрчим, бүх бараанд
          утгатай тул үргэлж гарна. Шошго нь хэрэглэгчид ойлгомжтой
          үг; админд «Үнэрийн тархалт / мөр». */}
      {product.projection && (
        <Row label="Үнэр тархах зай" value={`${product.projection} метр`} />
      )}
      <Row label="Үнэрийн мөр" value={SILLAGE_LABEL[product.sillage]} />
      {product.originCountry && (
        <Row label="Гарал үүсэл" value={product.originCountry} />
      )}
      {product.releaseYear && (
        <Row label="Гарсан он" value={String(product.releaseYear)} />
      )}
      {familyLabels.length > 0 && (
        <Row label="Үнэрийн төрөл" value={familyLabels.join(", ")} />
      )}
      {product.seasons.length > 0 && (
        <Row
          label="Улирал"
          value={product.seasons.map((s) => SEASON_LABEL[s]).join(", ")}
        />
      )}
    </dl>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4 text-sm">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium">{value}</dd>
    </div>
  );
}
