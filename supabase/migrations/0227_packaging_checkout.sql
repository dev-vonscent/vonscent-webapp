-- Бэлгийн боолтын сонголт checkout-д (packaging options, PR3/3).
-- Туг: `packaging_options`.
--
-- Захиалгад нэг боолт: `p_order.packaging_option_id` +
-- `expected_packaging_price`. place_order:
--   · сонголт идэвхтэй, харагдах хугацаанд, үнэ зөрөөгүйг шалгана;
--   · материал бүрийг түгжиж нөөц хүрэлцэхийг шалгаад RESERVE хийнэ;
--   · snapshot (нэр, нэмэгдсэн үнэ, материал × тоо × нэгж өртөг) бичнэ;
--   · `orders.packaging_fee` ба `total`-д үнийг нэмнэ.
-- Хүргэгдэхэд COMMIT, цуцлагдах / хугацаа дуусахад RELEASE, сэргээхэд
-- дахин RESERVE — савныхтай ижил `order_stock_*` мөчлөгөөр.
--
-- Expand only: `packaging_fee` default 0 тул хуучин код (боолтгүй
-- захиалга) өөрчлөгдөхгүй; `orders_total_chk`-д 0 нэмэгдэнэ. Туг
-- хаалттай үед place_order боолттой хүсэлтийг татгалзана (PACKAGING_DISABLED),
-- бусад нь хуучнаараа — snapshot, хөдөлгөөн юу ч бичигдэхгүй.

------------------------------------------------------------------------------
-- 1. orders.packaging_fee + total-ийн check
------------------------------------------------------------------------------

alter table orders
  add column if not exists packaging_fee int not null default 0
    check (packaging_fee >= 0);

-- Нэр нь хэрэглэгчийн баримтад (orders-ийн RLS-ээр уншигдана) —
-- `order_packaging` нь өртөгтэй тул зөвхөн ажилтанд.
alter table orders
  add column if not exists packaging_name text;

comment on column orders.packaging_fee is
  'Бэлгийн боолтын нэмэгдэх үнэ (0227) — total-д багтана. Задаргаа: order_packaging.';

do $$
begin
  -- 0149-д нөхцөлтэй нэмэгдсэн тул байгаа үед л шинэчилнэ.
  if exists (select 1 from pg_constraint where conname = 'orders_total_chk') then
    alter table orders drop constraint orders_total_chk;
    alter table orders add constraint orders_total_chk
      check (total = subtotal + shipping_fee + packaging_fee - discount - loyalty_used
             and discount <= subtotal
             and loyalty_used <= subtotal - discount);
  end if;
end $$;

------------------------------------------------------------------------------
-- 2. place_order (0199 wrapper + боолт)
------------------------------------------------------------------------------

create or replace function order_attach_packaging(
  p_order uuid, p_option uuid, p_expected_price int
) returns void language plpgsql as $$
declare
  v_opt packaging_options;
  v_today date := (now() at time zone 'Asia/Ulaanbaatar')::date;
  v_mat record;
  v_cost int := 0;
