-- 0223: Автомат «хүргэгдсэн» шилжилтийг УБ-ын 23:00-ээс 21:00 болгоно.
--
-- pg_cron UTC-аар ажилладаг: 21:00 УБ (UTC+8) = 13:00 UTC.
-- Функцийн бие 0149-тэй ижил — зөвхөн түүхийн тэмдэглэлийн цаг солигдоно
-- (тэмдэглэл хэрэглэгчид харагдахгүй, src/lib/orders/history-note.ts).
-- `create or replace` нь 0149-ийн revoke-ийг хадгална.

create or replace function auto_deliver_orders()
returns void language plpgsql as $$
declare
  v_row record;
begin
  for v_row in
    select id from orders where status = 'shipping' and payment_status = 'paid'
     order by id
  loop
    begin
      perform update_order_status(
        v_row.id, 'delivered', 'Автоматаар хүргэгдсэн (21:00)', null
      );
    exception when others then
      raise warning 'auto_deliver_orders %: %', v_row.id, sqlerrm;
    end;
  end loop;
end $$;

do $$
begin
  perform cron.unschedule('auto-deliver-orders');
exception when others then null; end $$;

select cron.schedule('auto-deliver-orders', '0 13 * * *', $$select auto_deliver_orders();$$);
