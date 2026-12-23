-- Бүтэн үнэртэнд купон үйлчлэхгүй (2026-12, клиентийн шийдвэр).
-- Туг: `coupon_sealed_exclusion` (хаалттай үүснэ).
--
-- Бүтэн (лацтай) үнэртнийг маш бага ашигтай зардаг тул купоны хөнгөлөлт
-- алдагдал болно. Сагсыг хаахгүй — бүтэн сав, энгийн бараа нэг захиалгад
-- явна; купон зөвхөн ХАМРАГДАХ мөрүүдийн нийлбэр дээр бодогдоно:
--
--   хамрагдах дүн = subtotal − бүтэн савны мөрүүдийн дүн (сангийн үнээр)
--   хувийн купон   = floor(хамрагдах дүн × % / 100), max_discount хэвээр
--   мөнгөн купон   = least(купоны дүн, хамрагдах дүн)
--   доод босго     = хамрагдах дүнгээр шалгана
--   хамрагдах дүн 0 = NO_ELIGIBLE_ITEMS (ашигласанд тооцогдохгүй)
--
-- Бүтэн сав гэж юуг үзэх вэ: нэмэлт барааны ангилал `bottled` + нөөцийн
-- горим `local_quantity` (= TS-ийн `bottleKind() === "sealed"`,
-- src/features/extras/lib/bottle-kind.ts). Нэр, үнэ, ml-ээр таамаглахгүй.
-- Үлдэгдэлтэй шил (`bottled` + `leftover_liquid`), хоосон шил, дагалдах
-- хэрэгсэл, үнэртний декант, багц хэвээр купонд хамрагдана.
--
-- Хөндөхгүй: V point (бүтэн саванд зарцуулж болно — `subtotal − discount`
-- хэвээр), оноо цуглуулах, хүрд, tier, leaderboard, шинэ купон олгох босго
-- (`grant_reward_coupon` нь `subtotal − discount` хэвээр), бэлгийн карт
-- (тусдаа урсгал, place_order-оор явдаггүй).
--
-- Expand only: шинэ функц + `place_order_core`-ийн бие (0149-ийнх, купоны
-- суурь л өөрчлөгдсөн). Туг хаалттай үед excluded = 0 → яг хуучин дүн.
-- `validate_coupon(text,int,uuid)` хэвээр — хуучин код түүнийг дуудсаар
-- ажиллана.

insert into feature_flags (key) values ('coupon_sealed_exclusion')
  on conflict do nothing;

------------------------------------------------------------------------------
-- 1. Бүтэн сав мөн эсэх — нэг эх сурвалж
------------------------------------------------------------------------------

create or replace function extra_variant_coupon_excluded(p_variant uuid)
returns boolean language sql stable as $$
  select exists (
    select 1
      from extra_variants v
      join extra_products p on p.id = v.extra_id
      join extra_categories c on c.id = p.category_id
     where v.id = p_variant
       and c.slug = 'bottled'
       and p.inventory_mode = 'local_quantity'
  );
$$;

comment on function extra_variant_coupon_excluded(uuid) is
  'Купонд хамрагдахгүй нэмэлт бараа (0238): бүтэн, лацтай үнэртэн — ангилал '
  'bottled + local_quantity (TS bottleKind = sealed). Тугаас үл хамаарна.';

------------------------------------------------------------------------------
-- 2. Сагсны нэмэлт барааны дүн — урьдчилсан шалгалт (route) ба place_order
--    хоёулаа үүнийг дуудна. Үнэ, хамаарлыг САНГААС уншина (place_order-ийн
--    `extra_variants.price`-тэй ижил).
--
--    p_extras: [{ "extra_variant_id": uuid, "qty": int }, ...]
--    Хариу:    { "total": int,        -- бүх мөрийн дүн (тугаас үл хамаарна)
--                "amount": int,       -- купонд хамрагдахгүй (бүтэн сав) дүн
--                "variant_ids": [] }  -- хамрагдахгүй хувилбарууд
--    Туг хаалттай бол amount = 0, variant_ids = [] — купон хуучнаараа.
------------------------------------------------------------------------------

create or replace function coupon_excluded_extras(p_extras jsonb)
returns jsonb language plpgsql stable as $$
declare
  v_on boolean := feature_enabled('coupon_sealed_exclusion');
  v_total bigint := 0;
  v_amount bigint := 0;
  v_ids jsonb := '[]'::jsonb;
begin
  if p_extras is null or jsonb_typeof(p_extras) <> 'array' then
    return jsonb_build_object('total', 0, 'amount', 0, 'variant_ids', v_ids);
  end if;

  select coalesce(sum(ev.price::bigint * l.qty), 0),
         coalesce(sum(ev.price::bigint * l.qty)
                    filter (where v_on and extra_variant_coupon_excluded(ev.id)), 0),
         coalesce(jsonb_agg(distinct ev.id)
                    filter (where v_on and extra_variant_coupon_excluded(ev.id)),
                  '[]'::jsonb)
    into v_total, v_amount, v_ids
    from (
      select nullif(x->>'extra_variant_id', '') as id,
             greatest(coalesce((x->>'qty')::int, 0), 0) as qty
        from jsonb_array_elements(p_extras) x
       where jsonb_typeof(x) = 'object'
         and coalesce(x->>'extra_variant_id', '') ~ '^[0-9a-f-]{36}$'
    ) l
    join extra_variants ev on ev.id = l.id::uuid;

  return jsonb_build_object(
    'total', least(v_total, 2147483647)::int,
    'amount', least(v_amount, 2147483647)::int,
    'variant_ids', v_ids);
