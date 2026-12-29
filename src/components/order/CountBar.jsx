// 数え終わっていない品数と、「まだの商品だけ」の切り替え
export default function CountBar({ count }) {
  const { total, left, filtering, toggle } = count;
  if (total === 0) return null;
  return (
    <div className="osf-count">
      <span>{left > 0 ? <>まだ <b>{left}</b>品<small> / {total}品</small></> : `✓ ${total}品 数え終わりました`}</span>
      {(left > 0 || filtering) && (
        <button type="button" className={filtering ? 'on' : ''} aria-pressed={filtering} onClick={toggle}>
          {filtering ? '全部見る' : 'まだの商品だけ'}
        </button>
      )}
    </div>
  );
}
