-- SMS зардлын тайлан (0216, туг `sms_usage`) — WeSend-ийн самбараас (bulk)
-- илгээсэн сурталчилгааны зардлыг админ гараар нэмнэ. WeSend-ийн API
-- мессежийн жагсаалт / нийт зарлага өгдөггүй тул самбарын илгээлт манайд
-- өөрөөр харагдахгүй; ингэснээр WeSend-ийн бүх зарлага нэг газар.
--
-- Нэг мөр = нэг илгээлт (олон мессеж): `messages`. Expand only: nullable /
-- default-тай багана, kind-ийн жагсаалтыг өргөтгөнө (хуучин утгууд хүчинтэй).

alter table sms_log
  add column if not exists messages int not null default 1 check (messages >= 1),
  add column if not exists note text check (char_length(note) <= 120),
  add column if not exists created_by uuid references profiles(id) on delete set null;

alter table sms_log drop constraint if exists sms_log_kind_check;
alter table sms_log add constraint sms_log_kind_check
  check (kind in ('otp', 'coupon_expiry', 'manual'));

create or replace function sms_usage_summary(p_from timestamptz)
returns table (kind text, messages int, credits int)
language sql stable security definer set search_path = public as $$
  select l.kind, coalesce(sum(l.messages), 0)::int, coalesce(sum(l.credits), 0)::int
    from sms_log l
   where l.created_at >= p_from
     and not l.sandbox
   group by l.kind;
$$;

revoke all on function sms_usage_summary(timestamptz) from public, anon, authenticated;
