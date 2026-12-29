import { useCallback, useEffect, useRef, useState } from 'react';
import {
  fetchAll,
  fetchHistory,
  fetchStockLog,
  fetchWishes,
  createWish,
  updateWish,
  deleteWish,
  fetchSeason,
  saveSeason,
  fetchSheetSettings,
  saveSetting,
  upsertSupplier,
  deleteSupplier,
  upsertItem,
  deleteItem,
  upsertLocation,
  deleteLocation,
  updateItemQty,
  updateHistoryDelivery,
  completeOrder,
  rolloverStock,
  resetSupplierStock,
} from './lib/db';
import { requestOrder, requestPurchase } from './lib/todo';
import { parseRoute, clearRoute } from './lib/route';
import OrderListPage from './components/order/OrderListPage';
import { countedStocks, groupByLocation, redistribute, sumStocks } from './lib/stocks';
import OrderTab from './components/order/OrderTab';
import { withPending } from './lib/pending';
import SettingsTab from './components/order/SettingsTab';
import HistoryTab from './components/order/HistoryTab';
import ProposalsTab from './components/order/ProposalsTab';
import ConfirmDialog from './components/order/ConfirmDialog';
import SheetImportDialog from './components/order/SheetImportDialog';
import SupplierMenu from './components/order/SupplierMenu';
import { formatShortDate, isBelowReorderPoint } from './lib/format';
import { resetAndReload } from './lib/reset';

const QTY_SAVE_DELAY = 500;

