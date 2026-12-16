-- Бэлгийн боолтын сонголт ба нөөц (packaging options, 1/2).
-- Feature flag: `packaging_options` (анхдагч false).
--
-- Checkout-ийн бэлгийн боолт нь бараа (extras) биш — захиалгын боолтын
-- сонголт. Боолт бүр өөрийн нэр, зураг, НЭГЖ ӨРТӨГ (гараар), зарах үнэ,
-- нөөцийн тоотой. Материалаар (хайрцаг, тууз) задлахгүй — админы хүсэлт
-- (2026-12-16): «нэг боолт = нэг нэгж өртөг».
--
-- Нөөцийн загвар нь савных (`vials`, 0145a/0153) шиг: on_hand = биет тоо,
-- reserved = хүргэгдээгүй захиалгад түгжигдсэн, зарах боломжтой =
-- on_hand − reserved. Oversell хориотой (check). Дуусвал checkout-д
-- харагдахгүй, нөөц нэмэхэд дахин харагдана. Тоо зөвхөн
-- `packaging_option_move`-оор өөрчлөгдөнө (guard trigger).
--
-- Захиалгын snapshot хүснэгт энд үүсэх ч бичигдэх нь 0226 (place_order).
-- Хаалттай үед юу ч хуримтлагдахгүй: хүснэгтүүд хоосон, ямар ч trigger /
-- захиалгын урсгал үүнийг уншдаггүй, админы API 404.

insert into feature_flags (key) values ('packaging_options') on conflict do nothing;

------------------------------------------------------------------------------
-- 1. Боолт ба нөөцийн хөдөлгөөн
------------------------------------------------------------------------------

create table if not exists packaging_options (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 1 and 60),
  description   text not null default '' check (char_length(description) <= 300),
  image_url     text,
  -- Checkout-д захиалгын дүн дээр нэмэгдэх үнэ (₮).
  price         int not null check (price >= 0),
  -- Нэг боолтын өртөг (₮) — админ гараар бичнэ. Захиалгад snapshot-лагдана.
  unit_cost     int not null default 0 check (unit_cost >= 0),
  on_hand       int not null default 0 check (on_hand >= 0),
  reserved      int not null default 0 check (reserved >= 0),
  low_threshold int not null default 5 check (low_threshold >= 0),
  -- Баярын (Шинэ жил, Валентин г.м.) — админд тусдаа хэсэгт, тайланд тэмдэгтэй.
  is_seasonal   boolean not null default false,
  -- Харагдах хугацаа, УБ-ын өдрөөр (хоёр тал багтана). null = хязгааргүй.
  visible_from  date,
  visible_to    date,
  is_active     boolean not null default true,
  sort          int not null default 0,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  updated_by    uuid references profiles(id) on delete set null,
  constraint packaging_options_reserved_le check (reserved <= on_hand),
  constraint packaging_options_visible_range
    check (visible_to is null or visible_from is null or visible_to >= visible_from)
);

create table if not exists packaging_option_movements (
  id              bigint generated always as identity primary key,
  option_id       uuid not null references packaging_options(id) on delete cascade,
  -- add = нэмэлт (авсан, олдсон), remove = хасалт (гэмтсэн, алга болсон),
  -- reserve/release/commit = захиалга (0226).
  kind            text not null check (kind in
                    ('add', 'remove', 'reserve', 'release', 'commit')),
  delta_on_hand   int not null default 0,
  delta_reserved  int not null default 0,
  order_id        uuid references orders(id) on delete set null,
  event_key       text unique,
  note            text not null default '',
  actor           uuid references profiles(id) on delete set null,
  created_at      timestamptz not null default now()
);

create index if not exists packaging_option_movements_option_idx
  on packaging_option_movements (option_id, created_at desc);
create index if not exists packaging_option_movements_order_idx
  on packaging_option_movements (order_id) where order_id is not null;

------------------------------------------------------------------------------
-- 2. Захиалгын snapshot (0226 бичнэ)
--
-- Захиалга бүрт нэг боолт. Боолтын нэр, үнэ, өртөг хожим өөрчлөгдсөн ч
-- энд тухайн үеийнх хэвээр — тайлан, түүх тогтвортой.
------------------------------------------------------------------------------

create table if not exists order_packaging (
  order_id     uuid primary key references orders(id) on delete cascade,
  option_id    uuid references packaging_options(id) on delete set null,
  name         text not null,
  is_seasonal  boolean not null default false,
  price        int not null check (price >= 0),
  unit_cost    int not null default 0 check (unit_cost >= 0),
  -- reserved → committed (хүргэгдсэн) | released (цуцлагдсан, хугацаа дууссан).
  state        text not null default 'reserved'
                 check (state in ('reserved', 'committed', 'released')),
  created_at   timestamptz not null default now()
);

create index if not exists order_packaging_option_idx
  on order_packaging (option_id) where option_id is not null;

------------------------------------------------------------------------------
-- 3. Guard: on_hand / reserved зөвхөн move-оор
------------------------------------------------------------------------------

