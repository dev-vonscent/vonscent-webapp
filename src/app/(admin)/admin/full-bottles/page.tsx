import { notFound } from "next/navigation";
import { getStaffUser } from "@/lib/auth/guard";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { getFullBottleAdmin } from "@/features/full-bottle/admin-api";
import { FullBottleAdmin } from "@/features/full-bottle/components/full-bottle-admin";
import { initialFbTab } from "@/features/full-bottle/lib/tabs";

export const dynamic = "force-dynamic";
export const metadata = { title: "Бүтэн үнэртний сан" };

/**
 * Админ → Бүтэн үнэртний сан (0243, туг `full_bottle_pool`). Оролцогчдын
 * мөнгө тул зөвхөн super_admin; бусдад 404. Санхүүгийн тайлангаас тусдаа.
 */
export default async function AdminFullBottlesPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  if (!(await isFeatureEnabled("full_bottle_pool"))) notFound();
  const staff = await getStaffUser();
  if (staff?.role !== "super_admin") notFound();
  const [{ tab }, data] = await Promise.all([searchParams, getFullBottleAdmin()]);
  return <FullBottleAdmin data={data} initialTab={initialFbTab(tab)} />;
}
