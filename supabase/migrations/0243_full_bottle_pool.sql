-- 0243 — Бүтэн үнэртэн: оролцогчийн сан (клиентийн «Бүтэн үнэртэн
-- худалдаалах» танилцуулга). Туг: `full_bottle_pool` (хаалттай үүснэ).
--
-- Оролцогч (сайтын хэрэглэгч БИШ — админ бүртгэнэ) balance-аа цэнэглүүлж,
-- бүтэн үнэртэн бүрийн ДАРААЛАЛД мөнгөөрөө орно. Сайт дээр тухайн бүтэн
-- үнэртэн зарагдаж ТӨЛБӨР ТӨЛӨГДӨХӨД дарааллын эхний оролцоонд үндсэн мөнгө +
-- ашиг (тухайн үеийн хувиар) balance-д нь орно. Автомат горимтой оролцогчийн
-- үндсэн мөнгө ижил бараанд одоогийн үнээр дахин орж, дарааллын төгсгөлд
-- очно; үнэ өссөн бол зөрүүг balance-аас нөхөхгүй — мөнгө balance-д үлдэнэ.
-- Мөнгө татахыг админ зөвхөн бүртгэнэ (шилжүүлгийг гадуур хийнэ).
--
-- Санхүүгийн тайлангаас БҮРЭН ТУСДАА: `fb_*` хүснэгтийг finance-ийн RPC
-- уншихгүй, энэ migration `orders`/`payments`/inventory руу бичихгүй.
-- Бүтэн үнэртний борлуулалт өөрөө (нэмэлт бараа, `bottled` + `local_quantity`,
-- 0238) хэвийн захиалгаар явж, тайланд урьдын адил орно.
--
-- Сайтын бараатай холбоо: `fb_offerings.extra_variant_id` → тэр хувилбар
-- агуулсан захиалга `payment_status = 'paid'` болоход `orders` дээрх trigger
-- тооцоог хийнэ. Нэг захиалгын мөр (order_item × ширхэгийн дугаар) нэг л
-- удаа тооцогдоно. Холбоогүй барааг админ гараар «зарагдсан» гэж бүртгэнэ.
-- Буцаалт байхгүй (клиентийн шийдвэр, 2026-12-27).
--
-- Expand only: шинэ хүснэгт, төрөл, функц, trigger. Туг хаалттай үед
-- trigger юу ч бичихгүй, бичих RPC бүр `FB_DISABLED` буцаана.

insert into feature_flags (key) values ('full_bottle_pool') on conflict do nothing;

------------------------------------------------------------------------------
-- 1. Хүснэгт
------------------------------------------------------------------------------

