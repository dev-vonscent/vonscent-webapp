import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { pageMetadata } from "@/lib/seo";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { getGiftCardDesigns } from "@/features/gift-cards/server";
import { giftDesignPath } from "@/features/gift-cards/lib";
import { GiftCardPurchase } from "@/features/gift-cards/components/gift-card-purchase";
import { GiftCardSteps } from "@/features/gift-cards/components/gift-card-steps";
import type { GiftCardDesign } from "@/features/gift-cards/types";

export const dynamic = "force-dynamic";

type Params = Promise<{ id: string }>;

/** Идэвхтэй загвар л — идэвхгүй болсон / байхгүй id бол null (404). */
async function activeDesign(id: string): Promise<GiftCardDesign | null> {
  if (!(await isFeatureEnabled("gift_cards"))) return null;
  return (await getGiftCardDesigns()).find((d) => d.id === id) ?? null;
}

export async function generateMetadata({
  params,
}: {
  params: Params;
}): Promise<Metadata> {
  const { id } = await params;
  const design = await activeDesign(id);
  if (!design) return { title: "Бэлгийн карт" };
  const title = `${design.title} — Бэлгийн карт`;
  return {
    ...pageMetadata(giftDesignPath(design.id), { title }),
    description:
      "Хайртай хүндээ үнэрийн сонголтыг бэлэглээрэй — бэлгийн карт имэйлээр шууд эсвэл товлосон өдөр очно.",
  };
}

/**
 * Нэг загварын бэлгийн карт: зүүн талд карт (нүүр / мэндчилгээ), баруун
 * талд «Хэзээ илгээх», хүлээн авагч, мэндчилгээ, дүн, төлбөр. Сагсгүй —
 * «Төлбөр төлөх» нь шууд `/pay/<token>` (gift-cards-plan §12-Q2).
 */
export default async function GiftCardDesignPage({
  params,
}: {
  params: Params;
}) {
  const { id } = await params;
  const design = await activeDesign(id);
  if (!design) notFound();
  return (
    <div className="mx-auto max-w-6xl px-4 pt-4 pb-10 md:px-8 md:py-12">
      <GiftCardPurchase design={design} />
      <section className="mt-16" aria-labelledby="gift-steps">
        <h2
          id="gift-steps"
          className="text-xl font-semibold tracking-tight sm:text-center md:text-2xl"
        >
          Хүлээн авагч яаж ашиглах вэ
        </h2>
        <GiftCardSteps className="mt-6 sm:mt-10" />
      </section>
    </div>
  );
}
