-- Нэртэй хямдрал (0188): бараа бүрт тусдаа хувь. Туг `named_sales`.
--
-- Өмнө нь `sales.pcts` ({"5": 15, ...}) хямдралын БҮХ бараанд ижил байв.
-- Одоо `sales.product_pcts` ({"<productId>": {"5": 20, ...}}) тухайн барааны
-- хувийг БҮХЭЛД нь орлоно: тусдаа хувьтай барааны хоосон хэмжээ хямдрахгүй
-- (ерөнхий хувиас «удамшихгүй»). Тусдаа хувьгүй бараа ерөнхий `pcts`-ийг
-- хэвээр авна.
--
-- Ерөнхий `pcts` хоосон байж болно (бүх бараа тусдаа хувьтай үед) — хувьгүй
-- үлдсэн бараа 16.5-ын `PRODUCT_WITHOUT_DISCOUNT`-оор баригдана.
--
-- Давхцлын дүрэм ӨӨРЧЛӨГДӨХГҮЙ: бараа нэг зэрэг зөвхөн нэг дуусаагүй гар
-- хямдралд (16.3 `SALE_CONFLICT`), хугацаа давхцсан арга хэмжээнд орсон бараа
-- гар хямдралд орохгүй (0200 trigger) — хоёулаа БАРААГААР, хувиас үл хамаарна.
-- Үнийн механизм ч хэвээр (`sale_price` руу бичнэ, `variant_price()` хөндөхгүй).
--
-- Expand only: default-тай шинэ багана; `save_sale` нь default-тай шинэ
-- параметр авна — хуучин код (8 нэрт аргумент) өөрчлөлтгүй ажиллана.

alter table public.sales
  add column if not exists product_pcts jsonb not null default '{}'::jsonb;

------------------------------------------------------------------------------
-- Хувийн map-ийн шалгалт: {"2"|"5"|"10"|"20": 1..90}. Хоосон object зөв.
------------------------------------------------------------------------------

