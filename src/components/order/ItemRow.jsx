import { useState } from 'react';
import { yen, isBelowReorderPoint, currentReorderPoint, usageOf, arrivalLabel, stockApprox } from '../../lib/format';
import { isMultiLocation, stocksByLocation } from '../../lib/stocks';
import NumInput from './NumInput';
import UnitPicker from './UnitPicker';
import LocationEditor from './LocationEditor';

// 商品1行。在庫確認タブ（view='stock'）と発注タブ（view='order'）で、見せるものを分ける。
//  在庫確認: 商品名・目安・出数と、右に「在庫の数字（直接入力）＋単位」、確認チェック
//  発注:     商品名・在庫（見るだけ）・目安・価格と、右に「発注数（直接入力）＋固定の発注単位」、届く量
//  名前をタップすると、メモ・置き場の編集が開く
// mode='supplier'（発注先別）: 置き場が複数ある商品の在庫は合計の表示のみ
// mode='location'（置き場別）: locationId の置き場の在庫を入力する
export default function ItemRow({
  view = 'order',
  item,
  mode,
  locationId,
  locations,
  season,
  onQtyChange,
  onLocationStockChange,
  onCheckToggle,
  onUnitChange,
  onChangeLocation,
}) {
  const [open, setOpen] = useState(false);
  const below = isBelowReorderPoint(item, season);
  const aim = currentReorderPoint(item, season);
  const multi = isMultiLocation(item);
  const perLocation = multi && mode === 'location' && locationId ? stocksByLocation(item) : null;
  const stockValue = perLocation ? (item.stock_qty == null ? null : perLocation[locationId] ?? 0) : item.stock_qty;
  const usage = usageOf(item);
  // 発注1単位で届く量（例: 1発注＝8,000枚＝8箱）。みんなが「頼んだらどれくらい来るか」を把握するための表示
  const perOrder = arrivalLabel(item, 1);
  const incoming = (item.order_qty || 0) > 0 ? arrivalLabel(item, item.order_qty) : null;
  const approx = stockApprox(item);
  const stockLocked = multi && !perLocation;
  const locationNames = Object.fromEntries(locations.map((l) => [l.id, l.name]));

  const stockText = item.stock_qty == null ? '在庫 未入力' : `在庫 ${item.stock_qty}${item.stock_unit ?? ''}`;
  const sub =
    view === 'stock'
      ? [aim != null ? `目安 ${aim}` : null].filter(Boolean).join(' ・ ')
      : [
          stockText,
          aim != null ? `目安 ${aim}` : null,
          item.unit_price > 0 ? yen(item.unit_price) : null,
          item.unit,
          perOrder ? `1${item.order_unit || '発注'}＝${perOrder}` : null,
        ]
          .filter(Boolean)
          .join(' ・ ');

  return (
    <div className={'osf-ir osf-ir-' + view + (below ? ' low' : '')}>
      <div className="osf-ir-line">
        <div className="osf-ir-main" onClick={() => setOpen((o) => !o)}>
          <div className="osf-ir-name">
            <span className="osf-ir-nm">{item.name}</span>
            {below && <span className="osf-reorder-badge">要発注</span>}
            {view === 'stock' && usage != null && (
              <span className="osf-usage" title={`前回の在庫 ${item.prev_stock} + 発注 ${item.prev_order || 0} − 今回の在庫 ${item.stock_qty}`}>
                出数 {usage}
              </span>
            )}
            <span className="osf-ir-caret">{open ? '▴' : '▾'}</span>
          </div>
          {sub && <div className="osf-ir-sub">{sub}</div>}
        </div>

        {view === 'stock' ? (
          <div className="osf-ir-half">
            <NumInput
              value={stockValue}
              placeholder="未入力"
              ariaLabel={`${item.name}の在庫`}
              disabled={stockLocked}
              title={stockLocked ? '置き場が複数あるので、置き場ごとに入力します（これは合計）' : undefined}
              onCommit={(t) => (perLocation ? onLocationStockChange(item.id, locationId, t) : onQtyChange(item.id, 'stock_qty', t))}
            />
            <UnitPicker label="在庫" value={item.stock_unit} onChange={(u) => onUnitChange(item.id, 'stock_unit', u)} />
          </div>
        ) : (
          <div className="osf-ir-half">
            <NumInput value={item.order_qty} ariaLabel={`${item.name}の発注数`} onCommit={(t) => onQtyChange(item.id, 'order_qty', t)} />
            {/* 発注の単位は固定（設定タブで決める）。最低ロットをわかりやすくするため、行では変えられない */}
            <span className="osf-unit-fixed" title="発注の単位（設定タブで変更）">{item.order_unit || '—'}</span>
          </div>
        )}

        {view === 'stock' && (
          <input
            className="osf-check-input"
            type="checkbox"
            aria-label={`${item.name}の在庫を確認した`}
            checked={!!item.stock_checked}
            onChange={(e) => onCheckToggle(item.id, e.target.checked)}
          />
        )}
      </div>

      {view === 'stock' && approx && (
        <div className="osf-incoming">
          <span>在庫 {item.stock_qty}{item.stock_unit ?? ''} ≒ {approx}</span>
        </div>
      )}
      {view === 'order' && incoming != null && (
        <div className="osf-incoming">
          <span>
            {item.order_qty}{item.order_unit ?? ''}頼むと <b>{incoming}</b> 届きます
          </span>
        </div>
      )}

      {open && (
        <div className="osf-ir-more">
          {multi && (
            <div className="osf-stock-breakdown">
              合計 {item.stock_qty ?? '未入力'}（
              {Object.entries(stocksByLocation(item))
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
