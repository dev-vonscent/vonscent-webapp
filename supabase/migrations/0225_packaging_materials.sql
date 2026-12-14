-- Боолтын материалын нөөц (packaging options, PR1/3).
-- Feature flag: `packaging_options` (анхдагч false).
--
-- Checkout-ийн бэлгийн боолт нь бараа (extras) биш — захиалгын боолтын
-- сонголт бөгөөд нэг эсвэл хэд хэдэн МАТЕРИАЛААС бүрдэнэ (жишээ нь
-- «Christmas боолт» = хатуу хайрцаг ×1 + Christmas уут ×1). Энэ migration
-- зөвхөн материалын нөөцийг нэмнэ; сонголт (PR2) ба захиалгын snapshot,
-- reserve/commit/release (PR3) тусдаа.
--
-- Хаалттай үед юу ч хуримтлагдахгүй: хүснэгт хоосон, ямар ч trigger /
-- захиалгын урсгал үүнийг уншдаггүй. Админы API туг шалгана.
--
-- Нөөцийн загвар нь савных (`vials`, 0145a/0153) шиг: on_hand = биет тоо,
-- reserved = хүргэгдээгүй захиалгад түгжигдсэн, зарах боломжтой =
-- on_hand − reserved. Oversell хориотой (check). Тоо зөвхөн
-- `packaging_material_move`-оор өөрчлөгдөнө (guard trigger).
-- `materials` (0218, уут/лац — захиалга бүрт автоматаар) нь тусдаа: тэр нь
-- хасах руу орж болдог, reserve хийдэггүй, `finance_report`-оор хаалттай.

insert into feature_flags (key) values ('packaging_options') on conflict do nothing;

------------------------------------------------------------------------------
-- 1. Хүснэгт
------------------------------------------------------------------------------

create table if not exists packaging_materials (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 1 and 60),
  -- box = үндсэн хайрцаг, wrap = бэлгийн боолтын нэмэлт материал (тууз,
  -- карт), seasonal = баярын гадуур боолт (Christmas уут г.м.).
  kind          text not null check (kind in ('box', 'wrap', 'seasonal')),
  on_hand       int not null default 0 check (on_hand >= 0),
  reserved      int not null default 0 check (reserved >= 0),
  -- Нэгж өртөг — худалдан авалтаар хөдөлгөөнт дундаж (₮, бутархай нь
  -- дундажийн нарийвчлалд; тайланд бүхэлчилнэ).
  unit_cost     numeric(14,2) not null default 0 check (unit_cost >= 0),
  -- Сонголтод нэмэгдэх үнийн САНАЛ (₮). Сонголтын үнийг админ гараар
  -- бичнэ (PR2); хоосон үед материалынхаа энэ үнийн нийлбэр бөглөгдөнө.
  price         int not null default 0 check (price >= 0),
  low_threshold int not null default 5 check (low_threshold >= 0),
  is_active     boolean not null default true,
  note          text not null default '' check (char_length(note) <= 300),
  sort          int not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  updated_by    uuid references profiles(id) on delete set null,
  constraint packaging_materials_reserved_le check (reserved <= on_hand)
);

create index if not exists packaging_materials_kind_idx
  on packaging_materials (kind, sort, name);

create table if not exists packaging_material_movements (
  id              bigint generated always as identity primary key,
  material_id     uuid not null references packaging_materials(id) on delete cascade,
  -- purchase = өртөгтэй нэмэлт, add = өртөггүй нэмэлт (олдсон, буцсан),
  -- remove = хасалт (гэмтсэн, алга болсон), reserve/release/commit =
  -- захиалга (PR3), restock = хүргэгдсэн захиалгаас буцсан.
  kind            text not null check (kind in
                    ('purchase', 'add', 'remove', 'reserve', 'release',
                     'commit', 'restock')),
  delta_on_hand   int not null default 0,
  delta_reserved  int not null default 0,
  unit_cost       int check (unit_cost >= 0),
  cost            bigint check (cost >= 0),
  purchased_on    date,
  order_id        uuid references orders(id) on delete set null,
  event_key       text unique,
  note            text not null default '',
  actor           uuid references profiles(id) on delete set null,
  created_at      timestamptz not null default now()
);

create index if not exists packaging_material_movements_material_idx
  on packaging_material_movements (material_id, created_at desc);
create index if not exists packaging_material_movements_order_idx
  on packaging_material_movements (order_id) where order_id is not null;

------------------------------------------------------------------------------
-- 2. Guard: on_hand / reserved зөвхөн move-оор
------------------------------------------------------------------------------

create or replace function packaging_materials_guard()
returns trigger language plpgsql as $$
begin
  if (new.on_hand is distinct from old.on_hand
      or new.reserved is distinct from old.reserved)
     and coalesce(current_setting('vonscent.packaging_move', true), '') <> '1' then
    raise exception 'PACKAGING_STOCK_DIRECT_WRITE' using errcode = 'check_violation';
  end if;
  return new;
end $$;

drop trigger if exists packaging_materials_guard on packaging_materials;
create trigger packaging_materials_guard
  before update on packaging_materials
  for each row execute function packaging_materials_guard();

-- Шинэ материал 0/0-ээр үүснэ; эхний тоог move-оор нэмнэ (түүхтэй).
create or replace function packaging_materials_insert_guard()
returns trigger language plpgsql as $$
begin
  if (new.on_hand <> 0 or new.reserved <> 0)
     and coalesce(current_setting('vonscent.packaging_move', true), '') <> '1' then
    raise exception 'PACKAGING_STOCK_DIRECT_WRITE' using errcode = 'check_violation';
  end if;
  return new;
