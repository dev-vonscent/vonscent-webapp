"use client";

import { motion } from "motion/react";
import { Check } from "lucide-react";

/**
 * Төлбөр баталгаажсан хуудасны компакт толгой (бараа ба бэлгийн карт,
 * 2026-12-21): жижиг check гарчгийн зүүн талд нэг мөрөнд, доор нь нэг мөр
 * мэдээлэл. Банкнаас буцаж ирсэн хүн эхлээд «төлбөр болсон», дараа нь
 * захиалгын/имэйлийн төлвийг шууд уншина. Зөвхөн төлбөр БОДИТООР
 * баталгаажсан success state дээр.
 *
 * `data-no-header-title`: энэ гарчиг байх үед сайтын толгойн «Төлбөр»
 * гарчиг нуугдана (давхардал, 2026-12-21). Хүлээгдэж буй төлөвт энэ
 * бүрэлдэхүүн байхгүй тул «Төлбөр» хэвээр. Буцах, бусад товч хөндөгдөхгүй.
 *
 * Check-ийн scale-in л үлдэнэ — хуудасны fade-up-ыг `(shop)/template.tsx`
 * өгдөг, `reducedMotion="user"`-ыг түүний `MotionConfig`-оос авна.
 */
export function PaidHeader({ subline }: { subline: React.ReactNode }) {
  return (
    <div data-no-header-title className="mb-2 flex items-start gap-3 md:mb-3">
      <motion.span
        initial={{ scale: 0.85, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.35, delay: 0.05, ease: "easeOut" }}
        className="bg-done/15 text-done mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full md:mt-1"
        aria-hidden="true"
      >
        <Check className="size-4" strokeWidth={3} />
      </motion.span>
      <div className="min-w-0">
        <h1 className="text-2xl font-semibold tracking-tight md:text-3xl">
          Төлбөр баталгаажлаа
        </h1>
        <p className="text-muted-foreground mt-1 text-sm tabular-nums md:text-base">
          {subline}
        </p>
      </div>
    </div>
  );
}
