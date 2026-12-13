// この端末に残っている表示の記憶やキャッシュを消して、最新の状態で開き直す。
// 在庫・発注数などのデータはSupabaseにあるので消えない。
// 依頼する人・お願いする人の名前の記憶だけは残す（毎回選び直すのは手間なので）。
const KEEP_KEYS = ['osf-request-from', 'osf-wish-to'];

export async function clearDeviceCache() {
  try {
    Object.keys(localStorage)
      .filter((k) => k.startsWith('osf-') && !KEEP_KEYS.includes(k))
      .forEach((k) => localStorage.removeItem(k));
  } catch {
    // 端末の保存が使えない場合は消すものもない
  }
  try {
    sessionStorage.clear();
  } catch {
    // 同上
  }
  try {
    if ('caches' in window) {
      const names = await caches.keys();
      await Promise.all(names.map((n) => caches.delete(n)));
    }
    if (navigator.serviceWorker) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }
  } catch {
    // キャッシュの仕組みがないブラウザでは何もしない
  }
}

// キャッシュされた古いページを避けるため、毎回違うアドレスで開き直す
export function reloadFresh() {
  window.location.replace(`${window.location.pathname}?v=${Date.now()}${window.location.hash}`);
}

export async function resetAndReload() {
  await clearDeviceCache();
  reloadFresh();
}
