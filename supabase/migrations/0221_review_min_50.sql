-- Хяналттай сэтгэгдлийн доод урт 100 → 50 тэмдэгт (зайг тооцохгүй).
-- 100 нь утсан дээр бичихэд урт санагдаж байсан; хоосон сэтгэгдлийг админы
-- батлалт шүүдэг тул доод хязгаар зөвхөн нэг үгээр оноо авахаас сэргийлнэ.
-- `REVIEW_MODERATED_BODY_MIN` (constants) ижил тоог барина.
-- Зөвхөн функцийн их бие солигдоно (0167-ийн хувилбар, тоо л өөр) — хуучин
-- кодтой нийцтэй: хуучин client 100 шаардсаар байх нь 50-аас дээш.

create or replace function reviews_moderation_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reason text;
begin
  if not feature_enabled('review_moderation') then
    return new;
  end if;
  if coalesce(auth.role(), '') <> 'authenticated' then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    if is_staff() then
      return new;
    end if;
    raise exception 'REVIEW_LOCKED' using errcode = '42501';
  end if;

  v_reason := review_block_reason(new.user_id, new.product_id, new.collection_id);
  if v_reason is not null then
    raise exception 'REVIEW_BLOCKED:%', v_reason using errcode = '42501';
  end if;

  if length(regexp_replace(coalesce(new.body, ''), '\s', '', 'g')) < 50 then
    raise exception 'REVIEW_TOO_SHORT' using errcode = '23514';
  end if;

  new.status := 'pending';
  new.reject_reason := null;
  new.reject_note := null;
  new.is_visible := true;
  new.is_featured := false;
  new.moderated_at := null;
  new.moderated_by := null;
  return new;
end;
$$;
