import { useMemo, useState } from 'react';
import { yen, formatShortDate, checkDaysLabel } from '../../lib/format';
import RequestDialog from './RequestDialog';
import ItemRow from './ItemRow';
import CountBar from './CountBar';
import { useUncounted } from './useUncounted';
import { SEASONS } from '../../lib/constants';
import { buildStockHistory } from '../../lib/stockHistory';
import { GroupedRows, GroupHeader, useCollapsedSections } from './ItemGroups';
import { groupByLocation } from '../../lib/stocks';

// 発注先ごとのカード。商品行の下に「合計・送料無料ライン・お願い・発注済み」のバーがつく
// （カードが画面に見えている間は、バーは下のタブの上に固定される）
export default function SupplierCard({
  supplier,
  locations,
  items,
  stockLog = [],
  history = [],
  lastOrder,
  season,
  onQtyChange,
  onLocationStockChange,
  onUnitChange,
  onChangeLocation,
  onMemoSave,
  onCompleteOrder,
  onRequestOrder,
  onResetStock,
}) {
  const [requesting, setRequesting] = useState(false);
  const [saving, setSaving] = useState(false);

  const { subtotal, hasOrder } = useMemo(() => {
    const subtotal = items.reduce((sum, it) => sum + it.unit_price * (it.order_qty || 0), 0);
    const hasOrder = items.some((it) => (it.order_qty || 0) > 0);
    return { subtotal, hasOrder };
  }, [items]);

  const stockHistory = useMemo(() => buildStockHistory(stockLog, supplier.id, items, history), [stockLog, supplier.id, items, history]);

  const threshold = supplier.free_shipping_threshold;
  const reached = threshold != null && subtotal >= threshold;
  const pct = threshold != null ? Math.min(100, (subtotal / threshold) * 100) : 0;

  const complete = async () => {
    setSaving(true);
    try {
      await onCompleteOrder(supplier, items);
    } finally {
      setSaving(false);
    }
  };

  // 置き場ごとにまとめる。置き場が複数ある商品は、それぞれの置き場に出る（在庫は置き場ごとに入力）
  const [collapsed, toggleSection] = useCollapsedSections();
  const sections = useMemo(() => groupByLocation(items, locations), [locations, items]);
  const countRows = useMemo(() => sections.flatMap((sec) => sec.items.map((item) => ({ item, locationId: sec.locationId }))), [sections]);
  const count = useUncounted(countRows);

  const renderRowIn = (locationId) => (it) => (
    <ItemRow
      key={it.id}
      item={it}
      historyDates={stockHistory?.dates}
      historyCells={stockHistory?.byItem[it.id]}
      mode="location"
      locationId={locationId}
      locations={locations}
      season={season}
      onQtyChange={onQtyChange}
      onLocationStockChange={onLocationStockChange}
      onUnitChange={onUnitChange}
      onChangeLocation={onChangeLocation}
      onMemoSave={onMemoSave}
    />
  );

  return (
    <section className="osf-card">
      <div className="osf-card-head">
        <div className="osf-card-headmain">
          <h2 className="osf-card-title">{supplier.name}</h2>
          <div className="osf-card-sub">
            {[
              supplier.note,
              checkDaysLabel(supplier.check_days) ? `在庫チェック日 ${checkDaysLabel(supplier.check_days)}` : null,
              threshold != null ? `送料無料 ${yen(threshold)}〜` : null,
              SEASONS.find((s) => s.key === season)?.label,
            ].filter(Boolean).join(' ・ ')}
          </div>
          <div className="osf-card-sub">
            {lastOrder ? `前回発注 ${formatShortDate(lastOrder.ordered_at)}${lastOrder.note ? `　${lastOrder.note}` : ''}` : '前回発注 なし'}
          </div>
        </div>
        <div className="osf-card-links">
          {hasOrder && (
            <a className="osf-ol-link" href={`#/list/${supplier.id}`}>
              発注リスト ›
            </a>
          )}
          <button type="button" className="osf-reset-stock" onClick={() => onResetStock(supplier)}>
            在庫をリセット
          </button>
        </div>
      </div>

      <CountBar count={count} />

      <div className="osf-rows">
        {sections.map((sec) => {
          const shown = count.visible(sec.items, sec.locationId);
          if (shown.length === 0) return null;
          const open = count.filtering || !collapsed[`${supplier.id}|${sec.id}`];
          return (
            <div key={sec.id}>
              <GroupHeader columns group={{ name: sec.name, items: shown }} expanded={open} onToggle={() => toggleSection(`${supplier.id}|${sec.id}`)} />
              {open && (
                <GroupedRows openAll={count.filtering} items={shown} cardId={`supplier:${supplier.id}|${sec.id}`} season={season} renderRow={renderRowIn(sec.locationId)} />
              )}
            </div>
          );
        })}
      </div>

      <div className="osf-sumbar">
        {threshold != null && (
          <div className="osf-sum-track">
            <div className={'osf-sum-fill' + (reached ? ' reached' : '')} style={{ width: `${pct}%` }} />
          </div>
        )}
        <div className="osf-sum-l">
          <b aria-label={`発注合計 ${yen(subtotal)}`}>{yen(subtotal)}</b>
          {threshold != null && (
            <span className={'osf-sum-ship' + (reached ? ' reached' : '')}>{reached ? '送料無料 達成' : `送料無料まで ${yen(threshold - subtotal)}`}</span>
          )}
        </div>
        <button type="button" className="osf-btn-sub" disabled={!hasOrder} onClick={() => setRequesting(true)}>
          お願い
        </button>
        <button type="button" className="osf-btn-main" disabled={!hasOrder || saving} onClick={complete}>
          発注済み
        </button>
      </div>

      {requesting && (
        <RequestDialog
          supplier={supplier}
          onSend={(fromStaff, toStaff, note) => onRequestOrder({ supplier, items, note, fromStaff, toStaff })}
          onClose={() => setRequesting(false)}
        />
      )}
    </section>
  );
}
