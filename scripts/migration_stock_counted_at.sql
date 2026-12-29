-- 在庫を数えた日時（発注表の「✓ 12/29」）。在庫が空欄のときは見ない
alter table os_items add column if not exists stock_counted_at timestamptz;
notify pgrst, 'reload schema';
