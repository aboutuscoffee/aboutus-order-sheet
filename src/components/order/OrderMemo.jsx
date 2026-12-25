import { useEffect, useRef, useState } from 'react';

// よく使う備考。押すとすぐ保存される
const PRESETS = ['欠品中', '送料のため見送り', '次回まとめて発注'];

// 「12/25」の形。書いた日がわかると、古い備考に気づける
export function memoDate(iso) {
  return iso ? new Date(iso).toLocaleDateString('ja-JP', { month: 'numeric', day: 'numeric' }) : '';
}

// 商品ごとの備考の入力欄。欄から離れたとき（またはEnter）に保存する
export default function OrderMemo({ item, onSave, autoFocus }) {
  const saved = item.order_memo ?? '';
  const [text, setText] = useState(saved);
  const inputRef = useRef(null);

  useEffect(() => setText(saved), [saved]);
  useEffect(() => {
    if (autoFocus) inputRef.current?.focus();
  }, [autoFocus]);

  const commit = (value) => {
    const next = value.trim();
    setText(next);
    if (next !== saved) onSave(item.id, next);
  };

  return (
    <div className="osf-memo">
      <div className="osf-memo-row">
        <input
          ref={inputRef}
          value={text}
          maxLength={60}
          enterKeyHint="done"
          aria-label={`${item.name}の備考`}
          placeholder="備考（欠品中、送料のため見送り など）"
          onChange={(e) => setText(e.target.value)}
          onBlur={() => commit(text)}
          onKeyDown={(e) => e.key === 'Enter' && !e.nativeEvent.isComposing && e.target.blur()}
        />
        {/* 押した瞬間に入力欄から離れて途中の文字が保存されないよう、フォーカスは移さない */}
        {text && (
          <button type="button" className="osf-memo-clear" onPointerDown={(e) => e.preventDefault()} onMouseDown={(e) => e.preventDefault()} onClick={() => commit('')}>
            消す
          </button>
        )}
      </div>
      <div className="osf-memo-presets">
        {PRESETS.map((p) => (
          <button
            key={p}
            type="button"
            className={saved === p ? 'on' : ''}
            aria-pressed={saved === p}
            onPointerDown={(e) => e.preventDefault()}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => commit(p)}
          >
            {p}
          </button>
        ))}
      </div>
    </div>
  );
}
