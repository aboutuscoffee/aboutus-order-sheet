import { useMemo } from 'react';
import ItemRow from './ItemRow';
import { buildStockHistory } from '../../lib/stockHistory';
import { GroupedRows, GroupHeader, useCollapsedSections } from './ItemGroups';

// 置き場ごとの表示。その場所にある商品を、発注先をまたいで全部出す（在庫を数えるとき用）。
// 商品行は発注先の画面と同じ。合計金額や「発注済み」は発注先ごとの操作なので、ここには出さない
export default function LocationCard({ place, suppliers, locations, stockLog = [], history = [], season, ...handlers }) {
  const [collapsed, toggleSection] = useCollapsedSections();
  const sections = useMemo(
    () =>
      suppliers
        .map((s) => ({ supplier: s, items: place.items.filter((it) => it.supplier_id === s.id) }))
        .filter((sec) => sec.items.length > 0)
        .map((sec) => ({ ...sec, past: buildStockHistory(stockLog, sec.supplier.id, sec.items, history) })),
    [suppliers, place.items, stockLog, history],
  );
  const checked = place.items.filter((it) => it.stock_checked).length;

  return (
    <section className="osf-card">
      <div className="osf-card-head">
        <div className="osf-card-headmain">
          <h2 className="osf-card-title">{place.name}</h2>
          <div className="osf-card-sub">
            {place.items.length}品 ・ 確認済み {checked}品
          </div>
        </div>
      </div>
      <div className="osf-rows">
        {sections.map(({ supplier, items, past }) => {
          const key = `place:${place.id}|${supplier.id}`;
          const open = !collapsed[key];
          return (
            <div key={supplier.id}>
              <GroupHeader columns group={{ name: supplier.name, items }} expanded={open} onToggle={() => toggleSection(key)} />
              {open && (
                <GroupedRows
                  items={items}
                  cardId={key}
                  season={season}
                  renderRow={(it) => (
                    <ItemRow
                      key={it.id}
                      item={it}
                      historyDates={past?.dates}
                      historyCells={past?.byItem[it.id]}
                      mode="location"
                      locationId={place.locationId}
                      locations={locations}
                      season={season}
                      {...handlers}
                    />
                  )}
                />
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
