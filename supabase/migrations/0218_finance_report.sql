-- Санхүүгийн тайлан v2 (клиентийн «Тайлан 11.11» танилцуулга) — feature flag
-- `finance_report`.
--
-- Одоогийн тайлан (0156/0180) худалдан авалтыг авсан өдрөө бүтнээр зарлагад
-- тооцдог. Шинэ тайлан ЗАРАГДСАН барааны өртгөөр (COGS) бодно:
--
--   Борлуулалт   = купон, V point хассан бэлэн төлөлт (хүргэлтгүй) − буцаалт
--   Орлого       = Борлуулалт − QPay шимтгэл − (хүргэлтийн зардал − хэрэглэгчийн
--                  төлсөн хүргэлт) + буцаалтаас суутгасан шимтгэл
--   Ашиг         = Орлого − Барааны зардал
--   Хувьсах      = Материал + Бараа + Маркетинг
--   Тогтмол      = Software + Цалин (орлогын 12% + гараар) + Сурталчилгаа + Бусад
--   Цэвэр ашиг   = Орлого − (Тогтмол + Хувьсах)
--   Боломжит     = Цэвэр ашиг + Маркетинг
--   Маркетинг    = V point (олгосон − зарцуулсан) + купон + шагналын барааны өртөг
--
-- Шийдвэрүүд (2026-12-13): COGS = хөдөлгөөнт жигнэсэн дундаж (Арга 1, слайд 7);
-- хүргэлтийн зардал анхдагч 8,000 (админ захиалга бүрт засна), зөвхөн
-- хэрэглэгчийн төлсөнтэй зөрүү нь хасагдана; буцаалтын нэмэлт зардал тайланд
-- орохгүй.
--
-- Expand only: шинэ хүснэгт, nullable / default-тай багана, шинэ функц;
-- `restock_inventory`-ийн бие (0156) + дундаж өртөг. Туг хаалттай үед:
-- захиалгын trigger юу ч бичихгүй (өртгийн snapshot, материалын хөдөлгөөн),
-- тайлангийн RPC-г зөвхөн тугтай хуудас дуудна. `inventory.avg_cost_ml`
-- нөөц нөхөх бүрт тугаас үл хамааран шинэчлэгдэнэ — дотоод тооцоо, хэрэглэгчид
-- харагдахгүй, нээх өдөр зөв утгатай байх ёстой.

insert into feature_flags (key) values ('finance_report') on conflict do nothing;

------------------------------------------------------------------------------
-- 1. Багана
------------------------------------------------------------------------------

-- 1ml-ийн дундаж өртөг (₮, бутархай — мөнгөн дүн биш харьцаа; бүх мөнгөн
-- дүн бүхэлжүүлж int болно). null = эх савны үнэ / эх савны ml.
alter table inventory
  add column if not exists avg_cost_ml numeric(14,4) check (avg_cost_ml >= 0);

-- Худалдан авалт бүртгэгдээгүй үеийн нэгжийн өртөг (админ засна).
alter table vials
  add column if not exists unit_cost numeric(14,2) check (unit_cost >= 0);
alter table extra_variants
  add column if not exists unit_cost numeric(14,2) check (unit_cost >= 0);

-- Төлбөр орох мөчийн барааны өртөг (мөрийн нийт, qty-г оруулаад).
alter table order_items
  add column if not exists cost_amount int check (cost_amount >= 0);

alter table orders
  -- Courier-т төлсөн дүн; null = анхдагч (FINANCE_DELIVERY_COST_DEFAULT).
  add column if not exists delivery_cost int check (delivery_cost >= 0),
  -- Төлбөр орох мөчийн материалын зардал (уут, хаяг, лац, сав).
  add column if not exists material_cost int check (material_cost >= 0),
  -- Буцаалтын хүсэлт ирсэн (түр тэмдэглэгээ, слайд 15).
  add column if not exists return_requested_at timestamptz,
  -- Буруу/дутуу хүргэлтийн дахин хүргэлт — тоо л, зардал тайланд орохгүй.
  add column if not exists redelivery_count int not null default 0
    check (redelivery_count >= 0);

