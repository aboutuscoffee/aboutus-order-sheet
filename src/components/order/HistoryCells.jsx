import { shortDate, usageText, trendOf } from '../../lib/stockHistory';
import { usageOf } from '../../lib/format';

// 過去2回と今回の、出数と発注数。商品名をタップして開いた中に出す
export default function HistoryCells({ item, dates, cells }) {
  const usage = usageOf(item);
  const trend = trendOf(usage, cells[cells.length - 1]?.usage);
  const ordered = Number(item.cycle_order_qty || 0);
  return (
    <table className="osf-hist">
      <thead>
        <tr>
          <td />
          {dates.map((d) => (
            <th key={d} scope="col">{shortDate(d)}</th>
          ))}
          <th scope="col">今回</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <th scope="row">出数</th>
          {cells.map((c, i) => (
            <td key={i}>{usageText(c.usage)}</td>
          ))}
          <td className={trend ?? ''}>
            {usageText(usage)}
            {trend && <i>{trend === 'up' ? '▲' : '▼'}</i>}
          </td>
        </tr>
        <tr>
          <th scope="row">発注</th>
          {cells.map((c, i) => (
            <td key={i}>{c.ordered ?? '−'}</td>
          ))}
          <td>{ordered > 0 ? ordered : '−'}</td>
        </tr>
      </tbody>
    </table>
  );
}
