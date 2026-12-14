import "server-only";
import { createClient } from "@/lib/supabase/server";
import {
  toPackagingMaterial,
  type PackagingMaterial,
  type PackagingMaterialRow,
} from "./types";

/** «Материалын нөөц»-ийн боолтын материалууд (0225), төрөл → эрэмбэ → нэр. */
export async function getPackagingMaterials(): Promise<PackagingMaterial[]> {
  const supabase = await createClient();
  if (!supabase) return [];
  const { data } = await supabase
    .from("packaging_materials")
    .select("*")
    .order("kind")
    .order("sort")
    .order("name");
  return ((data as PackagingMaterialRow[] | null) ?? []).map(
    toPackagingMaterial,
  );
}
