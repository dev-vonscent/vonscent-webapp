-- 0242: Админ V point-ийг ±дүн + шалтгаанаар засна.
--
-- 0240-ийн `admin_set_loyalty_points` нь нийт үлдэгдлийг дарж бичдэг тул
-- админ «одоо хэд байна, хэдээр нэмэх вэ»-г толгойдоо бодож, яагаад зассан нь
-- хаана ч үлддэггүй байв. Энэ нь зөрүүг шууд авч, шалтгааныг түүхэнд бичнэ.
--
-- Expand only: nullable багана + шинэ RPC. 0240-ийн RPC хэвээр (хуучин код
-- ажилласаар байна).

alter table loyalty_ledger
  add column if not exists note text;

alter table loyalty_ledger drop constraint if exists loyalty_ledger_note_len;
alter table loyalty_ledger add constraint loyalty_ledger_note_len
  check (note is null or char_length(note) between 1 and 200);

comment on column loyalty_ledger.note is
  'reason = admin_adjust мөрийн шалтгаан — ажилтны бичсэн тайлбар (0242).';

-- Үлдэгдлийг p_delta-аар өөрчилж, 'admin_adjust' мөрийг шалтгаантай нь
-- бичнэ. Мөрийг түгжиж уншдаг тул зэрэг ирсэн захиалга/хүрдтэй зөрөхгүй.
-- Үлдэгдэл хасах руу орохгүй (INSUFFICIENT_POINTS). Буцаах: шинэ үлдэгдэл.
create or replace function admin_adjust_loyalty_points(
  p_user uuid,
  p_delta int,
  p_note text,
  p_actor uuid
) returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before int;
  v_after int;
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  if p_delta is null or p_delta = 0 then
    raise exception 'INVALID_DELTA';
  end if;
  if v_note is null then
    raise exception 'NOTE_REQUIRED';
  end if;

  select loyalty_points into v_before
    from profiles where id = p_user for update;
  if not found then
    raise exception 'USER_NOT_FOUND';
  end if;

  v_after := coalesce(v_before, 0) + p_delta;
  if v_after < 0 then
    raise exception 'INSUFFICIENT_POINTS';
  end if;

  update profiles set loyalty_points = v_after where id = p_user;
  insert into loyalty_ledger (user_id, delta, reason, actor, note)
    values (p_user, p_delta, 'admin_adjust', p_actor, left(v_note, 200));
  return v_after;
end;
$$;

revoke all on function admin_adjust_loyalty_points(uuid, int, text, uuid)
  from public, anon, authenticated;
grant execute on function admin_adjust_loyalty_points(uuid, int, text, uuid)
  to service_role;
