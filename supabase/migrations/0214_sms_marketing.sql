-- Маркетинг SMS (WeSend contacts) — feature flag `sms_marketing`.
--
-- Хэрэглэгчийг WeSend-ийн харилцагчийн жагсаалтад (`external_id` = user id)
-- синк хийж, клиент WeSend-ийн dashboard-аас сурталчилгаа илгээнэ. WeSend
-- `unknown` харилцагчид татгалзах хүртэл илгээдэг (2026-12-11-нд бичгээр
-- зөвшөөрсөн) тул манайд зөвхөн ТАТГАЛЗСАН огноо хадгална.
--
-- Expand only: nullable багана. Бичдэг нь зөвхөн /api/account/sms-marketing
-- (туггүй бол 404). Trigger / cron байхгүй → хаалттай үед юу ч хуримтлагдахгүй.

alter table profiles
  add column if not exists sms_marketing_opt_out_at timestamptz;

comment on column profiles.sms_marketing_opt_out_at is
  'Хямдрал, урамшууллын SMS-ээс татгалзсан огноо (null = татгалзаагүй). WeSend-д marketing.sms=false болж синк хийгдэнэ.';

insert into feature_flags (key) values ('sms_marketing') on conflict do nothing;
