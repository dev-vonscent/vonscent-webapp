import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/format";
import { env } from "@/lib/env";
import { getGiftCardByToken } from "@/features/gift-cards/server";
import { GiftCardSides } from "@/features/gift-cards/components/gift-card-sides";
import {
  GiftCardRedeemAction,
  GiftCardRedeemed,
} from "@/features/gift-cards/components/gift-card-redeem";
import {
  GiftCardFaq,
  GiftCardSteps,
  recipientSteps,
} from "@/features/gift-cards/components/gift-card-steps";

export const dynamic = "force-dynamic";

const BASE_METADATA: Metadata = {
  title: "Танд бэлэг ирлээ",
  // Token бол эрх — хайлтад, урьдчилан харах зурагт код гарахгүй ч индекслэхгүй.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/**
 * Messenger / Viber-ээр холбоос илгээхэд preview нь картын зураг (код
 * агуулдаггүй, `/api/gift-cards/<token>/image`). Сайтын ерөнхий OG зураг
 * биш — хүлээн авагч юу ирснийг шууд харна.
 */
export async function generateMetadata({
  params,
}: {
  params: Promise<{ token: string }>;
}): Promise<Metadata> {
  const { token } = await params;
  const card = await getGiftCardByToken(token, null);
  if (!card || card.status === "void") return BASE_METADATA;
  const title = `${card.recipientName}, танд бэлэг ирлээ`;
  const description = `${card.fromName} танд Vonscent-ийн ${card.amount.toLocaleString("mn-MN")}₮-ийн бэлгийн карт илгээлээ.`;
  const image = {
    // Орчин бүрийн өөрийн хост (preview нь dev сангийн картыг prod-оос
    // хайхгүй) — `metadataBase` нь үргэлж prod домэйн.
    url: `${env.siteUrl}/api/gift-cards/${token}/image`,
    width: 1200,
    height: 756,
    alt: "Vonscent бэлгийн карт",
  };
  return {
    ...BASE_METADATA,
    title,
    description,
    openGraph: { title, description, images: [image], type: "website" },
    twitter: {
      card: "summary_large_image",
      title,
      description,
      images: [image.url],
    },
  };
}

/**
 * `/gift/<token>` — хүлээн авагчийн хуудас (gift-cards-plan §2.3).
 *
 * Хүлээн авагч манай сайтыг мэдэхгүй байх магадлал өндөр: нэг дэлгэцэнд
 * картын зураг, хэнээс, ганц том товч, 3 алхам, FAQ. Нэвтрэлтгүй нээгдэнэ;
 * код энд харагдахгүй (token нь эрх).
 */
export default async function GiftPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  // Тугаас үл хамаарна (0237): туг зөвхөн шинэ худалдан авалтыг хаана, энэ
  // хуудас нь төлсөн картын token-оор л нээгдэнэ.
  const { token } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = supabase ? await supabase.auth.getUser() : { data: { user: null } };
  const card = await getGiftCardByToken(token, user?.id ?? null);
  if (!card || card.status === "void") notFound();
  // Бэлэг ХЭНИЙ дансанд орохыг товчны дээр хэлнэ — худалдан авагч эсвэл
  // өөр хүний бүртгэлтэй хөтчөөс нээхэд андуурч авахаас сэргийлнэ.
  const viewerName = user
    ? ((
        await supabase!
          .from("profiles")
          .select("full_name")
          .eq("id", user.id)
          .maybeSingle()
      ).data?.full_name ?? null)
    : null;

  return (
    <div className="mx-auto max-w-2xl px-4 pt-4 pb-10 md:py-12">
      {/* Нэрэнд тийн ялгал залгахгүй (Болд-оос/Сараа-гаас) — «Илгээгч: …».
          Хүлээн авагчийг нэрээр нь угтана (OG гарчигтай ижил). */}
      <p className="text-muted-foreground text-center text-sm">
        {card.recipientName ? `${card.recipientName}, танд` : "Танд"} бэлэг
        ирлээ · Илгээгч:{" "}
        <span className="text-foreground font-medium">{card.fromName}</span>
      </p>
      <h1
        data-page-title
        className="mt-1 text-center text-3xl font-semibold tracking-tight"
      >
        {card.amount.toLocaleString("mn-MN")}₮-ийн бэлгийн карт
      </h1>

      {/* Нүүр ба мэндчилгээ (имэйлийн хоёр зурагтай ижил renderer). */}
      <GiftCardSides
        className="mt-6"
        priority
        design={card.design}
        // Client component-д зөвхөн картын текст (бүх view биш).
        text={{
          amount: card.amount,
          recipientName: card.recipientName,
          message: card.message,
          fromName: card.fromName,
        }}
      />

      <div className="mt-6">
        {card.status === "active" && (
          <>
            <GiftCardRedeemAction
              token={card.token}
              amount={card.amount}
              loggedIn={Boolean(user)}
              viewerName={viewerName}
              viewerIsBuyer={card.viewerIsBuyer}
            />
            {card.expiresAt && (
              <p className="text-muted-foreground mt-3 text-center text-xs">
                {formatDate(card.expiresAt)} хүртэл оноо болгох боломжтой. Оноо
                болсны дараа хугацаагүй.
              </p>
            )}
          </>
        )}
        {/* Хүлээн авагч өөрөө: redeem-ийн дараах `router.refresh()` энэ
            салааг зурна — амжилтын дэлгэцтэй ижил (оноо, «Үнэртэн сонгох»
            үндсэн, «V point-ийн дансаа харах» хоёрдогч). */}
        {card.status === "redeemed" && card.redeemedByViewer && (
          <GiftCardRedeemed points={card.amount} redeemedAt={card.redeemedAt} />
        )}
        {card.status === "redeemed" && !card.redeemedByViewer && (
          <div className="bg-secondary rounded-2xl p-6 text-center">
            <p className="font-semibold">
              Энэ бэлгийн карт аль хэдийн оноо болсон байна.
            </p>
            <Button
              asChild
              className="bg-cta text-cta-foreground hover:bg-cta/90 mt-4 font-semibold"
            >
              <Link href="/catalog">Үнэртэн сонгох</Link>
            </Button>
          </div>
        )}
        {card.status === "expired" && (
          <div className="bg-secondary rounded-2xl p-6 text-center">
            <p className="font-semibold">Энэ бэлгийн картын хугацаа дууссан.</p>
            <p className="text-muted-foreground mt-1 text-sm">
              Бэлгийн картыг худалдан авснаас хойш 1 жилийн дотор оноо болгох
              боломжтой байсан. Асуух зүйл байвал бидэнтэй холбогдоорой.
            </p>
            <Button asChild variant="secondary" className="mt-4">
              <Link href="/contact">Холбоо барих</Link>
            </Button>
          </div>
        )}
      </div>

      {card.status === "active" && (
        <>
          <section className="mt-12" aria-labelledby="gift-how">
            <h2 id="gift-how" className="text-xl font-semibold tracking-tight">
              Хэрхэн ашиглах вэ
            </h2>
            {/* Нэвтэрсэн хүлээн авагчид бүртгэлийн алхам дахин гаргахгүй.
                Худалдан авагч өөрөө нээвэл хүлээн авагчийн бүтэн дарааллыг
                харуулна (холбоосоо дамжуулах хүн юу хийхийг мэднэ). */}
            <GiftCardSteps
              className="mt-4"
              compact
              steps={recipientSteps(
                user && !card.viewerIsBuyer ? "signed-in" : "guest",
                card.amount,
              )}
            />
          </section>
          <section className="mt-12" aria-labelledby="gift-faq">
            <h2 id="gift-faq" className="text-xl font-semibold tracking-tight">
              Түгээмэл асуулт
            </h2>
            <GiftCardFaq className="mt-1" />
          </section>
        </>
      )}
    </div>
  );
}