begin
  if not feature_enabled('packaging_options') then
    raise exception 'PACKAGING_DISABLED' using errcode = 'check_violation';
  end if;
  select * into v_opt from packaging_options where id = p_option for share;
  if not found or not v_opt.is_active
     or (v_opt.visible_from is not null and v_today < v_opt.visible_from)
     or (v_opt.visible_to is not null and v_today > v_opt.visible_to) then
    raise exception 'PACKAGING_UNAVAILABLE:%', jsonb_build_object('option_id', p_option)
      using errcode = 'check_violation';
  end if;
  if p_expected_price is distinct from v_opt.price then
    raise exception 'PACKAGING_PRICE_CHANGED:%',
      jsonb_build_object('option_id', p_option, 'price', v_opt.price)
      using errcode = 'check_violation';
  end if;

  -- Материалыг id-ийн дарааллаар түгжинэ (order_lock_stock-тэй ижил).
  perform 1 from packaging_materials
   where id in (select material_id from packaging_option_materials
                 where option_id = p_option)
   order by id for update;

  if not exists (select 1 from packaging_option_materials where option_id = p_option) then
    raise exception 'PACKAGING_UNAVAILABLE:%', jsonb_build_object('option_id', p_option)
      using errcode = 'check_violation';
  end if;

  for v_mat in
    select m.*, pm.qty as need
      from packaging_option_materials pm
      join packaging_materials m on m.id = pm.material_id
     where pm.option_id = p_option
     order by m.id
  loop
    if not v_mat.is_active or v_mat.on_hand - v_mat.reserved < v_mat.need then
      raise exception 'PACKAGING_UNAVAILABLE:%', jsonb_build_object(
        'option_id', p_option, 'material_id', v_mat.id)
        using errcode = 'check_violation';
    end if;
    v_cost := v_cost + round(v_mat.need * v_mat.unit_cost)::int;
  end loop;

  insert into order_packaging (order_id, option_id, name, is_seasonal, price,
    material_cost, state)
  values (p_order, p_option, v_opt.name, v_opt.is_seasonal, v_opt.price,
    v_cost, 'reserved');

  for v_mat in
    select m.*, pm.qty as need
      from packaging_option_materials pm
      join packaging_materials m on m.id = pm.material_id
     where pm.option_id = p_option
     order by m.id
  loop
    insert into order_packaging_materials (order_id, material_id, name, kind,
      qty, unit_cost, cost)
    values (p_order, v_mat.id, v_mat.name, v_mat.kind, v_mat.need,
      v_mat.unit_cost, round(v_mat.need * v_mat.unit_cost)::int);
    perform packaging_material_move(v_mat.id, 'reserve', 0, v_mat.need,
      p_order || ':pkg:' || v_mat.id || ':reserve:0', p_order, 'Захиалга');
  end loop;

  update orders
     set packaging_fee = v_opt.price,
         packaging_name = v_opt.name,
         total = total + v_opt.price
   where id = p_order;
end $$;

create or replace function place_order(p_order jsonb, p_items jsonb)
returns jsonb language plpgsql as $$
declare
  v_needs boolean;
  v_result jsonb;
  v_order uuid;
  v_pkg uuid := nullif(p_order->>'packaging_option_id', '')::uuid;
begin
  -- Сагсанд зөвшөөрөл шаардах горимын (хоосон шил, үлдэгдэлтэй шил) бараа?
  select exists (
    select 1
      from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) i
      join extra_variants v
        on v.id = nullif(i->>'extra_variant_id', '')::uuid
      join extra_products p on p.id = v.extra_id
      join extra_category_modes m
        on m.category_id = p.category_id
       and m.inventory_mode = p.inventory_mode
     where m.requires_consent
  ) into v_needs;

  if v_needs and not coalesce((p_order->>'used_goods_consent')::boolean, false) then
    raise exception 'USED_GOODS_CONSENT_REQUIRED' using errcode = 'check_violation';
  end if;
  -- Туг хаалттай үед core-ийн хүнд ажлаас өмнө.
  if v_pkg is not null and not feature_enabled('packaging_options') then
    raise exception 'PACKAGING_DISABLED' using errcode = 'check_violation';
  end if;

  -- `expected` нь барааны дүн (боолтгүй) — core түүгээр шалгана.
  v_result := place_order_core(p_order, p_items);
  v_order := (v_result->>'order_id')::uuid;

  if v_needs then
    update orders set used_goods_consent_at = coalesce(used_goods_consent_at, now())
     where id = v_order;
  end if;

  -- 0227: бэлгийн боолт — нөөц, snapshot, packaging_fee.
  if v_pkg is not null then
    perform order_attach_packaging(v_order, v_pkg,
      nullif(p_order->>'expected_packaging_price', '')::int);
  end if;

  -- 0189: хямдрал / багцын задаргаа (дүнг өөрчлөхгүй).
  perform order_apply_price_breakdown(v_order);

  -- 0199: хувийн купоны хувь — тооцооны «Купон (10%)» мөрөнд.
  perform order_snapshot_coupon_pct(v_order);
  return order_summary(v_order);
