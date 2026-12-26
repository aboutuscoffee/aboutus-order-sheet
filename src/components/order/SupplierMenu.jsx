import { useEffect, useRef, useState } from 'react';
import { SEASONS } from '../../lib/constants';

// 左上の三本線から開くメニュー。発注先・置き場の切り替えと、たまに使う操作（季節・シート取込・開き直し）をまとめる
// suppliers・places: [{ id, name, below(要発注の件数), ordering(発注数が入っている品数) }]
export default function SupplierMenu({ suppliers, places, activeId, activePlaceId, onSelect, onSelectPlace, onClose, season, onChangeSeason, onImport, onRefresh }) {
  const [kind, setKind] = useState(activePlaceId ? 'place' : 'supplier');
  const list = kind === 'place' ? places : suppliers;
  const current = kind === 'place' ? activePlaceId : activeId;
  const closeRef = useRef(null);
  const activeRef = useRef(null);

  useEffect(() => {
    const opener = document.activeElement;
    closeRef.current?.focus({ preventScroll: true });
    activeRef.current?.scrollIntoView?.({ block: 'nearest' });
    const onKey = (e) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden'; // 後ろの画面が一緒に動かないようにする
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = before;
      opener?.focus?.({ preventScroll: true });
    };
    // 開いたときに一度だけ行う
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="osf-menu" onClick={onClose}>
      <div className="osf-menu-panel" role="dialog" aria-modal="true" aria-label="メニュー" onClick={(e) => e.stopPropagation()}>
        <button ref={closeRef} type="button" className="osf-menu-close" aria-label="閉じる" onClick={onClose}>
          ×
        </button>

        {places.length > 0 && (
          <div className="osf-menu-season osf-menu-kind" role="group" aria-label="一覧の切り替え">
            {[['supplier', '発注先'], ['place', '置き場']].map(([k, label]) => (
              <button key={k} type="button" className={kind === k ? 'active' : ''} aria-pressed={kind === k} onClick={() => setKind(k)}>
                {label}
              </button>
            ))}
          </div>
        )}
        {list.map((s) => (
          <button
            key={s.id}
            ref={s.id === current ? activeRef : null}
            type="button"
            className={'osf-menu-item' + (s.id === current ? ' active' : '')}
            aria-current={s.id === current}
            onClick={() => (kind === 'place' ? onSelectPlace(s.id) : onSelect(s.id))}
          >
            <span className="osf-menu-name">{s.name}</span>
            {s.ordering > 0 && <span className="osf-menu-ordering" aria-label={`発注 ${s.ordering}品`}>{s.ordering}</span>}
            {s.below > 0 && <span className="osf-menu-below" aria-label={`要発注 ${s.below}品`}>{s.below}</span>}
          </button>
        ))}
        <div className="osf-menu-legend">
          <i className="below" />要発注の品数　<i className="ordering" />発注する品数
        </div>

        <div className="osf-menu-title">発注目安の季節</div>
        <div className="osf-menu-season" role="group" aria-label="発注目安の季節">
          {SEASONS.map((s) => (
            <button
              key={s.key}
              type="button"
              className={season === s.key ? 'active' : ''}
              aria-pressed={season === s.key}
              onClick={() => season !== s.key && onChangeSeason(s.key)}
            >
              {s.label}
            </button>
          ))}
        </div>

        <div className="osf-menu-foot">
          {onImport && <button type="button" onClick={onImport}>シート取込</button>}
          <button type="button" onClick={onRefresh}>キャッシュをクリア</button>
        </div>
      </div>
    </div>
  );
}
