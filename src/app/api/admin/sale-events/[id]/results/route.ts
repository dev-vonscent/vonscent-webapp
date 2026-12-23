import { NextResponse } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { z } from "zod";
import { saleEventAdminGate } from "@/features/sale-events/server";
import { computeSaleEventResults } from "@/features/sale-results/compute";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Арга хэмжээний «Үр дүн» (жагсаалтын ⋯ → Үр дүн). Зөвхөн уншина.
 * Ноорог / эхлээгүй бол `{ results: null }`.
 */
export async function GET(_req: Request, { params }: Ctx) {
  const gate = await saleEventAdminGate();
  if ("response" in gate) return gate.response;

  const id = z
    .string()
    .uuid()
    .safeParse((await params).id);
  if (!id.success) {
    return NextResponse.json({ error: "Буруу хүсэлт." }, { status: 400 });
  }

  const { data: event, error } = await gate.supabase
    .from("sale_events")
    .select(
      "name, starts_at, ends_at, is_active, sale_event_collection_discounts ( collection_id )",
    )
    .eq("id", id.data)
    .maybeSingle();
  if (error) {
    Sentry.captureException(new Error(`sale_event results: ${error.message}`));
    return NextResponse.json({ error: "Уншиж чадсангүй." }, { status: 500 });
  }
  if (!event) {
    return NextResponse.json({ error: "NOT_FOUND" }, { status: 404 });
  }
  if (!event.is_active) return NextResponse.json({ results: null });

  try {
    const collections =
      (event.sale_event_collection_discounts as
        | { collection_id: string }[]
        | null) ?? [];
    const results = await computeSaleEventResults(gate.supabase, {
      name: event.name as string,
      startsAt: event.starts_at as string,
      endsAt: event.ends_at as string,
      collectionIds: [...new Set(collections.map((c) => c.collection_id))],
      now: Date.now(),
    });
    return NextResponse.json({ results });
  } catch (e) {
    Sentry.captureException(e);
    return NextResponse.json({ error: "Тооцож чадсангүй." }, { status: 500 });
  }
}
