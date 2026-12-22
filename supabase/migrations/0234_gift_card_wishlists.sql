-- 0234 — Бэлгийн картын загварыг хүслийн жагсаалтад хадгалах.
--
-- `/gift-cards` жагсаалт барааны grid шиг болж, card бүр ❤ товчтой. Ус
-- (`wishlists`), багц (`collection_wishlists`, 0107)-тай ижил хэлбэр:
-- нэвтэрсэн хэрэглэгчийн жагсаалт төхөөрөмж хооронд дагана.
--
-- Expand only: шинэ хүснэгт, хуучин код хөндөгдөхгүй. Тусдаа туг шаардахгүй —
-- `gift_cards` туг хаалттай бол хуудас 404, ❤ товч харагдахгүй тул энд мөр
-- бичигдэхгүй.

create table if not exists gift_card_wishlists (
  user_id uuid not null references auth.users(id) on delete cascade,
  design_id text not null references gift_card_designs(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, design_id)
);

alter table gift_card_wishlists enable row level security;
drop policy if exists "gift card wish owner" on gift_card_wishlists;
create policy "gift card wish owner" on gift_card_wishlists
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