end $$;

comment on function place_order(jsonb, jsonb) is
  'Захиалга үүсгэх (0155 wrapper, 0189, 0199, 0227): хэрэглэсэн барааны '
  'зөвшөөрлийг шалгаад place_order_core (0149)-г дуудаж, бэлгийн боолт, үнийн '
  'задаргаа ба купоны хувийг бичнэ. Хариу = order_summary().';

revoke all on function order_attach_packaging(uuid, uuid, int) from public, anon, authenticated;
revoke all on function place_order(jsonb, jsonb) from public, anon, authenticated;
grant execute on function place_order(jsonb, jsonb) to service_role;

------------------------------------------------------------------------------
-- 3. Нөөцийн мөчлөг — 0149-ийн функцуудыг өргөтгөнө
--
-- Хуучин биеийг `*_0149` нэрээр хадгалж, шинэ функц түүнийг дуудаад
-- боолтын материалыг нэмж хөдөлгөнө. Бүх дуудагч (update_order_status,
-- auto_deliver_orders, reserve timeout г.м.) нэрээр дууддаг тул өөрчлөлтгүй.
-- Боолтын хөдөлгөөн `<order>:pkg:<material>:<kind>:<cycle>` — давтан дуудалт
-- аюулгүй. Тугаас үл хамаарна: эхэлсэн мөчлөгийг үргэлж дуусгана.
------------------------------------------------------------------------------

do $$
begin
  if to_regprocedure('order_lock_stock_0149(uuid)') is null then
    alter function order_lock_stock(uuid) rename to order_lock_stock_0149;
  end if;
  if to_regprocedure('order_stock_release_0149(uuid,integer)') is null then
    alter function order_stock_release(uuid, int) rename to order_stock_release_0149;
  end if;
  if to_regprocedure('order_stock_commit_0149(uuid,integer)') is null then
    alter function order_stock_commit(uuid, int) rename to order_stock_commit_0149;
  end if;
  if to_regprocedure('order_stock_reserve_0149(uuid,integer)') is null then
    alter function order_stock_reserve(uuid, int) rename to order_stock_reserve_0149;
  end if;
end $$;

create or replace function order_lock_stock(p_order uuid)
returns void language plpgsql as $$
begin
  perform order_lock_stock_0149(p_order);
  -- Сав (vials)-ны дараа — place_order-ийн түгжих дараалалтай ижил.
  perform 1 from packaging_materials
   where id in (select material_id from order_packaging_materials
                 where order_id = p_order and material_id is not null)
   order by id for update;
end $$;

create or replace function order_stock_release(p_order uuid, p_cycle int)
returns void language plpgsql as $$
declare
  v record;
begin
  perform order_stock_release_0149(p_order, p_cycle);
  if exists (select 1 from order_packaging
              where order_id = p_order and state = 'reserved') then
    for v in
      select * from order_packaging_materials
       where order_id = p_order and material_id is not null
       order by material_id
    loop
      perform packaging_material_move(v.material_id, 'release', 0, -v.qty,
        p_order || ':pkg:' || v.material_id || ':release:' || p_cycle, p_order,
        'Захиалга цуцлагдсан');
    end loop;
    update order_packaging set state = 'released'
     where order_id = p_order and state = 'reserved';
  end if;
end $$;

create or replace function order_stock_commit(p_order uuid, p_cycle int)
returns void language plpgsql as $$
declare
  v record;
begin
  perform order_stock_commit_0149(p_order, p_cycle);
  if exists (select 1 from order_packaging
              where order_id = p_order and state = 'reserved') then
    for v in
      select * from order_packaging_materials
       where order_id = p_order and material_id is not null
       order by material_id
    loop
      perform packaging_material_move(v.material_id, 'commit', -v.qty, -v.qty,
        p_order || ':pkg:' || v.material_id || ':commit:' || p_cycle, p_order,
        'Хүргэгдсэн');
    end loop;
    update order_packaging set state = 'committed'
     where order_id = p_order and state = 'reserved';
  end if;
