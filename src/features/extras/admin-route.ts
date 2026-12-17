import "server-only";
import { conditionToAttrs } from "./lib/condition";
import { scentToJson } from "./lib/scent";
import { NextResponse } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { getStaffUser } from "@/lib/auth/guard";
import { isFeatureEnabled } from "@/lib/feature-flags";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizeSearchText } from "@/lib/search";
import { extraSlug, type ExtraSaveInput } from "@/lib/validators/extras";
import { extrasErrorMessage } from "./messages";

/**
 * `/api/admin/extras/*`-ийн нийтлэг хаалга: туг → эрх → service client.
 * Туг хаалттай бол 404 (plan §14 — админы хуудас ч тугаар хаагдана).
 */
export async function extrasAdminGate() {
  if (!(await isFeatureEnabled("extras_shop"))) {
    return {
      error: NextResponse.json({ error: "Олдсонгүй." }, { status: 404 }),
    } as const;
  }
  // Middleware-ээс гадна route handler дотор давхар шалгалт (development.md §7.5).
  const staff = await getStaffUser();
  if (!staff) {
    return {
      error: NextResponse.json({ error: "Эрх хүрэхгүй." }, { status: 403 }),
    } as const;
  }
  const supabase = createAdminClient();
  if (!supabase) {
    return {
      error: NextResponse.json({ demo: true }),
    } as const;
  }
  return { staff, supabase } as const;
}

/** RPC-ийн алдааг монгол мессежтэй 4xx/5xx хариу болгоно. */
export function extrasRpcError(message: string | undefined, fallback: string) {
  const known = extrasErrorMessage(message);
  if (!known) {
    Sentry.captureException(new Error(`extras rpc: ${message ?? "unknown"}`));
  }
  return NextResponse.json(
    { error: known ?? fallback },
    { status: known ? 409 : 500 },
  );
}

/** Zod-оор шалгасан маягтыг `extras_save`-ийн payload болгоно. */
export function savePayload(
  input: ExtraSaveInput,
  extra: { id?: string; categoryId?: string },
) {
  const common = {
    id: extra.id ?? null,
    category_id: extra.categoryId ?? null,
    // Slug зөвхөн шинэ бараанд — засахад илгээвэл SQL `coalesce(v_slug, slug)`
    // нэр солигдоход эсвэл давхардлын санамсаргүй дагавараар slug-ийг сольж,
    // хуучин холбоос (хуваалцсан, хадгалсан, сагсанд байгаа) 404 болдог байв.
    slug: extra.id ? null : extraSlug(input.name, normalizeSearchText),
    name: input.name,
    description: input.description,
    images: input.images,
    sort: input.sort,
    // «Шилтэй ус» хоёр горимтой — SQL ангиллын зөвшөөрсөн горимтой тулгана.
    inventory_mode: input.mode,
  };
  switch (input.mode) {
    case "local_quantity":
      return {
        ...common,
        // Хоосон шилний нөхцөл (0227) attrs-д — `extras_save` бүтнээр нь
        // дарж бичдэг тул хоёуланг нь хамт илгээнэ.
        attrs: {
          ...(input.bottleMl ? { bottle_ml: input.bottleMl } : {}),
          ...conditionToAttrs(input.condition),
          // Каталогт байхгүй бүтэн үнэртэн (0230). Каталогтой холбогдвол
          // ирэхгүй — attrs бүтнээрээ дарагдах тул хуучин нь арилна.
          ...(input.scent && !input.productId
            ? { scent: scentToJson(input.scent) }
            : {}),
        },
        // Ирээгүй (undefined) бол SQL холбоосыг хөндөхгүй (0159).
        product_id: input.productId,
        variants: input.variants.map((v) => ({
          id: v.id ?? null,
          label: v.label,
          price: v.price,
          is_active: v.isActive,
          sort: v.sort,
          // Ирээгүй (undefined) талбарыг SQL хөндөхгүй — JSON-д орохгүй.
          image_url: v.imageUrl,
          size_note: v.sizeNote,
          initial_purchase: v.initialPurchase
            ? {
                qty: v.initialPurchase.qty,
                unit_cost: v.initialPurchase.unitCost,
                purchased_on: v.initialPurchase.purchasedOn,
              }
            : undefined,
        })),
      };
    case "shared_vial":
      return {
        ...common,
        attrs: {},
        variants: input.variants.map((v) => ({
          id: v.id ?? null,
          vial_id: v.vialId,
          price: v.price,
          is_active: v.isActive,
          sort: v.sort,
          image_url: v.imageUrl,
        })),
      };
    case "leftover_liquid":
      return {
        ...common,
        attrs: {},
        leftover: {
          product_id: input.productId,
          remaining_ml: input.remainingMl,
          full_ml: input.fullMl,
        },
        variants: [
          {
            id: input.variantId ?? null,
            price: input.price,
            is_active: true,
            sort: 0,
          },
        ],
      };
  }
}