create or replace function sale_pcts_valid(p jsonb)
returns boolean
language sql
immutable
set search_path = public
as $$
  select p is not null
     and jsonb_typeof(p) = 'object'
     and not exists (
       select 1 from jsonb_each(p) e
        where e.key not in ('2', '5', '10', '20')
           or case
                when jsonb_typeof(e.value) = 'number'
                     and (e.value #>> '{}') ~ '^\d{1,3}$'
                  then (e.value #>> '{}')::int not between 1 and 90
                else true
              end);
$$;

------------------------------------------------------------------------------
-- save_sale: 0188-ийн бие + `p_product_pcts`. Хуучин 8 аргументтай хувилбарыг
-- устгана (overload үүсвэл нэрт дуудлага давхцана); шинэ нь default-тай тул
-- хуучин дуудлага шинэ рүү шууд очно.
------------------------------------------------------------------------------

drop function if exists save_sale(uuid, text, jsonb, timestamptz, timestamptz, uuid[], boolean, uuid);

create or replace function save_sale(
  p_id uuid,
  p_name text,
  p_pcts jsonb,
  p_starts timestamptz,
  p_ends timestamptz,
  p_product_ids uuid[],
  p_adopt_unnamed boolean default false,
  p_actor uuid default null,
  p_product_pcts jsonb default '{}'::jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_id uuid := p_id;
  v_pp jsonb := coalesce(p_product_pcts, '{}'::jsonb);
  v_conflicts jsonb;
  v_bare jsonb;
begin
  if not feature_enabled('named_sales') then
    raise exception 'FEATURE_DISABLED';
  end if;
  if p_name is null or length(btrim(p_name)) not between 1 and 60 then
    raise exception 'BAD_NAME';
  end if;
  if p_ends is null or (p_starts is not null and p_ends <= p_starts) then
    raise exception 'BAD_PERIOD';
  end if;
  if p_product_ids is null or cardinality(p_product_ids) = 0 then
    raise exception 'NO_PRODUCTS';
  end if;
  -- Ерөнхий хувь хоосон байж болно; тусдаа хувь нь сонгосон бараанд л,
  -- хоосон биш, хэмжээ / хувь нь зөв.
  if not sale_pcts_valid(p_pcts)
     or jsonb_typeof(v_pp) <> 'object'
     or exists (
       select 1 from jsonb_each(v_pp) e
        where not (lower(e.key) = any(p_product_ids::text[]))
           or not sale_pcts_valid(e.value)
           or not exists (select 1 from jsonb_object_keys(e.value)))
  then
    raise exception 'BAD_PCT';
  end if;
  -- Түлхүүрийг `uuid::text` хэлбэрт (жижиг үсэг) — доорх `v_pp -> product_id::text`.
  select coalesce(jsonb_object_agg(lower(key), value), '{}'::jsonb)
    into v_pp
    from jsonb_each(v_pp);

  perform pg_advisory_xact_lock(hashtext('sales'));

  if v_id is not null then
    perform 1 from sales where id = v_id for update;
    if not found then raise exception 'NOT_FOUND'; end if;
  end if;

  -- 16.3: өөр дуусаагүй хямдралд (нэрт эсвэл «Нэргүй») байгаа бараа.
  select jsonb_agg(distinct jsonb_build_object(
           'productId', v.product_id,
           'sale', coalesce(s.name, 'Нэргүй')))
    into v_conflicts
    from product_variants v
    left join sales s on s.id = v.sale_id
   where v.product_id = any(p_product_ids)
     and v.sale_price is not null
     and (v.sale_ends_at is null or v.sale_ends_at > now())
     and (
       (v.sale_id is not null and v.sale_id is distinct from v_id)
       or (v.sale_id is null and not p_adopt_unnamed)
     );
  if v_conflicts is not null then
    raise exception 'SALE_CONFLICT'
      using errcode = 'exclusion_violation', detail = v_conflicts::text;
  end if;

  -- 16.5: бараа бүрт (өөрийн үйлчлэх хувиар) дор хаяж нэг зарагдах, үнэтэй
  -- хэмжээ хямдрах ёстой.
  select jsonb_agg(pid)
    into v_bare
    from unnest(p_product_ids) as pid
   where not exists (
     select 1 from product_variants v
      where v.product_id = pid
        and v.is_active
        and v.price > 0
        and coalesce(v_pp -> pid::text, p_pcts) ? v.ml::text);
  if v_bare is not null then
    raise exception 'PRODUCT_WITHOUT_DISCOUNT'
      using errcode = 'check_violation', detail = v_bare::text;
  end if;

  if v_id is null then
    insert into sales (name, pcts, product_pcts, starts_at, ends_at, created_by)
    values (btrim(p_name), p_pcts, v_pp, p_starts, p_ends, p_actor)
    returning id into v_id;
  else
    update sales
       set name = btrim(p_name), pcts = p_pcts, product_pcts = v_pp,
           starts_at = p_starts, ends_at = p_ends
     where id = v_id;
  end if;

  -- Хасагдсан бараа / хувьгүй болсон хэмжээ → энгийн үнэ.
  update product_variants
     set sale_price = null, sale_starts_at = null, sale_ends_at = null,
         sale_id = null
   where sale_id = v_id
     and (product_id <> all(p_product_ids)
          or not coalesce(v_pp -> product_id::text, p_pcts) ? ml::text);

  -- «Нэргүй»-г нэрлэх: хуучин нэргүй мөрүүдийг энэ хямдрал бүхэлд нь
  -- орлоно — жагсаалтаас хассан бараа, хувьгүй хэмжээ энгийн үнэ рүүгээ.
  if p_adopt_unnamed then
    update product_variants
       set sale_price = null, sale_starts_at = null, sale_ends_at = null
     where sale_id is null
       and sale_price is not null
       and (product_id <> all(p_product_ids)
            or not coalesce(v_pp -> product_id::text, p_pcts) ? ml::text);
  end if;

  -- Хувь → үнэ (0188-тай ижил, `event_discount_price`): барааны тусдаа
  -- хувь байвал түүгээр, эс бөгөөс ерөнхий хувиар.
  update product_variants pv
     set sale_price = event_discount_price(
           pv.price,
           (coalesce(v_pp -> pv.product_id::text, p_pcts) ->> pv.ml::text)::int),
         sale_starts_at = p_starts,
         sale_ends_at = p_ends,
         sale_id = v_id
   where pv.product_id = any(p_product_ids)
     and pv.price > 0
     and coalesce(v_pp -> pv.product_id::text, p_pcts) ? pv.ml::text;

  return v_id;
end;
$$;

revoke all on function sale_pcts_valid(jsonb) from public, anon, authenticated;
revoke all on function save_sale(uuid, text, jsonb, timestamptz, timestamptz, uuid[], boolean, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function save_sale(uuid, text, jsonb, timestamptz, timestamptz, uuid[], boolean, uuid, jsonb)
  to service_role;
