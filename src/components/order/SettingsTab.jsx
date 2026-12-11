import { useMemo, useState } from 'react';
import LocationEditor from './LocationEditor';
import { WEEKDAYS, checkDaysLabel, yen } from '../../lib/format';
import { resetAndReload } from '../../lib/reset';

function numOrNull(v) {
  return v === '' ? null : Number(v);
}

// よく使う単位（商品に使われている単位もあわせて選択肢に出す）
const UNIT_PRESETS = ['個', '本', '袋', '箱', 'ケース', 'パック', 'セット', 'ロット', 'ロール', 'ブロック', 'kg', 'g', 'L', 'ml', '枚', '缶', '冊', '束'];
const OTHER = '__other__';

// 検索用に、全角・半角・大文字小文字をそろえる
const norm = (t) => String(t ?? '').normalize('NFKC').toLowerCase();

// 選択肢から選ぶドロップダウン。「その他（入力）」を選ぶと、その場で自由に入力できる
function SelectOrType({ value, onChange, options, emptyLabel = '未設定', otherLabel = 'その他（入力）', placeholder }) {
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState('');
  const list = value && !options.includes(value) ? [value, ...options] : options;

  if (typing) {
    const done = () => {
      const t = text.trim();
      if (t) onChange(t);
      setTyping(false);
      setText('');
    };
    return (
      <div className="osf-typing">
        <input autoFocus value={text} placeholder={placeholder} maxLength={12} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && done()} />
        <button type="button" className="osf-mini-btn osf-primary" onClick={done}>
          決定
        </button>
        <button type="button" className="osf-mini-btn" onClick={() => setTyping(false)}>
          やめる
        </button>
      </div>
    );
  }
  return (
    <select
      value={value ?? ''}
      onChange={(e) => {
        if (e.target.value === OTHER) setTyping(true);
        else onChange(e.target.value || null);
      }}
    >
      <option value="">{emptyLabel}</option>
      {list.map((o) => (
        <option key={o} value={o}>
          {o}
        </option>
      ))}
      <option value={OTHER}>{otherLabel}</option>
    </select>
  );
}

// 開閉できる1件分（見出しを押すと中身が開く）
function Fold({ open, onToggle, title, summary, children }) {
  return (
    <div className={'osf-settings-item osf-fold' + (open ? ' open' : '')}>
      <button type="button" className="osf-fold-head" onClick={onToggle} aria-expanded={open}>
        <span className="osf-fold-main">
          <span className="osf-fold-title">{title}</span>
          {summary && <span className="osf-fold-sum">{summary}</span>}
        </span>
        <span className="osf-fold-caret">{open ? '−' : '＋'}</span>
      </button>
      {open && <div className="osf-fold-body">{children}</div>}
    </div>
  );
}

// 追加フォームは、ボタンを押したときだけ開く
function AddToggle({ label, children }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="osf-add-wrap">
      <button type="button" className="osf-add-toggle" onClick={() => setOpen((o) => !o)}>
        {open ? '閉じる' : `＋ ${label}`}
      </button>
      {open && children}
    </div>
  );
}

function SupplierRow({ supplier, onSave, onDelete, open, onToggle }) {
  const [name, setName] = useState(supplier.name);
  const [threshold, setThreshold] = useState(supplier.free_shipping_threshold ?? '');
  const [note, setNote] = useState(supplier.note ?? '');

  const commit = () => {
    const next = {
      ...supplier,
      name,
      free_shipping_threshold: threshold === '' ? null : Number(threshold),
      note,
    };
    if (
      next.name !== supplier.name ||
      next.free_shipping_threshold !== supplier.free_shipping_threshold ||
      next.note !== (supplier.note ?? '')
    ) {
      onSave(next);
    }
  };

  const summary = [
    supplier.free_shipping_threshold != null ? `送料無料 ${yen(supplier.free_shipping_threshold)}〜` : null,
    `チェック日 ${checkDaysLabel(supplier.check_days) || '未設定'}`,
  ]
    .filter(Boolean)
    .join(' ・ ');

  return (
    <Fold open={open} onToggle={onToggle} title={supplier.name} summary={summary}>
      <div className="osf-settings-item-top">
        <input value={name} onChange={(e) => setName(e.target.value)} onBlur={commit} style={{ fontWeight: 600 }} />
        <button className="osf-mini-btn osf-danger" onClick={() => onDelete(supplier.id)}>
          削除
        </button>
      </div>
      <div className="osf-form-row">
        <label>送料無料ライン</label>
        <input type="number" min="0" placeholder="未設定" value={threshold} onChange={(e) => setThreshold(e.target.value)} onBlur={commit} />
      </div>
      <div className="osf-form-row">
        <label>メモ</label>
        <input value={note} onChange={(e) => setNote(e.target.value)} onBlur={commit} />
      </div>
      <div className="osf-form-row">
        <label>チェック日</label>
        <div className="osf-days">
          {WEEKDAYS.map((w, d) => {
            const on = (supplier.check_days ?? []).includes(d);
            return (
              <button
                key={d}
                type="button"
                className={'osf-day' + (on ? ' on' : '')}
                aria-pressed={on}
                onClick={() => {
                  const cur = supplier.check_days ?? [];
                  onSave({ ...supplier, check_days: on ? cur.filter((x) => x !== d) : [...cur, d].sort((a, b) => a - b) });
                }}
              >
                {w}
              </button>
            );
          })}
        </div>
      </div>
      <div className="osf-hint">選んだ曜日の朝4時に、この発注先の在庫が空欄に戻ります（記録は残ります）</div>
    </Fold>
  );
}

