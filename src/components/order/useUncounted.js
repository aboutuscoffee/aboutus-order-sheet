import { useMemo, useState } from 'react';
import { isCounted } from '../../lib/stocks';

// 「まだ数えていない商品だけ」の絞り込み。
// rows: [{ item, locationId }]（置き場が複数ある商品は、置き場ごとに1つと数える）
// 絞り込んだ時点の商品を覚えておき、入力した瞬間に行が消えて手元が狂うのを防ぐ（数えた行は✓が付いて残る）
const keyOf = (item, locationId) => `${item.id}|${locationId ?? ''}`;

export function useUncounted(rows) {
  const [kept, setKept] = useState(null);
  const left = useMemo(() => rows.filter((r) => !isCounted(r.item, r.locationId)), [rows]);
  return {
    total: rows.length,
    left: left.length,
    filtering: kept != null,
    toggle: () => setKept(kept ? null : new Set(left.map((r) => keyOf(r.item, r.locationId)))),
    visible: (items, locationId) => (kept ? items.filter((it) => kept.has(keyOf(it, locationId))) : items),
  };
}
