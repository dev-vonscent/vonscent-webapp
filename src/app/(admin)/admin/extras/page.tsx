import { notFound } from "next/navigation";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { getAdminExtras } from "@/features/extras/admin-api";
import { ExtrasAdmin } from "@/features/extras/components/admin/extras-admin-list";
import { initialExtraTab } from "@/features/extras/lib/admin-filter";

export const dynamic = "force-dynamic";

export const metadata = { title: "Нэмэлт бараа" };

/**
 * Админ → Каталог → Нэмэлт бараа (extras-shop-plan §7): төрөл бүр өөрийн
 * табтай, анхдагч нь «Бүтэн үнэртэн». Туг хаалттай бол 404.
 */
export default async function AdminExtrasPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  if (!(await isFeatureEnabled("extras_shop"))) notFound();
  const [{ tab }, extras] = await Promise.all([
    searchParams,
    getAdminExtras(),
  ]);

  return <ExtrasAdmin extras={extras} initialTab={initialExtraTab(tab)} />;
}
