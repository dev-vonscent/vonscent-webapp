import { NextResponse } from "next/server";
import * as Sentry from "@sentry/nextjs";
import { z } from "zod";
import { namedSaleGate } from "@/features/sales/server";
import { computeNamedSaleResults } from "@/features/sale-results/compute";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

/**
 * Нэртэй хямдралын «Үр дүн» (жагсаалтын ⋯ → Үр дүн). Зөвхөн уншина.
 * Эхлээгүй бол `{ results: null }`. «Нэргүй» бүлэг uuid биш → 400.
 */
export async function GET(_req: Request, { params }: Ctx) {
  const gate = await namedSaleGate();
  if ("response" in gate) return gate.response;

  const id = z
    .string()
    .uuid()
    .safeParse((await params).id);
  if (!id.success) {
    return NextResponse.json({ error: "Буруу хүсэлт." }, { status: 400 });
  }

  try {
    const results = await computeNamedSaleResults(
      gate.supabase,
      id.data,
      Date.now(),
    );
    return NextResponse.json({ results });
  } catch (e) {
    Sentry.captureException(e);
    return NextResponse.json({ error: "Тооцож чадсангүй." }, { status: 500 });
  }
}