create or replace function packaging_options_guard()
returns trigger language plpgsql as $$
begin
  if tg_op = 'INSERT' then
    if (new.on_hand <> 0 or new.reserved <> 0)
       and coalesce(current_setting('vonscent.packaging_move', true), '') <> '1' then
      raise exception 'PACKAGING_STOCK_DIRECT_WRITE' using errcode = 'check_violation';
    end if;
  elsif (new.on_hand is distinct from old.on_hand
         or new.reserved is distinct from old.reserved)
        and coalesce(current_setting('vonscent.packaging_move', true), '') <> '1' then
    raise exception 'PACKAGING_STOCK_DIRECT_WRITE' using errcode = 'check_violation';
  end if;
  return new;
end $$;

drop trigger if exists packaging_options_guard on packaging_options;
create trigger packaging_options_guard
  before insert or update on packaging_options
  for each row execute function packaging_options_guard();

------------------------------------------------------------------------------
-- 4. Нөөцийн хөдөлгөөн (бүх өөрчлөлтийн цорын ганц зам)
--
-- event_key давхардвал юу ч хийхгүй (false) — захиалгын урсгалын давтан
-- дуудалт аюулгүй. Check зөрчвөл (reserved > on_hand, сөрөг) exception.
------------------------------------------------------------------------------

create or replace function packaging_option_move(
  p_option uuid,
  p_kind text,
  p_delta_on_hand int,
  p_delta_reserved int,
  p_event_key text default null,
  p_order uuid default null,
  p_note text default '',
  p_actor uuid default null
) returns boolean language plpgsql security definer set search_path = public as $$
declare
  v_id bigint;
  v_found boolean;
begin
  insert into packaging_option_movements (option_id, kind, delta_on_hand,
    delta_reserved, order_id, event_key, note, actor)
  values (p_option, p_kind, p_delta_on_hand, p_delta_reserved, p_order,
    p_event_key, coalesce(p_note, ''), p_actor)
  on conflict (event_key) do nothing
  returning id into v_id;
  if v_id is null then
    return false;
  end if;
  perform set_config('vonscent.packaging_move', '1', true);
  update packaging_options
     set on_hand = on_hand + p_delta_on_hand,
         reserved = reserved + p_delta_reserved,
         updated_at = now()
   where id = p_option;
  v_found := found;
  perform set_config('vonscent.packaging_move', '', true);
  if not v_found then
    raise exception 'NOT_FOUND' using errcode = 'no_data_found';
  end if;
  return true;
end $$;

------------------------------------------------------------------------------
-- 5. Админ: нөөц нэмэх / хасах. Хасалт захиалгад түгжигдсэнээс доош
--    буулгахгүй.
------------------------------------------------------------------------------

create or replace function packaging_option_adjust(
  p_option uuid,
  p_delta int,
  p_note text,
  p_by uuid
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v packaging_options;
begin
  if p_delta is null or p_delta = 0 then
    raise exception 'INVALID' using errcode = 'check_violation';
  end if;
  select * into v from packaging_options where id = p_option for update;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'no_data_found';
  end if;
  if p_delta < 0 and v.on_hand + p_delta < v.reserved then
    return jsonb_build_object('ok', false, 'reason', 'BELOW_RESERVED',
      'on_hand', v.on_hand, 'reserved', v.reserved);
  end if;

  perform packaging_option_move(p_option,
    case when p_delta > 0 then 'add' else 'remove' end, p_delta, 0, null, null,
    coalesce(p_note, ''), p_by);
  update packaging_options set updated_by = p_by where id = p_option;

  select * into v from packaging_options where id = p_option;
  return jsonb_build_object('ok', true, 'on_hand', v.on_hand,
    'reserved', v.reserved);
end $$;

------------------------------------------------------------------------------
-- 6. Устгах — захиалгад ороогүй бол л (орсон бол идэвхгүй болгоно)
------------------------------------------------------------------------------

create or replace function packaging_option_delete(p_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from order_packaging where option_id = p_id) then
    raise exception 'OPTION_USED' using errcode = 'check_violation';
  end if;
  delete from packaging_options where id = p_id;
  return found;
end $$;

------------------------------------------------------------------------------
-- 7. Эрх: унших нь ажилтан, бичих нь service role (route handler эрх шалгана)
------------------------------------------------------------------------------

alter table packaging_options enable row level security;
alter table packaging_option_movements enable row level security;
alter table order_packaging enable row level security;

drop policy if exists "packaging options staff" on packaging_options;
create policy "packaging options staff" on packaging_options for select
  using (is_staff());
drop policy if exists "packaging option movements staff" on packaging_option_movements;
create policy "packaging option movements staff" on packaging_option_movements
  for select using (is_staff());
drop policy if exists "order packaging staff" on order_packaging;
create policy "order packaging staff" on order_packaging for select
  using (is_staff());

grant select on packaging_options, packaging_option_movements, order_packaging
  to authenticated;

revoke all on function packaging_options_guard() from public, anon, authenticated;
revoke all on function packaging_option_move(uuid, text, int, int, text, uuid, text, uuid)
  from public, anon, authenticated;
revoke all on function packaging_option_adjust(uuid, int, text, uuid)
  from public, anon, authenticated;
revoke all on function packaging_option_delete(uuid) from public, anon, authenticated;
grant execute on function packaging_option_move(uuid, text, int, int, text, uuid, text, uuid)
  to service_role;
grant execute on function packaging_option_adjust(uuid, int, text, uuid) to service_role;
grant execute on function packaging_option_delete(uuid) to service_role;
