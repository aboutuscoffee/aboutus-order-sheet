import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import { clearDeviceCache, resetAndReload } from './lib/reset';
import { reloadIfOutdated } from './lib/fresh';
import './index.css';
import './theme.css';

// 画面が開けなくなったときの逃げ道: 表示の途中でエラーが出たら、リセットして開き直すボタンを出す
class ErrorBoundary extends React.Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div style={{ maxWidth: 420, margin: '20vh auto 0', padding: '0 16px', textAlign: 'center', color: '#2B2723' }}>
        <p style={{ fontSize: 15, fontWeight: 600 }}>画面をうまく開けませんでした</p>
        <p style={{ fontSize: 13, opacity: 0.7, margin: '8px 0 20px' }}>
          この端末に残っている表示の記憶とキャッシュを消して、開き直します。在庫や発注のデータは消えません。
        </p>
        <button
          onClick={resetAndReload}
          style={{ height: 44, padding: '0 20px', border: 'none', borderRadius: 8, background: '#2B2723', color: '#fff', fontSize: 14 }}
        >
          リセットして開き直す
        </button>
        <p style={{ fontSize: 11, opacity: 0.5, marginTop: 16 }}>{String(this.state.error?.message ?? this.state.error)}</p>
      </div>
    );
  }
}

async function start() {
  // アドレスの最後に ?reset を付けて開くと、リセットしてから開く（ボタンまで辿り着けないとき用）
  const params = new URLSearchParams(window.location.search);
  if (params.has('reset')) {
    await clearDeviceCache();
    window.history.replaceState(null, '', window.location.pathname + window.location.hash);
  }

  // ここまで来られたら読み込みは成功しているので、index.html の「一度だけ開き直す」を次に備えて戻す
  try {
    sessionStorage.removeItem('osf-reloaded');
  } catch {
    // 使えなくても困らない
  }

  ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </React.StrictMode>
  );
}

start();
reloadIfOutdated();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') reloadIfOutdated();
});
