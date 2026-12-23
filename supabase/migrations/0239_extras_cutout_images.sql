-- Бүтэн / үлдэгдэлтэй шилний зураг — cutout (туг `packshot_cutout`, 0206).
--
-- Асуудал: админ шил үүсгэхдээ эх үнэртнээ сонгоход маягт үнэртний ҮНДСЭН
-- зургийн хуучин (сүүдэртэй) `product_images.url`-ийг `extra_products.images`-д
-- хуулдаг байв; шилэнд өөрийн зураггүй бол `extras_catalog` мөн хуучин
-- `url`-ийг авдаг. Тиймээс бүтэн шил каталогийн карттай зэрэгцээд сүүдэртэй
-- packshot-оор харагддаг.
--
-- 1. Өгөгдөл: `extra_products.images` дахь, cutout-тай `product_images.url`-тай
--    таарах элементийг тэр мөрийн `cutout_url`-аар солино (дараалал хэвээр).
--    Админы гараар оруулсан бусад зураг хөндөгдөхгүй.
-- 2. `extras_catalog()` — шилэнд зураггүй үед эх үнэртний cutout.
--
-- Шинэ шил: `/api/admin/extras/perfume/[id]` cutout-ийг буцаадаг болсон.
-- Карт, галерей, сагс cutout-ийг URL-аас нь (`isCutoutUrl`) таньж фон дээр
-- бүтнээр харуулна.
--
-- Expand only: буцаах баганын хэлбэр ижил. Туг хаалттай бол юу ч солихгүй.

update extra_products ep
   set images = (
         select array_agg(coalesce(pi.cutout_url, e.url) order by e.ord)
           from unnest(ep.images) with ordinality as e(url, ord)
           left join lateral (
             select p.cutout_url from product_images p
              where p.url = e.url and p.cutout_url is not null
              limit 1
           ) pi on true
       )
 where feature_enabled('packshot_cutout')
   and exists (
         select 1 from product_images p
          where p.url = any (ep.images) and p.cutout_url is not null
       );

create or replace function extras_catalog()
returns table (
  id uuid,
  slug text,
  name text,
  category_id uuid,
  category_slug text,
  category_name text,
  category_sort int,
  mode extra_inventory_mode_t,
  image_url text,
  images text[],
  bottle_ml int,
  sort int,
  from_price int,
  sold_out boolean,
  leftover_brand text,
  leftover_product text,
  remaining_ml int,
  full_ml int,
  created_at timestamptz,
  updated_at timestamptz,
  -- Зарагдах хувилбаруудын нийт үлдэгдэл; тоолж эхлээгүй сав байвал null.
  stock int,
  notice text,
  requires_consent boolean
)
language sql stable security definer set search_path = public as $$
  select
    p.id, p.slug, p.name, c.id, c.slug, c.name, c.sort, p.inventory_mode,
    coalesce(p.images[1], lp.image) as image_url,
    p.images,
    case when jsonb_typeof(p.attrs->'bottle_ml') = 'number'
         then (p.attrs->>'bottle_ml')::int end,
    p.sort,
    -- Зарагдах хувилбарын хамгийн бага үнэ; бүгд дууссан бол идэвхтэй бүхний.
    coalesce(min(v.price) filter (where v.avail is null or v.avail > 0),
             min(v.price), 0)::int,
    not coalesce(bool_or(v.avail is null or v.avail > 0), false),
    -- Каталогт байхгүй бүтэн үнэртэн (0230): брэнд нь attrs.scent-ээс.
    coalesce(lp.brand, nullif(btrim(p.attrs #>> '{scent,brand}'), '')),
    lp.name, p.remaining_ml, p.full_ml,
    p.created_at, p.updated_at,
    case when bool_or(v.avail is null) then null
         else coalesce(sum(v.avail), 0) end::int,
    coalesce(m.notice, ''),
    coalesce(m.requires_consent, false)
  from extra_products p
  join extra_categories c on c.id = p.category_id and c.is_active
  left join extra_category_modes m
    on m.category_id = p.category_id and m.inventory_mode = p.inventory_mode
  left join lateral (
    select ev.price, extra_variant_available(ev) as avail
      from extra_variants ev
     where ev.extra_id = p.id and ev.is_active and ev.price > 0
  ) v on true
  left join lateral (
    select pr.brand, pr.name,
           -- 0239: эх үнэртний cutout (туг нээлттэй үед).
           (select case when feature_enabled('packshot_cutout')
                        then coalesce(pi.cutout_url, pi.url) else pi.url end
              from product_images pi
             where pi.product_id = pr.id and pi.is_visible
             order by pi.sort_order limit 1) as image
      from products pr where pr.id = p.product_id
  ) lp on true
  where feature_enabled('extras_shop')
    and p.status = 'published'
    -- Грамын сав нь савны тоон нөөцгүйгээр утгагүй.
    and (p.inventory_mode <> 'shared_vial' or feature_enabled('vial_inventory'))
  group by p.id, c.id, lp.brand, lp.name, lp.image, m.notice, m.requires_consent;
$$;
