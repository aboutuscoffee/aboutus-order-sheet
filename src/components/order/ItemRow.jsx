import HistoryCells from './HistoryCells';
import { useState } from 'react';
import { yen, isBelowReorderPoint, currentReorderPoint, usageOf, arrivalLabel, stockApprox, monthDay } from '../../lib/format';
import { countedStocks, isCounted, isMultiLocation, stockAt } from '../../lib/stocks';
import NumInput from './NumInput';
import UnitPicker from './UnitPicker';
import LocationEditor from './LocationEditor';
import OrderMemo from './OrderMemo';

// 商品1行（一覧のデザイン）。左に商品名と価格・荷姿、右に「在庫 | 発注」の入力欄。
//  商品名をタップすると、発注の目安・過去の出数・メモ・置き場の編集が開く
//  数字は直接入力。在庫の単位はタップで選べる
// mode='supplier'（発注先別）: 置き場が複数ある商品の在庫は合計の表示のみ
// mode='location'（置き場別）: locationId の置き場の在庫を入力する
// グループの中では見出しにグループ名が出ているので、商品名はグループ名の部分を省く
// （例：グループ「インフォメーションカード」の「インフォメーションカード 店頭／ダンシェ」→「ダンシェ」）
function shortName(item) {
  const g = item.item_group;
  const n = item.name || '';
  if (!g || !n.includes(g)) return n;
  const cut = n.lastIndexOf('／');
  if (cut >= 0) return n.slice(cut + 1).trim() || n;
  const rest = n.replace(g, '').trim();
  return rest || n;
}

