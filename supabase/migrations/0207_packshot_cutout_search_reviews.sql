-- Cutout зураг (туг `packshot_cutout`, 0206) — хайлт ба нүүрний сэтгэгдэл.
--
-- `global_search`-ийн барааны мөр, `public_reviews`-ийн бараанд үндсэн
-- зургийн `cutout_url`-ийг нэмж буцаана. Аль зургийг харуулахыг апп тугаар
-- шийднэ (хайлт: `useFeatureFlag`, сэтгэгдэл: `isFeatureEnabled`) — энд
-- зөвхөн унших багана нэмэгдэнэ, юу ч бичигдэхгүй.
--
-- Expand only:
--  - `public_reviews`: шинэ багана ТӨГСГӨЛД (create or replace view). Бие нь
--    0198-ийнх.
--  - `global_search`: буцаах төрөлд `image_cutout_url` ТӨГСГӨЛД нэмэгдэх тул
--    drop → create (0181-ийн загвар); параметр өөрчлөгдөөгүй, хуучин код
--    нэмэлт баганыг үл тоомсорлоно. Бие нь 0148-ийнх, бараа бусад мөрөнд null.

create or replace view public_reviews as
  select
    r.id,
    r.product_id,
    r.user_id,
    r.rating,
    r.body,
    r.created_at,
    r.updated_at,
    nullif(btrim(pf.full_name), '') as author_name,
    pf.avatar_url as author_avatar,
    p.name as product_name,
    p.slug as product_slug,
    p.brand as product_brand,
    p.is_active as product_is_active,
    (select pi.url from product_images pi
      where pi.product_id = p.id and pi.is_visible
      order by pi.sort_order limit 1) as product_image,
    r.collection_id,
    c.name as collection_name,
    c.slug as collection_slug,
    c.is_active as collection_is_active,
    r.is_featured,
    review_author_verified(r.user_id) as author_verified,
    case when feature_enabled('profile_info') then pf.gender end
      as author_gender,
    case when feature_enabled('profile_info')
      then review_author_age_group(pf.birthday) end
      as author_age_group,
    -- 0207: ЗӨВХӨН төгсгөлд.
    (select pi.cutout_url from product_images pi
      where pi.product_id = p.id and pi.is_visible
      order by pi.sort_order limit 1) as product_cutout
  from reviews r
  left join products p on p.id = r.product_id
  left join collections c on c.id = r.collection_id
  left join profiles pf on pf.id = r.user_id
  where r.status = 'approved' and r.is_visible;

grant select on public_reviews to anon, authenticated;

drop function if exists global_search(text[], int);

