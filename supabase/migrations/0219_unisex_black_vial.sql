-- Unisex үнэртнийг мөнгөлөг биш ХАР саванд цутгана.
--
-- Мөнгөлөг сав нь зөвхөн нэмэлт бараагаар (extras) зарагдсаар — `vials`,
-- check constraint-ууд хэвээр (хуучин өгөгдөл, extras). Админы сонголтоос
-- хасагдсан (constants `ASSIGNABLE_BOTTLE_STYLES`). Одоо байгаа
-- products.vial_style / bottle_override_style / collections.bottle_style /
-- галерейн савны зургийг `scripts/unisex-black-vial.ts` шилжүүлнэ.
--
-- Захиалгад нөөцөлсөн сав `order_items.vial_id`-д хадгалагддаг тул энэ
-- өөрчлөлт хийгдэж буй захиалгын commit/release-д нөлөөлөхгүй.

-- ⚠ src/lib/vials.ts-ийн `defaultVialStyle`-тэй таарах ёстой.
create or replace function default_vial_style(p_gender gender_t)
returns text language sql immutable parallel safe as $$
  select case p_gender
    when 'female' then 'pink'
    else 'black'
  end;
$$;

comment on column products.vial_style is
  'Декант цутгах савны өнгө. null = хүйсээр (эмэгтэй ягаан, эрэгтэй ба '
  'unisex хар — default_vial_style, 0219).';
