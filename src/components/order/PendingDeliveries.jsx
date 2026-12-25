import { useState } from 'react';
import { formatShortDate } from '../../lib/format';

// 納品待ち。ふだんは細い帯1行で、押すと発注ごとの一覧が開く（1件だけならすぐ中身まで見せる）
export default function PendingDeliveries({ entries, onToggleDelivered }) {
  const [openIds, setOpenIds] = useState({});
  const [shown, setShown] = useState(false);
  if (entries.length === 0) return null;

  const isOpen = (id) => (id in openIds ? openIds[id] : entries.length === 1);
  const toggle = (id) => setOpenIds((prev) => ({ ...prev, [id]: !isOpen(id) }));

  return (
    <div className="osf-pending">
      <button type="button" className="osf-pending-title" aria-expanded={shown} onClick={() => setShown((v) => !v)}>
        <span>納品待ち {entries.length}件</span>
        <span className="osf-pending-all">{shown ? '閉じる' : '見る'}</span>
      </button>
      {shown && entries.map((entry) => {
        const open = isOpen(entry.id);
        const rest = entry.items.filter((it) => !it.delivered).length;
        return (
          <div key={entry.id} className="osf-pending-card">
            <button type="button" className="osf-pending-head" onClick={() => toggle(entry.id)} aria-expanded={open}>
              <span className="osf-pending-supplier">{entry.supplier_name}</span>
              <span className="osf-pending-date">{formatShortDate(entry.ordered_at)} 発注</span>
              <span className="osf-pending-rest">あと{rest}品</span>
              <span className="osf-pending-caret">{open ? '−' : '＋'}</span>
            </button>
            {open && (
              <>
                {entry.note && <div className="osf-pending-note">{entry.note}</div>}
                {entry.items.map((it, i) => (
                  <label key={i} className={'osf-pending-row' + (it.delivered ? ' osf-done' : '')}>
                    <input
                      type="checkbox"
                      className="osf-check-input"
                      checked={!!it.delivered}
                      onChange={(e) => onToggleDelivered(entry, i, e.target.checked)}
                    />
                    <span className="osf-pending-item">
                      {it.name} × {it.order_qty}
                      {it.order_unit || ''}
                    </span>
                    <span className="osf-pending-state">{it.delivered ? '納品済み' : '未納品'}</span>
                  </label>
                ))}
              </>
            )}
          </div>
        );
      })}
    </div>
  );
}
