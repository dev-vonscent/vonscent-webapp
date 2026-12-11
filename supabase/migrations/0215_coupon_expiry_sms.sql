-- Купон дуусах сануулгын SMS (WeSend) — feature flag `sms_coupon_expiry`.
--
-- Апп доторх сануулгатай (0174, `remind_expiring_coupons`) ижил купонууд:
-- хэрэглэгчид олгогдсон, идэвхтэй, 3 хоногийн дотор дуусах, ашиглаж болох.
-- SMS-ийг гадны API тул Vercel cron (`/api/cron/coupon-expiry-sms`, УБ 11:00)
-- илгээнэ; энэ RPC зөвхөн купонуудыг атомаар «авч» тэмдэглэнэ.
--
-- Хэнд: баталгаажсан 8 оронтой утастай, хориглогдоогүй, маркетинг SMS-ээс
-- татгалзаагүй (`sms_marketing_opt_out_at`, 0214) хэрэглэгч. Нэг хэрэглэгчид
-- нэг өдөр НЭГ SMS — олон купоныг нэгтгэнэ.
--
-- At-most-once: илгээхээс ӨМНӨ `expiry_sms_at`-ыг тэмдэглэнэ (давхар cron ч
-- хоёр удаа илгээхгүй, `skip locked`). Илгээж чадаагүй бол route
-- `release_coupon_expiry_sms`-ээр тэмдэглэгээг цуцалж маргааш дахин оролдоно.
-- Админ хугацааг сунгавал шинэ хугацааных нь өмнө дахин нэг удаа (0174-тэй адил).
--
-- Expand only: nullable багана + шинэ RPC. Туг хаалттай бол RPC юу ч
-- тэмдэглэхгүй, хоосон буцаана.

alter table coupons add column if not exists expiry_sms_at timestamptz;

create or replace function claim_coupon_expiry_sms(p_limit int default 500)
returns table (
  user_id    uuid,
  phone      text,
  coupon_ids uuid[],
  n          int,
  type       coupon_type_t,
  value      int,
  ends_at    timestamptz
)
language plpgsql security definer set search_path = public as $$
begin
  if not feature_enabled('sms_coupon_expiry') then
    return;
  end if;

  return query
  with due as (
    select c.id
      from coupons c
      join profiles p on p.id = c.user_id
     where c.user_id is not null
       and c.is_active
       and not c.used_up
       and c.ends_at is not null
       and c.ends_at > now()
       and c.ends_at <= now() + interval '3 days'
       and (c.starts_at is null or c.starts_at <= now())
       -- Олгосон даруйдаа «дуусах гэж байна» гэж ирэхгүй (богино хугацаатай купон).
       and c.created_at < now() - interval '1 day'
       and (c.expiry_sms_at is null
            or c.expiry_sms_at < c.ends_at - interval '3 days')
       and (c.max_uses_per_user is null
            or (select count(*) from coupon_redemptions cr
                 where cr.coupon_id = c.id
                   and cr.user_id = c.user_id
                   and cr.cancelled_at is null) < c.max_uses_per_user)
       and p.phone_verified
       and p.phone ~ '^[0-9]{8}$'
       and not p.is_blocked
       and p.sms_marketing_opt_out_at is null
     order by c.ends_at
     limit greatest(p_limit, 0)
     for update of c skip locked
  ),
  marked as (
    update coupons c
       set expiry_sms_at = now()
      from due
     where c.id = due.id
    returning c.id, c.user_id, c.type, c.value, c.ends_at
  )
  select m.user_id,
         p.phone,
         array_agg(m.id),
         count(*)::int,
         (array_agg(m.type  order by m.ends_at))[1],
         (array_agg(m.value order by m.ends_at))[1],
         min(m.ends_at)
    from marked m
    join profiles p on p.id = m.user_id
   group by m.user_id, p.phone;
end $$;

-- Илгээж чадаагүй купоны тэмдэглэгээг цуцална (маргааш дахин оролдоно).
create or replace function release_coupon_expiry_sms(p_ids uuid[])
returns void language sql security definer set search_path = public as $$
  update coupons set expiry_sms_at = null where id = any(p_ids);
$$;

revoke all on function claim_coupon_expiry_sms(int) from public, anon, authenticated;
revoke all on function release_coupon_expiry_sms(uuid[]) from public, anon, authenticated;

insert into feature_flags (key) values ('sms_coupon_expiry') on conflict do nothing;
