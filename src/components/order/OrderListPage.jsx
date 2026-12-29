import { useState } from 'react';
import { yen, arrivalLabel, formatShortDate, monthDay } from '../../lib/format';

// 発注リスト: 発注する人が「何を・いくつ頼めばいいか」を一目で見るためのページ。
// Todoのお願いのリンクから、この発注先のページに直接開く。中身は発注表の「発注数」をそのまま映す。
const TICK_KEY = 'osf-list-ticks';

function loadTicks() {
  try {
    return JSON.parse(localStorage.getItem(TICK_KEY) ?? '{}');
  } catch {
    return {};
  }
}

function SupplierList({ supplier, items, lastOrder, onCompleteOrder, onOpenApp }) {
  const [ticks, setTicks] = useState(loadTicks);
  const toggle = (id) =>
    setTicks((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(TICK_KEY, JSON.stringify(next));
      } catch {
        // 記憶できなくてもチェックは動く
      }
      return next;
    });

  const ordered = items.filter((it) => it.supplier_id === supplier.id && (it.order_qty || 0) > 0);
  const total = ordered.reduce((sum, it) => sum + it.unit_price * it.order_qty, 0);
  const threshold = supplier.free_shipping_threshold;
  const doneCount = ordered.filter((it) => ticks[it.id]).length;

  return (
    <div className="osf-ol">
      <div className="osf-ol-head">
        <h2 className="osf-ol-supplier">{supplier.name}</h2>
        {supplier.note && <div className="osf-ol-note">{supplier.note}</div>}
        <div className="osf-ol-meta">{lastOrder ? `前回発注 ${formatShortDate(lastOrder.ordered_at)}` : '前回発注 なし'}</div>
      </div>

      {ordered.length === 0 ? (
        <div className="osf-ol-empty">
          発注する物はありません。
          <br />
          （発注済みにしたか、発注数が入っていません）
        </div>
      ) : (
        <>
          <div className="osf-ol-sum">
            <div className="osf-ol-sum-label">発注予定金額</div>
            <div>
              <b className="osf-ol-sum-yen">{yen(total)}</b>　{ordered.length}品
            </div>
            {threshold != null && (
              <div className={'osf-ol-ship' + (total >= threshold ? ' reached' : '')}>
                {total >= threshold ? '送料無料ライン 達成' : `送料無料まで あと ${yen(threshold - total)}`}
              </div>
            )}
            <div className="osf-ol-prog">頼んだらチェック　{doneCount} / {ordered.length}</div>
          </div>

          <ul className="osf-ol-list">
            {ordered.map((it) => {
              const arrive = arrivalLabel(it, it.order_qty);
              const checked = !!ticks[it.id];
              return (
                <li key={it.id} className={'osf-ol-row' + (checked ? ' done' : '')}>
                  <button type="button" className="osf-ol-main" onClick={() => toggle(it.id)} aria-pressed={checked}>
                    <span className={'osf-ol-box' + (checked ? ' on' : '')} aria-hidden="true">
                      {checked ? '✓' : ''}
                    </span>
                    <span className="osf-ol-body">
                      <span className="osf-ol-name">{it.name}</span>
                      <span className="osf-ol-sub">
                        {[it.unit_price > 0 ? `${yen(it.unit_price)} × ${it.order_qty} ＝ ${yen(it.unit_price * it.order_qty)}` : null, it.unit].filter(Boolean).join(' ・ ')}
                      </span>
                      {(it.stock_qty ?? it.prev_stock) != null && (
                        <span className="osf-ol-stock">
                          在庫 {it.stock_qty ?? it.prev_stock}
                          {it.stock_unit || ''}
                          {it.stock_qty == null ? '（前回）' : it.stock_counted_at ? `（${monthDay(it.stock_counted_at)}）` : ''}
                        </span>
                      )}
                      {arrive && <span className="osf-ol-arrive">届く量 {arrive}</span>}
                      {it.order_memo && <span className="osf-ol-memo">備考：{it.order_memo}</span>}
                      {it.item_note && <span className="osf-ol-memo">メモ：{it.item_note}</span>}
                    </span>
                    <span className="osf-ol-qty">
                      <b>{it.order_qty}</b>
                      <small>{it.order_unit || ''}</small>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="osf-ol-actions">
            <button type="button" className="osf-btn-sub osf-ol-btn" onClick={onOpenApp}>
              発注表を開く
            </button>
            <button type="button" className="osf-btn-main osf-ol-btn" onClick={() => onCompleteOrder(supplier, ordered)}>
              発注済みにする
            </button>
          </div>
        </>
      )}
    </div>
  );
}

// supplierId があればその発注先、なければ「発注する物がある発注先」の一覧
export default function OrderListPage({ supplierId, suppliers, items, history, onCompleteOrder, onOpenApp, onOpenSupplier }) {
  const lastOrderOf = (id) => history.find((h) => h.supplier_id === id);
  const supplier = supplierId ? suppliers.find((s) => s.id === supplierId) : null;

  if (supplierId && !supplier) {
    return <div className="osf-empty">この発注先が見つかりません（削除された可能性があります）。</div>;
  }
  if (supplier) {
    return <SupplierList supplier={supplier} items={items} lastOrder={lastOrderOf(supplier.id)} onCompleteOrder={onCompleteOrder} onOpenApp={onOpenApp} />;
  }

  const rows = suppliers
    .map((s) => {
      const ordered = items.filter((it) => it.supplier_id === s.id && (it.order_qty || 0) > 0);
      return { s, count: ordered.length, total: ordered.reduce((sum, it) => sum + it.unit_price * it.order_qty, 0) };
    })
    .filter((r) => r.count > 0);

  return (
    <div className="osf-ol">
      {rows.length === 0 ? (
        <div className="osf-ol-empty">発注する物はありません。</div>
      ) : (
        <ul className="osf-ol-suppliers">
          {rows.map(({ s, count, total }) => (
            <li key={s.id}>
              <button type="button" className="osf-ol-supplier-btn" onClick={() => onOpenSupplier(s.id)}>
                <span className="osf-ol-supplier-name">{s.name}</span>
                <span className="osf-ol-supplier-sum">
                  {count}品 ・ {yen(total)}
                </span>
                <span className="osf-ol-go">›</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="osf-ol-actions">
        <button type="button" className="osf-btn-sub osf-ol-btn" onClick={onOpenApp}>
          発注表を開く
        </button>
      </div>
    </div>
  );
}
