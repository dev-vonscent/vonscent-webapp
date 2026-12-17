import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/shared/page-header";
import { isFeatureEnabled } from "@/lib/feature-flags";
import {
  getAdminExtra,
  getExtraCategories,
  getVialOptions,
} from "@/features/extras/admin-api";
import { ExtraForm } from "@/features/extras/components/admin/extra-form";
import { BOTTLE_KIND, bottleKind } from "@/features/extras/lib/bottle-kind";
import {
  getActiveBrands,
  getActiveConcentrations,
  getScentFamilies,
} from "@/features/taxonomy/api";

const STATUS: Record<string, string> = {
  draft: "Ноорог",
  published: "Нийтэлсэн",
  archived: "Архивласан",
};

export const dynamic = "force-dynamic";

export const metadata = { title: "Нэмэлт бараа засах" };

export default async function EditExtraPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  if (!(await isFeatureEnabled("extras_shop"))) notFound();
  const { id } = await params;
  const [extra, categories] = await Promise.all([
    getAdminExtra(id),
    getExtraCategories(),
  ]);
  const category = categories.find((c) => c.id === extra?.categoryId);
  if (!extra || !category) notFound();
  const vials = extra.mode === "shared_vial" ? await getVialOptions() : [];
  const kind = bottleKind(category.slug, extra.mode);
  // Каталогт байхгүй бүтэн үнэртэн (0230) — брэнд, мэдээллийн сонголтууд.
  const [brands, concentrations, families] =
    kind === "sealed" && !extra.perfume
      ? await Promise.all([
          getActiveBrands(),
          getActiveConcentrations(),
          getScentFamilies(),
        ])
      : [[], [], []];

  return (
    <div className="space-y-6">
      <Link
        href="/admin/extras"
        className="text-muted-foreground hover:text-foreground inline-flex items-center gap-1 text-sm"
      >
        <ArrowLeft className="size-4" /> Нэмэлт бараа
      </Link>
      {/* Төлөв гарчгийн хажууд — утсан дээр «Төлөв» карт бүх маягтын доор
          байдаг тул ноорог эсэх нь харагддаггүй байв. Шилний төрлийн
          тайлбар засахад ⓘ-д (шинээр нэмэхэд карт болж харагдана). */}
      <PageHeader
        title={extra.name}
        badge={
          <Badge variant={extra.status === "published" ? "new" : "secondary"}>
            {STATUS[extra.status]}
          </Badge>
        }
        tip={
          kind ? (
            <>
              <span className="font-medium">{BOTTLE_KIND[kind].title}.</span>{" "}
              {BOTTLE_KIND[kind].summary} {BOTTLE_KIND[kind].report}
            </>
          ) : undefined
        }
      />
      {/* Хадгалсны дараа серверийн шинэ өгөгдлөөр маягтыг дахин эхлүүлнэ;
          нөөцийн цонх (`updatedAt` нь хувилбарынх) маягтыг цэвэрлэхгүй. */}
      <ExtraForm
        key={extra.updatedAt}
        category={category}
        extra={extra}
        vials={vials}
        brands={brands}
        concentrations={concentrations}
        families={families}
      />
    </div>
  );
}
