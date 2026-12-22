-- Бэлгийн картын засвар (клиент, 2026-12-21). Expand only: функцийн бие,
-- trigger-ийн нөхцөл. Хуучин код өөрчлөлтгүй ажиллана.
--
-- 1. `gift_cards` туг зөвхөн ШИНЭ худалдан авалтыг хаана
--    (`place_gift_card_order`, «Дараа захиалах»-ын сэргээлт —
--    `save_order_for_later` хэвээр). Аль хэдийн төлсөн картын код ашиглах
--    (`redeem_gift_card`) ба хугацаа дуусгах (`expire_gift_cards`, pg_cron)
--    туг хаалттай үед ч ажиллана. Туг хаалттай үед шинэ карт үүсэхгүй тул
--    энэ хоёр нь өмнө нь (туг нээлттэй үед) төлсөн картад л хүрнэ.
-- 2. Hot tag (0101): `orders_refresh_hot_tag` нь `payment_status` бүхий
--    UPDATE мэдэгдэл бүрт (мөр өөрчлөгдөөгүй ч, бэлгийн картын захиалга ч)
--    бүх hot tag-ийг дахин боддог байв. Одоо зөвхөн БАРААНЫ захиалгын
--    `payment_status` бодитоор өөрчлөгдсөн мөрөнд. Устгалтын statement
--    trigger хэвээр (ховор, админ/скрипт).

------------------------------------------------------------------------------
-- 1a. redeem_gift_card — 0210-ийн бие, тугийн шалгалтгүй
------------------------------------------------------------------------------