function LocationRow({ location, onSave, onDelete }) {
  const [name, setName] = useState(location.name);

  const commit = () => {
    if (name.trim() && name !== location.name) onSave({ ...location, name: name.trim() });
  };

  return (
    <div className="osf-settings-item">
      <div className="osf-settings-item-top">
        <input value={name} onChange={(e) => setName(e.target.value)} onBlur={commit} style={{ fontWeight: 600 }} />
        <button className="osf-mini-btn osf-danger" onClick={() => onDelete(location.id)}>
          削除
        </button>
      </div>
    </div>
  );
}

function AddLocationBox({ onAdd, nextOrder }) {
  const [name, setName] = useState('');

  const submit = () => {
    if (!name.trim()) return;
    onAdd({ name: name.trim(), sort_order: nextOrder });
    setName('');
  };

  return (
    <div className="osf-add-box">
      <div className="osf-form-row">
        <label>置き場名</label>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="例: 倉庫・店頭" />
      </div>
      <button className="osf-mini-btn osf-primary" onClick={submit}>
        + 置き場を追加
      </button>
    </div>
  );
}

function LocationSelect({ locations, value, onChange }) {
  return (
    <select value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">未設定</option>
      {locations.map((l) => (
        <option key={l.id} value={l.id}>
          {l.name}
        </option>
      ))}
    </select>
  );
}

