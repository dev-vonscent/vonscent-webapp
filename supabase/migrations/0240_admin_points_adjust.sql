-- 0240: Админ «V point → Хадгалах»-аар үлдэгдлийг гараар засахыг онооны
-- түүхэнд бичнэ. Өмнө нь route зөвхөн profiles.loyalty_points-ийг шууд
-- шинэчилдэг байсан тул түүхийн нийлбэр үлдэгдэлтэй зөрж, хэн хэзээ
-- зассан нь мэдэгдэхгүй байв.
--
-- Expand only: nullable багана + шинэ RPC. Хуучин код (шууд update) хэвээр
-- ажиллана — зүгээр л түүх бичихгүй.

alter table loyalty_ledger
  add column if not exists actor uuid references profiles(id) on delete set null;

comment on column loyalty_ledger.actor is
  'reason = admin_adjust мөрийг үүсгэсэн ажилтан (0240).';

-- Үлдэгдлийг p_points болгож, зөрүүг 'admin_adjust' мөрөөр бичнэ. Мөрийг
-- түгжиж уншдаг тул зэрэг ирсэн захиалга/хүрдний өөрчлөлттэй зөрөхгүй.
-- Буцаах: бодит зөрүү (0 бол мөр бичихгүй).
create or replace function admin_set_loyalty_points(
  p_user uuid,
  p_points int,
  p_actor uuid
) returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before int;
  v_delta int;
begin
  if p_points is null or p_points < 0 then
    raise exception 'INVALID_POINTS';
  end if;

  select loyalty_points into v_before
    from profiles where id = p_user for update;
  if not found then
    raise exception 'USER_NOT_FOUND';
  end if;

  v_delta := p_points - coalesce(v_before, 0);
  if v_delta = 0 then
    return 0;
  end if;

  update profiles set loyalty_points = p_points where id = p_user;
  insert into loyalty_ledger (user_id, delta, reason, actor)
    values (p_user, v_delta, 'admin_adjust', p_actor);
  return v_delta;
end;
$$;

revoke all on function admin_set_loyalty_points(uuid, int, uuid) from public, anon, authenticated;
grant execute on function admin_set_loyalty_points(uuid, int, uuid) to service_role;