end $$;

-- Цуцлагдсаныг сэргээх: released → reserved. Материал хүрэхгүй бол бүхэлдээ
-- татгалзана (0149-ийн нэмэлт бараа, савтай ижил).
create or replace function order_stock_reserve(p_order uuid, p_cycle int)
returns void language plpgsql as $$
declare
  v record;
begin
  perform order_stock_reserve_0149(p_order, p_cycle);
  if exists (select 1 from order_packaging
              where order_id = p_order and state = 'released') then
    for v in
      select pm.*, m.on_hand, m.reserved, m.is_active
        from order_packaging_materials pm
        join packaging_materials m on m.id = pm.material_id
       where pm.order_id = p_order
       order by pm.material_id
    loop
      if not v.is_active or v.on_hand - v.reserved < v.qty then
        raise exception 'PACKAGING_UNAVAILABLE:%', jsonb_build_object(
          'order_id', p_order, 'material_id', v.material_id)
          using errcode = 'check_violation';
      end if;
      perform packaging_material_move(v.material_id, 'reserve', 0, v.qty,
        p_order || ':pkg:' || v.material_id || ':reserve:' || p_cycle, p_order,
        'Захиалга сэргэсэн');
    end loop;
    update order_packaging set state = 'reserved'
     where order_id = p_order and state = 'released';
  end if;
end $$;

------------------------------------------------------------------------------
-- 4. order_summary (0189) + боолт
------------------------------------------------------------------------------

create or replace function order_summary(p_order uuid)
returns jsonb
language sql
stable
as $$
  select jsonb_build_object(
    'order_id', o.id,
    'order_no', o.order_no,
    'subtotal', o.subtotal,
    'gross_subtotal', o.gross_subtotal,
    'sale_discount', o.sale_discount,
    'sale_breakdown', o.sale_breakdown,
    'discount', o.discount,
    'loyalty_used', o.loyalty_used,
    'shipping_fee', o.shipping_fee,
    'packaging_fee', o.packaging_fee,
    'packaging_name', o.packaging_name,
    'total', o.total,
    'omitted_gifts', coalesce(o.omitted_gifts, '[]'::jsonb),
    'lines', coalesce((
      select jsonb_agg(jsonb_build_object(
               'id', i.id,
               'line_kind', i.line_kind,
               'product_id', i.product_id,
               'variant_id', i.variant_id,
               'extra_variant_id', i.extra_variant_id,
               'name', i.product_name,
               'brand', i.brand,
               'variant_label', i.variant_label,
               'ml', i.ml,
               'qty', i.qty,
               'unit_price', i.unit_price,
               'list_price', i.list_price,
               'base_price', i.base_price,
               'sale_label', i.sale_label,
               'line_total', i.line_total,
               'is_gift', i.is_gift,
               'collection_name', i.collection_name)
             order by i.line_no nulls last, i.id)
        from order_items i where i.order_id = o.id
    ), '[]'::jsonb)
  )
  from orders o where o.id = p_order;
$$;

------------------------------------------------------------------------------
-- 5. Санхүү (0218): боолтын орлого борлуулалтад, материалын өртөг материалд
------------------------------------------------------------------------------

-- Материалын зардал = материал + үнэртний сав + боолтын материал (snapshot).
create or replace function order_material_cost(p_order uuid)
returns int language sql stable security definer set search_path = public as $$
  select (
    coalesce((select sum(qty * unit_cost) from order_material_needs(p_order)), 0)
    + coalesce((
        select sum(perfume_line_vial_cost(i.product_id, i.ml, i.vial_id) * i.qty)
          from order_items i
          join orders o on o.id = i.order_id and o.order_type = 'goods'
         where i.order_id = p_order and i.line_kind = 'perfume'
           and i.spin_id is null), 0)
    + coalesce((select material_cost from order_packaging
                 where order_id = p_order), 0)
  )::int;
