import { useState } from 'react';
// 折りたたみの開閉は端末ごとに記憶する。何も記憶がないグループは「閉じた状態」から始める
const KEY = 'osf-expanded-groups';

function load() {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}');
  } catch {
    return {};
  }
}

export function useExpandedGroups() {
  const [expanded, setExpanded] = useState(load);
  const toggle = (id) =>
    setExpanded((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(KEY, JSON.stringify(next));
      } catch {
        // 記憶できなくても開閉は動くので無視する
      }
      return next;
    });
  return [expanded, toggle];
}

// 商品を「グループなし」と、グループ名ごとのまとまりに分ける（グループは最初に出てきた順）
export function splitByGroup(items) {
  const plain = [];
  const groups = [];
  const index = new Map();
  for (const it of items) {
    if (!it.item_group) {
      plain.push(it);
      continue;
    }
    if (!index.has(it.item_group)) {
      index.set(it.item_group, groups.length);
      groups.push({ name: it.item_group, items: [] });
    }
    groups[index.get(it.item_group)].items.push(it);
  }
  return { plain, groups };
}

// 折りたたんでいても発注する商品を見落とさないよう、見出しに「発注する品数」を青い丸の数字で出す
// （要発注の表示は、開いた中の商品の枠にだけ出す）
// columns: 置き場の見出しのとき、開いていれば右側に「在庫」「発注」の列の名前を出す
export function GroupHeader({ group, expanded, onToggle, columns }) {
  const ordering = group.items.filter((it) => (it.order_qty || 0) > 0).length;
  return (
    <button type="button" className={'osf-group-head' + (columns ? ' place' : '')} onClick={onToggle} aria-expanded={expanded}>
      <span className="osf-group-caret">{expanded ? '−' : '＋'}</span>
      <span className="osf-group-name">{group.name}</span>
      <span className="osf-group-count">{group.items.length}品</span>
      {ordering > 0 && (
        <span className="osf-group-ordering" title={`発注 ${ordering}品`} aria-label={`発注 ${ordering}品`}>
          {ordering}
        </span>
      )}
      {columns && expanded && (
        <span className="osf-group-cols" aria-hidden="true">
          <span>在庫</span>
          <span>発注</span>
        </span>
      )}
    </button>
  );
}

// 商品行（renderRow）を、グループなし→グループごと（見出し＋開いているときだけ中身）の順に並べる
// openAll: 「まだの商品だけ」のとき、閉じたグループの中の数え残しも見えるように全部開く
export function GroupedRows({ items, cardId, season, renderRow, openAll }) {
  const [expanded, toggle] = useExpandedGroups();
  const { plain, groups } = splitByGroup(items);
  return (
    <>
      {plain.map(renderRow)}
      {groups.map((g) => {
        const id = `${cardId}|${g.name}`;
        const open = openAll || !!expanded[id];
        return (
          <div key={id}>
            <GroupHeader group={g} expanded={open} onToggle={() => toggle(id)} season={season} />
            {open && g.items.map(renderRow)}
          </div>
        );
      })}
    </>
  );
}

// 発注先カードの中の「置き場ごとのまとまり」。こちらは最初は開いていて、閉じた状態を端末に記憶する
const LOC_KEY = 'osf-collapsed-locations';

export function useCollapsedSections() {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(LOC_KEY) ?? '{}');
    } catch {
      return {};
    }
  });
  const toggle = (id) =>
    setCollapsed((prev) => {
      const next = { ...prev, [id]: !prev[id] };
      try {
        localStorage.setItem(LOC_KEY, JSON.stringify(next));
      } catch {
        // 記憶できなくても開閉は動くので無視する
      }
      return next;
    });
  return [collapsed, toggle];
}
