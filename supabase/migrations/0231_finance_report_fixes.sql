-- Санхүүгийн тайлан v2-ийн засвар (QA, 2026-12-18) — туг `finance_report`.
--
-- 1. Хүргэгдсэний дараах буцаалтад (0114: хүргэлтийн төлбөр буцаагдахгүй)
--    бэлгийн боолтын төлбөрийг (0226) «буцаасан хүргэлт» гэж тоолж байв:
--    `refunded_cash − net` нь боолтын үнэтэй тэнцэж, түүнийг хүргэлтэд
--    оноодог байсан. Орлого боолтын үнээр дутуу, хуучин тайланд (0180) ч
--    «буцаасан хүргэлт» хуурамчаар гарч байв.
-- 2. Материалын нөөц (`order_materials_sync`):
--    · материалыг идэвхгүй болгоход өмнөх захиалгын хэрэглээ дараагийн
--      төлөвийн өөрчлөлтөөр нөөцөд «буцдаг», дахин идэвхжүүлэхэд давхар
--      хасагддаг байв — хэрэглэсэн захиалгыг дахин бодохгүй, зөвхөн
--      цуцлахад буцаана;
--    · туг нээгдэхээс өмнө төлөгдсөн (snapshot-гүй) захиалга төлөв солиход
--      материал хасдаг байв — тэдгээрийг тооллого аль хэдийн тусгасан.
-- 3. Хүргэлтийн тоо, нэг хүргэлтийн дундаж: хүргэгдээгүй (цуцлагдаж
--    буцаасан) захиалгыг тоолж байв — зардал нь хасагддаг тул тоо нь ч
--    хасагдана.
-- 4. Өртөггүй зарагдсан бараа (`unpriced`) — өртгийг оруулаагүйгээс ашиг
--    хэт өндөр гарахаас сэрэмжлүүлнэ (хоосон шил, бэлэг тооцохгүй).
--
-- Expand only: зөвхөн `create or replace function`, шинэ талбар нэмэгдсэн
-- jsonb. Туг хаалттай үед trigger өмнөх шигээ юу ч бичихгүй.

------------------------------------------------------------------------------
-- 1. admin_report_events (0180) — буцаалтын хүргэлтээс боолтыг хасна
------------------------------------------------------------------------------

create or replace function admin_report_events(
  p_from     timestamptz default null,
  p_to       timestamptz default null,
  p_qpay_pct numeric default 1
)
returns table (
  order_id     uuid,
  order_no     text,
  kind         text,
  at           timestamptz,
  contact_name text,
  status       text,
  payment_method text,
  goods        int,
  coupon       int,
  points       int,
  net_goods    int,
  shipping     int,
  cash         int,
  qpay_fee     int,
  refund_fee   int,
  ml           int,
  perfume_goods int,
  extras_goods  int,
  gift_card_goods int
)
language sql
stable
security definer
set search_path = public
as $$
  with o as (
    select o.*,
           greatest(o.subtotal - o.discount - coalesce(o.loyalty_used, 0), 0) as net,
           coalesce(o.refund_amount, o.total - coalesce(o.refund_fee, 0)) as refunded_cash,
           li.ml_sold, li.extras, li.gift
      from orders o
      cross join lateral (
        select coalesce(sum(i.ml * i.qty) filter (where i.line_kind = 'perfume'), 0) as ml_sold,
               coalesce(sum(i.line_total) filter (where i.line_kind = 'extra'), 0) as extras,
               coalesce(sum(i.line_total) filter (where i.line_kind = 'gift_card'), 0) as gift
          from order_items i where i.order_id = o.id
      ) li
     where is_staff() and o.payment_status in ('paid', 'refunded')
  )
  select o.id, o.order_no, 'sale', o.created_at, o.contact_name,
         o.status::text, o.payment_method::text,
         o.subtotal, o.discount, coalesce(o.loyalty_used, 0), o.net,
         o.shipping_fee, o.total,
         case when o.payment_method = 'qpay'
              then round(o.total * p_qpay_pct / 100)::int else 0 end,
         0, o.ml_sold::int,
         (o.subtotal - o.extras - o.gift)::int, o.extras::int, o.gift::int
    from o
   where (p_from is null or o.created_at >= p_from)
     and (p_to   is null or o.created_at <  p_to)
  union all
  select o.id, o.order_no, 'refund', o.refunded_at, o.contact_name,
         o.status::text, o.payment_method::text,
         -o.subtotal, -o.discount, -coalesce(o.loyalty_used, 0), -o.net,
         -- Буцаасан бэлэн мөнгөнөөс бараа ба боолтыг (0226) хассан үлдэгдэл
         -- нь буцаасан хүргэлт.
         -least(greatest(o.refunded_cash + coalesce(o.refund_fee, 0) - o.net
                           - coalesce(o.packaging_fee, 0), 0),
                o.shipping_fee),
         -o.refunded_cash,
         0, coalesce(o.refund_fee, 0), -o.ml_sold::int,
         -(o.subtotal - o.extras - o.gift)::int, -o.extras::int, -o.gift::int
    from o
   where o.payment_status = 'refunded' and o.refunded_at is not null
     and (p_from is null or o.refunded_at >= p_from)
     and (p_to   is null or o.refunded_at <  p_to)
  order by 4 desc, 3;
