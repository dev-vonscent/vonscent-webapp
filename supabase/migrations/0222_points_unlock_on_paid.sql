-- V point-ийг төлбөр баталгаажмагц шууд нээнэ (клиентийн шийдвэр, 2026-12-13).
-- 0091-ийн «хүргэх өдрийн 00:00 + lockHours» түгжээг орлоно.
--
-- Дүрэм: захиалга «Төлөгдсөн» (payment_status = 'paid', status = 'confirmed')
-- болох мөчид олсон оноо `pending_points`-оор дамжилгүй шууд `loyalty_points`
-- -д орж, зарцуулах боломжтой болно. Бэлгийн картын салаа 0210-оос хойш аль
-- хэдийн ингэж ажилладаг — одоо энгийн захиалга ч адилхан.
--
-- Цуцлалт (`reverse_order_loyalty`) хэвээр: нээгдсэн оноог үлдэгдлээс буцааж
-- хасна (тэгээс доош хумигдана). Зарцуулчихсан бол админ хэрэглэгчийн
-- V point түүхийг (Админ → Харилцагч) шалгаж, хэрэглэгчтэй тохиролцоод
-- гараар хасна — клиентийн шийдвэр, 2026-12-13.
--
-- `settings.loyalty.lockHours` энгийн захиалгад ашиглагдахаа больсон
-- (түлхүүр нь санд үлдэнэ — expand only). `release_due_points` cron хэвээр:
-- хуучин түгжээтэй мөр үлдсэн бол барина.
--
-- 1. `mark_order_paid` — 0212-ын бие, зөвхөн энгийн захиалгын оноо хэсэг.
-- 2. Нэг удаагийн нөхөлт: төлөгдсөн, цуцлагдаагүй захиалгын түгжээтэй оноог
--    одоо нээнэ (хэрэглэгчид «оноо ашиглах боломжтой боллоо» мэдэгдэл очно).

------------------------------------------------------------------------------
-- 1. mark_order_paid — 0212-ын бие, оноо төлбөрөөр шууд нээгдэнэ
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
  v_earned int;
  v_rate int;
  v_now_ub timestamp;
  v_min_day date;
  v_deliver_old date;
  v_deliver_new date;
  v_note text;
  v_order_type text;   -- 0179
  v_order_no text;     -- 0179
  v_total int;         -- 0189
  v_spend_base int;    -- 0189
  v_loyalty int;       -- 0210 (0212-оос хойш ашиглагдахгүй, бие нь 0210-тай ижил байлгав)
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

    -- Худалдан авагчийн оноо (K12): зэрэглэлийн хувиар. 0212: картын
    -- захиалга зарцуулалтад ОРНО — доор өөрийг нь хасна. 0210: төлбөр орсон ДАРУЙД нээгдэнэ (өмнө нь карт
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
        -- 0212: картын захиалга зарцуулалтад ОРНО — дээр «paid» болсон тул
        -- энэ захиалгын өмнөх зарцуулалтыг олохдоо өөрийг нь хасна.
        v_rate := tier_rate_for_spend(
          greatest(user_lifetime_spend(v_user) - greatest(coalesce(v_total, 0), 0), 0));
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
           coalesce((value->>'earnPoints')::int, 1)
      into v_earn_per, v_earn_points
      from settings where key = 'loyalty';
    v_earn_per := coalesce(v_earn_per, 100);
    v_earn_points := coalesce(v_earn_points, 1);
    -- 0189 (task 8.4): оноо QPay-ээр БОДИТООР төлсөн дүнгээс = `orders.total`
    -- (хүргэлттэй, купон ба V point хассан). V point (бэлгийн картынх ч)
    -- бэлэн мөнгө биш тул суурьт орохгүй.
    v_base := greatest(coalesce(v_total, 0), 0);
    -- Энэ захиалгын өмнөх түвшний зарцуулалтыг олохдоо `user_lifetime_spend`
    -- -тэй ИЖИЛ суурийг хасна — 0212: QPay-ээр төлсөн дүн (`orders.total`).
    v_spend_base := greatest(coalesce(v_total, 0), 0);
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
      -- 0222: түгжээгүй — төлбөр баталгаажмагц шууд нээнэ. Ledger-ийн
      -- зам (pending → release) хэвээр тул «оноо ашиглах боломжтой боллоо»
      -- мэдэгдэл (0139) ба цуцлалтын буцаалт өөрчлөгдөхгүй.
      update profiles set pending_points = pending_points + v_earned
        where id = v_user;
      insert into loyalty_ledger
        (user_id, order_id, delta, reason, available_at, released)
        values (v_user, p_order, v_earned, 'earn', now(), false);
      perform release_order_points(p_order);
    end if;
  end if;
end $$
;

revoke all on function mark_order_paid(uuid, uuid, text) from public, anon, authenticated;
grant execute on function mark_order_paid(uuid, uuid, text) to service_role;

------------------------------------------------------------------------------
-- 2. Нөхөлт: төлөгдсөн захиалгын түгжээтэй оноо → шууд нээнэ
------------------------------------------------------------------------------

do $$
declare
  v_order uuid;
begin
  for v_order in
    select distinct l.order_id
      from loyalty_ledger l
      join orders o on o.id = l.order_id
     where l.reason = 'earn' and not l.released
       and o.payment_status = 'paid' and o.status <> 'cancelled'
     order by l.order_id
  loop
    perform release_order_points(v_order);
  end loop;
end $$;