function ItemRow({ item, suppliers, locations, unitOptions, groupOptions, onSave, onDelete, open, onToggle }) {
  const [name, setName] = useState(item.name);
  const [unit, setUnit] = useState(item.unit ?? '');
  const [unitPrice, setUnitPrice] = useState(item.unit_price);
  const [supplierId, setSupplierId] = useState(item.supplier_id);
  const [locationId, setLocationId] = useState(item.location_id ?? null);
  const [reorderPoint, setReorderPoint] = useState(item.reorder_point ?? '');
  const [reorderBusy, setReorderBusy] = useState(item.reorder_point_busy ?? '');
  const [stockUnit, setStockUnit] = useState(item.stock_unit ?? '');
  const [orderUnit, setOrderUnit] = useState(item.order_unit ?? '');
  const [packQty, setPackQty] = useState(item.order_pack_qty ?? '');
  const [arrivalQty, setArrivalQty] = useState(item.arrival_qty ?? '');
  const [arrivalUnit, setArrivalUnit] = useState(item.arrival_unit ?? '');
  const [itemNote, setItemNote] = useState(item.item_note ?? '');
  const [itemGroup, setItemGroup] = useState(item.item_group ?? '');

  const commit = (overrides = {}) => {
    const next = {
      ...item,
      name,
      unit,
      unit_price: Number(unitPrice) || 0,
      reorder_point: numOrNull(reorderPoint),
      reorder_point_busy: numOrNull(reorderBusy),
      supplier_id: supplierId,
      location_id: locationId,
      stock_unit: stockUnit.trim() || null,
      order_unit: orderUnit.trim() || null,
      order_pack_qty: numOrNull(packQty),
      arrival_qty: numOrNull(arrivalQty),
      arrival_unit: arrivalUnit.trim() || null,
      item_note: itemNote.trim() || null,
      item_group: itemGroup.trim() || null,
      ...overrides,
    };
    onSave(next);
  };

  // 単位・グループはドロップダウンで選んだ時点で保存する
  const pick = (setter, field) => (v) => {
    setter(v ?? '');
    commit({ [field]: v || null });
  };

  const supplierName = suppliers.find((x) => x.id === item.supplier_id)?.name;
  const locName = locations.find((l) => l.id === item.location_id)?.name;
  const summary = [supplierName, locName, item.stock_unit ? `在庫 ${item.stock_unit}` : null, item.order_unit ? `発注 ${item.order_unit}` : null].filter(Boolean).join(' ・ ');

  return (
    <Fold open={open} onToggle={onToggle} title={item.name} summary={summary}>
      <div className="osf-settings-item-top">
        <input value={name} onChange={(e) => setName(e.target.value)} onBlur={() => commit()} style={{ fontWeight: 600 }} />
        <button className="osf-mini-btn osf-danger" onClick={() => onDelete(item.id)}>
          削除
        </button>
      </div>
      <div className="osf-form-row">
        <label>発注先</label>
        <select
          value={supplierId}
          onChange={(e) => {
            setSupplierId(e.target.value);
            commit({ supplier_id: e.target.value });
          }}
        >
          {suppliers.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </div>
      <div className="osf-form-row">
        <label>置き場</label>
        <LocationEditor
          item={{ ...item, location_id: locationId }}
          locations={locations}
          onChange={(patch) => {
            if ('location_id' in patch) setLocationId(patch.location_id);
            commit(patch);
          }}
        />
      </div>
      <div className="osf-form-row">
        <label>荷姿</label>
        <input value={unit} onChange={(e) => setUnit(e.target.value)} onBlur={() => commit()} placeholder="12本入・1kg など" />
      </div>
      <div className="osf-form-row">
        <label>単価</label>
        <input type="number" min="0" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} onBlur={() => commit()} />
      </div>
      <div className="osf-form-row">
        <label>目安(閑散)</label>
        <input type="number" min="0" placeholder="未設定" value={reorderPoint} onChange={(e) => setReorderPoint(e.target.value)} onBlur={() => commit()} />
      </div>
      <div className="osf-form-row">
        <label>目安(繁忙)</label>
        <input type="number" min="0" placeholder="未設定" value={reorderBusy} onChange={(e) => setReorderBusy(e.target.value)} onBlur={() => commit()} />
      </div>
      <div className="osf-form-row">
        <label>在庫の単位</label>
        <SelectOrType value={stockUnit || null} options={unitOptions} onChange={pick(setStockUnit, 'stock_unit')} placeholder="単位を入力" />
      </div>
      <div className="osf-form-row">
        <label>発注の単位</label>
        <SelectOrType value={orderUnit || null} options={unitOptions} onChange={pick(setOrderUnit, 'order_unit')} placeholder="単位を入力" />
      </div>
      <div className="osf-form-row">
        <label>1{orderUnit || '発注'}で届く量（実数）</label>
        <input type="number" min="0" step="any" value={arrivalQty} onChange={(e) => setArrivalQty(e.target.value)} onBlur={() => commit()} placeholder="例: 8000" />
      </div>
      <div className="osf-form-row">
        <label>実数の単位</label>
        <SelectOrType value={arrivalUnit || null} options={unitOptions} onChange={pick(setArrivalUnit, 'arrival_unit')} placeholder="単位を入力" />
      </div>
      <div className="osf-form-row">
        <label>1{orderUnit || '発注'}＝在庫の単位で（{stockUnit || '在庫の単位'}）</label>
        <input type="number" min="0" step="any" value={packQty} onChange={(e) => setPackQty(e.target.value)} onBlur={() => commit()} placeholder="例: 8" />
      </div>
      <div className="osf-form-row">
        <label>グループ</label>
        <SelectOrType value={itemGroup || null} options={groupOptions} emptyLabel="なし" otherLabel="新しいグループ（入力）" onChange={pick(setItemGroup, 'item_group')} placeholder="グループ名を入力" />
      </div>
      <div className="osf-form-row">
        <label>メモ</label>
        <input value={itemNote} onChange={(e) => setItemNote(e.target.value)} onBlur={() => commit()} placeholder="発注の条件・注意点など" />
      </div>
    </Fold>
  );
}

