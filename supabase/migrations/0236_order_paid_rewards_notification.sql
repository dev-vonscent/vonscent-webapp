-- Төлбөр баталгаажсан мэдэгдэл = нэг мэдэгдэл, урамшуулалтайгаа.
--
-- Өмнө нь нэг төлбөр ХОЁР мэдэгдэл үүсгэдэг байв: «VS-… төлбөр
-- баталгаажлаа» (`order_paid`) ба нэг секундийн дотор «VS-… захиалгын N V
-- оноо ашиглах боломжтой боллоо» (`points_released`, 0222-оос хойш оноо
-- төлбөрөөр шууд нээгддэг). Харин илүү үнэтэй урамшуулал — азын хүрдний
-- эрх (`spin_wheel_credits`), босготой купон (`coupons.source_order_id`) —
-- огт мэдэгдэлгүй орж ирдэг байв.
--
-- Одоо:
--   1. `order_paid` мэдэгдэл insert хийгдэх мөчид (BEFORE INSERT trigger)
--      тухайн захиалгын хүрдний эрх, купоныг body-д нэмнэ. Хоёр зам хоёулаа
--      тэдгээрийг үүсгэсний ДАРАА мэдэгдэл бичдэг: энгийн захиалгад
--      `orders_user_notify` нь `orders_reward_coupon`, `orders_spin_credits`
--      -ийн дараа ажилладаг (ижил event-ийн trigger нэрийн дарааллаар);
--      бэлгийн картын салаа (`mark_order_paid`) update-ийн дараа бичдэг.
--   2. `release_order_points` — ижил transaction-д (`created_at = now()`)
--      `order_paid` мэдэгдэл үүссэн бол тусдаа `points_released` бичихгүй,
--      тэр мэдэгдлийн body-г оноотой нь шинэчилнэ. Cron/хүргэлтээр
--      (өөр transaction) нээгдсэн хуучин түгжээтэй оноо өмнөхөөрөө тусдаа
--      мэдэгдэлтэй.
--
-- Анхны body нь `data.baseBody`-д хадгалагдаж, урамшууллын мөрийг үргэлж
-- сангаас дахин бодно (дуудах дараалал хамаагүй, давхар нэмэгдэхгүй).
--
-- Expand only: шинэ функц, trigger; `release_order_points`-ийн бие. Хуучин
-- код өөрчлөлтгүй ажиллана. Тугийн өөрчлөлтгүй: `notify_user` өөрөө
-- `notifications` тугаар хаагддаг (0138).

------------------------------------------------------------------------------
-- 1. Урамшууллын мөр
------------------------------------------------------------------------------

-- «Урамшуулал: +20,000 V point · хүрдний 5 эрх · 10%-ийн купон.» — юу ч
-- байхгүй бол null.
create or replace function order_paid_rewards_line(p_order uuid)
returns text language plpgsql stable security definer set search_path = public as $$
declare
  v_points int;
  v_spins int;
  v_coupon record;
  v_parts text[] := '{}';
begin
  select coalesce(sum(delta), 0) into v_points
    from loyalty_ledger
   where order_id = p_order and reason = 'earn' and released;
  select coalesce(sum(spins), 0) into v_spins
    from spin_wheel_credits
   where order_id = p_order and revoked_at is null;
  select type, value into v_coupon
    from coupons
   where source_order_id = p_order and is_active
   order by created_at
   limit 1;

  if v_points > 0 then
    v_parts := v_parts || ('+' || to_char(v_points, 'FM999,999,999') || ' V point');
  end if;
  if v_spins > 0 then
    v_parts := v_parts || ('хүрдний ' || v_spins || ' эрх');
  end if;
  if v_coupon.type is not null then
    v_parts := v_parts || (
      case when v_coupon.type = 'percent'
           then v_coupon.value || '%-ийн купон'
           else to_char(v_coupon.value, 'FM999,999,999') || '₮-ийн купон'
      end);
  end if;

  if cardinality(v_parts) = 0 then
    return null;
  end if;
  return 'Урамшуулал: ' || array_to_string(v_parts, ' · ') || '.';
end $$;

