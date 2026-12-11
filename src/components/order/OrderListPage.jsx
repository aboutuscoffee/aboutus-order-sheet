import { useState } from 'react';
import { yen, arrivalLabel, formatShortDate } from '../../lib/format';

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

const ACTUAL_KEY = 'osf-list-actual';

function loadActual(supplierId) {
  try {
    return JSON.parse(localStorage.getItem(ACTUAL_KEY) ?? '{}')[supplierId] ?? {};
  } catch {
    return {};
  }
}

function saveActual(supplierId, value) {
  try {
    const all = JSON.parse(localStorage.getItem(ACTUAL_KEY) ?? '{}');
    all[supplierId] = value;
    localStorage.setItem(ACTUAL_KEY, JSON.stringify(all));
  } catch {
    // 記憶できなくても入力は動く
  }
}

const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '±') + yen(Math.abs(n));

function SupplierList({ supplier, items, lastOrder, onCompleteOrder, onOpenApp, onPriceUpdate }) {
  const [ticks, setTicks] = useState(loadTicks);
  // 実際のカートの金額（照らし合わせ用）：{ cart: '合計', prices: { 商品id: '単価' } }
  const [actual, setActualState] = useState(() => loadActual(supplier.id));
  const setActual = (next) => {
    setActualState(next);
    saveActual(supplier.id, next);
  };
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

  // 金額の照らし合わせ：発注表の予定とカートの実際を比べる
  const cartRaw = actual.cart;
  const cartNum = cartRaw === undefined || cartRaw === '' ? null : Number(cartRaw);
  const diff = cartNum == null ? null : cartNum - total;
  const priceOf = (it) => {
    const v = actual.prices?.[it.id];
    return v === undefined || v === '' ? null : Number(v);
  };
  // 単価の違いで説明できる差額と、それで説明できない残り（数量の入れ違い・入れ漏れ）
  const priceDiffSum = ordered.reduce((sum, it) => {
    const a = priceOf(it);
    return a == null ? sum : sum + (a - it.unit_price) * it.order_qty;
  }, 0);
  const anyPriceEntered = ordered.some((it) => priceOf(it) != null);
  const restDiff = diff == null ? null : diff - priceDiffSum;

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

          <div className="osf-ol-check">
            <label className="osf-ol-check-row">
              <span>カートの商品合計（送料・税を除く）</span>
              <span className="osf-ol-yen">
                ¥
                <input
                  type="number"
                  inputMode="numeric"
                  min="0"
                  value={cartRaw ?? ''}
                  onChange={(e) => setActual({ ...actual, cart: e.target.value })}
                  placeholder="入力"
                />
              </span>
            </label>
            <div className="osf-ol-check-row">
              <span>発注予定金額</span>
              <span>{yen(total)}</span>
            </div>
            {diff != null && (
              <div className={'osf-ol-diff' + (diff === 0 ? ' ok' : ' ng')}>
                {diff === 0 ? '一致しています' : `差額 ${signed(diff)}（カートの方が${diff > 0 ? '高い' : '安い'}）`}
              </div>
            )}
            {diff != null && diff !== 0 && (
              <div className="osf-ol-diff-hint">
                {anyPriceEntered && restDiff === 0
                  ? '差額は、下で入れた単価の違いで説明できます。'
                  : anyPriceEntered
                    ? `単価の違いで ${signed(priceDiffSum)}。残り ${signed(restDiff)} は、数量の入れ違いか入れ漏れかも。`
                    : '単価の変更か、数量の入れ違い・入れ漏れかも。下の各商品に「カートの単価」を入れると原因が絞れます。'}
              </div>
            )}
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
                      {arrive && <span className="osf-ol-arrive">届く量 {arrive}</span>}
                      {it.item_note && <span className="osf-ol-memo">メモ：{it.item_note}</span>}
                    </span>
                    <span className="osf-ol-qty">
                      <b>{it.order_qty}</b>
                      <small>{it.order_unit || ''}</small>
                    </span>
                  </button>
                  {it.unit_price > 0 && (
                    <div className="osf-ol-price">
                      <label>
                        カートの単価 ¥
                        <input
                          type="number"
                          inputMode="decimal"
                          min="0"
                          value={actual.prices?.[it.id] ?? ''}
                          onChange={(e) => setActual({ ...actual, prices: { ...actual.prices, [it.id]: e.target.value } })}
                          placeholder={String(it.unit_price)}
                        />
                      </label>
                      {priceOf(it) != null && priceOf(it) !== it.unit_price && (
                        <>
                          <span className="osf-ol-pdiff">
                            予定より {signed(priceOf(it) - it.unit_price)}／個（計 {signed((priceOf(it) - it.unit_price) * it.order_qty)}）
                          </span>
                          <button
                            type="button"
                            className="osf-ol-pupd"
                            onClick={() => {
                              onPriceUpdate(it.id, priceOf(it));
                              setActual({ ...actual, prices: { ...actual.prices, [it.id]: '' } });
                            }}
                          >
                            表の単価を直す
                          </button>
                        </>
                      )}
                      {priceOf(it) != null && priceOf(it) === it.unit_price && <span className="osf-ol-pok">同じ</span>}
                    </div>
                  )}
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
export default function OrderListPage({ supplierId, suppliers, items, history, onCompleteOrder, onOpenApp, onOpenSupplier, onPriceUpdate }) {
  const lastOrderOf = (id) => history.find((h) => h.supplier_id === id);
  const supplier = supplierId ? suppliers.find((s) => s.id === supplierId) : null;

  if (supplierId && !supplier) {
    return <div className="osf-empty">この発注先が見つかりません（削除された可能性があります）。</div>;
  }
  if (supplier) {
    return <SupplierList supplier={supplier} items={items} lastOrder={lastOrderOf(supplier.id)} onCompleteOrder={onCompleteOrder} onOpenApp={onOpenApp} onPriceUpdate={onPriceUpdate} />;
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
