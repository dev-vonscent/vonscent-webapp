-- Хоосон шилний НӨХЦӨЛ ба batch code-ийг хасах (2026-12 UX).
--
-- 1. Нөхцөл: админ «Шилний тухай» текст бичихийн оронд «Таггүй», «Сэвтэй»,
--    «Хайрцагтай» гэж чагтална. `extra_products.attrs`-д (`cap_missing`,
--    `scratched`, `boxed` = true) — шинэ багана биш; `extras_save` attrs-ийг
--    payload-аас бүтнээр нь хадгалдаг тул бичих тал өөрчлөгдөхгүй.
--    `extra_detail` нь `condition`-ийг дэлгүүрт өгнө (хэвийн бол бүгд false).
--
-- 2. Batch code: дэлгүүр, админаас бүрэн хасагдана. Хоосон/бүтэн шилний
--    хувилбарын НЭР нь batch code байсан (A4219) — ганц хувилбартай шилэнд
--    нэрийг хоосолно (`extra_variants_label_uq` нь бараа дотор нэг хоосон
--    нэрийг зөвшөөрнө), `batch_code`-ийг null. Олон хувилбартай шилний нэрийг
--    хөндөхгүй (давхардал үүснэ). Захиалгын мөрийн `variant_label` түүх
--    хэвээр. `extra_detail` batch_code буцаахаа больно.
--
-- Expand only: багана устгахгүй. `extra_variants.batch_code` баганыг энэ
-- өөрчлөлт prod-д тогтворжсоны дараа тусдаа PR-аар устгана. Хуучин код
-- `condition`-ийг уншдаггүй, batch_code байхгүйг хоосон гэж харуулна —
-- prod-д merge-ээс өмнө ажиллахад аюулгүй.

update extra_variants v
   set batch_code = null,
       label = case
                 when v.label = v.batch_code
                  and (select count(*) from extra_variants o
                        where o.extra_id = v.extra_id) = 1
                 then ''
                 else v.label
               end
  from extra_products p
  join extra_categories c on c.id = p.category_id
 where v.extra_id = p.id
   and c.slug in ('empty-bottle', 'bottled')
   and v.batch_code is not null;

create or replace function extra_detail(p_slug text)
returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'card', to_jsonb(e),
    'description', p.description,
    'product_slug', (select pr.slug from products pr where pr.id = p.product_id),
    'product_id', p.product_id,
    'condition', jsonb_build_object(
      'cap_missing', coalesce(p.attrs->'cap_missing' = 'true'::jsonb, false),
      'scratched', coalesce(p.attrs->'scratched' = 'true'::jsonb, false),
      'boxed', coalesce(p.attrs->'boxed' = 'true'::jsonb, false)),
    'perfume', (
      select jsonb_build_object(
               'slug', case when pr.status in ('active', 'coming_soon')
                            then pr.slug end,
               'name', pr.name,
               'brand', pr.brand,
               'description', coalesce(pr.description, ''),
               'notes_top', coalesce(to_jsonb(pr.notes_top), '[]'::jsonb),
               'notes_heart', coalesce(to_jsonb(pr.notes_heart), '[]'::jsonb),
               'notes_base', coalesce(to_jsonb(pr.notes_base), '[]'::jsonb))
        from products pr where pr.id = p.product_id
    ),
    'variants', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', v.id,
               'label', v.label,
               'price', v.price,
               'available', extra_variant_available(v),
               'vial_style', vl.style,
               'vial_ml', vl.ml,
               'size_note', v.size_note,
               'image_url', v.image_url
             ) order by v.sort, vl.ml, vl.style, v.label)
        from extra_variants v
        left join vials vl on vl.id = v.vial_id
       where v.extra_id = p.id and v.is_active and v.price > 0
    ), '[]'::jsonb)
  )
  from extras_catalog() e
  join extra_products p on p.id = e.id
  where e.slug = p_slug;
$$;

revoke all on function extra_detail(text) from public;
grant execute on function extra_detail(text) to anon, authenticated, service_role;