end $$;

comment on function coupon_excluded_extras(jsonb) is
  'Сагсны нэмэлт барааны сангийн үнээрх нийт дүн, купонд хамрагдахгүй '
  '(бүтэн сав) дүн ба хувилбарын id (0238). Туг coupon_sealed_exclusion '
  'хаалттай бол хамрагдахгүй дүн 0.';

------------------------------------------------------------------------------
-- 3. validate_coupon_cart — validate_coupon-ыг ХАМРАГДАХ дүнгээр дуудна.
--    Купоны бусад бүх нөхцөл (идэвх, хугацаа, ашиглалт, зочин) өөрчлөгдөхгүй.
------------------------------------------------------------------------------

create or replace function validate_coupon_cart(
  p_code text, p_subtotal int, p_excluded int, p_user uuid default null
) returns jsonb language plpgsql stable as $$
declare
  v_excluded int := least(greatest(coalesce(p_excluded, 0), 0),
                          greatest(coalesce(p_subtotal, 0), 0));
  v_base int := greatest(coalesce(p_subtotal, 0), 0) - v_excluded;
  r jsonb;
begin
  r := validate_coupon(p_code, v_base, p_user);
  -- Сагсанд зөвхөн хамрагдахгүй бараа: доод босгогүй купон 0₮ «хүчинтэй»,
  -- босготой нь MIN_SUBTOTAL гэж гарах байсан. Аль аль нь буруу мэдэгдэл.
  if v_excluded > 0 and v_base = 0
     and ((r->>'valid')::boolean or r->>'reason' = 'MIN_SUBTOTAL') then
    return jsonb_build_object('valid', false, 'discount', 0,
      'reason', 'NO_ELIGIBLE_ITEMS', 'base', 0);
  end if;
  return r || jsonb_build_object('base', v_base);
end $$;

comment on function validate_coupon_cart(text, int, int, uuid) is
  'Купоныг сагсны хамрагдах дүнгээр (subtotal − excluded) шалгана (0238). '
  'Хариу = validate_coupon + base; хамрагдах бараа байхгүй бол NO_ELIGIBLE_ITEMS.';

revoke all on function extra_variant_coupon_excluded(uuid) from public, anon, authenticated;
revoke all on function coupon_excluded_extras(jsonb) from public, anon, authenticated;
revoke all on function validate_coupon_cart(text, int, int, uuid) from public, anon, authenticated;
do $$ begin
  grant execute on function coupon_excluded_extras(jsonb) to service_role;
  grant execute on function validate_coupon_cart(text, int, int, uuid) to service_role;
exception when undefined_object then null; end $$;

------------------------------------------------------------------------------
-- 4. place_order_core — 0149-ийн бие (0155-д нэр нь солигдсон). Өөрчлөлт:
--    §6 дүнгийн дараа хамрагдахгүй дүнг бодож, купоныг validate_coupon_cart-
--    аар шалгана. Бусад мөр 0149-тэй үг үсэгт ижил.
------------------------------------------------------------------------------

create or replace function place_order_core(p_order jsonb, p_items jsonb)
returns jsonb language plpgsql as $$
declare
  v_user uuid := nullif(p_order->>'user_id', '')::uuid;
  v_code text := nullif(btrim(coalesce(p_order->>'coupon_code', '')), '');
  v_shipping int := coalesce((p_order->>'shipping_fee')::int, 0);
  v_loyalty_req int := greatest(coalesce((p_order->>'loyalty_used')::int, 0), 0);
  v_reserve_min int := coalesce((p_order->>'reserve_minutes')::int, 30);
  v_expected jsonb := case when jsonb_typeof(p_order->'expected') = 'object'
                           then p_order->'expected' end;
  v_gift_picks jsonb := case when jsonb_typeof(p_order->'gift_product_ids') = 'array'
                             then p_order->'gift_product_ids' end;
  -- Хүргэх өдөр (0052): хамгийн эрт нь маргааш (UB).
  v_deliver_on date := greatest(
    coalesce(nullif(p_order->>'deliver_on', '')::date,
             ((now() at time zone 'Asia/Ulaanbaatar')::date + 1)),
    ((now() at time zone 'Asia/Ulaanbaatar')::date + 1)
  );
  v_vials_on boolean := feature_enabled('vial_inventory');
  v_lines jsonb;          -- хэвийн болгосон мөрүүд (perfume / bundle / gift / extra)
  v_line jsonb;
  v_idx int;
  v_product uuid;
  v_variant uuid;
  v_ml int;
  v_qty int;
  v_kind text;
  v_unit int;
  v_list int;
  v_price_changes jsonb := '[]'::jsonb;
  v_subtotal bigint := 0;
  v_gross bigint := 0;
  v_discount int := 0;
  v_loyalty int := 0;
  v_total bigint;
  v_coupon jsonb;
  v_coupon_id uuid;
  v_excluded int := 0;  -- 0238: купонд хамрагдахгүй (бүтэн сав) дүн
  v_redeem_rate numeric;
  v_avail_points int;
  v_points_max int;
  v_points_used int;
  v_entitled int;
  v_pool jsonb;
  v_pool_on boolean;
  v_gift_taken jsonb := '{}'::jsonb;   -- product_id → тоо
  v_gift_total int := 0;
  v_omitted jsonb := '[]'::jsonb;
  v_vial1 uuid;
  v_vial1_left int;     -- null = хязгааргүй
  v_ml_left int;
  v_order_id uuid;
  v_order_no text;
  v_item_id uuid;
  v_row record;
  v_ev extra_variants;
  v_ep extra_products;
  v_cat_name text;
  v_vial vials;
  v_label text;
  v_image text;
  v_n int := 0;