$$;

revoke all on function admin_report_events(timestamptz, timestamptz, numeric) from public;
grant execute on function admin_report_events(timestamptz, timestamptz, numeric) to authenticated;

------------------------------------------------------------------------------
-- 2. order_materials_sync (0218)
--
-- Захиалга материалыг нэг л удаа хэрэглэнэ (төлбөр орох мөчид), зөвхөн
-- цуцлагдвал буцаана, сэргээвэл дахин хэрэглэнэ. Хэрэглэсэн захиалгыг
-- одоогийн материалын жагсаалтаар дахин бодохгүй.
------------------------------------------------------------------------------

create or replace function order_materials_sync(p_order uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_active boolean;
  v_snapshot boolean;
  v_used boolean;
  r record;
begin
  select payment_status in ('paid', 'refunded') and status <> 'cancelled',
         material_cost is not null
    into v_active, v_snapshot
    from orders where id = p_order;
  if v_active is null then return; end if;
  -- Туг нээгдэхээс өмнө төлөгдсөн: тооллого хэрэглээг нь аль хэдийн тусгасан.
  if not v_snapshot then return; end if;

  select exists (
    select 1 from material_movements
     where order_id = p_order and kind in ('use', 'return')
     group by material_key having sum(delta) <> 0
  ) into v_used;
  -- Идэвхтэй бөгөөд хэрэглэсэн, эсвэл цуцлагдсан бөгөөд буцаасан — хийх юм алга.
  if v_active = v_used then return; end if;

  for r in
    with need as (
      select n.material_key, n.qty from order_material_needs(p_order) n
       where v_active
    ),
    done as (
      select material_key, (-sum(delta))::int as qty
        from material_movements
       where order_id = p_order and kind in ('use', 'return')
       group by material_key
    )
    select coalesce(n.material_key, d.material_key) as key,
           coalesce(n.qty, 0) - coalesce(d.qty, 0) as diff
      from need n
      full join done d on d.material_key = n.material_key
     order by 1
  loop
    continue when r.diff = 0;
    update materials
       set on_hand = on_hand - r.diff, updated_at = now()
     where key = r.key and on_hand is not null;
    insert into material_movements (material_key, kind, delta, order_id, note)
      values (r.key, case when r.diff > 0 then 'use' else 'return' end,
              -r.diff, p_order,
              case when r.diff > 0 then 'Захиалга' else 'Захиалга цуцлагдсан' end);
  end loop;
end $$;

revoke all on function order_materials_sync(uuid) from public, anon, authenticated;

------------------------------------------------------------------------------
-- 3–4. admin_finance_report (0218) — хүргэлтийн тоо, өртөггүй бараа
------------------------------------------------------------------------------

create or replace function admin_finance_report(
  p_from          timestamptz,
  p_to            timestamptz,
  p_qpay_pct      numeric default 1,
  p_salary_pct    numeric default 12,
  p_delivery_cost int default 8000
) returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_first date := (p_from at time zone 'Asia/Ulaanbaatar')::date;
  v_last  date := ((p_to - interval '1 microsecond') at time zone 'Asia/Ulaanbaatar')::date;
  v_sales bigint; v_qpay bigint; v_refund_fee bigint; v_shipping bigint;
  v_delivery bigint; v_material bigint; v_coupon bigint;
  v_goods_cost bigint; v_prize_cost bigint;
  v_sale_orders bigint; v_refund_orders bigint; v_returns bigint;
  v_redeliveries bigint; v_goods_orders bigint;
  v_points jsonb; v_granted bigint; v_spent bigint;
  v_expenses jsonb; v_ads bigint; v_software bigint; v_salary_manual bigint;
  v_other bigint; v_sms bigint; v_unpriced jsonb;
  v_revenue bigint; v_salary bigint; v_marketing bigint;
  v_variable bigint; v_fixed bigint;
begin
  if not is_staff() then
    raise exception 'FORBIDDEN' using errcode = 'insufficient_privilege';
  end if;
  -- Сарын тайлан — зардал сараар давтагддаг тул хил заавал.
  if p_from is null or p_to is null then
    raise exception 'RANGE_REQUIRED' using errcode = 'invalid_parameter_value';
  end if;

  select coalesce(sum(net_goods), 0), coalesce(sum(qpay_fee), 0),
         coalesce(sum(refund_fee), 0), coalesce(sum(shipping), 0),
         coalesce(sum(coupon), 0),
         coalesce(sum(delivery) filter (where kind = 'sale'), 0)
           - coalesce(sum(delivery) filter (where reversed), 0),
         coalesce(sum(material) filter (where kind = 'sale'), 0)
           - coalesce(sum(material) filter (where reversed), 0),
         -- Захиалгын ТОО нь барааны — бэлгийн карт зөвхөн дүнд (0180-тай ижил).
         count(*) filter (where kind = 'sale' and order_type = 'goods'),
         count(*) filter (where kind = 'refund' and order_type = 'goods'),
         count(*) filter (where kind = 'refund' and not reversed
                          and order_type = 'goods'),
         coalesce(sum(redeliveries) filter (where kind = 'sale'), 0),
         -- Хүргэгдээгүй (цуцлагдаж буцаасан) захиалга хүргэлтэд тоологдохгүй —
         -- хүргэлтийн зардал нь ч хасагддаг.
         count(*) filter (where kind = 'sale' and order_type = 'goods')
           - count(*) filter (where reversed and order_type = 'goods')
    into v_sales, v_qpay, v_refund_fee, v_shipping, v_coupon, v_delivery,
         v_material, v_sale_orders, v_refund_orders, v_returns, v_redeliveries,
         v_goods_orders
    from finance_events(p_from, p_to, p_qpay_pct, p_delivery_cost);

  -- Барааны өртөг: үндсэн мөр ба шагналын мөр (маркетинг) тусдаа.
  with l as (
    select f.kind, f.reversed, f.restocked, i.spin_id, i.line_kind,
           i.extra_inventory_mode, i.qty, i.restocked_qty,
           coalesce(i.cost_amount, order_item_cost(i)) as cost
      from finance_events(p_from, p_to, p_qpay_pct, p_delivery_cost) f
      join order_items i on i.order_id = f.order_id
     where i.line_kind in ('perfume', 'extra')
  ),
  s as (
    select spin_id is not null as prize,
           case
             when kind = 'sale' then cost
             when reversed then -cost
             when line_kind = 'perfume' and restocked then -cost
             when line_kind = 'extra' and extra_inventory_mode = 'local_quantity'
               then -round(cost::numeric * restocked_qty / qty)
             else 0
           end as amt
      from l
  )
  select coalesce(sum(amt) filter (where not prize), 0),
         coalesce(sum(amt) filter (where prize), 0)
    into v_goods_cost, v_prize_cost
    from s;

  -- Өртөггүй зарагдсан бараа: бэлэг, шагнал, хоосон шил (өртөг нь 0 байх
  -- ёстой) ороогүй.
  select coalesce(jsonb_agg(jsonb_build_object(
           'name', name, 'qty', qty, 'revenue', revenue)
           order by revenue desc, name), '[]')
    into v_unpriced
    from (
      select case when i.line_kind = 'perfume'
                  then concat_ws(' — ', max(i.brand), max(i.product_name))
                  else concat_ws(' · ', max(i.product_name),
                                 nullif(max(i.variant_label), ''))
             end as name,
             sum(i.qty)::int as qty,
             sum(i.line_total)::bigint as revenue
        from finance_events(p_from, p_to, p_qpay_pct, p_delivery_cost) f
        join order_items i on i.order_id = f.order_id
        left join extra_products ep on ep.id = i.extra_product_id
        left join extra_categories c on c.id = ep.category_id
       where f.kind = 'sale'
         and i.line_kind in ('perfume', 'extra')
         and not i.is_gift and i.spin_id is null
         and coalesce(c.slug, '') <> 'empty-bottle'
         and coalesce(i.cost_amount, order_item_cost(i)) = 0
       group by i.line_kind,
                coalesce(i.extra_variant_id, i.extra_product_id, i.product_id)
    ) x;

  -- V point-ийн урсгал шалтгаанаар (слайд 9).
  select coalesce(jsonb_agg(jsonb_build_object(
           'reason', reason, 'granted', granted, 'spent', spent) order by reason), '[]'),
         coalesce(sum(granted), 0), coalesce(sum(spent), 0)
    into v_points, v_granted, v_spent
    from (
      select reason,
             coalesce(sum(delta) filter (where delta > 0), 0) as granted,
             coalesce(-sum(delta) filter (where delta < 0), 0) as spent
        from loyalty_ledger
       where created_at >= p_from and created_at < p_to
       group by reason
    ) p;

  -- Гараар оруулсан зардал: мужид хамрагдах сар бүрт.
  with months as (
    select generate_series(date_trunc('month', v_first)::date,
                           date_trunc('month', v_last)::date,
                           interval '1 month')::date as m
  ),
  x as (
    select f.id, f.category, f.label, f.note, f.month_from, f.month_to,
           f.amount, count(*) as months
      from finance_expenses f
      join months on months.m between f.month_from
                                  and coalesce(f.month_to, 'infinity'::date)
     group by f.id
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', id, 'category', category, 'label', label, 'note', note,
           'monthFrom', month_from, 'monthTo', month_to,
           'amount', amount, 'months', months, 'total', amount * months)
           order by category, label), '[]'),
         coalesce(sum(amount * months) filter (where category = 'ads'), 0),
         coalesce(sum(amount * months) filter (where category = 'software'), 0),
         coalesce(sum(amount * months) filter (where category = 'salary'), 0),
         coalesce(sum(amount * months) filter (where category = 'other'), 0)
    into v_expenses, v_ads, v_software, v_salary_manual, v_other
    from x;

  -- WeSend SMS-ийн зардал (0216) — Software-д автоматаар.
  select coalesce(sum(credits), 0) into v_sms
    from sms_log
   where created_at >= p_from and created_at < p_to
     and not sandbox;

  v_revenue := v_sales - v_qpay - (v_delivery - v_shipping) + v_refund_fee;
  v_salary := greatest(round(v_revenue * p_salary_pct / 100), 0) + v_salary_manual;
  v_marketing := (v_granted - v_spent) + v_coupon + v_prize_cost;
  v_variable := v_material + v_goods_cost + v_marketing;
  v_fixed := (v_software + v_sms) + v_salary + v_ads + v_other;

  return jsonb_build_object(
    'sales', v_sales,
    'qpayFee', v_qpay,
    'refundFee', v_refund_fee,
    'shippingPaid', v_shipping,
    'deliveryCost', v_delivery,
    'revenue', v_revenue,
    'goodsCost', v_goods_cost,
    'materialCost', v_material,
    'marketing', jsonb_build_object(
      'pointsGranted', v_granted,
      'pointsSpent', v_spent,
      'points', v_points,
      'coupon', v_coupon,
      'prizeCost', v_prize_cost,
      'total', v_marketing),
    'salary', jsonb_build_object(
      'pct', p_salary_pct,
      'auto', v_salary - v_salary_manual,
      'manual', v_salary_manual,
      'total', v_salary),
    'ads', v_ads,
    'software', v_software,
    'sms', v_sms,
    'other', v_other,
    'expenses', v_expenses,
    'unpriced', v_unpriced,
    'variableCost', v_variable,
    'fixedCost', v_fixed,
    'profit', v_revenue - v_goods_cost,
    'netProfit', v_revenue - (v_variable + v_fixed),
    'potentialProfit', v_revenue - (v_variable + v_fixed) + v_marketing,
    'saleOrders', v_sale_orders,
    'refundOrders', v_refund_orders,
    'deliveries', jsonb_build_object(
      'orders', v_goods_orders,
      'returns', v_returns,
      'redeliveries', v_redeliveries,
      'total', v_goods_orders + v_returns + v_redeliveries)
  );
end $$;

revoke all on function admin_finance_report(timestamptz, timestamptz, numeric, numeric, int)
  from public, anon;
grant execute on function admin_finance_report(timestamptz, timestamptz, numeric, numeric, int)
  to authenticated;