create or replace function global_search(p_terms text[], p_limit int default 5)
returns table (
  kind text,
  id uuid,
  slug text,
  title text,
  subtitle text,
  image_url text,
  price int,
  sold_out boolean,
  item_count int,
  member_images text[],
  score real,
  image_cutout_url text
)
language sql
stable
set search_path = public, extensions
as $$
  with args as (
    select
      (select array_agg('%' || t || '%') from unnest(p_terms) t) as patterns,
      coalesce(p_terms[1], '') as head,
      array_to_string(p_terms, ' ') as joined
  ),
  products_hit as (
    select
      'product'::text as kind,
      p.id, p.slug, p.name as title, p.brand as subtitle,
      (select pi.url
         from product_images pi
        where pi.product_id = p.id and pi.is_visible
        order by pi.sort_order
        limit 1) as image_url,
      v.starting_price as price,
      (v.sellable_count = 0) as sold_out,
      null::int as item_count,
      null::text[] as member_images,
      (case
         when p.search_text like a.head || '%' then 2
         when p.search_text like '% ' || a.head || '%' then 1
         else 0
       end
       + similarity(p.search_text, a.joined)
       - case when v.sellable_count = 0 then 0.5 else 0 end)::real as score,
      (select pi.cutout_url
         from product_images pi
        where pi.product_id = p.id and pi.is_visible
        order by pi.sort_order
        limit 1) as image_cutout_url
    from products p
    cross join args a
    left join inventory inv on inv.product_id = p.id
    join lateral (
      select
        count(*) filter (where sellable) as sellable_count,
        coalesce(
          min(eff_price) filter (where sellable),
          min(eff_price) filter (where pv.is_active),
          0
        )::int as starting_price
      from product_variants pv
      cross join lateral (
        select
          variant_price(pv.*) as eff_price,
          variant_sellable(pv.*, p.gender, inv.is_sold_out, inv.available_ml)
            as sellable
      ) c
      where pv.product_id = p.id
    ) v on true
    where p.is_active
      and p.search_text like all (a.patterns)
    order by score desc, p.name
    limit greatest(coalesce(p_limit, 5), 1)
  ),
  collections_hit as (
    select
      'collection'::text as kind,
      c.id, c.slug, c.name as title,
      (select string_agg(p.name, ' · ' order by ci.sort_order, p.name)
         from collection_items ci
         join products p on p.id = ci.product_id
        where ci.collection_id = c.id) as subtitle,
      c.image_url,
      null::int as price,
      false as sold_out,
      (select count(*)::int from collection_items ci where ci.collection_id = c.id) as item_count,
      (select array_agg(img order by ord)
         from (
           select ci.sort_order as ord,
                  (select pi.url
                     from product_images pi
                    where pi.product_id = ci.product_id and pi.is_visible
                    order by pi.sort_order
                    limit 1) as img
             from collection_items ci
            where ci.collection_id = c.id
            order by ci.sort_order
            limit 4
         ) m
        where img is not null) as member_images,
      (case
         when c.search_text like a.head || '%' then 2
         when c.search_text like '% ' || a.head || '%' then 1
         else 0
       end + similarity(c.search_text, a.joined))::real as score,
      null::text as image_cutout_url
    from collections c
    cross join args a
    where c.is_active
      and c.type = 'base'
      and c.user_id is null
      and c.search_text like all (a.patterns)
    order by score desc, c.name
    limit greatest(coalesce(p_limit, 5), 1)
  ),
  posts_hit as (
    select
      'post'::text as kind,
      b.id, b.slug, b.title, nullif(b.category, '') as subtitle,
      b.cover_url as image_url,
      null::int as price,
      false as sold_out,
      null::int as item_count,
      null::text[] as member_images,
      (case
         when b.search_text like a.head || '%' then 2
         when b.search_text like '% ' || a.head || '%' then 1
         else 0
       end + similarity(b.search_text, a.joined))::real as score,
      null::text as image_cutout_url
    from blog_posts b
    cross join args a
    where b.is_published
      and b.search_text like all (a.patterns)
    order by score desc, b.published_at desc
    limit greatest(coalesce(p_limit, 5), 1)
  ),
  brands_hit as (
    select
      'brand'::text as kind,
      br.id, br.slug, br.name as title, null::text as subtitle,
      br.logo_url as image_url,
      null::int as price,
      false as sold_out,
      (select count(*)::int from products p
        where p.is_active and lower(p.brand) = lower(br.name)) as item_count,
      null::text[] as member_images,
      (case
         when br.search_text like a.head || '%' then 2
         when br.search_text like '% ' || a.head || '%' then 1
         else 0
       end + similarity(br.search_text, a.joined))::real as score,
      null::text as image_cutout_url
    from brands br
    cross join args a
    where br.is_active
      and br.search_text like all (a.patterns)
    order by score desc, br.name
    limit greatest(coalesce(p_limit, 5), 1)
  ),
  extras_hit as (
    -- 0148: нэмэлт бараа (туг `extras_shop`). Хүснэгт жижиг тул индексгүй
    -- нэр + ангиллаар шууд шүүнэ. «Дууссан» нь дэлгүүрийн каталогийн дүрэм
    -- (`extras_catalog`) — нэг эх сурвалж.
    select
      'extra'::text as kind,
      e.id, e.slug, e.name as title, e.category_name as subtitle,
      e.image_url,
      e.from_price as price,
      e.sold_out,
      null::int as item_count,
      null::text[] as member_images,
      (case
         when search_normalize(e.name) like a.head || '%' then 2
         when search_normalize(e.name) like '% ' || a.head || '%' then 1
         else 0
       end
       + similarity(search_normalize(e.name || ' ' || e.category_name), a.joined)
       - case when e.sold_out then 0.5 else 0 end)::real as score,
      null::text as image_cutout_url
    from extras_catalog() e
    cross join args a
    where search_normalize(e.name || ' ' || e.category_name || ' '
                           || coalesce(e.leftover_brand, '') || ' '
                           || coalesce(e.leftover_product, ''))
          like all (a.patterns)
    order by score desc, e.name
    limit greatest(coalesce(p_limit, 5), 1)
  )
  select * from products_hit
  union all select * from collections_hit
  union all select * from posts_hit
  union all select * from brands_hit
  union all select * from extras_hit;
$$;

revoke all on function global_search(text[], int) from public;
grant execute on function global_search(text[], int) to anon, authenticated;
