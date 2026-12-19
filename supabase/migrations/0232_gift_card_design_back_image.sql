-- Бэлгийн картын загварын ар талын (мэндчилгээ) дэвсгэр зураг — туг `gift_cards`.
--
-- `image_path` нь нүүрний дэвсгэр хэвээр; `back_image_path` нь мэндчилгээний
-- тал (`?side=back`). Хоёулаа текстгүй статик зураг — нэр, мэндчилгээ,
-- илгээгч, дүн, логог систем давхарлана; код/QR/token зурагт хэзээ ч орохгүй.
-- Админ `/api/admin/gift-card-designs/<id>/image?side=back`-аар
-- `gift-card-designs/<id>/back-<sha16>.jpg`-д байршуулна.
--
-- Expand-only: nullable багана, анхдагчгүй. null бол ар тал нь өмнөх шигээ
-- загварын цул өнгө + хүрээгээр зурагдана — хуучин код ч хэвээр ажиллана.

alter table public.gift_card_designs
  add column if not exists back_image_path text;

comment on column public.gift_card_designs.back_image_path is
  'Мэндчилгээний (ар) талын дэвсгэр зураг — storage зам, null бол цул өнгө.';
