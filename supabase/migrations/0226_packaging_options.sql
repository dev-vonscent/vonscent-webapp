-- Бэлгийн боолтын сонголт (packaging options, PR2/3). Туг: `packaging_options`.
--
-- Сонголт = захиалгын боолт, бараа биш. Нэг эсвэл хэд хэдэн материалаас
-- (0225 `packaging_materials`) бүрдэнэ: жишээ нь «Christmas боолт 2026» =
-- хатуу хайрцаг ×1 + Christmas уут ×1. Үнийг админ гараар бичнэ.
--
-- Баярын (is_seasonal) сонголт захиалгад нэг удаа орсон бол нэр, үнэ,
-- тайлбар, зураг, материалыг засахгүй — «Хуулбарлах»-аар шинэ хувилбар
-- үүсгэнэ (Christmas 2025 → Christmas 2026); хуучныг идэвхгүй болгож
-- хадгална. Захиалгын түүх snapshot-аар (`order_packaging*`) тогтвортой.
--
-- Захиалгын snapshot хүснэгт энд үүсэх ч бичигдэх нь PR3 (place_order).
-- Хаалттай үед юу ч хуримтлагдахгүй: хүснэгтүүд хоосон, админы API 404.

------------------------------------------------------------------------------
-- 1. Сонголт ба материалын жор
------------------------------------------------------------------------------

create table if not exists packaging_options (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(name) between 1 and 60),
  description   text not null default '' check (char_length(description) <= 300),
  image_url     text,
  -- Checkout-д захиалгын дүн дээр нэмэгдэх үнэ (₮).
  price         int not null check (price >= 0),
  is_seasonal   boolean not null default false,
  -- Харагдах хугацаа, УБ-ын өдрөөр (хоёр тал багтана). null = хязгааргүй.
  visible_from  date,
  visible_to    date,
  is_active     boolean not null default true,
  sort          int not null default 0,
  copied_from   uuid references packaging_options(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  updated_by    uuid references profiles(id) on delete set null,
  constraint packaging_options_visible_range
    check (visible_to is null or visible_from is null or visible_to >= visible_from)
);

create table if not exists packaging_option_materials (
  option_id    uuid not null references packaging_options(id) on delete cascade,
  material_id  uuid not null references packaging_materials(id) on delete restrict,
  qty          int not null check (qty between 1 and 20),
  primary key (option_id, material_id)
);

create index if not exists packaging_option_materials_material_idx
  on packaging_option_materials (material_id);

------------------------------------------------------------------------------
-- 2. Захиалгын snapshot (PR3 бичнэ)
--
-- Захиалга бүрт нэг боолт. Сонголт, материал хожим өөрчлөгдсөн ч энд
-- тухайн үеийн нэр, нэмэгдсэн үнэ, материал × тоо × нэгж өртөг хэвээр.
------------------------------------------------------------------------------

create table if not exists order_packaging (
  order_id       uuid primary key references orders(id) on delete cascade,
  option_id      uuid references packaging_options(id) on delete set null,
  name           text not null,
  is_seasonal    boolean not null default false,
  price          int not null check (price >= 0),
  -- Σ round(qty × unit_cost) — захиалгын материалын өртөг.
  material_cost  int not null default 0 check (material_cost >= 0),
  -- reserved → committed (хүргэгдсэн) | released (цуцлагдсан, хугацаа дууссан).
  state          text not null default 'reserved'
                   check (state in ('reserved', 'committed', 'released')),
  created_at     timestamptz not null default now()
);

create index if not exists order_packaging_option_idx
  on order_packaging (option_id) where option_id is not null;

create table if not exists order_packaging_materials (
  id           bigint generated always as identity primary key,
  order_id     uuid not null references order_packaging(order_id) on delete cascade,
  material_id  uuid references packaging_materials(id) on delete set null,
  name         text not null,
  kind         text not null,
  qty          int not null check (qty > 0),
  unit_cost    numeric(14,2) not null check (unit_cost >= 0),
  cost         int not null check (cost >= 0)
);