function AddSupplierBox({ onAdd }) {
  const [name, setName] = useState('');

  const submit = () => {
    if (!name.trim()) return;
    onAdd({ name: name.trim(), free_shipping_threshold: null, note: '', sort_order: 0 });
    setName('');
  };

  return (
    <div className="osf-add-box">
      <div className="osf-form-row">
        <label>発注先名</label>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="例: ○○商事" />
      </div>
      <button className="osf-mini-btn osf-primary" onClick={submit}>
        + 発注先を追加
      </button>
    </div>
  );
}

function AddItemBox({ suppliers, locations, unitOptions, onAdd }) {
  const [name, setName] = useState('');
  const [unit, setUnit] = useState('');
  const [unitPrice, setUnitPrice] = useState('');
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? '');
  const [locationId, setLocationId] = useState(null);
  const [reorderPoint, setReorderPoint] = useState('');
  const [reorderBusy, setReorderBusy] = useState('');
  const [stockUnit, setStockUnit] = useState('');
  const [orderUnit, setOrderUnit] = useState('');

  const submit = () => {
    if (!name.trim() || !supplierId) return;
    onAdd({
      name: name.trim(),
      unit,
      unit_price: Number(unitPrice) || 0,
      reorder_point: numOrNull(reorderPoint),
      reorder_point_busy: numOrNull(reorderBusy),
      stock_unit: stockUnit.trim() || null,
      order_unit: orderUnit.trim() || null,
      supplier_id: supplierId,
      location_id: locationId,
      stock_qty: null,
      order_qty: 0,
      sort_order: 0,
      active: true,
    });
    setName('');
    setUnit('');
    setUnitPrice('');
    setReorderPoint('');
    setReorderBusy('');
    setStockUnit('');
    setOrderUnit('');
  };

  if (suppliers.length === 0) {
    return <div className="osf-empty">先に発注先を登録してください。</div>;
  }

  return (
    <div className="osf-add-box">
      <div className="osf-form-row">
        <label>商品名</label>
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="例: コーヒー豆用袋" />
      </div>
      <div className="osf-form-grid">
        <div className="osf-form-row">
          <label>荷姿</label>
          <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="12本入・1kg など" />
        </div>
        <div className="osf-form-row">
          <label>単価</label>
          <input type="number" min="0" value={unitPrice} onChange={(e) => setUnitPrice(e.target.value)} />
        </div>
      </div>
      <div className="osf-form-grid">
        <div className="osf-form-row">
          <label>目安(閑散)</label>
          <input type="number" min="0" placeholder="未設定" value={reorderPoint} onChange={(e) => setReorderPoint(e.target.value)} />
        </div>
        <div className="osf-form-row">
          <label>目安(繁忙)</label>
          <input type="number" min="0" placeholder="未設定" value={reorderBusy} onChange={(e) => setReorderBusy(e.target.value)} />
        </div>
      </div>
      <div className="osf-form-grid">
        <div className="osf-form-row">
          <label>在庫の単位</label>
          <SelectOrType value={stockUnit || null} options={unitOptions} onChange={(v) => setStockUnit(v ?? '')} placeholder="単位を入力" />
        </div>
        <div className="osf-form-row">
          <label>発注の単位</label>
          <SelectOrType value={orderUnit || null} options={unitOptions} onChange={(v) => setOrderUnit(v ?? '')} placeholder="単位を入力" />
        </div>
      </div>
      <div className="osf-form-row">
        <label>発注先</label>
        <select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
          {suppliers.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <div className="osf-form-row">
        <label>置き場</label>
        <LocationSelect locations={locations} value={locationId} onChange={setLocationId} />
      </div>
      <button className="osf-mini-btn osf-primary" onClick={submit}>
        + 商品を追加
      </button>
    </div>
  );
}

const SECTIONS = [
  { id: 'items', label: '商品' },
  { id: 'suppliers', label: '発注先' },
  { id: 'locations', label: '置き場' },
];
const SECTION_KEY = 'osf-settings-section';