create or replace function redeem_gift_card(p_user uuid, p_code text, p_token text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_card gift_cards;
  v_rate numeric;
  v_points int;
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  -- 0237: тугийг ЭНД шалгахгүй — карт зөвхөн туг нээлттэй үед худалдан
  -- авалтаар үүсдэг тул байгаа картыг ашиглах нь шинэ өгөгдөл биш.
  if p_user is null or not exists (select 1 from profiles where id = p_user) then
    raise exception 'AUTH_REQUIRED' using errcode = 'check_violation';
  end if;

  -- «von7k4pq9xm», «VON 7K4P Q9XM» г.м. бичлэгийг зөвшөөрнө.
  if length(v_code) = 11 and left(v_code, 3) = 'VON' then
    v_code := 'VON-' || substr(v_code, 4, 4) || '-' || substr(v_code, 8, 4);
  elsif length(v_code) = 8 then
    v_code := 'VON-' || substr(v_code, 1, 4) || '-' || substr(v_code, 5, 4);
  else
    v_code := null;
  end if;

  if p_token is not null and p_token <> '' then
    select * into v_card from gift_cards where token = lower(p_token) for update;
  elsif v_code is not null then
    select * into v_card from gift_cards where code = v_code for update;
  end if;
  if v_card.id is null then
    return jsonb_build_object('ok', false, 'reason', 'NOT_FOUND');
  end if;

  -- 0210: худалдан авагч өөрийн картаа ашиглахгүй (төлөвөөс үл хамааран —
  -- код зөв эсэхийг л хэлнэ, бусад мэдээлэл задлахгүй).
  if v_card.buyer_id = p_user then
    return jsonb_build_object('ok', false, 'reason', 'OWN_CARD');
  end if;

  if v_card.status = 'redeemed' then
    return jsonb_build_object('ok', false, 'reason', 'ALREADY_REDEEMED',
      'mine', v_card.redeemed_by = p_user, 'redeemed_at', v_card.redeemed_at);
  elsif v_card.status = 'void' then
    return jsonb_build_object('ok', false, 'reason', 'VOID');
  elsif v_card.status = 'pending' then
    return jsonb_build_object('ok', false, 'reason', 'NOT_ACTIVE');
  elsif v_card.status = 'expired' or v_card.expires_at <= now() then
    if v_card.status = 'active' then
      update gift_cards set status = 'expired', updated_at = now() where id = v_card.id;
      insert into gift_card_events (gift_card_id, kind) values (v_card.id, 'expired');
      perform gift_card_notify_expired(v_card.id);   -- 0210
    end if;
    return jsonb_build_object('ok', false, 'reason', 'EXPIRED',
      'expires_at', v_card.expires_at);
  end if;

  select coalesce((value->>'redeemRate')::numeric, 1) into v_rate
    from settings where key = 'loyalty';
  v_rate := coalesce(nullif(v_rate, 0), 1);
  v_points := floor(v_card.amount / v_rate);

  perform 1 from profiles where id = p_user for update;
  update gift_cards
     set status = 'redeemed', redeemed_by = p_user, redeemed_at = now(),
         points = v_points, updated_at = now()
   where id = v_card.id;
  update profiles set loyalty_points = loyalty_points + v_points where id = p_user;
  insert into loyalty_ledger (user_id, delta, reason, gift_card_id)
    values (p_user, v_points, 'gift_card', v_card.id);
  insert into gift_card_events (gift_card_id, kind, actor, data)
    values (v_card.id, 'redeemed', p_user, jsonb_build_object('points', v_points));

  -- 0179-ийн карт (оноо нь хараахан түгжээтэй) — ашиглагдмагц нээнэ.
  -- 0210-аас хойшх картад оноо төлбөр орохтой зэрэг нээгддэг тул no-op.
  perform release_order_points(v_card.order_id);

  -- 0210: мэдэгдэл — хүлээн авагч ба худалдан авагч.
  perform notify_user(
    p_user, 'gift_card',
    'Бэлгийн картаас ' || to_char(v_points, 'FM999,999,999') ||
      ' V point дансанд орлоо',
    'Илгээгч: ' || v_card.from_name ||
      '. Үнэртэн сонгоод төлбөр төлөхдөө V point-оо ашиглаарай.',
    '/account/loyalty',
    jsonb_build_object('giftCardId', v_card.id, 'points', v_points),
    'gift_card:' || v_card.id || ':received'
  );
  if v_card.buyer_id is not null then
    perform notify_user(
      v_card.buyer_id, 'gift_card',
      v_card.recipient_name || ' бэлгийн картаа хүлээн авлаа',
      to_char(v_card.amount, 'FM999,999,999') ||
        '₮-ийн карт V point болж түүний дансанд орлоо.',
      '/account/gift-cards',
      jsonb_build_object('giftCardId', v_card.id),
      'gift_card:' || v_card.id || ':redeemed'
    );
  end if;

  return jsonb_build_object('ok', true, 'amount', v_card.amount,
    'points', v_points, 'card_id', v_card.id);
end $$;

revoke all on function redeem_gift_card(uuid, text, text) from public, anon, authenticated;
grant execute on function redeem_gift_card(uuid, text, text) to service_role;

------------------------------------------------------------------------------
-- 1b. expire_gift_cards — 0210-ийн бие, тугийн шалгалтгүй
------------------------------------------------------------------------------

create or replace function expire_gift_cards()
returns int language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_n int := 0;
begin
  for v_id in
    update gift_cards set status = 'expired', updated_at = now()
     where status = 'active' and expires_at <= now()
     returning id
  loop
    insert into gift_card_events (gift_card_id, kind) values (v_id, 'expired');
    perform gift_card_notify_expired(v_id);
    v_n := v_n + 1;
  end loop;
  return v_n;
end $$;

revoke all on function expire_gift_cards() from public, anon, authenticated;
grant execute on function expire_gift_cards() to service_role;

------------------------------------------------------------------------------
-- 2. Hot tag — зөвхөн барааны захиалгын төлбөрийн төлөв өөрчлөгдөхөд
------------------------------------------------------------------------------

drop trigger if exists orders_refresh_hot_tag on orders;
create trigger orders_refresh_hot_tag
  after update of payment_status on orders
  for each row
  when (old.payment_status is distinct from new.payment_status
        and new.order_type = 'goods')
  execute function trg_refresh_hot_tag();

drop trigger if exists orders_refresh_hot_tag_delete on orders;
create trigger orders_refresh_hot_tag_delete
  after delete on orders
  for each statement execute function trg_refresh_hot_tag();
