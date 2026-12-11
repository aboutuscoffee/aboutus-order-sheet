// アドレスの「#」以降で、開くページを決める（Todoのお願いから、そのページに直接飛べるようにする）
//   #/list            … 発注リスト（発注する物がある発注先の一覧）
//   #/list/<発注先ID> … その発注先の発注リスト
//   #/proposals       … 検討タブ
export function parseRoute() {
  const h = (typeof window !== 'undefined' ? window.location.hash : '') || '';
  const m = h.match(/^#\/list(?:\/([0-9a-fA-F-]+))?\/?$/);
  if (m) return { kind: 'list', supplierId: m[1] ?? null };
  if (/^#\/proposals\/?$/.test(h)) return { kind: 'tab', tab: 'proposals' };
  return null;
}

export const APP_URL = 'https://aboutuscoffee.github.io/aboutus-order-sheet/';
export const listUrl = (supplierId) => `${APP_URL}#/list/${supplierId}`;
export const proposalsUrl = () => `${APP_URL}#/proposals`;

// アドレスの「#」以降を消して、普通の画面に戻る
export function clearRoute() {
  try {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  } catch {
    window.location.hash = '';
  }
}
