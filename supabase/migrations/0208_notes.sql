-- Нотын толь + нотын chip зураг — feature flag `note_images`.
--
-- `products.notes_top/heart/base` нь чөлөөт текст хэвээр (дэлгүүр, хайлт,
-- нэмэлт бараа бүгд түүнийг уншдаг). Энэ хүснэгт нь нот бүрийн нэг мөр:
-- барааны хуудасны chip-ийн зураг, зураг үүсгэх англи нэр/дүрслэл.
-- Мөрийг `name`-ээр (барааны массив дахь утга) холбоно.
--
--   * name_en      — зураг үүсгэхэд өгөх англи нэр;
--   * visual       — хийсвэр нотын дүрслэл (мускус → цагаан хөвсгөр хөвөн).
--                    Хоосон бол name_en-ийг зурна;
--   * image_status — AI зургийг админ батлахаас өмнө дэлгүүрт гаргахгүй:
--                    none → pending (үүссэн) → approved | rejected.
--
-- Expand only: шинэ хүснэгт, шинэ функц. Туг хаалттай үед юу ч бичигдэхгүй:
-- мөр нэмдэг нь seed script (`scripts/note-chips.ts`) ба барааг хадгалах
-- route (туг нээлттэй үед л), нэр солих RPC туг шалгана.

create table if not exists notes (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (name = btrim(name) and name <> ''),
  name_en text not null default '' check (name_en = btrim(name_en)),
  visual text not null default '' check (visual = btrim(visual)),
  image_url text,
  image_status text not null default 'none'
    check (image_status in ('none', 'pending', 'approved', 'rejected')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table notes is
  'Нотын толь (0208): барааны хуудасны chip зураг. Мөрийг products.notes_* '
  'дахь нэрээр холбоно. Зураг image_status = approved үед л дэлгүүрт гарна.';

-- Зөвхөн service role (админ API, ISR кэш) уншина: батлагдаагүй AI зургийн
-- URL anon-д ил гарахгүй.
alter table notes enable row level security;

insert into feature_flags (key) values ('note_images') on conflict do nothing;

-- Массив дахь нэг нотыг нөгөөгөөр сольж, давхардлыг (анхны байрлалаар) хасна.
create or replace function note_array_replace(arr text[], p_from text, p_to text)
returns text[]
language sql
immutable
as $$
  select coalesce(array_agg(v order by pos), '{}')
  from (
    select v, min(i) as pos
    from unnest(arr) with ordinality as u(x, i),
         lateral (select case when x = p_from then p_to else x end as v) s
    group by v
  ) t;
$$;

-- Нотын нэр солих / нэгтгэх (админ → Нотууд). Бүх барааны массивыг нэг
-- transaction-д шинэчилнэ. Шинэ нэр толь дээр байвал хуучин мөр устаж
-- (нэгтгэл), үгүй бол мөр өөрөө шинэ нэрээ авна (зураг нь хадгалагдана).
-- Нөлөөлсөн барааны slug-ийг буцаана (кэш цэвэрлэхэд).
create or replace function rename_note(p_from text, p_to text)
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  v_slugs text[];
begin
  if not feature_enabled('note_images') then
    raise exception 'FEATURE_DISABLED';
  end if;
  p_from := btrim(p_from);
  p_to := btrim(p_to);
  if p_from = '' or p_to = '' or p_from = p_to then
    raise exception 'INVALID_NAME';
  end if;

  with changed as (
    update products set
      notes_top = note_array_replace(notes_top, p_from, p_to),
      notes_heart = note_array_replace(notes_heart, p_from, p_to),
      notes_base = note_array_replace(notes_base, p_from, p_to)
    where p_from = any(notes_top)
       or p_from = any(notes_heart)
       or p_from = any(notes_base)
    returning slug
  )
  select coalesce(array_agg(slug), '{}') into v_slugs from changed;

  if exists (select 1 from notes where name = p_to) then
    delete from notes where name = p_from;
  else
    update notes set name = p_to, updated_at = now() where name = p_from;
  end if;

  return v_slugs;
end;
$$;

revoke all on function rename_note(text, text) from public, anon, authenticated;
