-- Бэлгийн картын дүрэм + V point түвшинд нөлөөлөхгүй (клиентийн шийдвэр,
-- 2026-12-10).
--
-- 1. Худалдан авагч өөрийн авсан картаа өөрийн бүртгэлд оноо болгож
--    ЧАДАХГҮЙ (`redeem_gift_card` → OWN_CARD). Өмнө нь баталгаажуулах цонхоор
--    зөвшөөрдөг байв. Карт зөвхөн бэлэг: худалдан авагч оноогоо (зэрэглэлийн
--    хувиар) картын худалдан авалтаас авна, картын дүнг өөрөө биш.
--
-- 2. V point-оор төлсөн хэсэг хэрэглэгчийн түвшний зарцуулалтад орохгүй:
--    `user_lifetime_spend` = купон ба V point-ын дараах барааны дүн, зөвхөн
--    барааны захиалга. `mark_order_paid` энэ захиалгын өмнөх зарцуулалтыг
--    ижил сууриар олно. `tier_leaderboard` (Top 3) мөн адил — өмнө нь
--    бэлгийн картын захиалгыг ч тоолдог байв.
--    Түвшин хадгалагддаггүй, захиалгаас шууд бодогддог тул өмнөх
--    захиалгад ч хамаарна (V point хэрэглэсэн хэрэглэгчийн дүн буурна).
--
-- 3. Худалдан авагчийн V point (зэрэглэлийн хувиар) төлбөр орсон ДАРУЙД
--    нээгдэнэ. Өмнө нь карт ашиглагдах эсвэл 7 хоногийн дараа нээгддэг байв.
--
-- 4. Мэдэгдэл (`gift_card` төрөл, 0209), бүгд `notify_user`-ээр
--    (`notifications` тугаар хаагдана):
--    · хүлээн авагч ашигласан → худалдан авагчид «бэлэг тань хүлээн
--      авагдлаа», хүлээн авагчид «N V point орлоо»;
--    · карт ашиглагдалгүй хугацаа нь дууссан → худалдан авагчид.
--    «Өөрөө өгнө» картын хугацаа дуусах сануулга (30/7 хоног) ба худалдан
--    авагчийн имэйл нь TS талд (`features/gift-cards/email.ts`, cron).
--
-- Бусад урамшуулал (хүрдний эрх, автомат купон, оноо) аль хэдийн
-- `orders.total`-аас (QPay-ээр төлсөн, V point хассан) бодогддог (0189),
-- бэлгийн картын захиалгыг алгасдаг (0179) — өөрчлөлтгүй.
--
-- Expand only: зөвхөн функцийн бие. Хуучин код хэвээр ажиллана: хуучин
-- route-ийн «баталгаажуулах» замаар ирсэн хүсэлтэд RPC OWN_CARD буцааж,
-- route түүнийг REDEEM_MESSAGES.OWN_CARD-аар харуулна.

------------------------------------------------------------------------------
-- 0. Хугацаа дууссан картын мэдэгдэл (cron ба redeem хоёулаа дуудна)
------------------------------------------------------------------------------