------------------------------------------------------------------------------
-- 2. Материал (уут, хаяг, лац) — нөөц ба өртөг (слайд 2, 21)
--
-- `per`: order = захиалга бүрт 1, item = үнэртний ширхэг бүрт 1 (бэлэг,
-- шагналаас бусад), prize = шагнал (spin) бүрт 1. Сав (2/5/10/20ml, 1ml
-- бэлгийн) `vials`-д тусдаа нөөцтэй. Материал захиалгыг хаахгүй —
-- `on_hand` хасах руу орж болно (тоолох үед засна); null = тоолоогүй.
------------------------------------------------------------------------------

create table if not exists materials (
  key           text primary key check (key ~ '^[a-z_]+$'),
  name          text not null check (char_length(name) between 1 and 60),
  per           text not null check (per in ('order', 'item', 'prize')),
  unit_cost     numeric(14,2) not null default 0 check (unit_cost >= 0),
  on_hand       int,
  low_threshold int not null default 50 check (low_threshold >= 0),
  is_active     boolean not null default true,
  sort          int not null default 0,
  updated_at    timestamptz not null default now()
);

insert into materials (key, name, per, unit_cost, sort) values
  ('kraft_bag',   'Илгэн уут',                 'order', 412, 10),
  ('outer_bag',   'Гадна уут',                 'order', 60,  20),
  ('outer_label', 'Гадна хаяг',                'order', 87,  30),
  ('seal',        'Лац',                       'order', 15,  40),
  ('item_label',  'Усны хаяг',                 'item',  24,  50),
  ('prize_pack',  'Гранд шагналын баглаа боодол', 'prize', 1895, 60)
on conflict (key) do nothing;

create table if not exists material_movements (
  id            bigint generated always as identity primary key,
  material_key  text not null references materials(key) on update cascade,
  kind          text not null check (kind in ('purchase', 'use', 'return', 'set')),
  delta         int not null,
  unit_cost     int check (unit_cost >= 0),
  cost          bigint check (cost >= 0),
  purchased_on  date,
  order_id      uuid references orders(id) on delete set null,
  note          text not null default '',
  actor         uuid references profiles(id) on delete set null,
  created_at    timestamptz not null default now()
);

create index if not exists material_movements_order_idx
  on material_movements (order_id) where order_id is not null;
create index if not exists material_movements_key_idx
  on material_movements (material_key, created_at desc);

-- Сав (0145a) нэгжийн өртөг — клиентийн өгсөн үнэ (слайд 2). Худалдан авалт
-- бүртгэгдсэн бол түүний дундаж давуу (`vial_unit_cost`).
update vials set unit_cost = case ml
    when 1 then 245 when 2 then 245 when 5 then 1580
    when 10 then 1635 when 20 then 2616 end
 where unit_cost is null and ml in (1, 2, 5, 10, 20);

------------------------------------------------------------------------------
-- 3. Гараар оруулах зардал (слайд 3, 4, 5)
--
-- Нэг мөр = нэг сарын (month_to = month_from) эсвэл сар бүр давтагдах
-- (month_to null, жишээ нь Vercel, домэйн) зардал. Огноо нь сарын 1.
------------------------------------------------------------------------------

