// 納品待ち（発注済みだがまだ届いていない分）の扱い。
//  ・商品カードに「納品待ち 2本（12/9発注）」と出し、要発注の判定では手元の在庫に足す
//  ・出数の計算では、数えた時点で届いていない分を外し、届いたあとの回に入れる

// 在庫は毎チェック日の朝4時(日本時間)に締める
export const closeTime = (date) => Date.parse(`${date}T04:00:00+09:00`);

// 発注履歴を「発注先＋商品名」ごとの明細にする
export function orderLines(history) {
  const map = new Map();
  for (const h of history) {
    for (const it of h.items ?? []) {
      const key = `${h.supplier_id}|${it.name}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key).push({
        at: Date.parse(h.ordered_at),
        orderedAt: h.ordered_at,
        qty: Number(it.order_qty || 0),
        unit: it.order_unit || '',
        delivered: !!it.delivered,
        // 届いた時刻の記録がない古いものは「数える前に届いた」とみなす
        deliveredAt: it.delivered_at ? Date.parse(it.delivered_at) : null,
      });
    }
  }
  return map;
}

export const linesOf = (map, item) => map.get(`${item.supplier_id}|${item.name}`) ?? [];

// ある回（締め時刻 d）の出数で、「前回からの発注数」に加える補正（発注の単位）。
// pStart〜q の発注が前回の発注数に入っている。p は前回数えた回の締め時刻。
export function receivedAdjust(lines, { pStart, p, q, d }) {
  let adj = 0;
  for (const l of lines) {
    const inBase = l.at > pStart && l.at <= q;
    if (inBase && (!l.delivered || (l.deliveredAt != null && l.deliveredAt > d))) adj -= l.qty;
    // 前の回より前の発注が、前回数えたあとに届いた
    else if (l.at <= pStart && l.delivered && l.deliveredAt != null && l.deliveredAt > p && l.deliveredAt <= d) adj += l.qty;
  }
  return adj;
}

const md = (iso) => {
  const t = new Date(iso);
  return `${t.getMonth() + 1}/${t.getDate()}`;
};

// 商品に納品待ちの数と、出数の補正を付ける（表示用。保存には使わない）
export function withPending(items, history, stockLog) {
  const map = orderLines(history);
  const supplierDates = new Map();
  const countedDates = new Map();
  for (const r of stockLog) {
    if (!supplierDates.has(r.supplier_id)) supplierDates.set(r.supplier_id, new Set());
    supplierDates.get(r.supplier_id).add(r.closed_on);
    if (r.stock_qty != null && (countedDates.get(r.item_id) ?? '') < r.closed_on) countedDates.set(r.item_id, r.closed_on);
  }

  return items.map((it) => {
    const lines = linesOf(map, it);
    if (lines.length === 0) return it;
    const waiting = lines.filter((l) => !l.delivered && l.qty > 0).sort((a, b) => a.at - b.at);
    const next = { ...it };
    if (waiting.length > 0) {
      next.pending_qty = waiting.reduce((s, l) => s + l.qty, 0);
      next.pending_unit = waiting[waiting.length - 1].unit || it.order_unit || '';
      next.pending_dates = [...new Set(waiting.map((l) => md(l.orderedAt)))].join('・');
    }
    const prevDate = countedDates.get(it.id);
    if (prevDate) {
      const dates = [...supplierDates.get(it.supplier_id)].sort();
      const before = dates[dates.indexOf(prevDate) - 1];
      next.received_adj = receivedAdjust(lines, {
        pStart: before ? closeTime(before) : 0,
        p: closeTime(prevDate),
        q: closeTime(dates[dates.length - 1]),
        d: Date.now(),
      });
    }
    return next;
  });
}