create or replace function gift_card_notify_expired(p_card uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_card gift_cards;
begin
  select * into v_card from gift_cards where id = p_card;
  if v_card.id is null or v_card.buyer_id is null then
    return;
  end if;
  perform notify_user(
    v_card.buyer_id, 'gift_card',
    v_card.recipient_name || '-д зориулсан бэлгийн картын хугацаа дууслаа',
    to_char(v_card.amount, 'FM999,999,999') ||
      '₮-ийн карт оноо болгогдоогүй тул хүчингүй боллоо.',
    '/account/gift-cards',
    jsonb_build_object('giftCardId', v_card.id),
    'gift_card:' || v_card.id || ':expired'
  );
end $$;

revoke all on function gift_card_notify_expired(uuid) from public, anon, authenticated;

------------------------------------------------------------------------------
-- 1. redeem_gift_card — 0179-ийн бие + OWN_CARD + мэдэгдэл
------------------------------------------------------------------------------

create or replace function redeem_gift_card(p_user uuid, p_code text, p_token text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_card gift_cards;
  v_rate numeric;
  v_points int;
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  if not feature_enabled('gift_cards') then
    raise exception 'FEATURE_DISABLED' using errcode = 'check_violation';
  end if;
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
-- 2. Түвшний зарцуулалт — V point-ыг хасна (0179-ийн бие + loyalty_used)
------------------------------------------------------------------------------

create or replace function user_lifetime_spend(p_user uuid)
returns bigint
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(sum(greatest(
           subtotal - coalesce(discount, 0) - coalesce(loyalty_used, 0), 0)), 0)::bigint
    from orders
   where user_id = p_user
     and payment_status = 'paid'
     and status <> 'cancelled'
     and order_type = 'goods';   -- 0179
$$;

------------------------------------------------------------------------------
-- 3. mark_order_paid — 0189-ийн бие, `v_spend_base`-д V point хасна
------------------------------------------------------------------------------


create or replace function mark_order_paid(p_order uuid, p_by uuid DEFAULT NULL::uuid, p_source text DEFAULT 'qpay'::text)
 RETURNS void
 LANGUAGE plpgsql
AS $$
declare
  v_item record;
  v_user uuid;
  v_status payment_status_t;
  v_order_status order_status_t;
  v_subtotal int;
  v_discount int;
  v_base int;
  v_earn_per int;
  v_earn_points int;
  v_lock_hours numeric;
  v_earned int;
  v_rate int;
  v_now_ub timestamp;
  v_min_day date;
  v_deliver_old date;
  v_deliver_new date;
  v_available timestamptz;
  v_note text;
  v_order_type text;   -- 0179
  v_order_no text;     -- 0179
  v_total int;         -- 0189
  v_spend_base int;    -- 0189
  v_loyalty int;       -- 0210
begin
  select user_id, payment_status, status, subtotal, discount, deliver_on,
         order_type, order_no, total, coalesce(loyalty_used, 0)
    into v_user, v_status, v_order_status, v_subtotal, v_discount, v_deliver_old,
         v_order_type, v_order_no, v_total, v_loyalty
    from orders where id = p_order for update;
  if v_status = 'paid' then
    return;  -- idempotent
  end if;
  -- Цуцлагдсан захиалгын мл, оноо, купон аль хэдийн буцсан (0073).
  if v_order_status = 'cancelled' then
    raise exception 'ORDER_CANCELLED' using errcode = 'check_violation';
  end if;
  -- 0149: төлбөрийг зөвхөн хүлээгдэж буй / баталгаажсан захиалгад (§6.4).
  if v_order_status not in ('pending', 'confirmed') or v_status = 'refunded' then
    raise exception 'ILLEGAL_TRANSITION:%:paid', v_order_status
      using errcode = 'check_violation';
  end if;

  v_note := case p_source
    when 'manual' then 'Төлбөр төлөгдсөн (гараар тэмдэглэсэн)'
    when 'mock'   then 'Төлбөр төлөгдсөн (mock)'
    else 'Төлбөр төлөгдсөн (QPay)'
  end;

  -- ── 0179: Бэлгийн карт — хүргэлтгүй, шууд «хүргэгдсэн» ─────────────────
  -- Туг энд шалгахгүй: захиалга үүссэн (туг асаалттай байсан) бол мөнгө
  -- орсон картыг заавал идэвхжүүлнэ.
  if v_order_type = 'gift_card' then
    if v_user is not null then
      perform 1 from profiles where id = v_user for update;
    end if;

    update orders set payment_status = 'paid', status = 'delivered',
      deliver_on = null, reserve_expires_at = null where id = p_order;
    insert into order_status_history (order_id, status, note, changed_by)
      values (p_order, 'delivered', 'Бэлгийн карт — ' || v_note, p_by);

    update gift_cards
       set status = 'active', issued_at = now(),
           expires_at = now() + interval '1 year', updated_at = now()
     where order_id = p_order and status = 'pending';
    insert into gift_card_events (gift_card_id, kind, actor, data)
      select id, 'issued', p_by, jsonb_build_object('source', p_source)
        from gift_cards where order_id = p_order and status = 'active';

    -- Худалдан авагчийн оноо (K12): зэрэглэлийн хувиар. Картын захиалга
    -- зарцуулалтад орохгүй (§12-Q3) тул user_lifetime_spend-ээс хасах
    -- шаардлагагүй. 0210: төлбөр орсон ДАРУЙД нээгдэнэ (өмнө нь карт
    -- ашиглагдах эсвэл 7 хоногийн дараа).
    if v_user is not null then
      select coalesce((value->>'earnPer')::int, 100),
             coalesce((value->>'earnPoints')::int, 1)
        into v_earn_per, v_earn_points
        from settings where key = 'loyalty';
      v_earn_per := coalesce(v_earn_per, 100);
      v_earn_points := coalesce(v_earn_points, 1);
      v_base := greatest(coalesce(v_subtotal, 0), 0);
      if feature_enabled('user_tiers') then
        v_rate := tier_rate_for_spend(user_lifetime_spend(v_user));
        v_earned := floor(v_base::bigint * v_rate / 100);
      elsif v_earn_per > 0 then
        v_earned := floor(v_base / v_earn_per) * v_earn_points;
      else
        v_earned := 0;
      end if;
      if v_earned > 0 then
        update profiles set pending_points = pending_points + v_earned
          where id = v_user;
        insert into loyalty_ledger
          (user_id, order_id, delta, reason, available_at, released)
          values (v_user, p_order, v_earned, 'earn', now(), false);
      end if;

      perform notify_user(
        v_user, 'order_paid',
        v_order_no || ' — бэлгийн картын төлбөр баталгаажлаа',
        'Картаа «Бэлгийн карт» хэсгээс харж, илгээх боломжтой.',
        '/account/gift-cards',
        jsonb_build_object('orderId', p_order),
        'order:' || p_order || ':order_paid'
      );
      -- 0210: оноо шууд (pending → loyalty_points, «оноо нээгдлээ» мэдэгдэл).
      if v_earned > 0 then
        perform release_order_points(p_order);
      end if;
    end if;
    return;
  end if;
  -- ── /0179 ───────────────────────────────────────────────────────────────

  v_now_ub := now() at time zone 'Asia/Ulaanbaatar';
  v_min_day := v_now_ub::date + 1;
  v_deliver_new := greatest(coalesce(v_deliver_old, v_min_day), v_min_day);

  -- Түгжих дараалал: profiles → inventory (0149).
  if v_user is not null then
    perform 1 from profiles where id = v_user for update;
  end if;
  perform 1 from inventory
   where product_id in (select product_id from order_items
                         where order_id = p_order and line_kind = 'perfume'
                           and product_id is not null)
   order by product_id for update;

  update orders set payment_status = 'paid', status = 'confirmed',
    deliver_on = v_deliver_new,
    reserve_expires_at = null where id = p_order;

  -- Шингэн төлбөрөөр commit; нэмэлт бараа, сав хүргэлтээр (§6.3).
  for v_item in
    select product_id, sum(ml * qty)::int as need from order_items
     where order_id = p_order and line_kind = 'perfume' and product_id is not null
     group by product_id order by product_id
  loop
    perform commit_inventory(v_item.product_id, v_item.need);
  end loop;

  insert into order_status_history (order_id, status, note, changed_by)
    values (p_order, 'confirmed', v_note, p_by);

  if v_deliver_old is not null and v_deliver_new <> v_deliver_old then
    insert into order_status_history (order_id, status, note)
      values (p_order, 'confirmed',
        'Хүргэх өдөр ' || to_char(v_deliver_old, 'MM/DD') || ' → ' ||
        to_char(v_deliver_new, 'MM/DD') || ' болж шилжлээ (төлбөр ' ||
        to_char(v_now_ub, 'MM/DD HH24:MI') || '-д төлөгдсөн)');
  end if;

  if v_user is not null then
    select coalesce((value->>'earnPer')::int, 100),
           coalesce((value->>'earnPoints')::int, 1),
           coalesce((value->>'lockHours')::numeric, 24)
      into v_earn_per, v_earn_points, v_lock_hours
      from settings where key = 'loyalty';
    v_earn_per := coalesce(v_earn_per, 100);
    v_earn_points := coalesce(v_earn_points, 1);
    v_lock_hours := greatest(coalesce(v_lock_hours, 24), 0);
    -- 0189 (task 8.4): оноо QPay-ээр БОДИТООР төлсөн дүнгээс = `orders.total`
    -- (хүргэлттэй, купон ба V point хассан). V point (бэлгийн картынх ч)
    -- бэлэн мөнгө биш тул суурьт орохгүй.
    v_base := greatest(coalesce(v_total, 0), 0);
    -- Энэ захиалгын өмнөх түвшний зарцуулалтыг олохдоо `user_lifetime_spend`
    -- -тэй ИЖИЛ суурийг хасна: купон ба V point-ын дараах барааны дүн (0210).
    v_spend_base := greatest(coalesce(v_subtotal,0) - coalesce(v_discount,0)
                             - v_loyalty, 0);
    if feature_enabled('user_tiers') then
      v_rate := tier_rate_for_spend(
        greatest(user_lifetime_spend(v_user) - v_spend_base, 0));
      v_earned := floor(v_base::bigint * v_rate / 100);
    elsif v_earn_per > 0 then
      v_earned := floor(v_base / v_earn_per) * v_earn_points;
    else
      v_earned := 0;
    end if;
    if v_earned > 0 then
      v_available := (v_deliver_new::timestamp
                       + (v_lock_hours || ' hours')::interval)
                     at time zone 'Asia/Ulaanbaatar';
      update profiles set pending_points = pending_points + v_earned
        where id = v_user;
      insert into loyalty_ledger
        (user_id, order_id, delta, reason, available_at, released)
        values (v_user, p_order, v_earned, 'earn', v_available, false);
      if v_available <= now() then
        perform release_order_points(p_order);
      end if;
    end if;
  end if;
end $$
;

revoke all on function mark_order_paid(uuid, uuid, text) from public, anon, authenticated;
grant execute on function mark_order_paid(uuid, uuid, text) to service_role;

------------------------------------------------------------------------------
-- 4. tier_leaderboard (Top 3) — 0143-ийн бие, барааны захиалга, V point хассан
------------------------------------------------------------------------------

create or replace function tier_leaderboard(
  p_from timestamptz,
  p_to timestamptz,
  p_user uuid default null,
  p_limit int default 3
)
returns table (
  rank int,
  user_id uuid,
  full_name text,
  avatar_url text,
  period_spend bigint,
  lifetime_spend bigint,
  is_me boolean
)
language sql
stable
security definer
set search_path = public
as $$
  with spend as (
    select o.user_id,
           sum(greatest(o.subtotal - coalesce(o.discount, 0)
                        - coalesce(o.loyalty_used, 0), 0))::bigint as total,
           max(o.created_at) as last_at
      from orders o
      join profiles p on p.id = o.user_id and p.role = 'customer'
     where o.payment_status = 'paid'
       and o.status <> 'cancelled'
       and o.order_type = 'goods'   -- 0210: бэлгийн карт зарцуулалт биш
       and o.created_at >= p_from
       and o.created_at < p_to
     group by o.user_id
  ), ranked as (
    select s.*, row_number() over (order by s.total desc, s.last_at asc) as rn
      from spend s
     where s.total > 0
  )
  select r.rn::int, r.user_id, p.full_name, p.avatar_url, r.total,
         user_lifetime_spend(r.user_id), r.user_id = p_user
    from ranked r
    join profiles p on p.id = r.user_id
   where r.rn <= p_limit or r.user_id = p_user
   order by r.rn;
$$;

revoke all on function tier_leaderboard(timestamptz, timestamptz, uuid, int)
  from public, anon, authenticated;
grant execute on function tier_leaderboard(timestamptz, timestamptz, uuid, int)
  to service_role;

------------------------------------------------------------------------------
-- 5. expire_gift_cards — 0179-ийн бие + худалдан авагчид мэдэгдэл
------------------------------------------------------------------------------

create or replace function expire_gift_cards()
returns int language plpgsql security definer set search_path = public as $$
declare
  v_id uuid;
  v_n int := 0;
begin
  if not feature_enabled('gift_cards') then
    return 0;
  end if;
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