create table if not exists fb_participants (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (char_length(btrim(name)) between 1 and 80),
  phone         text check (phone is null or char_length(phone) <= 20),
  note          text check (note is null or char_length(note) <= 500),
  -- Vonscent өөрөө оролцогч (танилцуулгын «voscent» багана) — ганц л байна.
  is_house      boolean not null default false,
  auto_reinvest boolean not null default true,
  -- `fb_ledger`-ийн нийлбэр; зөвхөн `fb_post()` өөрчилнө.
  balance       int not null default 0 check (balance >= 0),
  is_active     boolean not null default true,
  created_by    uuid references auth.users(id) on delete set null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create unique index if not exists fb_participants_one_house
  on fb_participants ((true)) where is_house;

create table if not exists fb_offerings (
  id               uuid primary key default gen_random_uuid(),
  name             text not null check (char_length(btrim(name)) between 1 and 120),
  size_ml          int not null check (size_ml between 1 and 1000),
  -- Худалдаалах (бүтэн савны) үнэ, ₮.
  price            int not null check (price between 1 and 100000000),
  -- Ашгийн хувь × 100 (15% = 1500) — float хэрэглэхгүй.
  profit_bp        int not null check (profit_bp between 0 and 10000),
  lead_days_min    int check (lead_days_min between 0 and 365),
  lead_days_max    int check (lead_days_max between 0 and 365),
  -- Оролцогчийн өөрийн санал болгосон үнэртэн; бусад нь ч орж болно.
  proposed_by      uuid references fb_participants(id) on delete set null,
  -- Сайтын бүтэн үнэртний хувилбар; зарагдвал автоматаар тооцогдоно.
  extra_variant_id uuid unique references extra_variants(id) on delete set null,
  linked_at        timestamptz,
  is_active        boolean not null default true,
  sort             int not null default 0,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  check (lead_days_max is null or lead_days_min is null
         or lead_days_max >= lead_days_min)
);

create table if not exists fb_offering_price_history (
  id          bigserial primary key,
  offering_id uuid not null references fb_offerings(id) on delete cascade,
  price       int not null,
  profit_bp   int not null,
  changed_by  uuid references auth.users(id) on delete set null,
  changed_at  timestamptz not null default now()
);
create index if not exists fb_offering_price_history_offering
  on fb_offering_price_history (offering_id, changed_at desc);

do $$ begin
  create type fb_position_status_t as enum ('waiting', 'ordered', 'sold', 'cancelled');
exception when duplicate_object then null; end $$;

-- Дараалал: нэг мөр = нэг бүтэн сав. Үнэ, хувь орох үеийнхээрээ хадгалагдана —
-- дараа нь үнэ өөрчлөгдсөн ч энэ оролцоонд нөлөөлөхгүй.
create table if not exists fb_positions (
  id                 uuid primary key default gen_random_uuid(),
  seq                bigint generated always as identity,
  offering_id        uuid not null references fb_offerings(id),
  participant_id     uuid not null references fb_participants(id),
  principal          int not null check (principal > 0),
  profit_bp          int not null check (profit_bp between 0 and 10000),
  status             fb_position_status_t not null default 'waiting',
  -- Автоматаар дахин орсон бол аль оролцооноос.
  source_position_id uuid references fb_positions(id),
  sale_id            uuid,
  created_by         uuid references auth.users(id) on delete set null,
  created_at         timestamptz not null default now(),
  ordered_at         timestamptz,
  sold_at            timestamptz,
  cancelled_at       timestamptz
);
create index if not exists fb_positions_queue
  on fb_positions (offering_id, seq) where status in ('waiting', 'ordered');
create index if not exists fb_positions_participant
  on fb_positions (participant_id, created_at desc);

create table if not exists fb_sales (
  id                     uuid primary key default gen_random_uuid(),
  offering_id            uuid not null references fb_offerings(id),
  -- null = дараалал хоосон байхад зарагдсан (оролцогчид юу ч олгоогүй).
  position_id            uuid unique references fb_positions(id),
  order_item_id          uuid references order_items(id) on delete set null,
  -- Захиалгын мөрийн хэд дэх ширхэг (qty > 1 үед) — давхар тооцохоос сэргийлнэ.
  unit_no                int not null default 1 check (unit_no > 0),
  sold_price             int not null check (sold_price >= 0),
  principal              int not null default 0,
  profit                 int not null default 0,
  reinvested_position_id uuid references fb_positions(id),
  source                 text not null check (source in ('order', 'manual')),
  note                   text check (note is null or char_length(note) <= 500),
  created_by             uuid references auth.users(id) on delete set null,
  sold_at                timestamptz not null default now()
);
create unique index if not exists fb_sales_order_unit
  on fb_sales (order_item_id, unit_no) where order_item_id is not null;
create index if not exists fb_sales_offering on fb_sales (offering_id, sold_at desc);

do $$ begin
  alter table fb_positions add constraint fb_positions_sale_fk
    foreign key (sale_id) references fb_sales(id);
exception when duplicate_object then null; end $$;

do $$ begin
  create type fb_ledger_kind_t as enum (
    'deposit',          -- цэнэглэлт (+)
    'join',             -- дараалалд орсон (−)
    'principal_return', -- зарагдаж үндсэн мөнгө буцсан (+)
    'profit',           -- ашиг (+)
    'reinvest',         -- автоматаар дахин орсон (−)
    'cancel_refund',    -- захиалагдаагүй оролцоог цуцалсан (+)
    'withdrawal',       -- мөнгө татсан (−)
    'adjustment'        -- залруулга (±)
  );
exception when duplicate_object then null; end $$;

-- Зөвхөн нэмж бичнэ — засах, устгахгүй (залруулга нь шинэ мөр).
create table if not exists fb_ledger (
  id             bigserial primary key,
  participant_id uuid not null references fb_participants(id),
  kind           fb_ledger_kind_t not null,
  amount         int not null check (amount <> 0),
  balance_after  int not null check (balance_after >= 0),
  position_id    uuid references fb_positions(id),
  sale_id        uuid references fb_sales(id),
  note           text check (note is null or char_length(note) <= 500),
  created_by     uuid references auth.users(id) on delete set null,
  created_at     timestamptz not null default now()
);
create index if not exists fb_ledger_participant
  on fb_ledger (participant_id, id desc);
create index if not exists fb_ledger_created on fb_ledger (created_at desc);

-- Зөвхөн service role (route handler super_admin эсэхийг шалгана).
alter table fb_participants enable row level security;
alter table fb_offerings enable row level security;
alter table fb_offering_price_history enable row level security;
alter table fb_positions enable row level security;
alter table fb_sales enable row level security;
alter table fb_ledger enable row level security;

------------------------------------------------------------------------------
-- 2. Туслах функц
------------------------------------------------------------------------------

create or replace function fb_require_enabled()
returns void language plpgsql stable as $$
begin
  if not feature_enabled('full_bottle_pool') then
    raise exception 'FB_DISABLED';
  end if;
end $$;

-- Ашиг = үндсэн мөнгө × хувь, ₮-өөр тойм (0.5 → дээш). TS: `profitOf()`.
create or replace function fb_profit(p_principal int, p_bp int)
returns int language sql immutable as $$
  select ((p_principal::bigint * p_bp + 5000) / 10000)::int;
$$;

-- Balance-ийн цорын ганц бичих зам: мөрийг түгжиж, сөрөг болохыг хориглоно.
create or replace function fb_post(
  p_participant uuid,
  p_kind fb_ledger_kind_t,
  p_amount int,
  p_note text,
  p_by uuid,
  p_position uuid default null,
  p_sale uuid default null
) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_balance int;
begin
  select balance into v_balance from fb_participants
   where id = p_participant for update;
  if not found then raise exception 'FB_NOT_FOUND'; end if;
  v_balance := v_balance + p_amount;
  if v_balance < 0 then raise exception 'FB_INSUFFICIENT_BALANCE'; end if;
  update fb_participants set balance = v_balance, updated_at = now()
   where id = p_participant;
  insert into fb_ledger (participant_id, kind, amount, balance_after,
                         position_id, sale_id, note, created_by)
  values (p_participant, p_kind, p_amount, v_balance,
          p_position, p_sale, nullif(btrim(p_note), ''), p_by);
  return v_balance;
end $$;

------------------------------------------------------------------------------
-- 3. Оролцогч, бараа
------------------------------------------------------------------------------

-- p: { id?, name, phone?, note?, is_house?, auto_reinvest?, is_active? }
create or replace function fb_participant_save(p jsonb, p_by uuid)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := nullif(p->>'id', '')::uuid;
begin
  perform fb_require_enabled();
  if v_id is null then
    insert into fb_participants (name, phone, note, is_house, auto_reinvest,
                                 is_active, created_by)
    values (btrim(p->>'name'), nullif(btrim(p->>'phone'), ''),
            nullif(btrim(p->>'note'), ''),
            coalesce((p->>'is_house')::boolean, false),
            coalesce((p->>'auto_reinvest')::boolean, true),
            coalesce((p->>'is_active')::boolean, true), p_by)
    returning id into v_id;
  else
    update fb_participants set
      name = btrim(p->>'name'),
      phone = nullif(btrim(p->>'phone'), ''),
      note = nullif(btrim(p->>'note'), ''),
      is_house = coalesce((p->>'is_house')::boolean, is_house),
      auto_reinvest = coalesce((p->>'auto_reinvest')::boolean, auto_reinvest),
      is_active = coalesce((p->>'is_active')::boolean, is_active),
      updated_at = now()
    where id = v_id;
    if not found then raise exception 'FB_NOT_FOUND'; end if;
  end if;
  return v_id;
exception when unique_violation then
  raise exception 'FB_HOUSE_TAKEN';
end $$;

-- p: { id?, name, size_ml, price, profit_bp, lead_days_min?, lead_days_max?,
--      proposed_by?, extra_variant_id?, is_active?, sort? }
-- Үнэ / хувь өөрчлөгдвөл түүхэнд бичнэ; одоо байгаа оролцоо хөндөгдөхгүй.
create or replace function fb_offering_save(p jsonb, p_by uuid)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_id uuid := nullif(p->>'id', '')::uuid;
  v_variant uuid := nullif(p->>'extra_variant_id', '')::uuid;
  v_price int := (p->>'price')::int;
  v_bp int := (p->>'profit_bp')::int;
  v_old fb_offerings;
begin
  perform fb_require_enabled();
  -- Зөвхөн бүтэн (лацтай) үнэртний хувилбар — 0238-ийн тодорхойлолт.
  if v_variant is not null and not exists (
    select 1 from extra_variants v
      join extra_products ep on ep.id = v.extra_id
      join extra_categories c on c.id = ep.category_id
     where v.id = v_variant and c.slug = 'bottled'
       and ep.inventory_mode = 'local_quantity'
  ) then
    raise exception 'FB_VARIANT_NOT_SEALED';
  end if;

  if v_id is null then
    insert into fb_offerings (name, size_ml, price, profit_bp, lead_days_min,
                              lead_days_max, proposed_by, extra_variant_id,
                              linked_at, is_active, sort)
    values (btrim(p->>'name'), (p->>'size_ml')::int, v_price, v_bp,
            (p->>'lead_days_min')::int, (p->>'lead_days_max')::int,
            nullif(p->>'proposed_by', '')::uuid, v_variant,
            case when v_variant is not null then now() end,
            coalesce((p->>'is_active')::boolean, true),
            coalesce((p->>'sort')::int, 0))
    returning id into v_id;
    insert into fb_offering_price_history (offering_id, price, profit_bp, changed_by)
    values (v_id, v_price, v_bp, p_by);
  else
    select * into v_old from fb_offerings where id = v_id for update;
    if not found then raise exception 'FB_NOT_FOUND'; end if;
    update fb_offerings set
      name = btrim(p->>'name'),
      size_ml = (p->>'size_ml')::int,
      price = v_price,
      profit_bp = v_bp,
      lead_days_min = (p->>'lead_days_min')::int,
      lead_days_max = (p->>'lead_days_max')::int,
      proposed_by = nullif(p->>'proposed_by', '')::uuid,
      extra_variant_id = v_variant,
      linked_at = case
        when v_variant is null then null
        when v_variant is distinct from v_old.extra_variant_id then now()
        else linked_at end,
      is_active = coalesce((p->>'is_active')::boolean, is_active),
      sort = coalesce((p->>'sort')::int, sort),
      updated_at = now()
    where id = v_id;
    if v_old.price <> v_price or v_old.profit_bp <> v_bp then
      insert into fb_offering_price_history (offering_id, price, profit_bp, changed_by)
      values (v_id, v_price, v_bp, p_by);
    end if;
  end if;
  return v_id;
exception when unique_violation then
  raise exception 'FB_VARIANT_TAKEN';
end $$;

------------------------------------------------------------------------------
-- 4. Мөнгө
------------------------------------------------------------------------------

-- kind: deposit (+) / withdrawal (−) / adjustment (±). p_amount нь эерэг,
-- adjustment-д тэмдэгтэй. Мөнгө татахыг зөвхөн бүртгэнэ.
create or replace function fb_money(
  p_participant uuid,
  p_kind fb_ledger_kind_t,
  p_amount int,
  p_note text,
  p_by uuid
) returns int
language plpgsql security definer set search_path = public as $$
begin
  perform fb_require_enabled();
  if p_kind = 'deposit' and p_amount > 0 then
    return fb_post(p_participant, 'deposit', p_amount, p_note, p_by);
  elsif p_kind = 'withdrawal' and p_amount > 0 then
    return fb_post(p_participant, 'withdrawal', -p_amount, p_note, p_by);
  elsif p_kind = 'adjustment' and p_amount <> 0 and btrim(coalesce(p_note, '')) <> '' then
    return fb_post(p_participant, 'adjustment', p_amount, p_note, p_by);
  end if;
  raise exception 'FB_INVALID';
end $$;

------------------------------------------------------------------------------
-- 5. Дараалал
------------------------------------------------------------------------------

-- Balance-аас бараанд N ширхэгээр орно (одоогийн үнэ, хувиар). Түгжээний
-- дараалал бүх RPC-д ижил: бараа → оролцоо → оролцогч.
create or replace function fb_join(
  p_participant uuid,
  p_offering uuid,
  p_qty int,
  p_by uuid
) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_off fb_offerings;
  v_active boolean;
  v_pos uuid;
  v_balance int;
begin
  perform fb_require_enabled();
  if p_qty is null or p_qty < 1 or p_qty > 50 then raise exception 'FB_INVALID'; end if;
  select * into v_off from fb_offerings where id = p_offering for update;
  if not found then raise exception 'FB_NOT_FOUND'; end if;
  if not v_off.is_active then raise exception 'FB_OFFERING_INACTIVE'; end if;
  select is_active into v_active from fb_participants where id = p_participant;
  if not found then raise exception 'FB_NOT_FOUND'; end if;
  if not v_active then raise exception 'FB_PARTICIPANT_INACTIVE'; end if;

  for i in 1..p_qty loop
    insert into fb_positions (offering_id, participant_id, principal, profit_bp, created_by)
    values (p_offering, p_participant, v_off.price, v_off.profit_bp, p_by)
    returning id into v_pos;
    v_balance := fb_post(p_participant, 'join', -v_off.price, null, p_by, v_pos);
  end loop;
  return v_balance;
end $$;

-- action: ordered (нийлүүлэгчээс захиалсан) / waiting (буцаах) /
-- cancel (захиалагдаагүйг цуцалж мөнгийг balance руу). Төлөв тохирохгүй
-- мөрийг алгасна; өөрчлөгдсөн тоог буцаана.
create or replace function fb_positions_update(
  p_ids uuid[],
  p_action text,
  p_by uuid
) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_pos fb_positions;
  v_n int := 0;
begin
  perform fb_require_enabled();
  if p_action not in ('ordered', 'waiting', 'cancel') then
    raise exception 'FB_INVALID';
  end if;
  perform 1 from fb_offerings
   where id in (select offering_id from fb_positions where id = any(p_ids))
   order by id for update;

  for v_pos in
    select * from fb_positions where id = any(p_ids) order by seq for update
  loop
    if p_action = 'ordered' and v_pos.status = 'waiting' then
      update fb_positions set status = 'ordered', ordered_at = now() where id = v_pos.id;
    elsif p_action = 'waiting' and v_pos.status = 'ordered' then
      update fb_positions set status = 'waiting', ordered_at = null where id = v_pos.id;
    elsif p_action = 'cancel' and v_pos.status = 'waiting' then
      update fb_positions set status = 'cancelled', cancelled_at = now() where id = v_pos.id;
      perform fb_post(v_pos.participant_id, 'cancel_refund', v_pos.principal,
                      null, p_by, v_pos.id);
    else
      continue;
    end if;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

------------------------------------------------------------------------------
-- 6. Борлуулалтын тооцоо
------------------------------------------------------------------------------

-- p_units ширхэг зарагдсаныг дарааллын эхнээс (seq) тооцно. Захиалгын мөр
-- (p_order_item) өгвөл ширхэг бүр нэг л удаа. Дараалал хоосон бол оролцогчгүй
-- борлуулалт гэж бүртгэнэ. Тооцогдсон (дараалалтай) ширхгийн тоог буцаана.
create or replace function fb_settle(
  p_offering uuid,
  p_units int,
  p_sold_price int,
  p_order_item uuid,
  p_source text,
  p_note text,
  p_by uuid
) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_off fb_offerings;
  v_pos fb_positions;
  v_part fb_participants;
  v_sale uuid;
  v_new uuid;
  v_profit int;
  v_n int := 0;
begin
  select * into v_off from fb_offerings where id = p_offering for update;
  if not found then raise exception 'FB_NOT_FOUND'; end if;

  for u in 1..p_units loop
    if p_order_item is not null and exists (
      select 1 from fb_sales where order_item_id = p_order_item and unit_no = u
    ) then
      continue;
    end if;

    select * into v_pos from fb_positions
     where offering_id = p_offering and status in ('waiting', 'ordered')
     order by seq limit 1 for update;

    if not found then
      insert into fb_sales (offering_id, order_item_id, unit_no, sold_price,
                            source, note, created_by)
      values (p_offering, p_order_item, u, p_sold_price, p_source,
              nullif(btrim(p_note), ''), p_by);
      continue;
    end if;

    v_profit := fb_profit(v_pos.principal, v_pos.profit_bp);
    insert into fb_sales (offering_id, position_id, order_item_id, unit_no,
                          sold_price, principal, profit, source, note, created_by)
    values (p_offering, v_pos.id, p_order_item, u, p_sold_price,
            v_pos.principal, v_profit, p_source, nullif(btrim(p_note), ''), p_by)
    returning id into v_sale;
    update fb_positions set status = 'sold', sold_at = now(), sale_id = v_sale
     where id = v_pos.id;

    perform fb_post(v_pos.participant_id, 'principal_return', v_pos.principal,
                    null, p_by, v_pos.id, v_sale);
    if v_profit > 0 then
      perform fb_post(v_pos.participant_id, 'profit', v_profit,
                      null, p_by, v_pos.id, v_sale);
    end if;

    -- Автомат: одоогийн үнэ үндсэн мөнгөнөөс ихгүй бол дахин орно (үлдэгдэл
    -- balance-д). Үнэ өссөн бол зөрүүг нөхөхгүй — бүх мөнгө balance-д.
    select * into v_part from fb_participants where id = v_pos.participant_id;
    if v_part.auto_reinvest and v_part.is_active and v_off.is_active
       and v_off.price <= v_pos.principal then
      insert into fb_positions (offering_id, participant_id, principal, profit_bp,
                                source_position_id, created_by)
      values (p_offering, v_pos.participant_id, v_off.price, v_off.profit_bp,
              v_pos.id, p_by)
      returning id into v_new;
      perform fb_post(v_pos.participant_id, 'reinvest', -v_off.price,
                      null, p_by, v_new, v_sale);
      update fb_sales set reinvested_position_id = v_new where id = v_sale;
    end if;
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

-- Сайтын бараатай холбоогүй үед админ гараар бүртгэнэ. Холбоотой бол
-- захиалгаас автоматаар орох тул давхар тооцохгүйн тулд хориглоно.
create or replace function fb_record_manual_sale(
  p_offering uuid,
  p_qty int,
  p_sold_price int,
  p_note text,
  p_by uuid
) returns int
language plpgsql security definer set search_path = public as $$
declare
  v_variant uuid;
begin
  perform fb_require_enabled();
  if p_qty is null or p_qty < 1 or p_qty > 50 or p_sold_price < 0 then
    raise exception 'FB_INVALID';
  end if;
  select extra_variant_id into v_variant from fb_offerings where id = p_offering;
  if not found then raise exception 'FB_NOT_FOUND'; end if;
  if v_variant is not null then raise exception 'FB_LINKED_AUTO'; end if;
  return fb_settle(p_offering, p_qty, p_sold_price, null, 'manual', p_note, p_by);
end $$;

-- Нэг захиалгын холбогдсон бүх мөрийг тооцно (давтан дуудахад аюулгүй).
create or replace function fb_settle_order(p_order uuid)
returns int
language plpgsql security definer set search_path = public as $$
declare
  r record;
  v_n int := 0;
begin
  for r in
    select oi.id, oi.qty, oi.unit_price, o.id as offering_id
      from order_items oi
      join fb_offerings o on o.extra_variant_id = oi.extra_variant_id
     where oi.order_id = p_order
     order by o.id, oi.id
  loop
    v_n := v_n + fb_settle(r.offering_id, r.qty, r.unit_price, r.id,
                           'order', null, null);
  end loop;
  return v_n;
end $$;

-- Төлбөрийн урсгалыг ХЭЗЭЭ Ч таслахгүй: алдааг warning болгоно. Алдсан
-- захиалгыг админ «Захиалгатай тулгах» (`fb_sync_paid_orders`)-аар нөхнө.
create or replace function fb_orders_paid_trg()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if not feature_enabled('full_bottle_pool') then return new; end if;
  begin
    perform fb_settle_order(new.id);
  exception when others then
    raise warning 'fb_orders_paid_trg %: %', new.id, sqlerrm;
  end;
  return new;
end $$;

drop trigger if exists fb_orders_paid on orders;
create trigger fb_orders_paid
  after update of payment_status on orders
  for each row
  when (new.payment_status = 'paid' and old.payment_status is distinct from 'paid')
  execute function fb_orders_paid_trg();

-- Холбосноос хойш төлөгдсөн захиалгуудыг дахин тулгана (idempotent).
-- Холбохоос өмнөх борлуулалт оролцогчид хамаарахгүй.
create or replace function fb_sync_paid_orders()
returns int
language plpgsql security definer set search_path = public as $$
declare
  r record;
  v_n int := 0;
begin
  perform fb_require_enabled();
  for r in
    select distinct o.id, o.created_at
      from orders o
      join order_items oi on oi.order_id = o.id
      join fb_offerings f on f.extra_variant_id = oi.extra_variant_id
     where o.payment_status = 'paid' and o.created_at >= f.linked_at
     order by o.created_at, o.id
  loop
    v_n := v_n + fb_settle_order(r.id);
  end loop;
  return v_n;
end $$;

-- Оролцогч бүрийн нийт цэнэглэлт, татсан, ашиг — админы жагсаалт бүх
-- гүйлгээг татахгүйгээр нийлбэрийг харуулна.
create or replace function fb_participant_totals()
returns table (participant_id uuid, deposited bigint, withdrawn bigint, profit bigint)
language sql stable security definer set search_path = public as $$
  select participant_id,
         coalesce(sum(amount) filter (where kind = 'deposit'), 0),
         coalesce(-sum(amount) filter (where kind = 'withdrawal'), 0),
         coalesce(sum(amount) filter (where kind = 'profit'), 0)
    from fb_ledger
   group by participant_id;
$$;

------------------------------------------------------------------------------
-- 7. Эрх
------------------------------------------------------------------------------

do $$
declare
  f text;
begin
  foreach f in array array[
    'fb_post(uuid, fb_ledger_kind_t, int, text, uuid, uuid, uuid)',
    'fb_participant_save(jsonb, uuid)',
    'fb_offering_save(jsonb, uuid)',
    'fb_money(uuid, fb_ledger_kind_t, int, text, uuid)',
    'fb_join(uuid, uuid, int, uuid)',
    'fb_positions_update(uuid[], text, uuid)',
    'fb_settle(uuid, int, int, uuid, text, text, uuid)',
    'fb_record_manual_sale(uuid, int, int, text, uuid)',
    'fb_settle_order(uuid)',
    'fb_sync_paid_orders()',
    'fb_participant_totals()'
  ] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