begin
  -- ── 1. Мөрүүдийг хэвийн болгох ─────────────────────────────────────
  -- `kind`-гүй (хуучин route) мөр: is_gift → gift, unit_price-тэй → bundle,
  -- бусад нь perfume. Шинэ route бэлгийг `gift_product_ids`-ээр илгээнэ.
  select coalesce(jsonb_agg(x.line order by x.n), '[]'::jsonb) into v_lines
    from (
      select e.n, e.x || jsonb_build_object(
        'idx', e.n,
        'kind', coalesce(e.x->>'kind',
          case when coalesce((e.x->>'is_gift')::boolean, false) then 'gift'
               when e.x ? 'unit_price' or e.x ? 'collection_name' then 'bundle'
               else 'perfume' end)) as line
        from jsonb_array_elements(coalesce(p_items, '[]'::jsonb))
             with ordinality e(x, n)
    ) x;

  for v_line in select * from jsonb_array_elements(v_lines) loop
    v_kind := v_line->>'kind';
    v_qty := (v_line->>'qty')::int;
    if v_kind not in ('perfume', 'bundle', 'gift', 'extra')
       or v_qty is null or v_qty <= 0 or v_qty > 99 then
      raise exception 'ITEMS_UNAVAILABLE:' using errcode = 'check_violation';
    end if;
    if v_kind = 'extra' then
      if nullif(v_line->>'extra_variant_id', '') is null then
        raise exception 'ITEMS_UNAVAILABLE:' using errcode = 'check_violation';
      end if;
      -- Туг хаалттай үед нэмэлт барааны ШИНЭ reserve үүсэхгүй (§6.3 дүрэм 2).
      if not feature_enabled('extras_shop') then
        raise exception 'EXTRAS_DISABLED' using errcode = 'check_violation';
      end if;
      continue;
    end if;
    v_variant := nullif(v_line->>'variant_id', '')::uuid;
    v_ml := (v_line->>'ml')::int;
    if v_ml is null or v_ml <= 0 then
      raise exception 'ITEMS_UNAVAILABLE:%', coalesce(v_variant::text, '')
        using errcode = 'check_violation';
    end if;
    -- Бэлгийн мөр = хэмжээгүй, яг GIFT_SAMPLE_ML (0132).
    if (v_kind = 'gift') <> (v_variant is null) or (v_kind = 'gift' and v_ml <> 1) then
      raise exception 'ITEMS_UNAVAILABLE:%', coalesce(v_variant::text, '')
        using errcode = 'check_violation';
    end if;
  end loop;

  -- ── 2. Түгжих — НЭГ дараалал, id-аар эрэмбэлж ─────────────────────
  if v_user is not null and v_loyalty_req > 0 then
    perform 1 from profiles where id = v_user for update;
  end if;
  if v_code is not null and v_user is not null then
    select id into v_coupon_id from coupons
     where upper(code) = upper(v_code)
     order by id limit 1
     for update;
  end if;

  perform 1 from products
   where id in (
     select (l->>'product_id')::uuid from jsonb_array_elements(v_lines) l
      where l->>'kind' <> 'extra'
     union
     select (g #>> '{}')::uuid from jsonb_array_elements(coalesce(v_gift_picks, '[]')) g
      where (g #>> '{}') ~ '^[0-9a-f-]{36}$')
   order by id for share;
  perform 1 from product_variants
   where id in (select (l->>'variant_id')::uuid from jsonb_array_elements(v_lines) l
                 where l->>'kind' in ('perfume', 'bundle'))
   order by id for share;

  -- Нэмэлт барааны мөрүүд: хувилбар → бараа (үлдэгдэлтэй шилний эх үнэртний
  -- inventory-г бусадтай хамт түгжихийн тулд эхлээд уншина).
  perform 1 from inventory
   where product_id in (
     select (l->>'product_id')::uuid from jsonb_array_elements(v_lines) l
      where l->>'kind' <> 'extra'
     union
     select (g #>> '{}')::uuid from jsonb_array_elements(coalesce(v_gift_picks, '[]')) g
      where (g #>> '{}') ~ '^[0-9a-f-]{36}$'
     union
     select ep.product_id from jsonb_array_elements(v_lines) l
       join extra_variants ev on ev.id = (l->>'extra_variant_id')::uuid
       join extra_products ep on ep.id = ev.extra_id
      where l->>'kind' = 'extra' and ep.product_id is not null)
   order by product_id for update;
  perform 1 from extra_products
   where id in (select ev.extra_id from jsonb_array_elements(v_lines) l
                  join extra_variants ev on ev.id = (l->>'extra_variant_id')::uuid
                 where l->>'kind' = 'extra')
   order by id for share;
  perform 1 from extra_variants
   where id in (select (l->>'extra_variant_id')::uuid from jsonb_array_elements(v_lines) l
                 where l->>'kind' = 'extra')
   order by id for update;
  if v_vials_on then
    perform 1 from vials
     where id in (
       select vial_for(perfume_vial_style((l->>'product_id')::uuid, (l->>'ml')::int),
                       (l->>'ml')::int)
         from jsonb_array_elements(v_lines) l where l->>'kind' in ('perfume', 'bundle')
       union
       select ev.vial_id from jsonb_array_elements(v_lines) l
         join extra_variants ev on ev.id = (l->>'extra_variant_id')::uuid
        where l->>'kind' = 'extra' and ev.vial_id is not null
       union
       select vial_for(null, 1))
     order by id for update;
  end if;
  perform 1 from leftover_liquid_locks
   where extra_product_id in (
     select ev.extra_id from jsonb_array_elements(v_lines) l
       join extra_variants ev on ev.id = (l->>'extra_variant_id')::uuid
      where l->>'kind' = 'extra' and ev.inventory_mode = 'leftover_liquid')
   order by extra_product_id for update;

  -- ── 3. Үнэртний мөр: худалдаанд, хэмжээ идэвхтэй, сав ────────────────
  for v_line in select * from jsonb_array_elements(v_lines) loop
    v_kind := v_line->>'kind';
    continue when v_kind = 'extra';
    v_product := (v_line->>'product_id')::uuid;
    v_variant := nullif(v_line->>'variant_id', '')::uuid;
    v_ml := (v_line->>'ml')::int;
    perform 1 from products p where p.id = v_product and p.status = 'active';
    if not found then
      raise exception 'ITEMS_UNAVAILABLE:%', coalesce(v_variant::text, '')
        using errcode = 'check_violation';
    end if;
    if v_variant is not null then
      perform 1 from product_variants pv
        where pv.id = v_variant and pv.product_id = v_product
          and pv.ml = v_ml and pv.is_active;
      if not found then
        raise exception 'ITEMS_UNAVAILABLE:%', v_variant
          using errcode = 'check_violation';
      end if;
    end if;
    -- Савны хуучин түгжээ (0095) — тоон горим хаалттай үед.
    if not v_vials_on and v_kind <> 'gift' then
      perform 1 from products p
        where p.id = v_product
          and (bottle_active(p.gender, v_ml)
               or exists (select 1 from product_variants pv
                           where pv.product_id = p.id and pv.ml = v_ml
                             and pv.bottle_override));
      if not found then
        raise exception 'BOTTLE_UNAVAILABLE:%:%',
          (select gender from products where id = v_product), v_ml
          using errcode = 'check_violation';
      end if;
    end if;
  end loop;

  -- ── 4. Нэмэлт бараа: идэвхтэй, нийтэлсэн, үнэ, тоо ─────────────────
  for v_row in
    select (l->>'extra_variant_id')::uuid as id,
           sum((l->>'qty')::int)::int as qty,
           -- Ижил хувилбар хоёр мөрөөр ирвэл нэгтгэнэ; харсан үнэ нь хамгийн
           -- сүүлийнх (ижил байх ёстой).
           (array_agg((l->>'expected_unit_price')::int order by (l->>'idx')::int desc))[1]
             as expected_price
      from jsonb_array_elements(v_lines) l
     where l->>'kind' = 'extra'
     group by 1
  loop
    select * into v_ev from extra_variants where id = v_row.id;
    select * into v_ep from extra_products where id = v_ev.extra_id;
    if v_ev.id is null or not v_ev.is_active or v_ev.price <= 0
       or v_ep.status <> 'published'
       or not exists (select 1 from extra_categories c
                       where c.id = v_ep.category_id and c.is_active)
       or (v_ev.inventory_mode = 'shared_vial' and not v_vials_on) then
      raise exception 'EXTRA_UNAVAILABLE:%', jsonb_build_object(
        'extra_variant_id', v_row.id) using errcode = 'check_violation';
    end if;
    if v_row.expected_price is not null and v_row.expected_price <> v_ev.price then
      v_price_changes := v_price_changes || jsonb_build_object(
        'extra_variant_id', v_row.id, 'unit_price', v_ev.price);
    end if;
    if v_ev.inventory_mode = 'local_quantity'
       and v_ev.on_hand_qty - v_ev.reserved_qty < v_row.qty then
      raise exception 'EXTRA_QTY_UNAVAILABLE:%', jsonb_build_object(
        'extra_variant_id', v_row.id,
        'available', greatest(v_ev.on_hand_qty - v_ev.reserved_qty, 0),
        'requested', v_row.qty) using errcode = 'check_violation';
    end if;
    if v_ev.inventory_mode = 'leftover_liquid'
       and (v_row.qty <> 1
            or not exists (select 1 from leftover_liquid_locks k
                            where k.extra_product_id = v_ep.id
                              and k.state = 'listed')
            or v_ev.on_hand_qty - v_ev.reserved_qty < 1) then
      raise exception 'LEFTOVER_ALREADY_SOLD:%', jsonb_build_object(
        'extra_variant_id', v_row.id) using errcode = 'check_violation';
    end if;
  end loop;
  -- Үнэ өөрчлөгдсөн бол сервер чимээгүй солихгүй — шинэ үнийг буцаана.
  if jsonb_array_length(v_price_changes) > 0 then
    raise exception 'EXTRA_PRICE_CHANGED:%', jsonb_build_object(
      'prices', v_price_changes) using errcode = 'check_violation';
  end if;

  -- ── 5. Шингэн ба савны хүрэлцээ ────────────────────────────────────
  for v_row in
    select (l->>'product_id')::uuid as product_id,
           sum((l->>'ml')::int * (l->>'qty')::int)::int as need
      from jsonb_array_elements(v_lines) l
     where l->>'kind' <> 'extra'
     group by 1
     order by 1
  loop
    select greatest(on_hand_ml - reserved_ml, 0) into v_ml_left
      from inventory where product_id = v_row.product_id;
    if coalesce(v_ml_left, 0) < v_row.need then
      raise exception 'INSUFFICIENT_STOCK:%', v_row.product_id
        using errcode = 'check_violation';
    end if;
  end loop;

  if v_vials_on then
    -- Сав бүрийн хэрэгцээ: үнэртний мөр (бэлгээс бусад) + грамын сав.
    for v_row in
      select v_id, sum(qty)::int as qty,
             (array_agg(product_id) filter (where product_id is not null))[1] as product_id,
             (array_agg(extra_variant_id) filter (where extra_variant_id is not null))[1]
               as extra_variant_id
        from (
          select vial_for(perfume_vial_style((l->>'product_id')::uuid, (l->>'ml')::int),
                          (l->>'ml')::int) as v_id,
                 (l->>'qty')::int as qty,
                 (l->>'product_id')::uuid as product_id,
                 null::uuid as extra_variant_id
            from jsonb_array_elements(v_lines) l
           where l->>'kind' in ('perfume', 'bundle')
          union all
          select ev.vial_id, (l->>'qty')::int, null, ev.id
            from jsonb_array_elements(v_lines) l
            join extra_variants ev on ev.id = (l->>'extra_variant_id')::uuid
           where l->>'kind' = 'extra' and ev.vial_id is not null
          union all
          -- Хуучин route-ийн бэлгийн мөр (1ml сав) — шинэ замд бэлгийг 7-р
          -- хэсэг тусад нь шалгаж, дууссан бол хасна.
          select vial_for(null, 1), (l->>'qty')::int,
                 (l->>'product_id')::uuid, null
            from jsonb_array_elements(v_lines) l
           where l->>'kind' = 'gift'
        ) need
       group by v_id
    loop
      select * into v_vial from vials where id = v_row.v_id;
      if v_vial.id is null or not v_vial.is_active
         or (v_vial.on_hand is not null
             and v_vial.on_hand - v_vial.reserved < v_row.qty) then
        raise exception 'VIAL_UNAVAILABLE:%', jsonb_build_object(
          'product_id', v_row.product_id,
          'extra_variant_id', v_row.extra_variant_id,
          'ml', v_vial.ml, 'style', v_vial.style)
          using errcode = 'check_violation';
      end if;
    end loop;
  end if;

  -- ── 6. Дүн ─────────────────────────────────────────────────────────
  for v_line in select * from jsonb_array_elements(v_lines) loop
    v_kind := v_line->>'kind';
    v_qty := (v_line->>'qty')::int;
    if v_kind = 'extra' then
      select price into v_unit from extra_variants
       where id = (v_line->>'extra_variant_id')::uuid;
      v_list := v_unit;
    elsif v_kind = 'gift' then
      v_unit := 0;
      v_list := 0;
    else
      select variant_price(pv.*) into v_list from product_variants pv
       where pv.id = (v_line->>'variant_id')::uuid;
      -- Багцын гишүүн: TS-ийн бодсон хямдарсан үнэ (priceCollectionLines).
      v_unit := case when v_kind = 'bundle'
                     then coalesce((v_line->>'unit_price')::int, v_list, 0)
                     else coalesce(v_list, 0) end;
      v_list := greatest(coalesce(v_list, v_unit), v_unit);
    end if;
    v_subtotal := v_subtotal + v_unit::bigint * v_qty;
    v_gross := v_gross + v_list::bigint * v_qty;
  end loop;
  if v_subtotal > 2147483647 or v_gross > 2147483647 then
    raise exception 'ORDER_TOO_LARGE' using errcode = 'check_violation';
  end if;

  -- Купон: зөвхөн бүртгэлтэй худалдан авагчид (0104), хүргэлтэд үйлчлэхгүй.
  -- 0238: бүтэн савны мөр купонд хамрагдахгүй — суурь нь хамрагдах дүн.
  -- Туг хаалттай бол excluded = 0 → validate_coupon-той яг ижил.
  if v_coupon_id is not null then
    v_excluded := (coupon_excluded_extras(coalesce((
        select jsonb_agg(l) from jsonb_array_elements(v_lines) l
         where l->>'kind' = 'extra'), '[]'::jsonb))->>'amount')::int;
    v_coupon := validate_coupon_cart(v_code, v_subtotal::int, v_excluded, v_user);
    if (v_coupon->>'valid')::boolean then
      v_discount := (v_coupon->>'discount')::int;
    end if;
  end if;

  -- V point (0144): хүрэлцэхгүй бол чимээгүй багасгахгүй.
  if v_user is not null and v_loyalty_req > 0 then
    select coalesce((value->>'redeemRate')::numeric, 1) into v_redeem_rate
      from settings where key = 'loyalty';
    v_redeem_rate := coalesce(v_redeem_rate, 1);
    select loyalty_points into v_avail_points from profiles where id = v_user;
    v_points_max := floor(coalesce(v_avail_points, 0) * v_redeem_rate)::int;
    if v_loyalty_req > v_points_max then
      raise exception 'LOYALTY_CHANGED:%',
        least(v_points_max, greatest(v_subtotal - v_discount, 0))
        using errcode = 'check_violation';
    end if;
    v_loyalty := least(v_loyalty_req, greatest(v_subtotal - v_discount, 0)::int);
  end if;

  v_total := v_subtotal + v_shipping - v_discount - v_loyalty;

  -- Баталсан дүн өөрчлөгдөхгүй (§2.2 K) — `expected` ирсэн үед.
  if v_expected is not null then
    if (v_expected->>'subtotal')::bigint is distinct from v_subtotal then
      raise exception 'TOTAL_CHANGED:%', jsonb_build_object(
        'subtotal', v_subtotal, 'discount', v_discount, 'loyalty_used', v_loyalty,
        'shipping_fee', v_shipping, 'total', v_total)
        using errcode = 'check_violation';
    end if;
    if (v_expected->>'discount')::int is distinct from v_discount then
      raise exception 'COUPON_CHANGED:%', jsonb_build_object(
        'subtotal', v_subtotal, 'discount', v_discount, 'loyalty_used', v_loyalty,
        'shipping_fee', v_shipping, 'total', v_total)
        using errcode = 'check_violation';
    end if;
    if (v_expected->>'loyalty_used')::int is distinct from v_loyalty then
      -- Хоёр замд нэг утга: ашиглаж болох дээд дүн (₮).
      raise exception 'LOYALTY_CHANGED:%',
        least(coalesce(v_points_max, 0), greatest(v_subtotal - v_discount, 0))
        using errcode = 'check_violation';
    end if;
    if (v_expected->>'shipping_fee')::int is distinct from v_shipping then
      raise exception 'SHIPPING_CHANGED:%', jsonb_build_object(
        'subtotal', v_subtotal, 'discount', v_discount, 'loyalty_used', v_loyalty,
        'shipping_fee', v_shipping, 'total', v_total)
        using errcode = 'check_violation';
    end if;
    if (v_expected->>'total')::bigint is distinct from v_total then
      raise exception 'TOTAL_CHANGED:%', jsonb_build_object(
        'subtotal', v_subtotal, 'discount', v_discount, 'loyalty_used', v_loyalty,
        'shipping_fee', v_shipping, 'total', v_total)
        using errcode = 'check_violation';
    end if;
  end if;

  -- ── 7. Бэлэг transaction дотор (§6.2 №4) ──────────────────────────
  -- Эрхээс илүү, үлдэгдэлгүй, 1ml сав дууссан сонголт ороогүй — захиалга
  -- үргэлжилнэ, хасагдсаныг хадгалж хэрэглэгчид мэдэгдэнэ. Бэлэг 0₮ тул
  -- баталсан дүнд нөлөөлөхгүй.
  if v_gift_picks is not null and jsonb_array_length(v_gift_picks) > 0 then
    v_entitled := gift_entitlement(v_subtotal - v_discount);
    select value into v_pool from settings where key = 'gift';
    v_pool_on := coalesce((v_pool->>'enabled')::boolean, true);
    if v_vials_on then
      v_vial1 := vial_for(null, 1);
      select case when not is_active then 0
                  when on_hand is null then null
                  else greatest(on_hand - reserved, 0) end
        into v_vial1_left from vials where id = v_vial1;
    end if;
    for v_line in select * from jsonb_array_elements(v_gift_picks) loop
      continue when (v_line #>> '{}') !~ '^[0-9a-f-]{36}$';
      v_product := (v_line #>> '{}')::uuid;
      -- Сангаас гадуурх / худалдаанаас гарсан сонголт чимээгүй унана (TS-ийн
      -- priceGiftLines-тэй ижил).
      continue when not v_pool_on
        or not coalesce(v_pool->'productIds', '[]'::jsonb) ? v_product::text
        or not exists (select 1 from products where id = v_product and status = 'active');
      continue when coalesce((v_gift_taken->>v_product::text)::int, 0) >= 2;  -- GIFT_PER_PRODUCT_LIMIT
      if v_gift_total >= v_entitled then
        v_omitted := v_omitted || jsonb_build_object('product_id', v_product, 'reason', 'threshold');
        continue;
      end if;
      select greatest(on_hand_ml - reserved_ml, 0) into v_ml_left
        from inventory where product_id = v_product;
      v_ml_left := coalesce(v_ml_left, 0)
        - coalesce((select sum((l->>'ml')::int * (l->>'qty')::int)
                      from jsonb_array_elements(v_lines) l
                     where l->>'kind' <> 'extra'
                       and (l->>'product_id')::uuid = v_product), 0)
        - coalesce((v_gift_taken->>v_product::text)::int, 0);
      if v_ml_left < 1 then
        v_omitted := v_omitted || jsonb_build_object('product_id', v_product, 'reason', 'stock');
        continue;
      end if;
      if v_vials_on and (v_vial1 is null or (v_vial1_left is not null and v_vial1_left < 1)) then
        v_omitted := v_omitted || jsonb_build_object('product_id', v_product, 'reason', 'vial');
        continue;
      end if;
      v_gift_taken := jsonb_set(v_gift_taken, array[v_product::text],
        to_jsonb(coalesce((v_gift_taken->>v_product::text)::int, 0) + 1));
      v_gift_total := v_gift_total + 1;
      if v_vial1_left is not null then v_vial1_left := v_vial1_left - 1; end if;
    end loop;
    -- Бэлгийн мөрүүд (бараа бүрт нэг мөр, qty-гаар) — сонгосон дарааллаар.
    for v_row in
      select (k)::uuid as product_id, (v_gift_taken->>k)::int as qty,
             min(n) as first_n
        from jsonb_object_keys(v_gift_taken) k
        join jsonb_array_elements_text(v_gift_picks) with ordinality p(id, n) on p.id = k
       group by k
       order by first_n
    loop
      v_lines := v_lines || jsonb_build_object(
        'idx', 1000 + v_row.first_n, 'kind', 'gift',
        'product_id', v_row.product_id, 'ml', 1, 'qty', v_row.qty);
    end loop;
  end if;

  -- ── 8. Захиалга ───────────────────────────────────────────────────
  insert into orders (
    user_id, payment_method, contact_name, contact_phone, contact_email,
    ship_city, ship_district, ship_detail, ship_zone, note,
    shipping_fee, coupon_code, reserve_expires_at, subtotal, gross_subtotal,
    discount, loyalty_used, total, deliver_on, omitted_gifts
  ) values (
    v_user,
    coalesce((p_order->>'payment_method')::payment_method_t, 'qpay'),
    p_order->>'contact_name', p_order->>'contact_phone', p_order->>'contact_email',
    coalesce(p_order->>'ship_city', 'Улаанбаатар'), p_order->>'ship_district',
    p_order->>'ship_detail', p_order->>'ship_zone', p_order->>'note',
    v_shipping, v_code,
    now() + (v_reserve_min || ' minutes')::interval,
    v_subtotal::int, v_gross::int, v_discount, v_loyalty, v_total::int, v_deliver_on,
    case when jsonb_array_length(v_omitted) > 0 then v_omitted end
  ) returning id, order_no into v_order_id, v_order_no;

  -- ── 9. Мөр + нөөц ─────────────────────────────────────────────────
  for v_line in
    select l from jsonb_array_elements(v_lines) l order by (l->>'idx')::int
  loop
    v_kind := v_line->>'kind';
    v_qty := (v_line->>'qty')::int;
    v_n := v_n + 1;
    if v_kind = 'extra' then
      select * into v_ev from extra_variants where id = (v_line->>'extra_variant_id')::uuid;
      select * into v_ep from extra_products where id = v_ev.extra_id;
      select name into v_cat_name from extra_categories where id = v_ep.category_id;
      v_vial := null;
      if v_ev.vial_id is not null then
        select * into v_vial from vials where id = v_ev.vial_id;
      end if;
      v_label := case v_ev.inventory_mode
        when 'shared_vial' then vial_label(v_vial.style, v_vial.ml)
        when 'leftover_liquid' then v_ep.remaining_ml || ' / ' || v_ep.full_ml || 'ml'
        else nullif(btrim(v_ev.label), '') end;
      v_image := coalesce(v_ep.images[1],
        (select pi.url from product_images pi
          where pi.product_id = v_ep.product_id and pi.is_visible
          order by pi.sort_order limit 1));
      insert into order_items (
        order_id, line_no, line_kind, product_name, brand, ml, unit_price, list_price,
        qty, line_total, extra_variant_id, extra_product_id, extra_inventory_mode,
        variant_label, image_url, extra_state, vial_id, vial_state
      ) values (
        v_order_id, v_n, 'extra', v_ep.name, coalesce(v_cat_name, ''), null,
        v_ev.price, v_ev.price, v_qty, v_ev.price * v_qty,
        v_ev.id, v_ep.id, v_ev.inventory_mode, v_label, v_image, 'reserved',
        v_ev.vial_id, case when v_ev.vial_id is not null then 'reserved' end
      ) returning id into v_item_id;
      if v_ev.inventory_mode = 'local_quantity' then
        perform extra_stock_move(v_ev.id, 'reserve', 0, v_qty,
          v_item_id || ':extra:reserve:0', v_item_id, 'Захиалга ' || v_order_no);
      elsif v_ev.inventory_mode = 'shared_vial' then
        perform vial_stock_move(v_ev.vial_id, 'reserve', 0, v_qty,
          v_item_id || ':vial:reserve:0', v_item_id, 'Захиалга ' || v_order_no);
      else
        update leftover_liquid_locks
           set state = 'reserved', order_item_id = v_item_id
         where extra_product_id = v_ep.id and state = 'listed';
        perform extra_stock_move(v_ev.id, 'reserve', 0, 1,
          v_item_id || ':extra:reserve:0', v_item_id, 'Захиалга ' || v_order_no);
      end if;
      continue;
    end if;

    v_product := (v_line->>'product_id')::uuid;
    v_variant := nullif(v_line->>'variant_id', '')::uuid;
    v_ml := (v_line->>'ml')::int;
    if v_kind = 'gift' then
      v_unit := 0;
      v_list := 0;
    else
      select variant_price(pv.*) into v_list from product_variants pv where pv.id = v_variant;
      v_unit := case when v_kind = 'bundle'
                     then coalesce((v_line->>'unit_price')::int, v_list, 0)
                     else coalesce(v_list, 0) end;
      v_list := greatest(coalesce(v_list, v_unit), v_unit);
    end if;
    v_vial := null;
    if v_vials_on then
      select * into v_vial from vials
       where id = vial_for(case when v_kind = 'gift' then null
                                else perfume_vial_style(v_product, v_ml) end,
                           v_ml);
    end if;
    insert into order_items (
      order_id, line_no, line_kind, product_id, variant_id, product_name, brand,
      ml, unit_price, list_price, qty, is_sample, line_total,
      collection_id, collection_name, is_gift, vial_id, vial_state
    )
    select v_order_id, v_n, 'perfume', v_product, v_variant, p.name, p.brand,
           v_ml, v_unit, v_list, v_qty,
           coalesce((v_line->>'is_sample')::boolean, v_kind = 'gift'),
           v_unit * v_qty,
           nullif(v_line->>'collection_id', '')::uuid,
           nullif(v_line->>'collection_name', ''),
           v_kind = 'gift',
           v_vial.id, case when v_vial.id is not null then 'reserved' end
      from products p where p.id = v_product
    returning id into v_item_id;
    if v_vial.id is not null then
      perform vial_stock_move(v_vial.id, 'reserve', 0, v_qty,
        v_item_id || ':vial:reserve:0', v_item_id, 'Захиалга ' || v_order_no);
    end if;
  end loop;

  -- Шингэний reserve — бараа бүрт нэг удаа, id-аар эрэмбэлж.
  for v_row in
    select (l->>'product_id')::uuid as product_id,
           sum((l->>'ml')::int * (l->>'qty')::int)::int as need
      from jsonb_array_elements(v_lines) l
     where l->>'kind' <> 'extra'
     group by 1 order by 1
  loop
    if not reserve_inventory(v_row.product_id, v_row.need) then
      raise exception 'INSUFFICIENT_STOCK:%', v_row.product_id
        using errcode = 'check_violation';
    end if;
  end loop;

  -- ── 10. Купон, оноо, түүх ─────────────────────────────────────────
  if v_discount > 0 then
    update coupons set used_count = used_count + 1 where id = v_coupon_id;
    insert into coupon_redemptions (coupon_id, user_id, order_id)
      values (v_coupon_id, v_user, v_order_id)
      on conflict do nothing;
  end if;
  if v_loyalty > 0 then
    v_points_used := ceil(v_loyalty / v_redeem_rate)::int;
    update profiles set loyalty_points = loyalty_points - v_points_used
     where id = v_user;
    insert into loyalty_ledger (user_id, order_id, delta, reason)
      values (v_user, v_order_id, -v_points_used, 'redeem');
  end if;

  insert into order_status_history (order_id, status, note, changed_by)
    values (v_order_id, 'pending', 'Захиалга үүсгэгдсэн', v_user);

  return order_summary(v_order_id);
end $$;

comment on function place_order_core(jsonb, jsonb) is
  'Захиалга үүсгэх цөм (0149, 0238): мөрүүдийг нэгтгэж, нэг дарааллаар '
  'түгжиж, үнийг сангаас, баталсан дүнг (expected) тулгаж, бэлгийг SQL-д '
  'бодно. Купон нь хамрагдах дүнгээр (бүтэн савгүй, 0238). Wrapper: place_order.';

revoke all on function place_order_core(jsonb, jsonb) from public, anon, authenticated;
grant execute on function place_order_core(jsonb, jsonb) to service_role;