revoke all on function order_paid_rewards_line(uuid) from public, anon, authenticated;
grant execute on function order_paid_rewards_line(uuid) to service_role;

-- `base` + урамшууллын мөр (400 тэмдэгтийн хязгаар — `notify_user`).
create or replace function order_paid_body(p_base text, p_order uuid)
returns text language sql stable security definer set search_path = public as $$
  select left(
    nullif(concat_ws(' ', nullif(p_base, ''), order_paid_rewards_line(p_order)), ''),
    400);
$$;

revoke all on function order_paid_body(text, uuid) from public, anon, authenticated;
-- `release_order_points` (invoker) үүнийг дуудна — service_role-оос
-- (`mark_order_paid`) дуудагддаг тул эрхийг default privileges-д найдахгүй.
grant execute on function order_paid_body(text, uuid) to service_role;

------------------------------------------------------------------------------
-- 2. order_paid мэдэгдэл insert хийгдэхэд урамшууллыг нэмнэ
------------------------------------------------------------------------------

create or replace function user_notifications_order_paid_rewards()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_order uuid;
begin
  if new.kind <> 'order_paid' then
    return new;
  end if;
  begin
    v_order := (new.data->>'orderId')::uuid;
  exception when others then
    return new;
  end;
  if v_order is null then
    return new;
  end if;
  -- `orders_user_notify` (0179)-ийн «купон нэмэгдлээ» өгүүлбэр — купон одоо
  -- урамшууллын мөрөнд дүнтэйгээ гарна, давхар бичихгүй.
  new.body := nullif(btrim(replace(coalesce(new.body, ''),
    'Дараагийн захиалгад тань купон нэмэгдлээ.', '')), '');
  new.data := coalesce(new.data, '{}') || jsonb_build_object('baseBody', new.body);
  new.body := order_paid_body(new.body, v_order);
  return new;
end $$;

drop trigger if exists user_notifications_order_paid_rewards on user_notifications;
create trigger user_notifications_order_paid_rewards
  before insert on user_notifications
  for each row execute function user_notifications_order_paid_rewards();

revoke all on function user_notifications_order_paid_rewards() from public, anon, authenticated;

------------------------------------------------------------------------------
-- 3. release_order_points — 0139-ийн бие + нэгтгэл
------------------------------------------------------------------------------

create or replace function release_order_points(p_order uuid)
returns int language plpgsql as $$
declare
  v_row record;
  v_total int := 0;
  v_user uuid;            -- 0139
  v_order_no text;        -- 0139
begin
  for v_row in
    select id, user_id, delta from loyalty_ledger
    where order_id = p_order and reason = 'earn' and not released
    for update
  loop
    update profiles
      set pending_points = greatest(pending_points - v_row.delta, 0),
          loyalty_points = loyalty_points + v_row.delta
      where id = v_row.user_id;
    update loyalty_ledger set released = true where id = v_row.id;
    v_total := v_total + v_row.delta;
    v_user := v_row.user_id;  -- 0139
  end loop;

  if v_total > 0 and v_user is not null then
    -- 0236: төлбөрийн мэдэгдэл энэ transaction-д бичигдсэн бол (оноо
    -- төлбөрөөр шууд нээгдсэн) тусдаа мэдэгдэл биш, түүнд оноог нэмнэ.
    update user_notifications
       -- baseBody нь JSON null байж болно (body-гүй мэдэгдэл) — `?`-оор.
       set body = order_paid_body(
             case when data ? 'baseBody' then data->>'baseBody' else body end,
             p_order),
           data = data || jsonb_build_object('points', v_total)
     where user_id = v_user
       and dedupe_key = 'order:' || p_order || ':order_paid'
       and created_at = now();
    if found then
      return v_total;
    end if;

    -- 0139: мэдэгдэл
    select order_no into v_order_no from orders where id = p_order;
    perform notify_user(
      v_user,
      'points_released',
      coalesce(v_order_no || ' захиалгын ', '') ||
        to_char(v_total, 'FM999,999,999') || ' V оноо ашиглах боломжтой боллоо',
      null,
      '/account/loyalty',
      jsonb_build_object('points', v_total, 'orderId', p_order),
      'points:order:' || p_order
    );
  end if;
  return v_total;
end $$;
