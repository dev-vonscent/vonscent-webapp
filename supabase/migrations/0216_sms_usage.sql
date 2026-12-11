-- WeSend-ийн зардлын тайлан — feature flag `sms_usage`.
--
-- WeSend-ийн API нийт зарлага / мессежийн жагсаалт өгдөггүй (зөвхөн одоогийн
-- үлдэгдэл, id-аар нэг мессеж). Тиймээс МАНАЙ кодын илгээсэн SMS бүрийн
-- хариуны `credits`-ийг энд бичиж, админы самбарт сараар нэгтгэнэ.
-- Клиентийн WeSend dashboard-аас илгээсэн сурталчилгаа энд ОРОХГҮЙ.
--
-- Бичдэг нь: OTP илгээх (`startOtp`), купон дуусах SMS-ийн cron — хоёулаа
-- `sms_usage` туг хаалттай бол бичихгүй. Expand only: шинэ хүснэгт + RPC.

create table if not exists sms_log (
  id              bigint generated always as identity primary key,
  kind            text        not null check (kind in ('otp', 'coupon_expiry')),
  wesend_id       text,
  credits         int         not null default 0 check (credits >= 0),
  parts           int,
  rate_multiplier numeric,
  sandbox         boolean     not null default false,
  created_at      timestamptz not null default now()
);

create index if not exists sms_log_created_idx on sms_log (created_at desc);

-- Зөвхөн service role (RLS асаалттай, policy байхгүй).
alter table sms_log enable row level security;

-- Тухайн хугацаанаас хойшхи бодит (sandbox биш) илгээлт, төрлөөр.
create or replace function sms_usage_summary(p_from timestamptz)
returns table (kind text, messages int, credits int)
language sql stable security definer set search_path = public as $$
  select l.kind, count(*)::int, coalesce(sum(l.credits), 0)::int
    from sms_log l
   where l.created_at >= p_from
     and not l.sandbox
   group by l.kind;
$$;

revoke all on function sms_usage_summary(timestamptz) from public, anon, authenticated;

insert into feature_flags (key) values ('sms_usage') on conflict do nothing;
