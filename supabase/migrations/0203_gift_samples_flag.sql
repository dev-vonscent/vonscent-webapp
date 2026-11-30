-- Бэлгийн үнэрүүд (1мл дээж) — 2026-11-д болиулсан. Кодыг устгахгүй
-- үлдээж, feature flag `gift_samples`-аар хаана: админы цэс ба /admin/gifts
-- (404), settings.gift хадгалах, /api/gifts.
--
-- Шинэ хүснэгт, trigger, pg_cron байхгүй. place_order нь settings.gift.enabled
-- (prod дээр false)-ийг аль хэдийн шалгадаг тул туг хаалттай үед санд бэлгийн
-- мөр хуримтлагдахгүй.
--
-- Expand only.

insert into feature_flags (key) values ('gift_samples') on conflict do nothing;