create table if not exists finance_expenses (
  id          bigint generated always as identity primary key,
  category    text not null check (category in ('ads', 'software', 'salary', 'other')),
  label       text not null check (char_length(label) between 1 and 120),
  amount      int not null check (amount >= 0),
  month_from  date not null check (extract(day from month_from) = 1),
  month_to    date check (month_to is null
                          or (extract(day from month_to) = 1 and month_to >= month_from)),
  note        text not null default '' check (char_length(note) <= 300),
  created_by  uuid references profiles(id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists finance_expenses_month_idx
  on finance_expenses (month_from, month_to);

alter table materials enable row level security;
alter table material_movements enable row level security;
alter table finance_expenses enable row level security;

drop policy if exists "materials staff read" on materials;
create policy "materials staff read" on materials for select using (is_staff());
drop policy if exists "material movements staff read" on material_movements;
create policy "material movements staff read" on material_movements
  for select using (is_staff());
drop policy if exists "finance expenses staff read" on finance_expenses;
create policy "finance expenses staff read" on finance_expenses
  for select using (is_staff());

------------------------------------------------------------------------------
-- 4. Өртгийн туслах функц
------------------------------------------------------------------------------

-- 1ml-ийн өртөг: хөдөлгөөнт дундаж, эсвэл эх савны үнэ / ml.
create or replace function perfume_cost_ml(p_product uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(
    (select avg_cost_ml from inventory where product_id = p_product),
    (select bottle_price::numeric / nullif(bottle_ml, 0)
       from products where id = p_product),
    0);
$$;

-- Савны нэгжийн өртөг: бүртгэгдсэн худалдан авалтын жигнэсэн дундаж, эсвэл
-- админы оруулсан `unit_cost`.
create or replace function vial_unit_cost(p_vial uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(
    (select sum(cost)::numeric / nullif(sum(delta_on_hand), 0)
       from vial_movements
      where vial_id = p_vial and kind = 'purchase' and cost > 0
        and delta_on_hand > 0),
    (select unit_cost from vials where id = p_vial),
    0);
$$;

-- Үнэртний мөрийн сав: захиалгад сав оноогдоогүй (хуучин, туг хаалттай) бол
-- ижил хэмжээ, өнгөний сав.
create or replace function perfume_line_vial_cost(p_product uuid, p_ml int, p_vial uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select case when p_vial is not null then vial_unit_cost(p_vial) else
    coalesce((
      select vial_unit_cost(v.id) from vials v
       where v.ml = p_ml
       order by (v.style is not distinct from perfume_vial_style(p_product, p_ml)) desc,
                v.is_active desc, v.id
       limit 1), 0)
  end;
$$;

create or replace function extra_variant_unit_cost(p_variant uuid)
returns numeric language sql stable security definer set search_path = public as $$
  select coalesce(
    (select sum(cost)::numeric / nullif(sum(delta_on_hand), 0)
       from extra_movements
      where extra_variant_id = p_variant and kind = 'purchase' and cost > 0
        and delta_on_hand > 0),
    (select unit_cost from extra_variants where id = p_variant),
    0);
$$;

-- Захиалгын мөрийн барааны өртөг (слайд 6, 22, 23):
--   үнэртэн          — ml × qty × 1ml-ийн дундаж өртөг
--   дангаар зарсан сав — савны өртөг × qty
--   үлдэгдэлтэй шил   — үлдсэн ml × тэр үнэртний 1ml-ийн өртөг (шил 0)
--   бусад нэмэлт бараа — нэгжийн өртөг × qty (хоосон шил 0)
create or replace function order_item_cost(i order_items)
returns int language sql stable security definer set search_path = public as $$
  select case
    when i.line_kind = 'perfume' then
      case when i.product_id is null then 0
           else round(perfume_cost_ml(i.product_id) * i.ml * i.qty)::int end
    when i.line_kind = 'extra' then
      case i.extra_inventory_mode
        when 'shared_vial' then round(vial_unit_cost(i.vial_id) * i.qty)::int
        when 'leftover_liquid' then coalesce((
          select round(perfume_cost_ml(ep.product_id) * coalesce(
                   (select l.locked_ml from leftover_liquid_locks l
                     where l.extra_product_id = ep.id),
                   ep.remaining_ml, 0))::int
            from extra_products ep
           where ep.id = i.extra_product_id and ep.product_id is not null), 0)
        else round(extra_variant_unit_cost(i.extra_variant_id) * i.qty)::int
      end
    else 0
  end;
$$;

-- Захиалгад хэрэглэгдэх материалын тоо. Бэлгийн карт, биет бараагүй
-- захиалгад материал байхгүй.
create or replace function order_material_needs(p_order uuid)
returns table (material_key text, qty int, unit_cost numeric)
language sql stable security definer set search_path = public as $$
  with o as (
    select id from orders
     where id = p_order and order_type = 'goods'
       and exists (select 1 from order_items i
                    where i.order_id = p_order and i.line_kind in ('perfume', 'extra'))
  ),
  n as (
    select
      (select coalesce(sum(qty), 0) from order_items
        where order_id = p_order and line_kind = 'perfume'
          and not is_gift and spin_id is null)::int as items,
      (select count(distinct spin_id) from order_items
        where order_id = p_order and spin_id is not null)::int as prizes
  )
  select m.key,
         case m.per when 'order' then 1 when 'item' then n.items else n.prizes end,
         m.unit_cost
    from materials m, n, o
   where m.is_active
     and case m.per when 'order' then 1 when 'item' then n.items else n.prizes end > 0;
$$;

-- Материалын зардал = материал + үнэртний сав (шагналын мөрийн сав нь
-- «Гранд шагналын баглаа боодол»-д багтана, слайд 9).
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
  )::int;
$$;

------------------------------------------------------------------------------
-- 5. restock_inventory (0156-ийн бие) + хөдөлгөөнт дундаж (слайд 7, Арга 1)
--
-- Өртөгтэй нэмэлт ирэхэд: шинэ дундаж = (хуучин дундаж × үлдэгдэл + өртөг) /
-- (үлдэгдэл + нэмсэн ml). Өртөггүй нэмэлт (засвар, буцаалт), хасалт дундажийг
-- өөрчлөхгүй.
------------------------------------------------------------------------------

create or replace function restock_inventory(
  p_product uuid, p_delta int, p_reason text, p_by uuid, p_cost int default 0,
  p_purchased_on date default null
) returns void language plpgsql as $$
declare
  v_on_hand int;
  v_reserved int;
  v_avg numeric;
  v_base int;
  v_cost int := case when p_delta > 0 then greatest(coalesce(p_cost, 0), 0) else 0 end;
  v_day date := (now() at time zone 'Asia/Ulaanbaatar')::date;
begin
  -- Өдрийг өгсөн бол нээлттэй сарын дотор байх ёстой (0153).
  if p_purchased_on is not null and p_delta > 0 then
    v_day := purchase_date_check(p_purchased_on);
  end if;

  insert into inventory (product_id, on_hand_ml)
    values (p_product, 0)
  on conflict (product_id) do nothing;

  select on_hand_ml, reserved_ml
    into v_on_hand, v_reserved
    from inventory
   where product_id = p_product
     for update;

  if v_on_hand + p_delta < v_reserved then
    raise exception
      'RESERVED_FLOOR: reserved=% on_hand=% delta=%', v_reserved, v_on_hand, p_delta
      using errcode = 'check_violation';
  end if;

  if v_cost > 0 then
    v_avg := perfume_cost_ml(p_product);
    v_base := greatest(v_on_hand, 0);
    update inventory
       set avg_cost_ml = round((v_avg * v_base + v_cost) / (v_base + p_delta), 4)
     where product_id = p_product;
  end if;

  update inventory
     set on_hand_ml = v_on_hand + p_delta
   where product_id = p_product;

  -- Хасалт бол худалдан авалт биш — өртөг нь үргэлж 0.
  insert into restock_log (product_id, delta_ml, reason, created_by, cost,
    purchased_on)
    values (p_product, p_delta, coalesce(p_reason, ''), p_by, v_cost, v_day);

  update inventory
     set is_sold_out = (on_hand_ml - reserved_ml) <= 0
   where product_id = p_product;
end $$;

revoke all on function restock_inventory(uuid, int, text, uuid, int, date)
  from public, anon, authenticated;
grant execute on function restock_inventory(uuid, int, text, uuid, int, date)
  to service_role;

-- Одоогийн дундаж: эх сав + өртөгтэй бүх нөхөлтийн жигнэсэн дундаж. Нээхээс
-- өмнө тооллогоор (§9) засна.
update inventory i
   set avg_cost_ml = round(x.cost::numeric / x.ml, 4)
  from (
    select p.id,
           greatest(coalesce(p.bottle_price, 0), 0)
             + coalesce(sum(r.cost), 0) as cost,
           greatest(coalesce(p.bottle_ml, 0), 0)
             + coalesce(sum(r.delta_ml), 0) as ml
      from products p
      left join restock_log r
        on r.product_id = p.id and r.reason <> 'initial'
       and r.delta_ml > 0 and r.cost > 0
     group by p.id
  ) x
 where x.id = i.product_id and x.ml > 0 and x.cost > 0
   and i.avg_cost_ml is null;

------------------------------------------------------------------------------
-- 6. Захиалгын snapshot ба материалын нөөц
--
-- Төлбөр орох мөчид (`payment_status → paid`) мөр бүрийн өртөг, захиалгын
-- материалын зардлыг хадгална — дараа нь нөөц нөхөгдөж дундаж өөрчлөгдсөн ч
-- өнгөрсөн сарын тайлан хөдлөхгүй. Snapshot-гүй (туг нээгдэхээс өмнөх)
-- захиалгыг тайлан одоогийн өртгөөр бодно.
--
-- Материал: төлөгдсөн, цуцлагдаагүй захиалга хэрэглэнэ; цуцлагдвал буцна
-- (хүргэгдсэн захиалгын буцаалтад хэрэглэгдсэн хэвээр). Хөдөлгөөнийг
-- захиалга бүрээр тэнцүүлдэг тул давтан дуудалт аюулгүй.
------------------------------------------------------------------------------

create or replace function order_finance_snapshot(p_order uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  update order_items i set cost_amount = order_item_cost(i)
   where i.order_id = p_order and i.cost_amount is null
     and i.line_kind in ('perfume', 'extra');
  update orders set material_cost = order_material_cost(p_order)
   where id = p_order and material_cost is null;
end $$;

create or replace function order_materials_sync(p_order uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_active boolean;
  r record;
begin
  select payment_status in ('paid', 'refunded') and status <> 'cancelled'
    into v_active
    from orders where id = p_order;
  if v_active is null then return; end if;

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

-- Төлбөрийн урсгалыг ХЭЗЭЭ Ч таслахгүй: алдааг warning болгож залгина
-- (тайлан snapshot-гүй мөрийг одоогийн өртгөөр бодно).
create or replace function orders_finance_trg()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not feature_enabled('finance_report') then return new; end if;
  begin
    if new.payment_status = 'paid'
       and old.payment_status is distinct from 'paid' then
      perform order_finance_snapshot(new.id);
    end if;
    perform order_materials_sync(new.id);
  exception when others then
    raise warning 'orders_finance_trg %: %', new.id, sqlerrm;
  end;
  return new;
end $$;

drop trigger if exists orders_finance on orders;
create trigger orders_finance
  after update of payment_status, status on orders
  for each row
  when (old.payment_status is distinct from new.payment_status
        or old.status is distinct from new.status)
  execute function orders_finance_trg();

------------------------------------------------------------------------------
-- 7. Админы бичих RPC (service role — route handler эрх шалгана)
------------------------------------------------------------------------------

-- Материал худалдан авах: нөөц нэмэгдэж, нэгжийн өртөг хөдөлгөөнт дундаж.
create or replace function material_purchase(
  p_key text, p_qty int, p_unit_cost int, p_purchased_on date, p_note text,
  p_by uuid
) returns jsonb language plpgsql as $$
declare
  v materials;
  v_day date;
  v_base int;
begin
  if p_qty is null or p_qty <= 0 or p_unit_cost is null or p_unit_cost < 0 then
    raise exception 'INVALID' using errcode = 'check_violation';
  end if;
  v_day := purchase_date_check(p_purchased_on);
  select * into v from materials where key = p_key for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'no_data_found';
  end if;
  v_base := greatest(coalesce(v.on_hand, 0), 0);
  update materials
     set unit_cost = round((v.unit_cost * v_base + p_unit_cost::numeric * p_qty)
                           / (v_base + p_qty), 2),
         on_hand = coalesce(on_hand, 0) + p_qty,
         updated_at = now()
   where key = p_key
   returning * into v;
  insert into material_movements (material_key, kind, delta, unit_cost, cost,
    purchased_on, note, actor)
    values (p_key, 'purchase', p_qty, p_unit_cost, p_qty::bigint * p_unit_cost,
            v_day, coalesce(p_note, ''), p_by);
  return jsonb_build_object('ok', true, 'on_hand', v.on_hand,
                            'unit_cost', v.unit_cost);
end $$;

-- Тооллого: үлдэгдлийг тогтооно.
create or replace function material_set_count(
  p_key text, p_count int, p_note text, p_by uuid
) returns jsonb language plpgsql as $$
declare
  v materials;
begin
  if p_count is null or p_count < 0 then
    raise exception 'INVALID' using errcode = 'check_violation';
  end if;
  select * into v from materials where key = p_key for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'no_data_found';
  end if;
  update materials set on_hand = p_count, updated_at = now() where key = p_key;
  insert into material_movements (material_key, kind, delta, note, actor)
    values (p_key, 'set', p_count - coalesce(v.on_hand, 0),
            coalesce(nullif(p_note, ''), 'Тооллого'), p_by);
  return jsonb_build_object('ok', true, 'on_hand', p_count);
end $$;

-- Үнэртний тооллого (слайд 24): үлдэгдэл ml ба 1ml-ийн өртөг. Үлдэгдлийн
-- зөрүүг restock_inventory-ээр (өртөггүй засвар) бичээд дундажийг тогтооно.
create or replace function finance_set_product_cost(
  p_product uuid, p_on_hand_ml int, p_cost_ml numeric, p_by uuid
) returns jsonb language plpgsql as $$
declare
  v_on_hand int;
begin
  if (p_on_hand_ml is not null and p_on_hand_ml < 0)
     or (p_cost_ml is not null and p_cost_ml < 0) then
    raise exception 'INVALID' using errcode = 'check_violation';
  end if;
  insert into inventory (product_id, on_hand_ml) values (p_product, 0)
    on conflict (product_id) do nothing;
  select on_hand_ml into v_on_hand from inventory
   where product_id = p_product for update;
  if p_on_hand_ml is not null and p_on_hand_ml <> v_on_hand then
    perform restock_inventory(p_product, p_on_hand_ml - v_on_hand, 'Тооллого',
                              p_by, 0, null);
  end if;
  if p_cost_ml is not null then
    update inventory set avg_cost_ml = round(p_cost_ml, 4)
     where product_id = p_product;
  end if;
  return jsonb_build_object('ok', true,
    'on_hand_ml', coalesce(p_on_hand_ml, v_on_hand),
    'avg_cost_ml', perfume_cost_ml(p_product));
end $$;

revoke all on function material_purchase(text, int, int, date, text, uuid)
  from public, anon, authenticated;
revoke all on function material_set_count(text, int, text, uuid)
  from public, anon, authenticated;
revoke all on function finance_set_product_cost(uuid, int, numeric, uuid)
  from public, anon, authenticated;
grant execute on function material_purchase(text, int, int, date, text, uuid)
  to service_role;
grant execute on function material_set_count(text, int, text, uuid) to service_role;
grant execute on function finance_set_product_cost(uuid, int, numeric, uuid)
  to service_role;

revoke all on function order_finance_snapshot(uuid) from public, anon, authenticated;
revoke all on function order_materials_sync(uuid) from public, anon, authenticated;

------------------------------------------------------------------------------
-- 8. Тайлан
--
-- Борлуулалт, буцаалт `admin_report_events`-ээс (0180) — одоогийн тайлантай
-- ижил мөр. Буцаалтын мөр:
--   · Борлуулалт, купон, QPay — events өөрөө хасна.
--   · Барааны өртөг — нөөцөд буцсан бол (цуцлагдсан, эсвэл «нөөцөд буцаах»
--     сонгосон, нэмэлт барааны буцсан ширхэг) хасагдана; буцаагүй бараа
--     алдагдсан тул зардал хэвээр.
--   · Материал, хүргэлтийн зардал — хүргэгдээгүй (цуцлагдсан) захиалгад л
--     хасагдана; хүргэгдсэн захиалгын буцаалтад тэр зардал аль хэдийн гарсан.
--   · Буцаалтын нэмэлт зардал (авчрах хүргэлт г.м.) орохгүй — хүргэлтийн
--     тоонд л нэмэгдэнэ.
------------------------------------------------------------------------------

-- Тайлангийн захиалга/буцаалтын мөр + өртгийн багана.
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
         e.net_goods, e.coupon, e.shipping, e.qpay_fee, e.refund_fee,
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
  v_other bigint; v_sms bigint;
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
         count(*) filter (where kind = 'sale' and order_type = 'goods')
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
       where (p_from is null or created_at >= p_from)
         and (p_to is null or created_at < p_to)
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
   where (p_from is null or created_at >= p_from)
     and (p_to is null or created_at < p_to)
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

-- Барааны ашиг (слайд 12): бараа × хэмжээ бүрээр, жагсаалтын (үндсэн) үнээр.
-- Бэлэг, шагнал орохгүй. Буцаалт тоо, дүнг хасна; өртгийг нөөцөд буцсан бол.
create or replace function admin_finance_products(
  p_from timestamptz,
  p_to   timestamptz
) returns table (
  product_id uuid, brand text, name text, ml int,
  qty bigint, revenue bigint, cost bigint
)
language sql
stable
security definer
set search_path = public
as $$
  with e as (
    select e.order_id, e.kind, o.status, coalesce(o.refund_restocked, false) as restocked
      from admin_report_events(p_from, p_to, 0) e
      join orders o on o.id = e.order_id
     where is_staff()
  ),
  l as (
    select i.product_id, i.brand, i.product_name, i.ml,
           case when e.kind = 'sale' then 1 else -1 end as sgn,
           e.kind = 'sale' or e.status = 'cancelled' or e.restocked as cost_moves,
           i.qty,
           coalesce(i.base_price, i.list_price, i.unit_price) as price,
           coalesce(i.cost_amount, order_item_cost(i)) as cost
      from e
      join order_items i on i.order_id = e.order_id
     where i.line_kind = 'perfume' and not i.is_gift and i.spin_id is null
       and i.product_id is not null
  )
  select l.product_id,
         coalesce(max(p.brand), max(l.brand)),
         coalesce(max(p.name), max(l.product_name)),
         l.ml,
         sum(l.sgn * l.qty)::bigint,
         sum(l.sgn * l.price::bigint * l.qty)::bigint,
         sum(case when l.cost_moves then l.sgn * l.cost else 0 end)::bigint
    from l
    left join products p on p.id = l.product_id
   group by l.product_id, l.ml
   order by 1, 4;
$$;

-- Өртөг, үлдэгдлийн хүснэгт (тооллогын хуудас).
create or replace function admin_finance_costs()
returns table (
  product_id uuid, brand text, name text, status text,
  on_hand_ml int, reserved_ml int, avg_cost_ml numeric, from_bottle boolean,
  bottle_price int, bottle_ml int
)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.brand, p.name, p.status::text,
         coalesce(i.on_hand_ml, 0), coalesce(i.reserved_ml, 0),
         round(perfume_cost_ml(p.id), 2), i.avg_cost_ml is null,
         p.bottle_price, p.bottle_ml
    from products p
    left join inventory i on i.product_id = p.id
   where is_staff()
   order by p.brand, p.name;
$$;

revoke all on function admin_finance_report(timestamptz, timestamptz, numeric, numeric, int)
  from public, anon;
revoke all on function admin_finance_products(timestamptz, timestamptz) from public, anon;
revoke all on function admin_finance_costs() from public, anon;
grant execute on function admin_finance_report(timestamptz, timestamptz, numeric, numeric, int)
  to authenticated;
grant execute on function admin_finance_products(timestamptz, timestamptz) to authenticated;
grant execute on function admin_finance_costs() to authenticated;
