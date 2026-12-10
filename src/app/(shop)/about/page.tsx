import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CONTENT_PAGES_HIDDEN } from "@/lib/constants";
import { pageMetadata } from "@/lib/seo";
import Image from "next/image";
import { BadgeCheck, Sparkles, Truck, Heart } from "lucide-react";
import { getAboutSettings } from "@/features/content/api";

/**
 * ISR: public data comes from the cookie-less client, so the page is
 * cacheable. Admin writes purge it via revalidatePublic() at once, so the
 * page never waits out this window; the hour is only the safety net for
 * writes that bypass the admin API. Nothing here changes with the clock
 * (no prices / timed sales), so a long window costs no freshness and saves
 * ISR writes.
 */
export const revalidate = 3600;

export const metadata: Metadata = {
  ...pageMetadata("/about", { title: "Бидний тухай" }),
  description: "vonscent — үнэртэн decant хэлбэрээр туршиж сонгох дэлгүүр.",
};

const VALUES = [
  {
    icon: BadgeCheck,
    title: "Жинхэнэ бараа",
    desc: "Зөвхөн албан ёсны эх сурвалжаас. Хуурамч бараа байхгүй.",
  },
  {
    icon: Sparkles,
    title: "Туршиж сонгох",
    desc: "2/5/10/20мл багцаар хэд хэдэн үнэр туршаад дуртайгаа ол.",
  },
  {
    icon: Truck,
    title: "Найдвартай хүргэлт",
    desc: "Улаанбаатар хотод шуурхай, орон нутагт найдвартай.",
  },
  {
    icon: Heart,
    title: "Анхааралтай үйлчилгээ",
    desc: "Үнэр сонгоход тань туслах баг ажиллана.",
  },
];

import { RichText } from "@/components/shared/rich-text";

export default async function AboutPage() {
  // Хуудас түр нуугдсан — шууд URL-ээр ч орохгүй (CONTENT_PAGES_HIDDEN).
  if (CONTENT_PAGES_HIDDEN) notFound();

  const about = await getAboutSettings();
  return (
    <div className="mx-auto max-w-4xl px-4 pt-4 pb-16 md:px-8 md:py-16">
      <div className="text-center">
        <p className="text-muted-foreground text-sm font-medium tracking-[0.2em] uppercase">
          Бидний тухай
        </p>
        <h1 className="mt-3 font-serif text-4xl font-semibold tracking-tight">
          Үнэрээ том савыг авалгүй ол
        </h1>
        <RichText
          content={
            about.story ||
            "vonscent нь дэлхийн шилдэг үнэртнүүдийг жижиг (decant) багцаар санал болгодог. Бид итгэдэг — үнэр бол хувь хүний илэрхийлэл. Бүтэн сав худалдан авахаасаа өмнө өөрт тань яг тохирохыг нь олох ёстой."
          }
          className="text-muted-foreground mx-auto mt-5 max-w-2xl"
        />
      </div>

      <div className="mt-14 grid gap-6 sm:grid-cols-2">
        {VALUES.map((v) => (
          <div
            key={v.title}
            className="border-border flex gap-4 rounded-lg border p-6"
          >
            <v.icon className="text-gold-strong size-6 shrink-0" />
            <div>
              <h3 className="font-serif text-lg font-semibold">{v.title}</h3>
              <p className="text-muted-foreground mt-1 text-sm">{v.desc}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-secondary mt-14 rounded-xl p-8 text-center sm:p-12">
        <h2 className="font-serif text-2xl font-semibold">Decant гэж юу вэ?</h2>
        <p className="text-muted-foreground mx-auto mt-3 max-w-2xl text-sm">
          Decant гэдэг нь үйлдвэрийн бүтэн савнаас жижиг саванд хувааж хийсэн эх
          үнэртэн юм. Найрлага яг адил — зөвхөн хэмжээ нь бага. Ингэснээр та
          цөөн төгрөгөөр олон үнэр туршиж, дуртайгаа олох боломжтой.
        </p>
      </div>

      {about.team.length > 0 && (
        <div className="mt-16">
          <h2 className="text-center font-serif text-2xl font-semibold">
            Манай баг
          </h2>
          <div className="mt-8 grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4">
            {about.team.map((m) => (
              <div key={m.name} className="text-center">
                <div className="border-border bg-secondary relative mx-auto aspect-square w-full max-w-40 overflow-hidden rounded-full border">
                  {m.image ? (
                    <Image
                      src={m.image}
                      alt={m.name}
                      fill
                      sizes="160px"
                      className="object-cover"
                    />
                  ) : (
                    <div className="text-muted-foreground flex h-full items-center justify-center font-serif text-2xl">
                      {m.name.charAt(0)}
                    </div>
                  )}
                </div>
                <p className="mt-3 font-medium">{m.name}</p>
                <p className="text-muted-foreground text-sm">{m.role}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
