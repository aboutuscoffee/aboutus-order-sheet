// 在庫の記録（os_stock_log）から、発注先ごとの「過去2回分の出数と発注数」を作る。
// 「回」は在庫を数えた回。数えていない期間の発注は、次に数えた回にまとめる。
import { orderLines, linesOf, receivedAdjust, closeTime } from './pending';

const round = (n) => Math.round(n * 1000) / 1000;

export function buildStockHistory(log, supplierId, items, history = []) {
  const rows = log.filter((r) => r.supplier_id === supplierId);
  // 数えた商品がごくわずかな日（1つだけ直した等）は「1回」に数えない：いちばん多い日の3割以上ある日だけ使う
  const perDate = {};
  for (const r of rows) if (r.stock_qty != null) perDate[r.closed_on] = (perDate[r.closed_on] || 0) + 1;
  const most = Math.max(0, ...Object.values(perDate));
  const counted = Object.keys(perDate).filter((d) => perDate[d] >= most * 0.3).sort();
  const dates = counted.slice(-2);
  if (dates.length === 0) return null;
  const before = counted[counted.length - dates.length - 1] ?? '';

  const byItem = {};
  const map = orderLines(history);
  const allDates = [...new Set(rows.map((r) => r.closed_on))].sort();
  const beforeDate = (d) => allDates[allDates.indexOf(d) - 1];
  const timeOr0 = (d) => (d ? closeTime(d) : 0);
  for (const it of items) {
    const own = rows.filter((r) => r.item_id === it.id);
    const pack = it.order_pack_qty > 0 ? Number(it.order_pack_qty) : 1;
    byItem[it.id] = dates.map((date, i) => {
      const from = i === 0 ? before : dates[i - 1];
      const row = own.find((r) => r.closed_on === date);
      const period = own.filter((r) => r.closed_on > from && r.closed_on <= date);
      let usage = null;
      if (row && row.stock_qty != null && row.prev_stock != null) {
        // 数えた時点で届いていなかった分は外し、届いたあとの回に入れる
        const prevDate = own.filter((r) => r.stock_qty != null && r.closed_on < date).map((r) => r.closed_on).sort().pop();
        const adj = prevDate
          ? receivedAdjust(linesOf(map, it), {
              pStart: timeOr0(beforeDate(prevDate)),
              p: closeTime(prevDate),
              q: timeOr0(beforeDate(date)),
              d: closeTime(date),
            })
          : 0;
        usage = round(Number(row.prev_stock) + Math.max(0, Number(row.prev_order || 0) + adj) * pack - Number(row.stock_qty));
      }
      return { usage, ordered: period.length ? round(period.reduce((s, r) => s + Number(r.order_qty || 0), 0)) : null };
    });
  }
  return { dates, byItem };
}

export const shortDate = (iso) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;

// マイナスの出数は「発注済み」を付け忘れた入荷などで起きる。比べる数字にならないので出さない
export const usageText = (u) => (u == null || u < 0 ? '−' : String(u));

// 前回から3割以上増えた／減ったときだけ矢印を出す
export function trendOf(now, before) {
  if (now == null || before == null || now < 0 || before < 0) return null;
  const diff = now - before;
  if (Math.abs(diff) < Math.max(before * 0.3, 0.5)) return null;
  return diff > 0 ? 'up' : 'dn';
}