export default function SettingsTab({
  suppliers,
  items,
  locations,
  onSaveSupplier,
  onDeleteSupplier,
  onSaveItem,
  onDeleteItem,
  onSaveLocation,
  onDeleteLocation,
}) {
  const [section, setSection] = useState(() => {
    try {
      const v = localStorage.getItem(SECTION_KEY);
      return SECTIONS.some((x) => x.id === v) ? v : 'items';
    } catch {
      return 'items';
    }
  });
  const [query, setQuery] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('');
  const [locationFilter, setLocationFilter] = useState('');
  const [openItem, setOpenItem] = useState(null);
  const [openSupplier, setOpenSupplier] = useState(null);

  const changeSection = (v) => {
    setSection(v);
    try {
      localStorage.setItem(SECTION_KEY, v);
    } catch {
      // 記憶できなくても切り替えは動く
    }
  };

  // 単位の選択肢: よく使う単位 + 今ある商品で使われている単位
  const unitOptions = useMemo(() => {
    const used = items.flatMap((it) => [it.stock_unit, it.order_unit, it.arrival_unit]).filter(Boolean);
    return [...new Set([...UNIT_PRESETS, ...used])];
  }, [items]);
  const groupOptions = useMemo(() => [...new Set(items.map((it) => it.item_group).filter(Boolean))], [items]);

  const supplierName = (id) => suppliers.find((s) => s.id === id)?.name ?? '';
  const q = norm(query.trim());
  const shown = items.filter((it) => {
    if (supplierFilter && it.supplier_id !== supplierFilter) return false;
    if (locationFilter) {
      const ids = [it.location_id, ...(it.extra_location_ids ?? [])].filter(Boolean);
      if (locationFilter === 'none' ? ids.length > 0 : !ids.includes(locationFilter)) return false;
    }
    if (!q) return true;
    return [it.name, it.item_group, it.unit, it.item_note, supplierName(it.supplier_id)].some((t) => norm(t).includes(q));
  });

  return (
    <div>
      <div className="osf-set-top">
        <label className="osf-set-switch">
          <span>設定する項目</span>
          <select value={section} onChange={(e) => changeSection(e.target.value)}>
            {SECTIONS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {section === 'items' && (
        <>
          <div className="osf-set-filter">
            <input
              type="search"
              className="osf-search"
              value={query}
              placeholder="商品名・グループ・メモで検索"
              onChange={(e) => setQuery(e.target.value)}
            />
            <div className="osf-set-selects">
              <select value={supplierFilter} onChange={(e) => setSupplierFilter(e.target.value)} aria-label="発注先で絞り込む">
                <option value="">発注先：すべて</option>
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
              <select value={locationFilter} onChange={(e) => setLocationFilter(e.target.value)} aria-label="置き場で絞り込む">
                <option value="">置き場：すべて</option>
                {locations.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
                <option value="none">置き場未設定</option>
              </select>
            </div>
            <div className="osf-set-count">
              {shown.length}件{shown.length !== items.length ? `（全${items.length}件）` : ''}
            </div>
          </div>
          {shown.map((it) => (
            <ItemRow
              key={it.id}
              item={it}
              suppliers={suppliers}
              locations={locations}
              unitOptions={unitOptions}
              groupOptions={groupOptions}
              onSave={onSaveItem}
              onDelete={onDeleteItem}
              open={openItem === it.id}
              onToggle={() => setOpenItem(openItem === it.id ? null : it.id)}
            />
          ))}
          {shown.length === 0 && <div className="osf-empty">条件に合う商品がありません。</div>}
          <AddToggle label="商品を追加">
            <AddItemBox suppliers={suppliers} locations={locations} unitOptions={unitOptions} onAdd={onSaveItem} />
          </AddToggle>
        </>
      )}

      {section === 'suppliers' && (
        <>
          {suppliers.map((s) => (
            <SupplierRow
              key={s.id}
              supplier={s}
              onSave={onSaveSupplier}
              onDelete={onDeleteSupplier}
              open={openSupplier === s.id}
              onToggle={() => setOpenSupplier(openSupplier === s.id ? null : s.id)}
            />
          ))}
          <AddToggle label="発注先を追加">
            <AddSupplierBox onAdd={onSaveSupplier} />
          </AddToggle>
        </>
      )}

      {section === 'locations' && (
        <>
          {locations.map((l) => (
            <LocationRow key={l.id} location={l} onSave={onSaveLocation} onDelete={onDeleteLocation} />
          ))}
          <AddToggle label="置き場を追加">
            <AddLocationBox onAdd={onSaveLocation} nextOrder={locations.length} />
          </AddToggle>
        </>
      )}

      <div className="osf-reset-box">
        <p>
          タブが開かない・表示がおかしいときは、この端末に残っている表示の記憶とキャッシュを消して開き直してください。在庫や発注のデータは消えません。
        </p>
        <button className="osf-btn-sub" onClick={resetAndReload}>
          キャッシュをクリアして開き直す
        </button>
      </div>
    </div>
  );
}
