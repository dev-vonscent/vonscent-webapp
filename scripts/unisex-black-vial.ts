/**
 * Unisex бараа/багцыг мөнгөлөг савнаас хар сав руу шилжүүлнэ (0219).
 *
 *   pnpm db:unisex-black-vial-dev            # юу өөрчлөгдөхийг л харуулна
 *   pnpm db:unisex-black-vial-dev --apply
 *   pnpm db:unisex-black-vial-prod --apply
 *
 * Unisex-ийн хувьд:
 *  1. products.vial_style = 'silver' → null (хүйсээр = хар, 0219)
 *  2. product_variants.bottle_override_style = 'silver' → 'black'
 *  3. Галерейн мөнгөлөг савны зураг → хар савны зураг (`replaceBottleImage`)
 *  4. collections.bottle_style = 'silver' → 'black'
 * Unisex биш бараанд мөнгөлөг үлдсэн бол зөвхөн жагсааж харуулна.
 *
 * Мөнгөлөг сав нэмэлт бараагаар (extras, `vials`) зарагдсаар — хөндөхгүй.
 * Давтан ажиллуулахад аюулгүй.
 */
import { createClient } from "@supabase/supabase-js";
import { BOTTLE_STYLE_LABEL } from "@/lib/constants";
import { isBottleImageUrl } from "@/features/admin/lib/bottle";
import { replaceBottleImage } from "@/features/admin/bottle-image";

const apply = process.argv.includes("--apply");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error(
    "Missing NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY.",
  );
  process.exit(1);
}
const sb = createClient(url, key, { auth: { persistSession: false } });

type Product = {
  id: string;
  slug: string;
  gender: string;
  vial_style: string | null;
};

function check<T>(res: {
  data: unknown;
  error: { message: string } | null;
}): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

async function main() {
  console.log(`${new URL(url!).host} · ${apply ? "APPLY" : "DRY RUN"}\n`);

  // 1. Барааны цутгах сав
  const silverProducts = check<Product[]>(
    await sb
      .from("products")
      .select("id, slug, gender, vial_style")
      .eq("vial_style", "silver"),
  );
  const unisexSilver = silverProducts.filter((p) => p.gender === "unisex");
  console.log(`1. Бараа vial_style=silver (unisex): ${unisexSilver.length}`);
  for (const p of unisexSilver) console.log(`   · ${p.slug}`);
  if (apply && unisexSilver.length) {
    check(
      await sb
        .from("products")
        .update({ vial_style: null })
        .in(
          "id",
          unisexSilver.map((p) => p.id),
        )
        .eq("vial_style", "silver"),
    );
  }

  // 2. Хэмжээний override
  const overrides = check<
    {
      id: string;
      ml: number;
      products: { slug: string; gender: string } | null;
    }[]
  >(
    await sb
      .from("product_variants")
      .select("id, ml, products!inner(slug, gender)")
      .eq("bottle_override_style", "silver")
      .eq("products.gender", "unisex"),
  );
  console.log(`2. Override silver (unisex): ${overrides.length}`);
  for (const v of overrides) console.log(`   · ${v.products?.slug} ${v.ml}ml`);
  if (apply && overrides.length) {
    check(
      await sb
        .from("product_variants")
        .update({ bottle_override_style: "black" })
        .in(
          "id",
          overrides.map((v) => v.id),
        )
        .eq("bottle_override_style", "silver"),
    );
  }

  // 3. Галерейн савны зураг (alt = «Мөнгөлөг сав»)
  const images = check<
    {
      url: string;
      product_id: string;
      products: { slug: string; gender: string } | null;
    }[]
  >(
    await sb
      .from("product_images")
      .select("url, product_id, products!inner(slug, gender)")
      .eq("alt", BOTTLE_STYLE_LABEL.silver)
      .eq("products.gender", "unisex"),
  );
  const byProduct = new Map<string, string>();
  for (const img of images) {
    if (isBottleImageUrl(img.url) && img.products) {
      byProduct.set(img.product_id, img.products.slug);
    }
  }
  console.log(`3. Мөнгөлөг савны зурагтай unisex бараа: ${byProduct.size}`);
  let failed = 0;
  for (const [id, slug] of byProduct) {
    console.log(`   · ${slug}`);
    if (apply && !(await replaceBottleImage(sb, id, slug, "black"))) {
      failed++;
      console.error(`     ✗ ${slug} — савны зураг солигдсонгүй`);
    }
  }

  // 4. Багц
  const collections = check<{ id: string; slug: string; gender: string }[]>(
    await sb
      .from("collections")
      .select("id, slug, gender")
      .eq("bottle_style", "silver"),
  );
  const unisexCollections = collections.filter((c) => c.gender === "unisex");
  console.log(
    `4. Багц bottle_style=silver (unisex): ${unisexCollections.length}`,
  );
  for (const c of unisexCollections) console.log(`   · ${c.slug}`);
  if (apply && unisexCollections.length) {
    check(
      await sb
        .from("collections")
        .update({ bottle_style: "black" })
        .in(
          "id",
          unisexCollections.map((c) => c.id),
        )
        .eq("bottle_style", "silver"),
    );
  }

  // Unisex биш үлдэгдэл — гараар шийднэ.
  const others = [
    ...silverProducts
      .filter((p) => p.gender !== "unisex")
      .map((p) => `бараа ${p.slug} (${p.gender})`),
    ...collections
      .filter((c) => c.gender !== "unisex")
      .map((c) => `багц ${c.slug} (${c.gender})`),
  ];
  if (others.length) {
    console.log(`\n⚠ Unisex биш мөнгөлөг (хөндөөгүй): ${others.length}`);
    for (const o of others) console.log(`   · ${o}`);
  }

  if (!apply) console.log("\nDRY RUN — өөрчлөхийн тулд --apply.");
  else
    console.log(
      "\nДууслаа. Дэлгүүрийн кэш: админаас аль нэг бараа хадгалах эсвэл revalidate хүлээнэ.",
    );
  if (failed) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
