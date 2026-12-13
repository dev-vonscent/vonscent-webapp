-- Багцын аль нэг хэмжээг гараар «Зарахгүй» болгох.
--
-- Дан бараанд `product_variants.is_active` (админы «Зарна» checkbox) байдаг:
-- үлдэгдэлтэй ч тухайн хэмжээ зарагдахгүй. Багцад ийм зүйл байгаагүй — бүх
-- гишүүнд хэмжээ байвал багц тэр хэмжээгээр зарагддаг байв. Одоо админ
-- багцын хэмжээ бүрийг тусад нь хааж болно.
--
-- Expand-only: хоосон массив = өмнөх шигээ бүх хэмжээ нээлттэй. Хуучин код
-- энэ баганыг уншдаггүй тул migrate-prod-ыг merge-ээс өмнө хийж болно.
alter table collections
  add column if not exists disabled_mls int[] not null default '{}';

alter table collections
  drop constraint if exists collections_disabled_mls_check;
alter table collections
  add constraint collections_disabled_mls_check
  check (disabled_mls <@ array[2, 5, 10, 20]);

comment on column collections.disabled_mls is
  'Админ гараар хаасан хэмжээнүүд (0220) — үлдэгдэлтэй ч энэ ml-ээр багц '
  'зарагдахгүй. Хоосон = бүх хэмжээ нээлттэй.';
