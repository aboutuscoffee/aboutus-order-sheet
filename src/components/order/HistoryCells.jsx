import { shortDate, usageText, trendOf } from '../../lib/stockHistory';
import { usageOf } from '../../lib/format';

// 列の見出し（発注先カードに一度だけ出す）
export function HistoryHead({ dates }) {
  return (
    <div className="osf-hist-head">
      <span className="osf-hist-legend">上＝出数　発＝発注数</span>
      {dates.map((d) => (
        <span key={d} className="osf-hist-cell">{shortDate(d)}</span>
      ))}
      <span className="osf-hist-cell now">今回</span>
    </div>
  );
}

export default function HistoryCells({ item, cells }) {
  const usage = usageOf(item);
  const trend = trendOf(usage, cells[cells.length - 1]?.usage);
  const ordered = Number(item.cycle_order_qty || 0);
  return (
    <div className="osf-hist">
      {cells.map((c, i) => (
        <span key={i} className="osf-hist-cell">
          <span>{usageText(c.usage)}</span>
          <small>{c.ordered == null ? '−' : `発${c.ordered}`}</small>
        </span>
      ))}
      <span className="osf-hist-cell now">
        <span className={trend ?? ''}>
          {usageText(usage)}
          {trend && <i>{trend === 'up' ? '▲' : '▼'}</i>}
        </span>
        <small>{ordered > 0 ? `発${ordered}` : '−'}</small>
      </span>
    </div>
  );
}
