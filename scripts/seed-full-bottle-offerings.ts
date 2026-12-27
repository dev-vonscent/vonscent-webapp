/**
 * Бүтэн үнэртний сан (0243) — клиентийн танилцуулгын «Санал болгож буй
 * барааны дэлгэрэнгүй» (слайд 5) хүснэгтийг бараа болгон оруулна.
 *
 *   pnpm db:seed-full-bottle-dev
 *   pnpm db:seed-full-bottle-prod
 *
 * Өгөгдлийн импорт тул migration биш (CLAUDE.md). Туг хаалттай prod-д ч
 * ажиллахаар RPC биш шууд бичнэ (`fb_offering_save` туг шалгадаг): бараа +
 * үнийн түүхийн эхний мөр. Нэр + ml ижил бараа байвал алгасна — дахин
 * ажиллуулахад давхардахгүй, админы зассан үнийг дарахгүй. Оролцоо (хэн
 * хэдээр орсон) мөнгөтэй холбоотой тул энд оруулахгүй — админ бүртгэнэ.
 *
 * Requires DATABASE_URL (.env.dev / .env.prod).
 */
import { connectDb } from "./db";

/** [нэр, ml, үнэ ₮, ашиг %, хугацаа доод, дээд] */
const OFFERINGS: [string, number, number, number, number, number][] = [
  ["Armani Stronger With You Intensely", 50, 394000, 15, 15, 20],
  ["Armani Stronger With You Intensely", 100, 470000, 10, 7, 10],
  ["Bleu de Chanel EDP", 50, 528000, 8, 7, 10],
  ["Bleu de Chanel EDP", 100, 709000, 8, 7, 10],
  ["Creed Aventus", 100, 1429000, 15, 7, 10],
  ["Montblanc Explorer", 100, 343000, 12, 7, 10],
  ["Dior Sauvage EDP", 60, 508000, 12, 7, 12],
  ["Dior Sauvage EDP", 100, 662000, 10, 7, 10],
  ["JPG Le Male Elixir", 75, 453000, 15, 12, 14],
  ["JPG Le Male Elixir", 125, 565000, 15, 17, 20],
  ["JPG Le Male Le Parfum", 75, 440000, 16, 12, 14],
  ["JPG Le Male Le Parfum", 125, 499000, 18, 17, 22],
  ["Tom Ford Ombré Leather EDP", 50, 560000, 10, 7, 10],
  ["Tom Ford Ombré Leather EDP", 100, 761000, 12, 7, 12],
  ["Valentino Born in Roma Intense", 50, 409000, 9, 7, 10],
  ["Valentino Born in Roma Intense", 100, 572000, 10, 10, 13],
  ["Replica Jazz Club", 100, 468000, 12, 7, 10],
  ["YSL Y EDP", 100, 540000, 14, 7, 14],
  ["YSL MYSLF EDP", 100, 516000, 16, 7, 10],
];

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("✖ DATABASE_URL is not set.");
    process.exit(1);
  }
  const c = await connectDb(url);
  let added = 0;
  try {
    await c.query("begin");
    for (const [i, [name, ml, price, pct, min, max]] of OFFERINGS.entries()) {
      const { rows } = await c.query<{ id: string }>(
        `insert into fb_offerings (name, size_ml, price, profit_bp,
                                   lead_days_min, lead_days_max, sort)
         select $1, $2, $3, $4, $5, $6, $7
          where not exists (
            select 1 from fb_offerings where lower(name) = lower($1) and size_ml = $2)
         returning id`,
        [name, ml, price, pct * 100, min, max, i],
      );
      if (rows[0]) {
        await c.query(
          `insert into fb_offering_price_history (offering_id, price, profit_bp)
           values ($1, $2, $3)`,
          [rows[0].id, price, pct * 100],
        );
        added++;
        console.log(`  + ${name} ${ml}ml`);
      }
    }
    await c.query("commit");
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    await c.end();
  }
  console.log(`✓ ${added} бараа нэмэгдлээ (${OFFERINGS.length - added} аль хэдийн байсан).`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
