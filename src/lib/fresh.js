// ホーム画面から開くと古い版を持ち続けやすいので、新しい版が出ていたら自動で開き直す。
import { reloadFresh } from './reset';

// 今開いている版のJSファイル名（ビルドごとに変わる）
const currentBundle = () => document.querySelector('script[type="module"][src*="/assets/"]')?.getAttribute('src') ?? null;

export async function reloadIfOutdated() {
  const mine = currentBundle();
  if (!mine) return; // 開発中（ビルド前）は比べられない
  try {
    const res = await fetch(`${window.location.pathname}?check=${Date.now()}`, { cache: 'no-store' });
    const latest = (await res.text()).match(/\/assets\/index-[^"']+\.js/)?.[0];
    if (!latest || mine.endsWith(latest)) return;
    // 入力の途中では開き直さない（次に開いたときに反映する）
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
    // 配信の反映待ちで繰り返し開き直さないよう、1分に1回まで
    if (Date.now() - Number(sessionStorage.getItem('osf-updated-at') || 0) < 60_000) return;
    sessionStorage.setItem('osf-updated-at', String(Date.now()));
    reloadFresh();
  } catch {
    // オフラインなどで確認できないときは今の版のまま
  }
}
