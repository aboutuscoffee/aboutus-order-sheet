-- 商品ごとの備考（欠品中・送料のため見送り など、発注しない理由のメモ）と、書いた日時
alter table os_items add column if not exists order_memo text;
alter table os_items add column if not exists order_memo_at timestamptz;
notify pgrst, 'reload schema';