end $$;

drop trigger if exists packaging_materials_insert_guard on packaging_materials;
create trigger packaging_materials_insert_guard
  before insert on packaging_materials
  for each row execute function packaging_materials_insert_guard();

------------------------------------------------------------------------------
-- 3. Нөөцийн хөдөлгөөн (бүх өөрчлөлтийн цорын ганц зам)
--
-- event_key давхардвал юу ч хийхгүй (false) — захиалгын урсгалын давтан
-- дуудалт аюулгүй. Check зөрчвөл (reserved > on_hand, сөрөг) exception.
------------------------------------------------------------------------------

create or replace function packaging_material_move(
  p_material uuid,
  p_kind text,
  p_delta_on_hand int,
  p_delta_reserved int,
  p_event_key text default null,
  p_order uuid default null,
  p_note text default '',
  p_actor uuid default null,
  p_unit_cost int default null,
  p_purchased_on date default null
) returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_id bigint;
  v_found boolean;
begin
  insert into packaging_material_movements (material_id, kind, delta_on_hand,
    delta_reserved, unit_cost, cost, purchased_on, order_id, event_key, note,
    actor)
  values (p_material, p_kind, p_delta_on_hand, p_delta_reserved, p_unit_cost,
    case when p_unit_cost is null then null
         else p_delta_on_hand::bigint * p_unit_cost end,
    p_purchased_on, p_order, p_event_key, coalesce(p_note, ''), p_actor)
  on conflict (event_key) do nothing
  returning id into v_id;
  if v_id is null then
    return false;
  end if;
  perform set_config('vonscent.packaging_move', '1', true);
  update packaging_materials
     set on_hand = on_hand + p_delta_on_hand,
         reserved = reserved + p_delta_reserved,
         updated_at = now()
   where id = p_material;
  v_found := found;
  perform set_config('vonscent.packaging_move', '', true);
  if not v_found then
    raise exception 'NOT_FOUND' using errcode = 'no_data_found';
  end if;
  return true;
end $$;

------------------------------------------------------------------------------
-- 4. Админ: нөөц нэмэх / хасах
--
-- p_delta > 0: нэмэх. Нэгж өртөг өгвөл худалдан авалт — нэгж өртөг
--   хөдөлгөөнт дунджаар шинэчлэгдэнэ (0218 material_purchase-тай ижил).
-- p_delta < 0: хасах. Захиалгад түгжигдсэнээс доош буулгахгүй.
------------------------------------------------------------------------------

create or replace function packaging_material_adjust(
  p_material uuid,
  p_delta int,
  p_unit_cost int,
  p_purchased_on date,
  p_note text,
  p_by uuid
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v packaging_materials;
  v_kind text;
  v_day date;
begin
  if p_delta is null or p_delta = 0
     or (p_unit_cost is not null and (p_unit_cost < 0 or p_delta < 0)) then
    raise exception 'INVALID' using errcode = 'check_violation';
  end if;
  select * into v from packaging_materials where id = p_material for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'no_data_found';
  end if;
  if p_delta < 0 and v.on_hand + p_delta < v.reserved then
    return jsonb_build_object('ok', false, 'reason', 'BELOW_RESERVED',
      'on_hand', v.on_hand, 'reserved', v.reserved);
  end if;

  if p_delta > 0 and p_unit_cost is not null then
    v_kind := 'purchase';
    v_day := purchase_date_check(p_purchased_on);
    update packaging_materials
       set unit_cost = round((v.unit_cost * v.on_hand
                              + p_unit_cost::numeric * p_delta)
                             / (v.on_hand + p_delta), 2)
     where id = p_material;
  else
    v_kind := case when p_delta > 0 then 'add' else 'remove' end;
  end if;

  perform packaging_material_move(p_material, v_kind, p_delta, 0, null, null,
    coalesce(p_note, ''), p_by,
    case when v_kind = 'purchase' then p_unit_cost end, v_day);
  update packaging_materials set updated_by = p_by where id = p_material;

  select * into v from packaging_materials where id = p_material;
  return jsonb_build_object('ok', true, 'on_hand', v.on_hand,
    'reserved', v.reserved, 'unit_cost', v.unit_cost);
end $$;

------------------------------------------------------------------------------
-- 5. Эрх: унших нь ажилтан, бичих нь service role (route handler эрх шалгана)
------------------------------------------------------------------------------

alter table packaging_materials enable row level security;
alter table packaging_material_movements enable row level security;

drop policy if exists "packaging materials staff" on packaging_materials;
create policy "packaging materials staff" on packaging_materials for select
  using (is_staff());
drop policy if exists "packaging material movements staff" on packaging_material_movements;
create policy "packaging material movements staff" on packaging_material_movements
  for select using (is_staff());

grant select on packaging_materials, packaging_material_movements to authenticated;

revoke all on function packaging_materials_guard() from public, anon, authenticated;
revoke all on function packaging_materials_insert_guard() from public, anon, authenticated;
revoke all on function packaging_material_move(uuid, text, int, int, text, uuid, text, uuid, int, date)
  from public, anon, authenticated;
revoke all on function packaging_material_adjust(uuid, int, int, date, text, uuid)
  from public, anon, authenticated;
grant execute on function packaging_material_move(uuid, text, int, int, text, uuid, text, uuid, int, date)
  to service_role;
grant execute on function packaging_material_adjust(uuid, int, int, date, text, uuid)
  to service_role;