const svg = (d) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {d}
  </svg>
);
const ICONS = {
  list: svg(<><path d="M8 6h12M8 12h12M8 18h12" /><path d="M3.5 6h.01M3.5 12h.01M3.5 18h.01" /></>),
  clock: svg(<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>),
  note: svg(<><path d="M5 4h14v16H5z" /><path d="M9 9h6M9 13h6" /></>),
  gear: svg(<><circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" /></>),
  menu: svg(<path d="M3 7h18M3 12h18M3 17h18" />),
};

export default function App() {
  useEffect(() => {
    if ('caches' in window) {
      caches.keys().then(names => Promise.all(names.map(n => caches.delete(n))));
    }
  }, []);

  const [suppliers, setSuppliers] = useState(null);
  const [items, setItems] = useState(null);
  const [locations, setLocations] = useState(null);
  const [history, setHistory] = useState(null);
  const [stockLog, setStockLog] = useState([]);
  const [wishes, setWishes] = useState(null);
  const [season, setSeason] = useState(null);
  const [sheetSettings, setSheetSettings] = useState(null);
  const [error, setError] = useState(null);
  const [route, setRoute] = useState(parseRoute); // Todoのお願いのリンクから直接開くページ（発注リスト・検討）
  const [activeTab, setActiveTab] = useState(() => {
    const r = parseRoute();
    return r?.kind === 'tab' ? r.tab : 'order';
  });
  const [toast, setToast] = useState(null);
  const [confirmState, setConfirmState] = useState(null);
  const [importing, setImporting] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [titleHidden, setTitleHidden] = useState(false); // 発注先の名前がスクロールで隠れたか
  const [selSupplier, setSelSupplier] = useState(() => {
    try {
      return localStorage.getItem('osf-selected-supplier');
    } catch {
      return null;
    }
  });
  // 置き場ごとの表示で選んでいる置き場。null なら発注先ごとの表示
  const [selPlace, setSelPlace] = useState(() => {
    try {
      return localStorage.getItem('osf-selected-place') || null;
    } catch {
      return null;
    }
  });
  const saveTimers = useRef({});
  const itemsRef = useRef(null); // 保存する内容を最新の状態から作るため
  const confirmResolver = useRef(null);

  itemsRef.current = items;

  const askConfirm = useCallback((message, okLabel, options = {}) => {
    return new Promise((resolve) => {
      confirmResolver.current = resolve;
      setConfirmState({ message, okLabel, ...options });
    });
  }, []);

  const resolveConfirm = useCallback((result) => {
    setConfirmState(null);
    confirmResolver.current?.(result);
    confirmResolver.current = null;
  }, []);

  useEffect(() => {
    // 自動実行の取りこぼしがあれば先に補ってから読み込む（失敗しても読み込みは続ける）
    rolloverStock()
      .catch(() => 0)
      .then(() => Promise.all([fetchAll(), fetchHistory(), fetchWishes(), fetchSeason(), fetchSheetSettings(), fetchStockLog()])
      .then(([{ suppliers, items, locations }, history, wishes, season, sheetSettings, stockLog]) => {
        setStockLog(stockLog);
        setSheetSettings(sheetSettings);
        setSuppliers(suppliers);
        setItems(items);
        setLocations(locations);
        setHistory(history);
        setWishes(wishes);
        setSeason(season);
      }))
      .catch((e) => setError(e.message));
  }, []);

  const showToast = useCallback((text, isError = false) => {
    setToast({ text, isError });
    setTimeout(() => setToast(null), 2500);
  }, []);

  const onQtyChange = useCallback((itemId, field, value) => {
    // 在庫は空欄（未入力）にできる。発注数は空欄なら0
    const num = value === '' ? (field === 'stock_qty' ? null : 0) : Math.max(0, Number(value));
    // 在庫を入れたら、数えた日時も一緒に残す（画面の「✓ 12/29」）
    const fields = field === 'stock_qty' ? { stock_qty: num, stock_counted_at: num == null ? null : new Date().toISOString() } : { [field]: num };
    setItems((prev) => prev.map((it) => (it.id === itemId ? { ...it, ...fields } : it)));

    clearTimeout(saveTimers.current[itemId + field]);
    saveTimers.current[itemId + field] = setTimeout(() => {
      updateItemQty(itemId, fields).catch((e) => showToast(e.message, true));
    }, QTY_SAVE_DELAY);
  }, [showToast]);

  // patch は { location_id } または { extra_location_ids }（変更した項目だけ）。
  // 置き場が2か所以上になる/なくなるときは、在庫の内訳（location_stocks）も合計を保ったまま振り分ける
  const onChangeLocation = useCallback((itemId, patch) => {
    const item = itemsRef.current?.find((it) => it.id === itemId);
    if (!item) return;
    const full = { ...patch, ...redistribute(item, patch) };
    setItems((prev) => prev.map((it) => (it.id === itemId ? { ...it, ...full } : it)));
    updateItemQty(itemId, full).catch((e) => showToast(e.message, true));
  }, [showToast]);

  // 2か所以上に置き場がある商品の、特定の置き場の在庫を入力したとき。stock_qty はその合計にする
  const onLocationStockChange = useCallback((itemId, locationId, value) => {
    const item = itemsRef.current?.find((it) => it.id === itemId);
    if (!item) return;
    // 空欄にしたら「この置き場はまだ数えていない」に戻す。どこも数えていなければ在庫そのものを空欄にする
    const map = { ...countedStocks(item), [locationId]: Math.max(0, Number(value)) };
    if (value === '') delete map[locationId];
    const counted = Object.keys(map).length > 0;
    const full = {
      location_stocks: map,
      stock_qty: counted ? sumStocks(map) : null,
      stock_counted_at: counted ? new Date().toISOString() : null,
    };
    setItems((prev) => prev.map((it) => (it.id === itemId ? { ...it, ...full } : it)));

    clearTimeout(saveTimers.current[`${itemId}:locstock`]);
    saveTimers.current[`${itemId}:locstock`] = setTimeout(() => {
      updateItemQty(itemId, full).catch((e) => showToast(e.message, true));
    }, QTY_SAVE_DELAY);
  }, [showToast]);

  // 商品ごとの備考（発注しない理由など）。空にすると消える。保存できなかったら元の表示に戻す
  const onMemoSave = useCallback((itemId, text) => {
    const item = itemsRef.current?.find((it) => it.id === itemId);
    if (!item) return;
    const apply = (fields) => setItems((prev) => prev.map((it) => (it.id === itemId ? { ...it, ...fields } : it)));
    const fields = { order_memo: text || null, order_memo_at: text ? new Date().toISOString() : null };
    apply(fields);
    updateItemQty(itemId, fields).catch((e) => {
      apply({ order_memo: item.order_memo ?? null, order_memo_at: item.order_memo_at ?? null });
      showToast(/order_memo/.test(e.message) ? '備考の準備（SQLの実行）がまだです' : e.message, true);
    });
  }, [showToast]);

  // 発注済みにする: 確認（備考は任意）のうえ、履歴に保存して発注数をリセットする
  const onCompleteOrder = useCallback(async (supplier, supplierItems) => {
    const ordered = supplierItems.filter((it) => (it.order_qty || 0) > 0);
    if (ordered.length === 0) return;
    const answer = await askConfirm(
      `${supplier.name} を発注済みにします。履歴に保存し、発注数をリセットします。`,
      '発注済みにする',
      { withInput: true, inputOptional: true, inputPlaceholder: '備考（任意）' }
    );
    if (!answer) return;
    try {
      const saved = await completeOrder(supplier, ordered, answer.value);
      const ids = new Set(ordered.map((it) => it.id));
      setItems((prev) => prev.map((it) => (ids.has(it.id) ? { ...it, order_qty: 0, stock_checked: false } : it)));
      setHistory((prev) => [saved, ...prev]);
      showToast('発注済みにしました');
    } catch (e) {
      showToast(e.message, true);
    }
  }, [showToast, askConfirm]);

  const onResetStock = useCallback(async (supplier) => {
    const ok = await askConfirm(
      `${supplier.name} の在庫をすべて「未入力」に戻します。\n今の数は前回の在庫として記録します。元には戻せません。`,
      'リセットする'
    );
    if (!ok) return;
    try {
      await resetSupplierStock(supplier.id);
      const [all, log] = await Promise.all([fetchAll(), fetchStockLog()]);
      setSuppliers(all.suppliers);
      setItems(all.items);
      setStockLog(log);
      showToast('在庫をリセットしました');
    } catch (e) {
      showToast(e.message, true);
    }
  }, [showToast, askConfirm]);

  // 在庫・発注の単位（商品ごと）。選んだらすぐ保存する
  const onUnitChange = useCallback((itemId, field, value) => {
    setItems((prev) => prev.map((it) => (it.id === itemId ? { ...it, [field]: value } : it)));
    updateItemQty(itemId, { [field]: value }).catch((e) => showToast(e.message, true));
  }, [showToast]);


  // エラーはダイアログ側でそのまま表示するので、ここでは握りつぶさず投げる
  const onRequestOrder = useCallback(async (params) => {
    await requestOrder(params);
    showToast(`${params.toStaff.name}さんに発注をお願いしました`);
  }, [showToast]);

  const onToggleDelivered = useCallback(async (entry, itemIndex, delivered) => {
    // 届いた日時も残す（出数は、届いたあとの回に入れる）
    const nextItems = entry.items.map((it, i) =>
      i === itemIndex ? { ...it, delivered, delivered_at: delivered ? new Date().toISOString() : null } : it
    );
    const allDelivered = nextItems.every((it) => it.delivered);
    setHistory((prev) => prev.map((h) => (h.id === entry.id ? { ...h, items: nextItems, all_delivered: allDelivered } : h)));
    try {
      await updateHistoryDelivery(entry.id, nextItems);
    } catch (e) {
      setHistory((prev) => prev.map((h) => (h.id === entry.id ? entry : h)));
      showToast(e.message, true);
    }
  }, [showToast]);

  // シートから取り込んだ在庫を反映する。updates=在庫を書き換えるもの、recordOnly=すでに同じ値で記録だけ更新するもの
  const onApplySheetImport = useCallback(async (updates, recordOnly) => {
    for (const u of updates) {
      await updateItemQty(u.id, {
        stock_qty: u.stock_qty,
        sheet_stock: u.sheet_stock,
        stock_counted_at: u.stock_counted_at,
        ...(u.location_stocks ? { location_stocks: u.location_stocks } : {}),
      });
    }
    for (const r of recordOnly) await updateItemQty(r.id, { sheet_stock: r.sheet_stock });
    const now = new Date().toISOString();
    await saveSetting('sheet_last_import', now);
    const byId = new Map([...updates, ...recordOnly].map((u) => [u.id, u]));
    setItems((prev) => prev.map((it) => (byId.has(it.id) ? { ...it, ...byId.get(it.id) } : it)));
    setSheetSettings((prev) => ({ ...prev, sheet_last_import: now }));
    showToast(updates.length > 0 ? `${updates.length}件の在庫を取り込みました` : '取り込みの記録を更新しました');
  }, [showToast]);

  const onChangeSeason = useCallback(async (next) => {
    const prev = season;
    setSeason(next);
    try {
      await saveSeason(next);
    } catch (e) {
      setSeason(prev);
      showToast(e.message, true);
    }
  }, [season, showToast]);

  const putWish = useCallback((saved) => {
    setWishes((prev) => (prev.some((w) => w.id === saved.id) ? prev.map((w) => (w.id === saved.id ? saved : w)) : [saved, ...prev]));
  }, []);

  // お願いする人が決まっていれば、Todoアプリに依頼を作ってから「誰にお願いしたか」を記録する
  const assignWish = useCallback(async (wish, fromStaff, toStaff) => {
    try {
      await requestPurchase({ wish, fromStaff, toStaff });
    } catch (e) {
      showToast(`Todoへの依頼ができませんでした：${e.message}`, true);
      return false;
    }
    try {
      putWish(await updateWish(wish.id, { requested_by: fromStaff.name, assigned_to_key: toStaff.key, assigned_to_name: toStaff.name }));
      showToast(`${toStaff.name}さんのTodoに依頼しました`);
    } catch (e) {
      showToast(e.message, true);
    }
    return true;
  }, [putWish, showToast]);

  const onCreateWish = useCallback(async (fields, fromStaff, toStaff) => {
    let saved;
    try {
      saved = await createWish({ ...fields, requested_by: fromStaff.name });
    } catch (e) {
      showToast(e.message, true);
      return false;
    }
    putWish(saved);
    await assignWish(saved, fromStaff, toStaff);
    return true;
  }, [putWish, assignWish, showToast]);

  const onUpdateWish = useCallback(async (id, fields) => {
    try {
      putWish(await updateWish(id, fields));
      return true;
    } catch (e) {
      showToast(e.message, true);
      return false;
    }
  }, [putWish, showToast]);

  const onDeleteWish = useCallback(async (wish) => {
    if (!(await askConfirm(`「${wish.name}」を削除しますか？\n買ってほしい物リストからも消えます。`, '削除する'))) return;
    try {
      await deleteWish(wish.id);
      setWishes((prev) => prev.filter((w) => w.id !== wish.id));
    } catch (e) {
      showToast(e.message, true);
    }
  }, [showToast, askConfirm]);

  const onSaveSupplier = useCallback(async (supplier) => {
    try {
      const saved = await upsertSupplier(supplier);
      setSuppliers((prev) => {
        const exists = prev.some((s) => s.id === saved.id);
        return exists ? prev.map((s) => (s.id === saved.id ? saved : s)) : [...prev, saved];
      });
    } catch (e) {
      showToast(e.message, true);
    }
  }, [showToast]);

  const onDeleteSupplier = useCallback(async (id) => {
    if (!(await askConfirm('この発注先を削除しますか？紐づく商品も削除されます。', '削除する'))) return;
    try {
      await deleteSupplier(id);
      setSuppliers((prev) => prev.filter((s) => s.id !== id));
      setItems((prev) => prev.filter((it) => it.supplier_id !== id));
    } catch (e) {
      showToast(e.message, true);
    }
  }, [showToast, askConfirm]);

  const onSaveItem = useCallback(async (item) => {
    try {
      const saved = await upsertItem(item);
      setItems((prev) => {
        const exists = prev.some((it) => it.id === saved.id);
        return exists ? prev.map((it) => (it.id === saved.id ? saved : it)) : [...prev, saved];
      });
    } catch (e) {
      showToast(e.message, true);
    }
  }, [showToast]);

  const onDeleteItem = useCallback(async (id) => {
    if (!(await askConfirm('この商品を削除しますか？', '削除する'))) return;
    try {
      await deleteItem(id);
      setItems((prev) => prev.filter((it) => it.id !== id));
    } catch (e) {
      showToast(e.message, true);
    }
  }, [showToast, askConfirm]);

  const onSaveLocation = useCallback(async (location) => {
    try {
      const saved = await upsertLocation(location);
      setLocations((prev) => {
        const exists = prev.some((l) => l.id === saved.id);
        return exists ? prev.map((l) => (l.id === saved.id ? saved : l)) : [...prev, saved];
      });
    } catch (e) {
      showToast(e.message, true);
    }
  }, [showToast]);

  const onDeleteLocation = useCallback(async (id) => {
    if (!(await askConfirm('この置き場を削除しますか？商品の置き場は「未設定」に戻ります。', '削除する'))) return;
    try {
      await deleteLocation(id);
      setLocations((prev) => prev.filter((l) => l.id !== id));
      setItems((prev) => prev.map((it) => (it.location_id === id ? { ...it, location_id: null } : it)));
    } catch (e) {
      showToast(e.message, true);
    }
  }, [showToast, askConfirm]);

  // アドレスの「#」以降が変わったら、開くページを切り替える
  useEffect(() => {
    const onHash = () => {
      const r = parseRoute();
      setRoute(r);
      if (r?.kind === 'tab') setActiveTab(r.tab);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // 発注先の名前が上に隠れたら、代わりに一番上の帯に名前を出す
  useEffect(() => {
    const onScroll = () => {
      const title = document.querySelector('.osf-card-title');
      const header = document.querySelector('.osf-header');
      setTitleHidden(!!title && !!header && title.getBoundingClientRect().bottom < header.getBoundingClientRect().bottom);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [activeTab, route, selSupplier, selPlace]);

  const openApp = () => {
    clearRoute();
    setRoute(null);
    setActiveTab('order');
    window.scrollTo(0, 0);
  };

  const changeTab = (tab) => {
    if (route) {
      clearRoute();
      setRoute(null);
    }
    // 買ってほしい物リスト側で追加・変更されたものも見えるように、開くたびに読み直す
    if (tab === 'proposals') fetchWishes().then(setWishes).catch((e) => showToast(e.message, true));
    setActiveTab(tab);
    setToast(null);
  };

  if (error) {
    return <div id="osf-app"><div className="osf-body"><div className="osf-inline-err">読み込みエラー：{error}</div></div></div>;
  }
  if (!suppliers || !items || !locations || !history || !wishes || !season || !sheetSettings) {
    return <div id="osf-app"><div className="osf-loading">読み込み中…</div></div>;
  }

  const openWishCount = wishes.filter((w) => w.status === 'requested').length;
  const isList = route?.kind === 'list';
  const supplierNames = Object.fromEntries(suppliers.map((s) => [s.id, s.name]));

  const NAV = [
    { key: 'order', label: '発注表', icon: ICONS.list },
    { key: 'history', label: '履歴', icon: ICONS.clock },
    { key: 'proposals', label: '検討', icon: ICONS.note, badge: openWishCount },
    { key: 'settings', label: '設定', icon: ICONS.gear },
  ];

  // アプリ全体のキャッシュと表示の記憶を消して開き直す（タブが開かない・表示がおかしいとき用）
  const onClearCache = async () => {
    const ok = await askConfirm(
      'この端末に残っているキャッシュと表示の記憶を消して、最新の状態で開き直します。在庫や発注のデータは消えません。',
      'クリアして開き直す'
    );
    if (ok) resetAndReload();
  };

  const choosePlace = (id) => {
    setSelPlace(id);
    try {
      if (id) localStorage.setItem('osf-selected-place', id);
      else localStorage.removeItem('osf-selected-place');
    } catch {
      // 記憶できなくても切り替えは動くので無視する
    }
  };
  const onSelectPlace = (id) => {
    setMenuOpen(false);
    if (activeTab !== 'order') changeTab('order');
    choosePlace(id);
    window.scrollTo(0, 0);
  };
  const onSelectSupplier = (id) => {
    choosePlace(null);
    setMenuOpen(false);
    if (activeTab !== 'order') changeTab('order');
    setSelSupplier(id);
    window.scrollTo(0, 0);
    try {
      localStorage.setItem('osf-selected-supplier', id);
    } catch {
      // 記憶できなくても切り替えは動くので無視する
    }
  };
  const activeSupplier = suppliers.find((s) => s.id === selSupplier) ?? suppliers[0];
  const itemsWithPending = withPending(items, history, stockLog);
  const places = groupByLocation(itemsWithPending, locations);
  const activePlace = places.find((p) => p.id === selPlace) ?? null;
  const menuEntry = (id, name, own) => ({
    id,
    name,
    below: own.filter((it) => isBelowReorderPoint(it, season)).length,
    ordering: own.filter((it) => (it.order_qty || 0) > 0).length,
  });
  const menuSuppliers = suppliers.map((s) => menuEntry(s.id, s.name, itemsWithPending.filter((it) => it.supplier_id === s.id)));
  const menuPlaces = places.map((p) => menuEntry(p.id, p.name, p.items));
  const shownName = activePlace?.name ?? activeSupplier?.name;
  const showsBrand = !isList && activeTab === 'order';

  return (
    <div id="osf-app">
      <header className="osf-header">
        {!isList && (
          <button type="button" className="osf-menu-btn" aria-label="発注先・置き場を選ぶ" aria-haspopup="dialog" onClick={() => setMenuOpen(true)}>
            {ICONS.menu}
          </button>
        )}
        {showsBrand ? (
          <h1 className={titleHidden ? '' : 'brand'}>{titleHidden && shownName ? shownName : 'ABOUT US'}</h1>
        ) : (
          <h1>{isList ? '発注リスト' : NAV.find((n) => n.key === activeTab).label}</h1>
        )}
      </header>

      {menuOpen && (
        <SupplierMenu
          suppliers={menuSuppliers}
          places={menuPlaces}
          activeId={activeTab === 'order' && !activePlace ? activeSupplier?.id : null}
          activePlaceId={activeTab === 'order' ? activePlace?.id : null}
          onSelect={onSelectSupplier}
          onSelectPlace={onSelectPlace}
          onClose={() => setMenuOpen(false)}
          season={season}
          onChangeSeason={onChangeSeason}
          onImport={sheetSettings.sheet_id ? () => { setMenuOpen(false); setImporting(true); } : null}
          onRefresh={() => { setMenuOpen(false); onClearCache(); }}
        />
      )}

      {toast && <div className={'osf-toast' + (toast.isError ? ' err' : '')}>{toast.text}</div>}

      <main className={'osf-body' + (isList ? ' osf-body-list' : activeTab === 'order' ? ' osf-body-order' : '')}>
        {isList && (
          <OrderListPage
            supplierId={route.supplierId}
            suppliers={suppliers}
            items={items}
            history={history}
            onCompleteOrder={onCompleteOrder}
            onOpenApp={openApp}
            onOpenSupplier={(id) => {
              window.location.hash = `#/list/${id}`;
            }}
          />
        )}
        {!isList && activeTab === 'order' && (
          <OrderTab
            stockLog={stockLog}
            suppliers={suppliers}
            selectedSupplierId={selSupplier}
            place={activePlace}
            items={itemsWithPending}
            locations={locations}
            history={history}
            season={season}
            onChangeLocation={onChangeLocation}
            onMemoSave={onMemoSave}
            onLocationStockChange={onLocationStockChange}
            onQtyChange={onQtyChange}
            onUnitChange={onUnitChange}
            onCompleteOrder={onCompleteOrder}
            onRequestOrder={onRequestOrder}
            onResetStock={onResetStock}
            onToggleDelivered={onToggleDelivered}
          />
        )}
        {!isList && activeTab === 'history' && <HistoryTab history={history} />}
        {!isList && activeTab === 'proposals' && (
          <ProposalsTab wishes={wishes} onCreate={onCreateWish} onUpdate={onUpdateWish} onAssign={assignWish} onDelete={onDeleteWish} />
        )}
        {!isList && activeTab === 'settings' && (
          <SettingsTab
            suppliers={suppliers}
            items={items}
            locations={locations}
            onSaveSupplier={onSaveSupplier}
            onDeleteSupplier={onDeleteSupplier}
            onSaveItem={onSaveItem}
            onDeleteItem={onDeleteItem}
            onSaveLocation={onSaveLocation}
            onDeleteLocation={onDeleteLocation}
          />
        )}
      </main>

      {!isList && (
      <nav className="osf-nav" aria-label="メニュー">
        {NAV.map((n) => (
          <button key={n.key} className={'osf-nav-btn' + (activeTab === n.key ? ' active' : '')} onClick={() => changeTab(n.key)}>
            <span className="osf-nav-icon">
              {n.icon}
              {n.badge > 0 && <em>{n.badge}</em>}
            </span>
            <span>{n.label}</span>
          </button>
        ))}
      </nav>
      )}

      {importing && (
        <SheetImportDialog
          sheetId={sheetSettings.sheet_id}
          lastImport={sheetSettings.sheet_last_import ? formatShortDate(sheetSettings.sheet_last_import) : null}
          items={items}
          supplierNames={supplierNames}
          onApply={onApplySheetImport}
          onClose={() => setImporting(false)}
        />
      )}
      <ConfirmDialog confirm={confirmState} onResolve={resolveConfirm} />
    </div>
  );
}