$$;

-- Борлуулалт (net_goods)-д боолтын үнэ — буцаалтын мөрөнд хасагдана.
create or replace function finance_events(
  p_from timestamptz, p_to timestamptz, p_qpay_pct numeric, p_delivery_cost int
) returns table (
  order_id uuid, kind text, order_type text, reversed boolean,
  net_goods int, coupon int, shipping int, qpay_fee int, refund_fee int,
  delivery int, material int, restocked boolean, redeliveries int
)
language sql
stable
security definer
set search_path = public
as $$
  select e.order_id, e.kind, o.order_type,
         -- Хүргэгдээгүй (цуцлагдсан) захиалгын буцаалт бүх зардлыг урвуулна.
         e.kind = 'refund' and o.status = 'cancelled',
         e.net_goods + case when e.kind = 'refund' then -o.packaging_fee
                            else o.packaging_fee end,
         e.coupon, e.shipping, e.qpay_fee, e.refund_fee,
         case when o.order_type = 'goods'
              then coalesce(o.delivery_cost, p_delivery_cost) else 0 end,
         case when o.order_type = 'goods'
              then coalesce(o.material_cost, order_material_cost(o.id)) else 0 end,
         coalesce(o.refund_restocked, false), o.redelivery_count
    from admin_report_events(p_from, p_to, p_qpay_pct) e
    join orders o on o.id = e.order_id;
$$;

revoke all on function finance_events(timestamptz, timestamptz, numeric, int)
  from public, anon, authenticated;

-- Боолтын тайлан: сонголт бүрийн тоо, орлого, өртөг; материалын төрлөөр
-- өртөг (үндсэн хайрцаг ба гадуур боолт тусдаа). Борлуулалт +, буцаалт −;
-- өртөг нь хүргэгдээгүй (цуцлагдсан) захиалгын буцаалтад л хасагдана.
create or replace function admin_packaging_report(p_from timestamptz, p_to timestamptz)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_options jsonb;
  v_kinds jsonb;
begin
  if not is_staff() then
    raise exception 'FORBIDDEN' using errcode = 'insufficient_privilege';
  end if;

  with ev as (
    select f.order_id,
           case when f.kind = 'sale' then 1 else -1 end as rev_sign,
           case when f.kind = 'sale' then 1 when f.reversed then -1 else 0 end as cost_sign
      from finance_events(p_from, p_to, 0, 0) f
     where f.order_type = 'goods'
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'name', name, 'isSeasonal', is_seasonal, 'orders', orders,
           'revenue', revenue, 'cost', cost) order by revenue desc, name), '[]')
    into v_options
    from (
      select op.name, op.is_seasonal,
             sum(ev.rev_sign)::int as orders,
             sum(ev.rev_sign * op.price)::bigint as revenue,
             sum(ev.cost_sign * op.material_cost)::bigint as cost
        from ev join order_packaging op on op.order_id = ev.order_id
       group by op.name, op.is_seasonal
    ) x;

  with ev as (
    select f.order_id,
           case when f.kind = 'sale' then 1 when f.reversed then -1 else 0 end as cost_sign
      from finance_events(p_from, p_to, 0, 0) f
     where f.order_type = 'goods'
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'kind', kind, 'qty', qty, 'cost', cost) order by kind), '[]')
    into v_kinds
    from (
      select pm.kind,
             sum(ev.cost_sign * pm.qty)::int as qty,
             sum(ev.cost_sign * pm.cost)::bigint as cost
        from ev join order_packaging_materials pm on pm.order_id = ev.order_id
       group by pm.kind
    ) k;

  return jsonb_build_object('options', v_options, 'kinds', v_kinds);
end $$;

revoke all on function admin_packaging_report(timestamptz, timestamptz)
  from public, anon;
grant execute on function admin_packaging_report(timestamptz, timestamptz)
  to authenticated, service_role;