create index if not exists order_packaging_materials_order_idx
  on order_packaging_materials (order_id);

------------------------------------------------------------------------------
-- 3. Хадгалах (үүсгэх / засах) — сонголт + жор нэг transaction-д
--
-- p: { name, description, imageUrl, price, isSeasonal, visibleFrom,
--      visibleTo, isActive, sort, materials: [{ materialId, qty }] }
------------------------------------------------------------------------------

create or replace function packaging_option_used(p_option uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from order_packaging where option_id = p_option);
$$;

create or replace function packaging_option_save(
  p_id uuid,
  p jsonb,
  p_by uuid
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_old packaging_options;
  v_id uuid := p_id;
  v_mats jsonb := coalesce(p -> 'materials', '[]'::jsonb);
  v_old_mats jsonb;
  v_new_mats jsonb;
begin
  if jsonb_typeof(v_mats) <> 'array' or jsonb_array_length(v_mats) = 0 then
    raise exception 'OPTION_NO_MATERIALS' using errcode = 'check_violation';
  end if;
  -- Нэг материал хоёр удаа орвол primary key-ээр унахаас өмнө ойлгомжтой алдаа.
  if (select count(distinct m ->> 'materialId') from jsonb_array_elements(v_mats) m)
     <> jsonb_array_length(v_mats) then
    raise exception 'OPTION_DUPLICATE_MATERIAL' using errcode = 'check_violation';
  end if;

  -- Жорын хэвийн хэлбэр — түгжээг харьцуулахад.
  select coalesce(jsonb_agg(jsonb_build_object('m', m ->> 'materialId',
                                               'q', (m ->> 'qty')::int)
                            order by m ->> 'materialId'), '[]'::jsonb)
    into v_new_mats
    from jsonb_array_elements(v_mats) m;

  if v_id is not null then
    select * into v_old from packaging_options where id = v_id for update;
    if not found then
      raise exception 'NOT_FOUND' using errcode = 'no_data_found';
    end if;
    if v_old.is_seasonal and packaging_option_used(v_id) then
      select coalesce(jsonb_agg(jsonb_build_object('m', material_id::text, 'q', qty)
                                order by material_id::text), '[]'::jsonb)
        into v_old_mats
        from packaging_option_materials where option_id = v_id;
      if (p ->> 'name') is distinct from v_old.name
         or (p ->> 'price')::int is distinct from v_old.price
         or coalesce(p ->> 'description', '') is distinct from v_old.description
         or nullif(p ->> 'imageUrl', '') is distinct from v_old.image_url
         or coalesce((p ->> 'isSeasonal')::boolean, false) is distinct from v_old.is_seasonal
         or v_new_mats is distinct from v_old_mats then
        raise exception 'OPTION_LOCKED' using errcode = 'check_violation';
      end if;
    end if;
    update packaging_options
       set name = p ->> 'name',
           description = coalesce(p ->> 'description', ''),
           image_url = nullif(p ->> 'imageUrl', ''),
           price = (p ->> 'price')::int,
           is_seasonal = coalesce((p ->> 'isSeasonal')::boolean, false),
           visible_from = nullif(p ->> 'visibleFrom', '')::date,
           visible_to = nullif(p ->> 'visibleTo', '')::date,
           is_active = coalesce((p ->> 'isActive')::boolean, true),
           sort = coalesce((p ->> 'sort')::int, sort),
           updated_at = now(),
           updated_by = p_by
     where id = v_id;
  else
    insert into packaging_options (name, description, image_url, price,
      is_seasonal, visible_from, visible_to, is_active, sort, updated_by)
    values (p ->> 'name', coalesce(p ->> 'description', ''),
      nullif(p ->> 'imageUrl', ''), (p ->> 'price')::int,
      coalesce((p ->> 'isSeasonal')::boolean, false),
      nullif(p ->> 'visibleFrom', '')::date, nullif(p ->> 'visibleTo', '')::date,
      coalesce((p ->> 'isActive')::boolean, true),
      coalesce((p ->> 'sort')::int, 0), p_by)
    returning id into v_id;
  end if;

  if v_old.id is null
     or v_new_mats is distinct from (
       select coalesce(jsonb_agg(jsonb_build_object('m', material_id::text, 'q', qty)
                                 order by material_id::text), '[]'::jsonb)
         from packaging_option_materials where option_id = v_id) then
    delete from packaging_option_materials where option_id = v_id;
    insert into packaging_option_materials (option_id, material_id, qty)
    select v_id, (m ->> 'materialId')::uuid, (m ->> 'qty')::int
      from jsonb_array_elements(v_mats) m;
  end if;
  return v_id;
end $$;

------------------------------------------------------------------------------
-- 4. Хуулбарлах — шинэ хувилбар (идэвхгүй, хугацаагүй) + ижил жор
------------------------------------------------------------------------------

create or replace function packaging_option_duplicate(
  p_id uuid,
  p_by uuid
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v packaging_options;
  v_new uuid;
begin
  select * into v from packaging_options where id = p_id;
  if not found then
    raise exception 'NOT_FOUND' using errcode = 'no_data_found';
  end if;
  insert into packaging_options (name, description, image_url, price,
    is_seasonal, visible_from, visible_to, is_active, sort, copied_from,
    updated_by)
  values (left(v.name, 50) || ' (хуулбар)', v.description, v.image_url,
    v.price, v.is_seasonal, null, null, false, v.sort, v.id, p_by)
  returning id into v_new;
  insert into packaging_option_materials (option_id, material_id, qty)
  select v_new, material_id, qty
    from packaging_option_materials where option_id = p_id;
  return v_new;
end $$;

------------------------------------------------------------------------------
-- 5. Устгах — захиалгад ороогүй бол л (орсон бол идэвхгүй болгоно)
------------------------------------------------------------------------------

create or replace function packaging_option_delete(p_id uuid)
returns boolean language plpgsql security definer set search_path = public as $$
begin
  if packaging_option_used(p_id) then
    raise exception 'OPTION_USED' using errcode = 'check_violation';
  end if;
  delete from packaging_options where id = p_id;
  return found;
end $$;

------------------------------------------------------------------------------
-- 6. Эрх
------------------------------------------------------------------------------

alter table packaging_options enable row level security;
alter table packaging_option_materials enable row level security;
alter table order_packaging enable row level security;
alter table order_packaging_materials enable row level security;

drop policy if exists "packaging options staff" on packaging_options;
create policy "packaging options staff" on packaging_options for select
  using (is_staff());
drop policy if exists "packaging option materials staff" on packaging_option_materials;
create policy "packaging option materials staff" on packaging_option_materials
  for select using (is_staff());
drop policy if exists "order packaging staff" on order_packaging;
create policy "order packaging staff" on order_packaging for select
  using (is_staff());
drop policy if exists "order packaging materials staff" on order_packaging_materials;
create policy "order packaging materials staff" on order_packaging_materials
  for select using (is_staff());

grant select on packaging_options, packaging_option_materials, order_packaging,
  order_packaging_materials to authenticated;

revoke all on function packaging_option_used(uuid) from public, anon, authenticated;
revoke all on function packaging_option_save(uuid, jsonb, uuid) from public, anon, authenticated;
revoke all on function packaging_option_duplicate(uuid, uuid) from public, anon, authenticated;
revoke all on function packaging_option_delete(uuid) from public, anon, authenticated;
grant execute on function packaging_option_used(uuid) to service_role;
grant execute on function packaging_option_save(uuid, jsonb, uuid) to service_role;
grant execute on function packaging_option_duplicate(uuid, uuid) to service_role;
grant execute on function packaging_option_delete(uuid) to service_role;
