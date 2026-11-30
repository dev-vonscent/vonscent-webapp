import { notFound } from "next/navigation";
import { isFeatureEnabled } from "@/lib/feature-flags";

/**
 * Бэлгийн үнэрүүд (1мл дээж) 2026-11-д болиулсан — код үлдсэн, `gift_samples`
 * тугаар хаалттай. `loading.tsx`-ээс дээш (layout) шалгах ёстой: эс бөгөөс
 * loading stream эхэлсний дараа notFound() 200 статустай гарна.
 */
export default async function AdminGiftsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!(await isFeatureEnabled("gift_samples"))) notFound();
  return children;
}
