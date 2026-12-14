-- 発注先ひとつの在庫を、手動でリセット（チェック日の自動クリアと同じ処理）
create or replace function os_reset_supplier_stock(p_supplier uuid) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  s os_suppliers%rowtype;
  now_jst timestamp := now() at time zone 'Asia/Tokyo';
  d smallint;
  due timestamptz;
  next_due timestamptz;
begin
  select * into s from os_suppliers where id = p_supplier;
  if not found then
    raise exception '発注先が見つかりません';
  end if;

  insert into os_stock_log (item_id, supplier_id, supplier_name, item_name, closed_on, stock_qty, order_qty, prev_stock, prev_order, usage_qty)
  select i.id, s.id, s.name, i.name, now_jst::date, i.stock_qty, i.cycle_order_qty, i.prev_stock, i.prev_order,
         case when i.stock_qty is not null and i.prev_stock is not null
              then i.prev_stock + coalesce(i.prev_order, 0) - i.stock_qty end
  from os_items i
  where i.supplier_id = s.id and i.active;

  update os_items i set
    prev_stock = case when i.stock_qty is not null then i.stock_qty else i.prev_stock end,
    prev_order = case when i.stock_qty is not null then i.cycle_order_qty else coalesce(i.prev_order, 0) + i.cycle_order_qty end,
    cycle_order_qty = 0,
    stock_qty = null,
    location_stocks = '{}'::jsonb,
    stock_checked = false,
    sheet_stock = null
  where i.supplier_id = s.id and i.active;

  -- 次のチェック日の朝4時が36時間以内なら、その回の自動クリアは済んだことにする
  -- （前日に数え直した在庫が、翌朝に消えないように）
  foreach d in array coalesce(s.check_days, '{}') loop
    due := (date_trunc('day', now_jst) + make_interval(days => ((d - extract(dow from now_jst)::int + 7) % 7)) + interval '4 hours') at time zone 'Asia/Tokyo';
    if due <= now() then
      due := due + interval '7 days';
    end if;
    if due <= now() + interval '36 hours' and (next_due is null or due > next_due) then
      next_due := due;
    end if;
  end loop;

  update os_suppliers set last_rollover_at = coalesce(next_due, now()) where id = s.id;
end;
$$;

grant execute on function os_reset_supplier_stock(uuid) to anon;
