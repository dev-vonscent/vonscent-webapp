-- 0235 — Бэлгийн картын мэндчилгээний дээд хязгаар 120 → 150 тэмдэгт.
--
-- `gift_cards.message`, `gift_card_designs.default_message` хоёулаа картын ар
-- талын нэг хэсэгт гардаг тул ижил хязгаартай (`GIFT_CARD_LIMITS.message`).
-- 150 тэмдэгт 42px Caveat-аар ~4 мөр — `BACK_LAYOUT.message.maxLines` (5)
-- дотор багтана.
--
-- Expand only: хязгаарыг сулруулна, хуучин код (120 хүртэл шалгадаг) хэвээр
-- ажиллана. 0179-ийн inline check-ийн нэр автомат тул каталогоос олж устгана.

do $$
declare
  r record;
begin
  for r in
    select c.conrelid::regclass as tbl, c.conname
    from pg_constraint c
    where c.contype = 'c'
      and (
        (c.conrelid = 'public.gift_cards'::regclass
          and pg_get_constraintdef(c.oid) ilike '%length(message)%')
        or (c.conrelid = 'public.gift_card_designs'::regclass
          and pg_get_constraintdef(c.oid) ilike '%length(default_message)%')
      )
  loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
  end loop;
end $$;

alter table gift_cards
  add constraint gift_cards_message_len_chk
  check (length(message) <= 150);

alter table gift_card_designs
  add constraint gift_card_designs_default_message_len_chk
  check (length(default_message) <= 150);
