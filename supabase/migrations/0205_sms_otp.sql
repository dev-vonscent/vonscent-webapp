-- SMS OTP (WeSend Verify) — feature flag `sms_otp` (docs/planning/sms-otp-wesend-plan.md).
--
-- WeSend-ээр баталгаажсан утас ч verify.mn-ийнхтэй НЭГ хүснэгтэд VERIFIED мөр
-- болно: register / reset / change-passcode нь consumeVerifiedSession()-ээр
-- provider-оос үл хамааран нэг замаар claim хийнэ.
--
-- Expand only: бүх багана nullable, хуучин мөр (provider is null) = verify.mn.
-- Хаалттай үед юу ч хуримтлагдахгүй — мөрийг зөвхөн /api/auth/otp/send бичдэг,
-- тэр нь туггүй бол 404. Trigger / cron байхгүй.

alter table verify_mn_sessions
  add column if not exists provider text
    check (provider in ('verify_mn', 'wesend'));

alter table verify_mn_sessions
  add column if not exists intent text
    check (intent in ('register', 'reset', 'change_passcode', 'phone_change'));

-- WeSend-д callback байхгүй. NOT NULL-ийг сулруулах нь хуучин кодтой нийцтэй
-- (verify.mn урсгал үргэлж утга бичсээр байна).
alter table verify_mn_sessions alter column callback_token drop not null;

-- Resend cooldown / өдрийн тоо: provider + утас + цагаар хайна.
create index if not exists verify_mn_sessions_provider_created_idx
  on verify_mn_sessions (provider, created_at desc);

insert into feature_flags (key) values ('sms_otp') on conflict do nothing;
