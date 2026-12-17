-- Нэмэлт барааны хадгалсан хувилбарыг ХАСАХ (2026-12 админы UX).
--
-- Өмнө нь хадгалсан хувилбарыг зөвхөн «Зарна»-г болиулж идэвхгүй болгодог
-- байсан — андуурч нэмсэн мөр (ж: шприцийн «40») маягтад үүрд үлддэг байв.
--
-- `extras_variant_remove(p_variant)`:
--   - Түүхгүй (захиалгын мөр, худалдан авалт / залруулга / захиалгын
--     хөдөлгөөн байхгүй — өртөггүй `set` л) бол бүрмөсөн устгана.
--   - Түүхтэй бол тайлан, захиалгын түүх эвдрэхгүйн тулд мөр үлдэж,
--     `removed_at` тавигдан идэвхгүй болно — админы маягт, дэлгүүрт
--     харагдахгүй. Үлдсэн ширхгийг өртөггүй `adjust`-аар 0 болгоно
--     (савны тоонд «сүнс» нөөц үлдэхгүй).
--   - Зөвхөн `local_quantity` (шприц, бэлгийн сав г.м.). Грамын сав нь
--     савыг чагтаас авахад л хасагддаг; хоосон/бүтэн шил ганц мөртэй.
--   - Захиалгад орсон (reserved) ширхэгтэй, эсвэл барааны сүүлийн
--     хувилбар бол татгалзана.
--
-- `extra_variants_label_uq` нь хассан мөрийг тооцохгүй — ижил нэрээр
-- (ж: «40ml») дахин нэмж болно.
--
-- Expand only: nullable багана + шинэ RPC + index-ийг илүү сул нөхцөлтэй
-- дахин үүсгэнэ. Хуучин код `removed_at`-ийг мэдэхгүй ч хэзээ ч
-- тавьдаггүй тул өмнөх шигээ ажиллана.

alter table extra_variants add column if not exists removed_at timestamptz;

drop index if exists extra_variants_label_uq;
create unique index if not exists extra_variants_label_uq
  on extra_variants (extra_id, lower(btrim(label)))
  where inventory_mode = 'local_quantity' and removed_at is null;

create or replace function extras_variant_remove(p_variant uuid, p_by uuid)
returns jsonb language plpgsql as $$
declare
  v_extra uuid;
  v_var extra_variants;
  v_cat text;
  v_hard boolean;
begin
  select extra_id into v_extra from extra_variants where id = p_variant;
  if not found then
    raise exception 'VARIANT_NOT_FOUND' using errcode = 'check_violation';
  end if;
  -- extras_save-тэй ижил дараалал: бараа → хувилбар.
  perform 1 from extra_products where id = v_extra for update;
  select * into v_var from extra_variants
   where id = p_variant and removed_at is null for update;
  if not found then
    raise exception 'VARIANT_NOT_FOUND' using errcode = 'check_violation';
  end if;

  select c.slug into v_cat
    from extra_products p join extra_categories c on c.id = p.category_id
   where p.id = v_extra;
  if v_var.inventory_mode <> 'local_quantity'
     or v_cat in ('empty-bottle', 'bottled') then
    raise exception 'VARIANT_REMOVE_MODE' using errcode = 'check_violation';
  end if;
  if not exists (select 1 from extra_variants
                  where extra_id = v_extra and id <> p_variant
                    and removed_at is null) then
    raise exception 'VARIANT_LAST' using errcode = 'check_violation';
  end if;
  if v_var.reserved_qty > 0 then
    raise exception 'VARIANT_RESERVED' using errcode = 'check_violation';
  end if;

  v_hard := not exists (select 1 from order_items
                         where extra_variant_id = p_variant)
        and not exists (select 1 from extra_movements
                         where extra_variant_id = p_variant and kind <> 'set');

  if v_hard then
    -- 0177-ийн устгалын хамгаалалтыг зөвхөн энэ transaction-д нээнэ.
    perform set_config('vonscent.extra_delete', '1', true);
    delete from extra_movements where extra_variant_id = p_variant;
    delete from extra_variants where id = p_variant;
    perform set_config('vonscent.extra_delete', '', true);
  else
    if v_var.on_hand_qty > 0 then
      perform extra_stock_move(p_variant, 'adjust', -v_var.on_hand_qty, 0,
        null, null, 'Хувилбар хассан', p_by);
    end if;
    update extra_variants
       set is_active = false, removed_at = now()
     where id = p_variant;
  end if;

  return jsonb_build_object('ok', true, 'deleted', v_hard);
end $$;

revoke all on function extras_variant_remove(uuid, uuid)
  from public, anon, authenticated;
grant execute on function extras_variant_remove(uuid, uuid) to service_role;