export default function ItemRow({
  item,
  historyDates,
  historyCells,
  mode,
  locationId,
  locations,
  season,
  onQtyChange,
  onLocationStockChange,
  onUnitChange,
  onChangeLocation,
  onMemoSave,
}) {
  const [open, setOpen] = useState(false);
  const [focusMemo, setFocusMemo] = useState(false); // 備考を書くために開いたときは、入力欄にカーソルを置く
  const toggle = () => {
    setFocusMemo(false);
    setOpen((o) => !o);
  };
  const openMemo = () => {
    setFocusMemo(true);
    setOpen(true);
  };
  const below = isBelowReorderPoint(item, season);
  const aim = currentReorderPoint(item, season);
  const multi = isMultiLocation(item);
  const perLocation = multi && mode === 'location' && !!locationId;
  const stockValue = perLocation ? stockAt(item, locationId) : item.stock_qty;
  const counted = isCounted(item, perLocation ? locationId : undefined);
  // まだ数えていないときに、欄に薄く出す前回の在庫（置き場が複数ある商品は、置き場ごとの前回がないので出さない）
  const prev = !counted && !multi && item.prev_stock != null ? item.prev_stock : null;
  const usage = usageOf(item);
  // 発注1単位で届く量（例: 1発注＝8,000枚＝8箱）。みんなが「頼んだらどれくらい来るか」を把握するための表示
  const perOrder = arrivalLabel(item, 1);
  const incoming = (item.order_qty || 0) > 0 ? arrivalLabel(item, item.order_qty) : null;
  const approx = stockApprox(item);
  const stockLocked = multi && !perLocation;
  const locationNames = Object.fromEntries(locations.map((l) => [l.id, l.name]));

  const sub = [
    item.unit_price > 0 ? yen(item.unit_price) : null,
    item.unit,
  ]
    .filter(Boolean)
    .join(' ・ ');

  const detail = [aim != null ? `目安 ${aim}` : '目安 なし', perOrder ? `1${item.order_unit || '発注'}＝${perOrder}` : null].filter(Boolean).join(' ・ ');

  return (
    <div className={'osf-ir' + (below ? ' low' : '')}>
      <div className="osf-ir-line">
        <div className="osf-ir-left">
        <button type="button" className="osf-ir-main" aria-expanded={open} onClick={toggle}>
          <span className="osf-ir-name">
            <span className="osf-ir-nm">{shortName(item)}</span>
            {below && <span className="osf-reorder-badge">要発注</span>}
          </span>
          {(counted || (sub && prev == null)) && (
            <span className="osf-ir-sub">
              {counted && <span className="osf-ir-counted">✓{item.stock_counted_at ? ` ${monthDay(item.stock_counted_at)}` : ' 済'}</span>}
              {sub}
            </span>
          )}
          {item.pending_qty > 0 && (
            <span className="osf-ir-waiting">
              納品待ち {item.pending_qty}{item.pending_unit}（{item.pending_dates}発注）
            </span>
          )}
        </button>
          {prev != null && (
            <button type="button" className="osf-ir-same" aria-label={`${item.name}の在庫を前回と同じ${prev}にする`} onClick={() => onQtyChange(item.id, 'stock_qty', String(prev))}>
              前回と同じ
            </button>
          )}
        </div>
        <div className={'osf-ir-half' + (counted ? '' : ' todo')}>
          <NumInput
            value={stockValue}
            placeholder={prev != null ? `前回 ${prev}` : 'まだ'}
            ariaLabel={`${item.name}の在庫`}
            disabled={stockLocked}
            title={stockLocked ? '置き場が複数あるので、置き場別の表示で置き場ごとに入力します（これは合計）' : undefined}
            onCommit={(t) => (perLocation ? onLocationStockChange(item.id, locationId, t) : onQtyChange(item.id, 'stock_qty', t))}
          />
          <UnitPicker label="在庫" value={item.stock_unit} onChange={(u) => onUnitChange(item.id, 'stock_unit', u)} />
        </div>
        <div className={'osf-ir-half order' + ((item.order_qty || 0) > 0 ? ' has' : '')}>
          <NumInput value={item.order_qty} ariaLabel={`${item.name}の発注数`} onCommit={(t) => onQtyChange(item.id, 'order_qty', t)} />
          {/* 発注の単位は固定（設定タブで決める）。最低ロットをわかりやすくするため、行では変えられない */}
          <span className="osf-unit-fixed" title="発注の単位（設定タブで変更）">{item.order_unit || '—'}</span>
        </div>
      </div>

      {/* 備考は開かなくても見える。要発注なのに発注していない商品には、書くためのボタンを出す */}
      {!open && item.order_memo && (
        <button type="button" className="osf-ir-memo" aria-label={`備考を直す：${item.order_memo}`} onClick={openMemo}>
          {item.order_memo}
          {item.order_memo_at && <small>{monthDay(item.order_memo_at)}</small>}
        </button>
      )}
      {!open && !item.order_memo && below && !(item.order_qty > 0) && (
        <button type="button" className="osf-ir-memo-add" onClick={openMemo}>
          ＋ 備考
        </button>
      )}

      {incoming != null && (
        <div className="osf-incoming">
          {item.order_qty}{item.order_unit ?? ''}頼むと <b>{incoming}</b> 届きます
        </div>
      )}

      {open && (
        <div className="osf-ir-more">
          <OrderMemo item={item} onSave={onMemoSave} autoFocus={focusMemo} />
          <div className="osf-ir-detail">
            <div>
              <div className="osf-ir-aim">{prev != null && sub ? `${sub} ・ ` : ''}{detail}</div>
              {approx && <div className="osf-ir-aim">在庫 {item.stock_qty}{item.stock_unit ?? ''} ≒ {approx}</div>}
              {historyCells && <HistoryCells item={item} dates={historyDates} cells={historyCells} />}
            </div>
          </div>
          {multi && (
            <div className="osf-stock-breakdown">
              合計 {item.stock_qty ?? '未入力'}（
              {Object.entries(countedStocks(item))
                .map(([id, qty]) => `${locationNames[id] ?? '?'} ${qty}`)
                .join(' / ')}
              ）
            </div>
          )}
          {item.prev_stock != null && (
            <div className="osf-stock-breakdown">
              前回 在庫 {item.prev_stock}・発注 {item.prev_order || 0}
              {usage != null ? ` → 出数 ${usage}` : '（今回の在庫を入れると出数が出ます）'}
            </div>
          )}
          {item.item_note && <div className="osf-item-memo">{item.item_note}</div>}
          <LocationEditor item={item} locations={locations} onChange={(patch) => onChangeLocation(item.id, patch)} />
        </div>
      )}
    </div>
  );
}
