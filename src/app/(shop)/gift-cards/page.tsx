import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MarkSeen } from "@/components/shared/mark-seen";
import { pageMetadata } from "@/lib/seo";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { getGiftCardDesigns } from "@/features/gift-cards/server";
import { GiftCardListCard } from "@/features/gift-cards/components/gift-card-list-card";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  ...pageMetadata("/gift-cards"),
  title: "Бэлгийн карт",
  description:
    "Хайртай хүндээ үнэрийн сонголтыг бэлэглээрэй — 100,000₮-өөс эхэлсэн бэлгийн карт, имэйлээр шууд очно.",
};

/**
 * «Бэлгийн карт» — загваруудын жагсаалт, барааны grid шиг. Card дээр дарахад
 * `/gift-cards/<id>` (дүн, мэндчилгээ, хүлээн авагч). Туг `gift_cards`
 * хаалттай бол 404.
 */
export default async function GiftCardsPage() {
  if (!(await isFeatureEnabled("gift_cards"))) notFound();
  const designs = await getGiftCardDesigns();
  if (designs.length === 0) notFound();
  return (
    <div className="mx-auto max-w-6xl px-4 pt-4 pb-10 md:px-8 md:py-12">
      <MarkSeen seenKey="gift-cards" />
      <header className="mb-8 max-w-2xl">
        <h1 data-page-title className="text-3xl font-semibold tracking-tight">
          Бэлгийн карт
        </h1>
        <p className="text-muted-foreground mt-2">
          Үнэр бол хамгийн хувийн бэлэг. Сонголтыг нь өөрт нь үлдээгээрэй.
        </p>
      </header>
      <div className="grid grid-cols-2 gap-x-4 gap-y-8 md:grid-cols-3 lg:grid-cols-4">
        {designs.map((d, i) => (
          <GiftCardListCard key={d.id} design={d} eager={i < 4} />
        ))}
      </div>
    </div>
  );
}
