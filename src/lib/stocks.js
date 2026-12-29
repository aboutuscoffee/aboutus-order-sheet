// 置き場ごとの在庫。
// 置き場が1か所の商品は従来どおり stock_qty だけ。2か所以上ある商品は location_stocks（置き場ID→在庫）で
// 置き場ごとに数え、stock_qty はその合計（発注目安・シート取り込みなどはこの合計で判定する）。

export const idsOf = (item) => [item.location_id, ...(item.extra_location_ids ?? [])].filter(Boolean);

export const isMultiLocation = (item) => idsOf(item).length >= 2;

const round = (n) => Math.round(n * 1000) / 1000;

export const sumStocks = (map) => round(Object.values(map).reduce((a, b) => a + b, 0));

// 置き場ごとの在庫（2か所以上ある商品用）。内訳の記録がまだない場合は、主な置き場に合計を置いた状態として扱う
export function stocksByLocation(item) {
  const ids = idsOf(item);
  const saved = item.location_stocks ?? {};
  const hasSaved = ids.some((id) => saved[id] != null);
  const out = {};
  ids.forEach((id, i) => {
    out[id] = hasSaved ? (saved[id] ?? 0) : i === 0 ? item.stock_qty || 0 : 0;
  });
  return out;
}

// 実際に数えた置き場だけの在庫（まだ数えていない置き場は入れない）。
// 内訳の記録がなく合計だけある場合は、主な置き場に合計を置く
export function countedStocks(item) {
  if (item.stock_qty == null) return {};
  const ids = idsOf(item);
  const saved = item.location_stocks ?? {};
  const known = ids.filter((id) => saved[id] != null);
  if (known.length > 0) return Object.fromEntries(known.map((id) => [id, saved[id]]));
  return ids.length > 0 ? { [ids[0]]: item.stock_qty } : {};
}

// その置き場の在庫（置き場が1か所の商品は、商品の在庫）。まだ数えていなければ null
export function stockAt(item, locationId) {
  if (item.stock_qty == null) return null;
  if (!locationId || !isMultiLocation(item)) return item.stock_qty;
  const saved = item.location_stocks ?? {};
  const hasSaved = idsOf(item).some((id) => saved[id] != null);
  return hasSaved ? saved[locationId] ?? null : stocksByLocation(item)[locationId] ?? null;
}

// 今回数えたか。チェック日の朝に在庫は空欄へ戻るので、数字が入っていれば今回数えたもの
export const isCounted = (item, locationId) => stockAt(item, locationId) != null;

// 置き場を変えたときの在庫の振り分け。合計は必ず保つ:
//  ・外された置き場の在庫は、新しい主な置き場に合算する
//  ・増えた置き場は「まだ数えていない」から始める
//  ・置き場が1か所以下になったら内訳はやめ、合計だけを残す
// 置き場が変わっても内訳の扱いに影響がない（前後とも1か所以下・まだ数えていない）ときは null を返す
export function redistribute(item, patch) {
  const oldIds = idsOf(item);
  const next = { ...item, ...patch };
  const newIds = idsOf(next);
  if (oldIds.length < 2 && newIds.length < 2) return null;
  if (item.stock_qty == null) return null; // 空欄のまま（0にしない）

  const oldMap = countedStocks(item);
  // 置き場が未設定だった商品の在庫（どの置き場にも属していない分）
  const orphan = oldIds.length === 0 ? item.stock_qty : null;
  if (newIds.length < 2) return { location_stocks: {}, stock_qty: round(sumStocks(oldMap) + (orphan ?? 0)) };

  const map = {};
  newIds.forEach((id) => {
    if (oldMap[id] != null) map[id] = oldMap[id];
  });
  const moved = [...Object.keys(oldMap).filter((id) => !newIds.includes(id)).map((id) => oldMap[id]), orphan].filter((n) => n != null);
  if (moved.length > 0) map[newIds[0]] = round((map[newIds[0]] ?? 0) + moved.reduce((a, b) => a + b, 0));
  return { location_stocks: map, stock_qty: sumStocks(map) };
}

// 商品を置き場ごとにまとめる。置き場が複数ある商品は、それぞれの置き場に出る。商品のない置き場は省く
export function groupByLocation(items, locations) {
  const known = new Set(locations.map((l) => l.id));
  const list = locations.map((l) => ({ id: l.id, name: l.name, locationId: l.id, items: items.filter((it) => idsOf(it).includes(l.id)) }));
  list.push({ id: 'none', name: '置き場未設定', locationId: undefined, items: items.filter((it) => !idsOf(it).some((id) => known.has(id))) });
  return list.filter((s) => s.items.length > 0);
}
