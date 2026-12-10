-- «Төстэй бараа» (`related_products`)-д cutout зураг — туг `packshot_cutout`.
--
-- 0206 нь `catalog_items`-д `image_cutout_url` нэмж `catalog_search`-ийг
-- шинэчилсэн ч `related_products` (0059) хуучин баганаараа үлдсэн тул
-- барааны хуудасны «Төстэй бараа» карт cutout-гүй (хуучин packshot) гардаг
-- байв. Карт (`ProductCardImage`) ба `fromCatalogRow` нь `image_cutout_url`-ийг
-- аль хэдийн уншдаг — зөвхөн функцийн буцаах баганад нэмнэ.
--
-- Expand only: буцаах төрлийн ТӨГСГӨЛД шинэ багана (төрөл өөрчлөгдөх тул
-- drop + create — 0206-ийн `catalog_search`-ийн загвар), параметр
-- өөрчлөгдөөгүй; хуучин код нэмэлт баганыг үл тоомсорлоно. Юу ч бичихгүй,
-- зөвхөн уншина; туг хаалттай бол карт cutout-ийг харуулахгүй.
-- Бие нь 0059-ийнх.

drop function if exists related_products(text, int);

create or replace function related_products(
  p_slug  text,
  p_limit int default 4
)
returns table (
  id                  uuid,
  slug                text,
  name                text,
  brand               text,
  gender              text,
  concentration       text,
  scent_families      text[],
  seasons             text[],
  image_url           text,
  image_alt           text,
  starting_price      int,
  starting_base_price int,
  tags                text[],
  is_featured         boolean,
  sold_out            boolean,
  rating_avg          numeric,
  rating_count        int,
  created_at          timestamptz,
  -- 0211: ЗӨВХӨН төгсгөлд нэмнэ.
  image_cutout_url    text
)
language sql
stable
set search_path = public, extensions
as $$
  with me as (
    select
      p.id,
      p.brand,
      p.gender::text as gender,
      p.concentration::text as concentration,
      coalesce(p.scent_families, '{}') as families,
      coalesce(p.seasons::text[], '{}') as seasons,
      coalesce((
        select array_agg(t.kind::text)
          from product_tags pt join tags t on t.id = pt.tag_id
         where pt.product_id = p.id), '{}') as tags,
      coalesce((
        select array_agg(ct.slug)
          from product_custom_tags pct join custom_tags ct on ct.id = pct.tag_id
         where pct.product_id = p.id), '{}') as ctags
    from products p
    where p.slug = p_slug and p.is_active
  ),
  scored as (
    select
      c.*,
      (
        -- Хуваалцсан бүл/улирал бүр тоологдоно: хоёр бүл нь таарсан үнэр нь
        -- нэг нь таарсанаас дээгүүр гарна.
        4 * (select count(*) from unnest(coalesce(c.scent_families, '{}')) f
              where f = any (me.families))
      + case when c.brand = me.brand then 3 else 0 end
      + case when c.gender = me.gender then 2 else 0 end
      + 2 * (select count(*) from unnest(coalesce(c.seasons, '{}')) s
              where s = any (me.seasons))
      + case when c.concentration = me.concentration then 1 else 0 end
      + (select count(*) from unnest(coalesce(c.tags, '{}')) t
          where t = any (me.tags))
      -- Админы нэмэлт таг (0044) нь хэрэглээ/шинжийг илэрхийлдэг тул хүнд.
      + 2 * (select count(*) from unnest(coalesce(ct.slugs, '{}')) x
              where x = any (me.ctags))
      ) as score
    from catalog_items c
    cross join me
    left join lateral (
      select array_agg(ct2.slug) as slugs
        from product_custom_tags pct
        join custom_tags ct2 on ct2.id = pct.tag_id
       where pct.product_id = c.id
    ) ct on true
    where c.id <> me.id
  )
  select
    id, slug, name, brand, gender, concentration, scent_families, seasons,
    image_url, image_alt, starting_price, starting_base_price, tags,
    is_featured, (sellable_count = 0) as sold_out,
    rating_avg, rating_count, created_at, image_cutout_url
  from scored
  where score > 0
  order by score desc, name
  limit greatest(coalesce(p_limit, 4), 1);
$$;

comment on function related_products(text, int) is
  'Төстэй бараа: хуваалцсан шинж чанараар оноолж эрэмбэлнэ. '
  'src/features/products/api.ts дахь getRelated()-ийн толь хувилбар.';

revoke all on function related_products(text, int) from public;
grant execute on function related_products(text, int) to anon, authenticated;
