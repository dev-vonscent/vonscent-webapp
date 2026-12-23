-- 0241: profiles — хэрэглэгч өөрийн мөрөөс зөвхөн нэр, avatar-аа засна.
--
-- Цоорхой (2026-12-23, prod-д батлагдсан): «profile self update» (0009) нь
-- зөвхөн `role`-ийг хамгаалдаг, харин `authenticated` нь бүх баганад UPDATE
-- эрхтэй байв. Нэвтэрсэн ямар ч хэрэглэгч browser console-оос PostgREST-ээр
--   update profiles set loyalty_points = 100000 where id = auth.uid()
-- хийж V point-оо (ledger-т ул мөргүй) нэмж, `is_blocked`-оо цуцалж,
-- баталгаажуулалтгүй `phone` / `phone_verified` бичиж чадаж байв.
--
-- Client-ээс шууд бичдэг ганц газар `profile-edit-dialog.tsx` (full_name,
-- avatar_url). Бусад бичилт бүгд server (service role) эсвэл security definer
-- RPC-ээр явдаг — тэдгээрт энэ хязгаар нөлөөлөхгүй:
--   * service_role-ийн эрх тусдаа, энд хөндөхгүй;
--   * definer функц (spin_wheel, award_review_points, claim_profile_reward,
--     redeem_gift_card, admin_set_loyalty_points…) эзэмшигчийн эрхээр ажиллана;
--   * invoker функцууд (place_order_core, mark_order_paid, release_*_points,
--     reverse_order_loyalty) authenticated/anon-д EXECUTE эрхгүй — зөвхөн
--     service role / pg_cron дууддаг.

-- ── 1. Баганын эрх ─────────────────────────────────────────────────────
revoke update on public.profiles from authenticated, anon;
grant update (full_name, avatar_url) on public.profiles to authenticated;

-- ── 2. Давхар хамгаалалт: trigger ──────────────────────────────────────
-- Ирээдүйд хэн нэгэн `grant update on profiles to authenticated` гэж
-- санамсаргүй буцаасан ч мөнгө, эрх, баталгаажуулалтын баганыг хамгаална.
-- Шалгалт нь `current_user`-ээр: PostgREST-ээс шууд ирсэн бичилт
-- 'authenticated' / 'anon', харин definer RPC дотор функцийн эзэмшигч
-- (`auth.role()` тэнд ч 'authenticated' хэвээр тул ашиглахгүй).
-- Зөвшөөрөгдсөн баганаас бусдыг харьцуулдаг тул шинэ багана нэмэгдэхэд
-- автоматаар хамгаалагдана.
create or replace function profiles_protect_columns()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if (to_jsonb(new) - array['full_name', 'avatar_url', 'updated_at'])
     is distinct from
     (to_jsonb(old) - array['full_name', 'avatar_url', 'updated_at']) then
    raise exception 'PROFILE_COLUMN_LOCKED' using errcode = '42501';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_protect_columns on public.profiles;
create trigger profiles_protect_columns
  before update on public.profiles
  for each row execute function profiles_protect_columns();
