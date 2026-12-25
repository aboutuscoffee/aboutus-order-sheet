import { useMemo } from 'react';
import SupplierCard from './SupplierCard';
import PendingDeliveries from './PendingDeliveries';

export default function OrderTab({
  stockLog,
  suppliers,
  selectedSupplierId,
  items,
  locations,
  history,
  season,
  onQtyChange,
  onCheckToggle,
  onUnitChange,
  onCompleteOrder,
  onRequestOrder,
  onResetStock,
  onToggleDelivered,
  onChangeLocation,
  onMemoSave,
  onLocationStockChange,
}) {
  const pending = useMemo(() => history.filter((h) => !h.all_delivered), [history]);

  const lastOrderBySupplier = useMemo(() => {
    const map = {};
    for (const h of history) {
      if (h.supplier_id && !map[h.supplier_id]) map[h.supplier_id] = h;
    }
    return map;
  }, [history]);

  // 選んでいるものが見つからない（削除された・絞り込みで空になった）ときは、先頭を表示する
  const activeSupplier = suppliers.find((s) => s.id === selectedSupplierId) ?? suppliers[0];

  if (suppliers.length === 0) {
    return <div className="osf-empty">発注先が未登録です。「設定」タブから追加してください。</div>;
  }

  return (
    <div>
      <PendingDeliveries entries={pending} onToggleDelivered={onToggleDelivered} />

      <SupplierCard
        stockLog={stockLog}
        history={history}
        key={activeSupplier.id}
        supplier={activeSupplier}
        locations={locations}
        items={items.filter((it) => it.supplier_id === activeSupplier.id)}
        lastOrder={lastOrderBySupplier[activeSupplier.id]}
        season={season}
        onQtyChange={onQtyChange}
        onLocationStockChange={onLocationStockChange}
        onCheckToggle={onCheckToggle}
        onUnitChange={onUnitChange}
        onChangeLocation={onChangeLocation}
        onMemoSave={onMemoSave}
        onCompleteOrder={onCompleteOrder}
        onRequestOrder={onRequestOrder}
        onResetStock={onResetStock}
      />
    </div>
  );
}
