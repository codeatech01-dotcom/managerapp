/* =========================================================
   CODEA — core
   Supabase client, roles, local cache + offline queue, sync,
   storage, money/date helpers, router, sheets and toasts.
   Screens live in customers.js, invoice.js and shop.js.
   ========================================================= */

const APP_CFG = window.CODEA_CONFIG || {};
const BUCKET  = APP_CFG.storageBucket || 'codea';
const LEGACY_STORE = 'codea_customers';
const LEGACY_FIREBASE_URL = 'https://codea-b9d61-default-rtdb.firebaseio.com/codea.json';
const MAX_ITEMS = 30;
const MAX_FILES = 5;
const ORDER_STATUSES = ['ordered', 'ready', 'delivered'];
const EXPENSE_CATEGORIES = ['Stock', 'Rent', 'Salaries', 'Delivery', 'Utilities', 'Marketing', 'Other'];

// ---------- SUPABASE ----------
let sb = null;
let currentUser = null;
let myRole = null;              // 'owner' | 'staff' | null
let shop = { shop_name: 'Codea', phone: '', address: '', email: '', lbp_rate: 89500, invoice_footer: '' };
let members = [];

function supabaseConfigured(){
  return !!(APP_CFG.supabaseUrl && APP_CFG.supabaseAnonKey &&
            !APP_CFG.supabaseUrl.includes('YOUR-PROJECT') && !APP_CFG.supabaseAnonKey.includes('YOUR-ANON'));
}
if (supabaseConfigured() && window.supabase){
  sb = window.supabase.createClient(APP_CFG.supabaseUrl, APP_CFG.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true }
  });
}
const isOwner = () => myRole === 'owner';

// ---------- SMALL HELPERS ----------
function escapeHTML(s){ return String(s ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c])); }
function uid(prefix = 'c'){ return prefix + '_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function cssVar(name){ return getComputedStyle(document.documentElement).getPropertyValue(name).trim(); }
function $(id){ return document.getElementById(id); }
function nowISO(){ return new Date().toISOString(); }
function localDate(d){
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth()+1).padStart(2,'0')}-${String(x.getDate()).padStart(2,'0')}`;
}
function today(){ return localDate(new Date()); }
function daysSince(dateStr){
  if (!dateStr) return 0;
  const d = new Date(dateStr.length === 10 ? dateStr + 'T12:00:00' : dateStr);
  return Math.max(0, Math.floor((Date.now() - d.getTime()) / 86400000));
}
function niceDate(dateStr){
  if (!dateStr) return '';
  const d = new Date(dateStr.length === 10 ? dateStr + 'T12:00:00' : dateStr);
  if (isNaN(d)) return dateStr;
  return d.toLocaleDateString(lang() === 'ar' ? 'ar-LB-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
function niceDateTime(iso){
  const d = new Date(iso); if (isNaN(d)) return '';
  return d.toLocaleString(lang() === 'ar' ? 'ar-LB-u-nu-latn' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}

// ---------- MONEY (USD base, LBP shown alongside) ----------
function num(v){ const n = Number(String(v ?? '').replace(/,/g, '')); return isFinite(n) ? n : 0; }
// Keep numbers, money and phone numbers left-to-right inside Arabic text
function ltr(s){ return lang() === 'ar' ? '\u2066' + s + '\u2069' : String(s); }
function fmt(n){
  const v = Number(n || 0);
  const s = Math.abs(v).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return ltr(`${v < 0 ? '−' : ''}$${s}`);
}
function rate(){ return Number(shop.lbp_rate || 0) || 89500; }
function fmtLBP(usd){
  const v = Math.round(Number(usd || 0) * rate() / 1000) * 1000;
  return `${ltr(v.toLocaleString('en-US'))} ${t('LBP')}`;
}
function fmtLBPRaw(lbp){ return `${ltr(Math.round(Number(lbp || 0)).toLocaleString('en-US'))} ${t('LBP')}`; }
function moneyHTML(n){
  const v = Math.max(0, Number(n || 0));
  const [whole, cents] = v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).split('.');
  return `<span class="cur">$</span>${whole}<span class="cents">.${cents}</span>`;
}
// Payment / expense entry: amount typed in USD or LBP → stored in USD with the original kept
function toUSD(amount, currency){ return currency === 'LBP' ? Math.round(num(amount) / rate() * 100) / 100 : num(amount); }
function paymentLabel(p){
  return p.currency === 'LBP' && p.original ? `${fmt(p.amount)} (${fmtLBPRaw(p.original)})` : fmt(p.amount);
}

// ---------- CUSTOMER MATH ----------
function qtyOf(it){ const q = Number(it?.qty); return isFinite(q) && q > 0 ? q : 1; }
function lineSales(it){ return Number(it.price || 0) * qtyOf(it); }
function lineCost(it){ return Number(it.cost || 0) * qtyOf(it); }
function allLines(c){ return [...(c.items || []), ...(c.files || [])]; }
function customerSales(c){ return allLines(c).reduce((s, it) => s + lineSales(it), 0); }
function customerCost(c){ return allLines(c).reduce((s, it) => s + lineCost(it), 0); }
function customerProfit(c){ return customerSales(c) - customerCost(c); }
function customerUnits(c){ return allLines(c).filter(it => Number(it.price || 0) > 0).reduce((s, it) => s + qtyOf(it), 0); }
function paymentTotal(payments){ return (payments || []).reduce((s, p) => s + Number(p.amount || 0), 0); }
function sortPayments(payments){
  return [...(payments || [])].sort((a, b) => String(a.date||'').localeCompare(String(b.date||'')) || String(a.createdAt||'').localeCompare(String(b.createdAt||'')));
}
function paidOf(c){ return (c.payments && c.payments.length) ? paymentTotal(c.payments) : Number(c.received || 0); }
function owedOf(c){ return Math.max(0, Number(c.total || 0) - paidOf(c)); }
function computeStatus(total, received){
  const tt = Number(total || 0), r = Number(received || 0);
  if (r <= 0 && tt > 0) return 'unpaid';
  if (r <= 0) return 'unpaid';
  if (r + 0.004 >= tt) return 'paid';
  return 'partial';
}
function saleDate(c){ const ts = c.createdAt || c.updatedAt; return ts ? localDate(ts) : today(); }

// ---------- LOCAL CACHE ----------
// Everything is cached per signed-in user so an owner's costs never sit on a staff phone.
function cacheKey(name){ return `codea_${currentUser?.id || 'anon'}_${name}`; }
function readCache(name, fallback){
  try { const v = JSON.parse(localStorage.getItem(cacheKey(name)) || 'null'); return v ?? fallback; }
  catch { return fallback; }
}
function writeCache(name, value){
  try { localStorage.setItem(cacheKey(name), JSON.stringify(value)); return true; }
  catch(e){ console.error('Cache write failed', e); toast(t('This phone is out of storage space. Your change was still sent to the server.'), 'error'); return false; }
}

// Collections that sync row-by-row
const COLLS = ['customers', 'products', 'expenses'];
function loadAll(coll){ return readCache(coll, []); }
function loadCustomers(){ return loadAll('customers').filter(c => !c.deletedAt); }
function loadTrash(){ return loadAll('customers').filter(c => c.deletedAt); }
function loadProducts(){ return loadAll('products'); }
function loadExpenses(){ return loadAll('expenses'); }

// Save a whole collection locally and queue only what changed.
function saveColl(coll, list){
  const prev = loadAll(coll);
  const prevById = new Map(prev.map(x => [x.id, JSON.stringify(x)]));
  const nextIds = new Set(list.map(x => x.id));
  const q = loadQueue();
  q[coll] = q[coll] || { upserts: {}, deletes: {} };
  list.forEach(x => { if (prevById.get(x.id) !== JSON.stringify(x)){ q[coll].upserts[x.id] = true; delete q[coll].deletes[x.id]; } });
  prev.forEach(x => { if (!nextIds.has(x.id)){ q[coll].deletes[x.id] = true; delete q[coll].upserts[x.id]; } });
  saveQueue(q);
  writeCache(coll, list);
  flushQueue();
}
// Update one record in a collection (adds it if new)
function putRecord(coll, rec){
  const list = loadAll(coll);
  const i = list.findIndex(x => x.id === rec.id);
  if (i > -1) list[i] = rec; else list.push(rec);
  saveColl(coll, list);
}
function saveCustomers(activeList){
  // activeList holds customers that are not in the trash; keep the trash as it is
  saveColl('customers', [...activeList, ...loadTrash().filter(x => !activeList.some(a => a.id === x.id))]);
}

// ---------- QUEUE ----------
function loadQueue(){ return readCache('queue', {}); }
function saveQueue(q){ writeCache('queue', q); }
function pendingCount(){
  const q = loadQueue();
  return COLLS.reduce((n, c) => n + Object.keys(q[c]?.upserts || {}).length + Object.keys(q[c]?.deletes || {}).length, 0);
}

// ---------- ROW MAPPING ----------
function cleanItems(arr){
  return (arr || []).map(x => {
    const { _local, _uploading, cost, ...rest } = x || {};
    if (rest.url && String(rest.url).startsWith('data:')) delete rest.url;
    return rest;
  });
}
function ensureItemIds(c){
  (c.items || []).forEach((it, i) => { if (!it.id) it.id = it.sbPath || it.url || ('i' + i); });
  (c.files || []).forEach((it, i) => { if (!it.id) it.id = it.sbPath || it.url || ('f' + i); });
  return c;
}
const MAP = {
  customers: {
    table: 'customers',
    toRow: c => ({
      id: c.id, name: c.name || '', phone: c.phone || '', service: c.service || '',
      total: Number(c.total || 0), received: Number(c.received || 0),
      pay_date: c.date || null, notes: c.notes || '',
      status: computeStatus(c.total, c.received),
      order_status: c.orderStatus || 'ordered',
      notes_log: c.notesLog || [],
      photos: cleanItems(c.items), files: cleanItems(c.files),
      payments: c.payments || [],
      created_at: c.createdAt || nowISO(), updated_at: c.updatedAt || nowISO(),
      deleted_at: c.deletedAt || null
    }),
    fromRow: r => ensureItemIds({
      id: r.id, name: r.name || '', phone: r.phone || '', service: r.service || '',
      total: Number(r.total || 0), received: Number(r.received || 0),
      date: r.pay_date || '', notes: r.notes || '',
      orderStatus: r.order_status || 'ordered', notesLog: r.notes_log || [],
      invoiceNo: r.invoice_no || null,
      items: r.photos || [], files: r.files || [], payments: r.payments || [],
      createdAt: r.created_at, updatedAt: r.updated_at, deletedAt: r.deleted_at || null,
      createdBy: r.user_id, updatedBy: r.updated_by
    }),
    // owner-only side table with item costs
    costRow: c => {
      const costs = {};
      allLines(c).forEach(it => { if (it.id && Number(it.cost || 0)) costs[it.id] = Number(it.cost); });
      return { customer_id: c.id, costs, updated_at: nowISO() };
    }
  },
  products: {
    table: 'products',
    toRow: p => ({
      id: p.id, name: p.name || '', sku: p.sku || '', price: Number(p.price || 0),
      stock: p.stock === null || p.stock === undefined || p.stock === '' ? null : Math.round(Number(p.stock)),
      photo: p.photo ? cleanItems([p.photo])[0] : null, active: p.active !== false,
      created_at: p.createdAt || nowISO(), updated_at: p.updatedAt || nowISO()
    }),
    fromRow: r => ({
      id: r.id, name: r.name || '', sku: r.sku || '', price: Number(r.price || 0),
      stock: r.stock === null ? null : Number(r.stock), photo: r.photo || null, active: r.active !== false,
      createdAt: r.created_at, updatedAt: r.updated_at
    }),
    costRow: p => ({ product_id: p.id, cost: Number(p.cost || 0) })
  },
  expenses: {
    table: 'expenses',
    toRow: e => ({
      id: e.id, date: e.date || today(), category: e.category || 'Other',
      amount: Number(e.amount || 0), currency: e.currency || 'USD',
      amount_original: e.original ?? null, rate: e.rate ?? null, note: e.note || '',
      created_at: e.createdAt || nowISO(), updated_at: e.updatedAt || nowISO()
    }),
    fromRow: r => ({
      id: r.id, date: r.date, category: r.category, amount: Number(r.amount || 0), currency: r.currency || 'USD',
      original: r.amount_original === null ? null : Number(r.amount_original), rate: r.rate === null ? null : Number(r.rate),
      note: r.note || '', createdAt: r.created_at, updatedAt: r.updated_at
    })
  }
};

// ---------- SYNC ----------
let _flushing = false, _flushAgain = false, _lastSyncError = '';
function friendlyError(e){
  const m = (e && (e.message || e.error_description || e.error)) || String(e || '');
  if (/Only the owner/i.test(m)) return t(m.replace(/^.*?(Only the owner[^.]*\.).*$/s, '$1'));
  if (/Failed to fetch|NetworkError|network/i.test(m)) return t('No internet connection.');
  return m;
}
async function flushQueue(){
  if (!sb || !currentUser || !myRole) return;
  if (_flushing){ _flushAgain = true; return; }
  const q = loadQueue();
  if (!pendingCount()){ setSyncStatus('idle'); return; }
  if (!navigator.onLine){ setSyncStatus('offline'); return; }
  _flushing = true;
  setSyncStatus('syncing');
  const sent = {};
  try {
    for (const coll of COLLS){
      if (coll === 'expenses' && !isOwner()) { delete q.expenses; continue; }
      const cq = q[coll]; if (!cq) continue;
      const m = MAP[coll];
      const upIds = Object.keys(cq.upserts || {}), delIds = Object.keys(cq.deletes || {});
      sent[coll] = { upIds, delIds };
      if (upIds.length){
        const local = new Map(loadAll(coll).map(x => [x.id, x]));
        const recs = upIds.map(id => local.get(id)).filter(Boolean);
        if (coll === 'products' && !isOwner()) { /* staff can't edit products */ }
        else if (recs.length){
          const { error } = await sb.from(m.table).upsert(recs.map(m.toRow), { onConflict: 'id' });
          if (error) throw error;
          if (isOwner() && m.costRow){
            const costTable = coll === 'customers' ? 'customer_costs' : 'product_costs';
            const conflict = coll === 'customers' ? 'customer_id' : 'product_id';
            const { error: e2 } = await sb.from(costTable).upsert(recs.map(m.costRow), { onConflict: conflict });
            if (e2) throw e2;
          }
        }
      }
      if (delIds.length){
        const { error } = await sb.from(m.table).delete().in('id', delIds);
        if (error) throw error;
      }
    }
    const after = loadQueue();
    Object.entries(sent).forEach(([coll, s]) => {
      if (!after[coll]) return;
      s.upIds.forEach(id => delete after[coll].upserts[id]);
      s.delIds.forEach(id => delete after[coll].deletes[id]);
    });
    saveQueue(after);
    _lastSyncError = '';
    setSyncStatus(pendingCount() ? 'syncing' : 'ok');
  } catch(e){
    console.error('Sync failed', e);
    _lastSyncError = friendlyError(e);
    // A change the server refuses (e.g. staff not allowed) will never succeed: drop it and reload
    if (/Only the owner|row-level security|violates/i.test(e.message || '')){
      saveQueue({});
      toast(_lastSyncError, 'error');
      await pullFromServer(); refreshCurrentView();
      setSyncStatus('idle');
    } else {
      setSyncStatus(navigator.onLine ? 'error' : 'offline');
    }
  } finally {
    _flushing = false;
    if (_flushAgain){ _flushAgain = false; flushQueue(); }
  }
}

async function pullFromServer(){
  if (!sb || !currentUser || !navigator.onLine) return false;
  const owner = isOwner();
  const reqs = [
    sb.from('customers').select('*').order('updated_at', { ascending: false }),
    sb.from('products').select('*').order('name'),
    owner ? sb.from('expenses').select('*').order('date', { ascending: false }) : Promise.resolve({ data: [] }),
    owner ? sb.from('customer_costs').select('*') : Promise.resolve({ data: [] }),
    owner ? sb.from('product_costs').select('*') : Promise.resolve({ data: [] }),
    sb.from('business_settings').select('*').eq('id', 1).maybeSingle(),
    sb.from('members').select('*').order('created_at')
  ];
  const [cR, pR, eR, ccR, pcR, sR, mR] = await Promise.all(reqs);
  const err = [cR, pR, eR, ccR, pcR, sR, mR].find(r => r && r.error);
  if (err){ _lastSyncError = friendlyError(err.error); setSyncStatus('error'); return false; }

  const custCosts = new Map((ccR.data || []).map(r => [r.customer_id, r.costs || {}]));
  const prodCosts = new Map((pcR.data || []).map(r => [r.product_id, Number(r.cost || 0)]));
  const server = {
    customers: (cR.data || []).map(r => {
      const c = MAP.customers.fromRow(r);
      const costs = custCosts.get(c.id) || {};
      allLines(c).forEach(it => { if (costs[it.id] !== undefined) it.cost = Number(costs[it.id]); });
      return c;
    }),
    products: (pR.data || []).map(r => { const p = MAP.products.fromRow(r); if (owner) p.cost = prodCosts.get(p.id) || 0; return p; }),
    expenses: (eR.data || []).map(MAP.expenses.fromRow)
  };
  const q = loadQueue();
  COLLS.forEach(coll => {
    const cq = q[coll] || { upserts: {}, deletes: {} };
    const local = new Map(loadAll(coll).map(x => [x.id, x]));
    const seen = new Set(); const merged = [];
    server[coll].forEach(x => {
      seen.add(x.id);
      if (cq.deletes[x.id]) return;
      merged.push(cq.upserts[x.id] && local.has(x.id) ? local.get(x.id) : x);
    });
    Object.keys(cq.upserts).forEach(id => { if (!seen.has(id) && local.has(id)) merged.push(local.get(id)); });
    writeCache(coll, merged);
  });
  if (sR.data) { shop = { ...shop, ...sR.data }; writeCache('shop', shop); }
  members = mR.data || []; writeCache('members', members);
  _pulledOnce = true;
  const me = members.find(m => m.user_id === currentUser.id);
  if (me && me.role !== myRole){ myRole = me.role; writeCache('role', myRole); applyRoleUI(); }
  return true;
}

let _pullTimer = null;
function schedulePull(delay = 600){
  clearTimeout(_pullTimer);
  _pullTimer = setTimeout(async () => {
    await flushQueue();
    if (await pullFromServer()) refreshCurrentView();
  }, delay);
}
let _channel = null;
function subscribeRealtime(){
  if (!sb || _channel) return;
  _channel = sb.channel('codea-shop');
  ['customers', 'customer_costs', 'products', 'product_costs', 'expenses', 'business_settings', 'members']
    .forEach(table => _channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => schedulePull(800)));
  _channel.subscribe();
}
function unsubscribeRealtime(){ if (_channel){ sb.removeChannel(_channel); _channel = null; } }

window.addEventListener('online',  () => { setSyncStatus('syncing'); schedulePull(200); });
window.addEventListener('offline', () => setSyncStatus('offline'));
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && currentUser && myRole) schedulePull(200); });
setInterval(() => { if (currentUser && pendingCount()) flushQueue(); }, 30000);

// ---------- SYNC STATUS ----------
let _syncStatus = 'idle';
function setSyncStatus(s){
  _syncStatus = s;
  const el = $('syncStatus'); if (!el) return;
  const n = pendingCount();
  const labels = {
    idle: _pulledOnce ? t('Synced') : '', syncing: t('Syncing…'), ok: t('All changes saved'),
    offline: n ? t('Offline, {n} changes waiting', { n }) : t('Offline'),
    error: t('Not synced. Tap for details')
  };
  const colors = { idle: 'var(--paid)', syncing: 'var(--accent)', ok: 'var(--paid)', offline: 'var(--owed)', error: 'var(--unpaid)' };
  el.textContent = labels[s] || '';
  el.style.setProperty('--dot', colors[s] || 'var(--text-3)');
  el.style.color = s === 'idle' ? 'var(--text-2)' : (colors[s] || 'var(--text-3)');
  el.style.cursor = s === 'error' ? 'pointer' : 'default';
  el.onclick = s === 'error' ? () => { appAlert((_lastSyncError || '') + '\n\n' + t('Your changes are kept on this phone and will be retried automatically.'), t('Sync error')); flushQueue(); } : null;
  if (s === 'ok') setTimeout(() => { if (_syncStatus === 'ok') setSyncStatus('idle'); }, 2000);
  if (s === 'error') el.setAttribute('role', 'button'); else el.removeAttribute('role');
}

// ---------- TOAST + SHEET ----------
function toast(msg, kind = 'ok'){
  let box = $('toast');
  if (!box){ box = document.createElement('div'); box.id = 'toast'; box.setAttribute('role', 'status'); document.body.appendChild(box); }
  box.innerHTML = '';
  const span = document.createElement('span'); span.className = 'toast-msg'; span.textContent = msg;
  box.appendChild(span);
  box.className = 'toast show ' + kind;
  clearTimeout(box._t);
  box._t = setTimeout(() => box.classList.remove('show'), kind === 'error' ? 5000 : 2400);
}
function toastError(msg){ toast(msg, 'error'); }

function openSheet(html, { onClose } = {}){
  closeSheet();
  const wrap = document.createElement('div');
  wrap.id = 'sheet';
  wrap.className = 'sheet-wrap';
  wrap.innerHTML = `<div class="sheet" role="dialog" aria-modal="true">${html}</div>`;
  wrap.addEventListener('click', e => { if (e.target === wrap) closeSheet(); });
  wrap._onClose = onClose;
  document.body.appendChild(wrap);
  document.body.classList.add('sheet-open');
  const first = wrap.querySelector('input,select,textarea');
  if (first && !('ontouchstart' in window)) setTimeout(() => first.focus(), 50);
  return wrap.querySelector('.sheet');
}
function closeSheet(){
  const w = $('sheet');
  if (w){ const cb = w._onClose; w.remove(); document.body.classList.remove('sheet-open'); if (cb) cb(); }
}

// ---------- IN-APP DIALOGS (instead of browser pop-ups) ----------
function appDialog({ title = '', message = '', ok = t('OK'), cancel = null, danger = false, input = null }){
  return new Promise(resolve => {
    const wrap = document.createElement('div');
    wrap.className = 'dlg-wrap';
    wrap.innerHTML = `<div class="dlg" role="alertdialog" aria-modal="true" aria-labelledby="dlgT" aria-describedby="dlgM">
      ${title ? `<h3 id="dlgT">${escapeHTML(title)}</h3>` : ''}
      ${message ? `<p id="dlgM">${escapeHTML(message)}</p>` : ''}
      ${input ? `<input class="dlg-input" type="${input.type || 'text'}" placeholder="${escapeHTML(input.placeholder || '')}" autocomplete="off">` : ''}
      <div class="dlg-actions">
        ${cancel ? `<button type="button" class="btn ghost" data-r="0">${escapeHTML(cancel)}</button>` : ''}
        <button type="button" class="btn ${danger ? 'danger-solid' : 'primary'}" data-r="1">${escapeHTML(ok)}</button>
      </div></div>`;
    const inp = wrap.querySelector('.dlg-input');
    const done = r => { wrap.remove(); document.removeEventListener('keydown', onKey, true); resolve(input ? (r ? inp.value : null) : r); };
    const onKey = e => { if (e.key === 'Escape'){ e.stopPropagation(); done(false); } if (e.key === 'Enter' && (input || !cancel)){ e.preventDefault(); done(true); } };
    wrap.querySelectorAll('[data-r]').forEach(b => b.onclick = () => done(b.dataset.r === '1'));
    wrap.addEventListener('click', e => { if (e.target === wrap && cancel) done(false); });
    document.addEventListener('keydown', onKey, true);
    document.body.appendChild(wrap);
    setTimeout(() => (inp || wrap.querySelector('[data-r="1"]')).focus(), 30);
  });
}
const appAlert   = (message, title) => appDialog({ title, message });
const appConfirm = (message, opts = {}) => appDialog({ message, title: opts.title, ok: opts.ok || t('OK'), cancel: opts.cancel || t('Cancel'), danger: !!opts.danger });
const appPrompt  = (message, opts = {}) => appDialog({ message, ok: opts.ok || t('OK'), cancel: t('Cancel'), input: { type: opts.type, placeholder: opts.placeholder } });
function buzz(p){ try { if (navigator.vibrate) navigator.vibrate(p); } catch {} }

// ---------- STORAGE ----------
function safeFileName(name){ return String(name || 'upload').replace(/[^\w.\-]/g, '_').slice(-80); }
async function uploadToStorage(file, folder, ownerId){
  if (!sb || !currentUser) throw new Error(t('Not signed in'));
  const stamp = Date.now() + '_' + Math.random().toString(36).slice(2, 7);
  const path = `shop/${folder}/${ownerId}/${stamp}_${safeFileName(file.name)}`;
  const { error } = await sb.storage.from(BUCKET).upload(path, file, { contentType: file.type || 'application/octet-stream', upsert: false });
  if (error) throw error;
  return { sbPath: path, name: file.name, size: file.size, type: file.type, uploadedAt: nowISO() };
}
async function deleteFromStorage(paths){
  const list = (Array.isArray(paths) ? paths : [paths]).filter(p => p && !String(p).startsWith('shop/products/'));
  if (!sb || !list.length || !isOwner()) return;
  const { error } = await sb.storage.from(BUCKET).remove(list);
  if (error) console.warn('Storage delete failed', error);
}
const _signed = new Map();
async function signedUrls(paths){
  const now = Date.now();
  const need = [...new Set(paths)].filter(p => p && !(_signed.has(p) && _signed.get(p).exp > now));
  if (need.length && sb){
    const { data, error } = await sb.storage.from(BUCKET).createSignedUrls(need, 3600);
    if (!error) (data || []).forEach(d => { if (d.signedUrl) _signed.set(d.path, { url: d.signedUrl, exp: now + 50 * 60 * 1000 }); });
  }
  return paths.map(p => _signed.get(p)?.url || '');
}
async function mediaUrl(item){
  if (!item) return '';
  if (item._local) return item._local;
  if (item.sbPath) return (await signedUrls([item.sbPath]))[0];
  return item.url || '';
}
function hasImage(item){ return !!(item && (item._local || item.sbPath || item.url) && (!item.type || String(item.type).startsWith('image/'))); }
function photoAttrs(item){
  if (!item) return 'src=""';
  if (item._local) return `src="${escapeHTML(item._local)}"`;
  if (item.sbPath){
    const cached = _signed.get(item.sbPath);
    return `src="${escapeHTML(cached && cached.exp > Date.now() ? cached.url : '')}" data-sb="${escapeHTML(item.sbPath)}"`;
  }
  return `src="${escapeHTML(item.url || '')}"`;
}
async function hydrateImages(root){
  const imgs = Array.from((root || document).querySelectorAll('img[data-sb]:not([data-hydrated])'));
  if (!imgs.length) return;
  imgs.forEach(i => i.setAttribute('data-hydrated', '1'));
  const urls = await signedUrls(imgs.map(i => i.dataset.sb));
  imgs.forEach((img, k) => { if (urls[k] && img.getAttribute('src') !== urls[k]) img.src = urls[k]; });
}
new MutationObserver(muts => { if (muts.some(m => m.addedNodes.length)) hydrateImages(document); })
  .observe(document.documentElement, { childList: true, subtree: true });

function humanSize(bytes){
  if (!bytes) return '0 B';
  const k = 1024, u = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), u.length - 1);
  return (bytes / Math.pow(k, i)).toFixed(i ? 1 : 0) + ' ' + u[i];
}
// File type badge: coloured tile with the file's extension
function fileIcon(type, name){
  const ext = (String(name || '').match(/\.([a-z0-9]{1,4})$/i) || [])[1];
  const t_ = String(type || '');
  const kind = t_.startsWith('image/') ? 'img' : /pdf/.test(t_) ? 'pdf' : /word|document/.test(t_) ? 'doc' : /sheet|excel|csv/.test(t_) ? 'xls' : /zip|rar|compressed/.test(t_) ? 'zip' : /html|text/.test(t_) ? 'txt' : 'other';
  const label = (ext || { img: 'IMG', pdf: 'PDF', doc: 'DOC', xls: 'XLS', zip: 'ZIP', txt: 'TXT', other: 'FILE' }[kind]).toUpperCase().slice(0, 4);
  return `<span class="ftype ${kind}" aria-hidden="true">${escapeHTML(label)}</span>`;
}
function downscaleImage(file, maxDim = 1600, quality = 0.85){
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = ev => {
      const img = new Image();
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDim || height > maxDim){ const s = maxDim / Math.max(width, height); width = Math.round(width * s); height = Math.round(height * s); }
        const canvas = document.createElement('canvas');
        canvas.width = width; canvas.height = height;
        canvas.getContext('2d').drawImage(img, 0, 0, width, height);
        canvas.toBlob(b => b ? resolve(b) : reject(new Error('encode failed')), 'image/jpeg', quality);
      };
      img.onerror = reject;
      img.src = ev.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}
function readAsDataURL(blob){
  return new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = rej; r.readAsDataURL(blob); });
}
async function downloadUrl(url, filename){
  if (!url) return;
  try {
    const res = await fetch(url); const blob = await res.blob();
    downloadBlob(blob, filename);
  } catch { window.open(url, '_blank'); }
}
function downloadBlob(blob, filename){
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = filename || 'download';
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 800);
}

// ---------- ROUTER ----------
const VIEWS = ['dashboard', 'customers', 'form', 'detail', 'products', 'reports', 'settings'];
const OWNER_ONLY_VIEWS = ['reports'];
let currentView = 'dashboard', currentCtx = null;
const _scrollMem = {};
const VIEW_TITLES = { dashboard: 'Home', customers: 'Customers', detail: 'Customer', products: 'Products', reports: 'Reports', settings: 'Settings' };

function navigate(v, ctx){
  if (OWNER_ONLY_VIEWS.includes(v) && !isOwner()) v = 'dashboard';
  if (currentView === 'form' && v !== 'form' && typeof leaveForm === 'function') leaveForm();
  closeSheet();
  _scrollMem[currentView] = window.scrollY;
  currentView = v; currentCtx = ctx || null;
  document.body.dataset.view = v;
  const split = typeof isWide === 'function' && isWide() && (v === 'customers' || v === 'detail');
  document.body.classList.toggle('split', split);
  VIEWS.forEach(x => { const el = $(x + 'View'); if (el) el.style.display = (x === v || (split && (x === 'customers' || x === 'detail'))) ? 'block' : 'none'; });
  document.querySelectorAll('.bottom-nav button').forEach(b => b.classList.toggle('active', b.dataset.view === v || (v === 'detail' && b.dataset.view === 'customers') || (v === 'form' && b.dataset.view === 'customers')));
  $('pageTitle').textContent = v === 'form' ? t(ctx?.id ? 'Edit customer' : 'New customer') : t(VIEW_TITLES[v] || 'Codea');
  const fab = $('fab');
  const fabOn = v === 'dashboard' || v === 'customers' || (v === 'products' && isOwner());
  fab.style.display = fabOn ? 'flex' : 'none';
  fab.setAttribute('aria-label', t(v === 'products' ? 'Add product' : 'Add customer'));
  if (!split || v === 'customers') window.scrollTo(0, 0);
  if (split) $('detailView').scrollTop = 0;
  renderView();
  // coming back to a list: return to where you were
  if (['customers', 'products', 'dashboard'].includes(v) && !ctx && _scrollMem[v]) requestAnimationFrame(() => window.scrollTo(0, _scrollMem[v]));
}
function renderView(){
  const v = currentView, ctx = currentCtx;
  if (v === 'dashboard') renderDashboard();
  const split = document.body.classList.contains('split');
  if (v === 'customers' || split) renderCustomers();
  if (split) renderDetail(v === 'detail' ? ctx?.id : null);
  else if (v === 'detail') renderDetail(ctx?.id);
  if (v === 'form') openForm(ctx?.id);
  if (v === 'products') renderProducts();
  if (v === 'reports') renderReports();
  if (v === 'settings') renderSettings();
}
function refreshCurrentView(){
  if (!currentUser || !myRole) return;
  if (currentView === 'form') return;         // never interrupt typing
  if (currentView === 'detail' && currentCtx?.id && !loadAll('customers').some(c => c.id === currentCtx.id)){ navigate('customers'); return; }
  if ($('keypad')) return;            // don't redraw behind an open number pad
  renderView();
}

function applyRoleUI(){
  document.body.classList.toggle('role-owner', isOwner());
  document.body.classList.toggle('role-staff', myRole === 'staff');
  if (OWNER_ONLY_VIEWS.includes(currentView) && !isOwner()) navigate('dashboard');
}

document.querySelectorAll('.bottom-nav button').forEach(b => b.addEventListener('click', () => navigate(b.dataset.view)));
$('fab').addEventListener('click', () => currentView === 'products' ? openProductForm() : navigate('form'));
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('sheet')) closeSheet(); });

// ---------- AUTH ----------
function showScreen(which, msg){
  if (typeof hideSplash === 'function') hideSplash();
  $('loginScreen').style.display = which === 'login' ? 'flex' : 'none';
  $('noAccessScreen').style.display = which === 'noaccess' ? 'flex' : 'none';
  $('app').style.display = which === 'app' ? 'block' : 'none';
  if (which === 'login'){ $('loginHint').innerHTML = msg || ''; }
}
function configMissingMsg(){ return `<span style="color:var(--owed)">${escapeHTML(t('Supabase is not set up yet. Put your project URL and key in config.js.'))}</span>`; }

async function startSession(user){
  currentUser = user;
  myRole = readCache('role', null);
  shop = { ...shop, ...(readCache('shop', {}) || {}) };
  members = readCache('members', []);
  if (myRole){ applyRoleUI(); showScreen('app'); navigate('dashboard'); }
  // Ask the server who we are
  if (navigator.onLine){
    const { data, error } = await sb.from('members').select('role').eq('user_id', user.id).maybeSingle();
    if (!error){
      const role = data?.role || null;
      if (!role){ myRole = null; writeCache('role', null); showScreen('noaccess'); $('noAccessEmail').textContent = user.email; return; }
      if (role !== myRole){ myRole = role; writeCache('role', role); applyRoleUI(); showScreen('app'); navigate('dashboard'); }
    }
  }
  if (!myRole){ showScreen('noaccess'); $('noAccessEmail').textContent = user.email; return; }
  subscribeRealtime();
  await flushQueue();
  if (await pullFromServer()) refreshCurrentView();
  setSyncStatus(pendingCount() ? (navigator.onLine ? 'syncing' : 'offline') : 'idle');
  if (isOwner() && typeof offerLegacyImport === 'function') offerLegacyImport();
}

$('loginForm').addEventListener('submit', async e => {
  e.preventDefault();
  if (!sb){ showScreen('login', configMissingMsg()); return; }
  const btn = $('loginBtn');
  btn.disabled = true; btn.textContent = t('Signing in…');
  const ld = showLoader('coin', t('Signing in…'), { minMs: 1300 });
  const { data, error } = await sb.auth.signInWithPassword({ email: $('loginUser').value.trim(), password: $('loginPass').value });
  ld.done();
  btn.disabled = false; btn.textContent = t('Sign in');
  if (error){
    const msg = error.message === 'Invalid login credentials' ? t('Wrong email or password. Check both and try again.') : friendlyError(error);
    showScreen('login', `<span style="color:var(--unpaid)">${escapeHTML(msg)}</span>`);
    return;
  }
  $('loginPass').value = '';
  startSession(data.user);
});

async function signOut(){
  if (pendingCount() && !await appConfirm(t('Some changes have not reached the server yet. Sign out anyway? They stay on this phone and sync next time you sign in here.'))) return;
  unsubscribeRealtime();
  if (sb) await sb.auth.signOut();
  currentUser = null; myRole = null;
  showScreen('login');
}
$('logoutBtn').addEventListener('click', signOut);

/* ---------- Light / dark (dark by default, like codeatech.net) ---------- */
function currentTheme(){ return document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark'; }
function applyTheme(th){
  document.documentElement.setAttribute('data-theme', th);
  const m = document.getElementById('themeColor'); if (m) m.setAttribute('content', th === 'dark' ? '#070b16' : '#f4f7fb');
  document.querySelectorAll('img.topbar-logo, img.brand-logo, img.nav-logo').forEach(img => { img.src = th === 'dark' ? 'icons/logo-dark.png' : 'icons/logo.png'; });
  const u = document.querySelector('#themeBtn use'); if (u) u.setAttribute('href', th === 'dark' ? '#i-moon' : '#i-sun');
}
function toggleTheme(){
  const th = currentTheme() === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('codea_theme', th); } catch {}
  applyTheme(th);
  if (typeof currentView !== 'undefined' && currentView === 'dashboard' && typeof navigate === 'function') navigate(currentView, currentCtx);
}
applyTheme(currentTheme());
$('noAccessSignOut').addEventListener('click', signOut);

// ---------- BOOT (after every script has loaded) ----------
window.addEventListener('DOMContentLoaded', async function boot(){
  applyI18n();
  if (!sb){ showScreen('login', configMissingMsg()); return; }
  const { data } = await sb.auth.getSession();
  if (data?.session?.user) startSession(data.session.user);
  else showScreen('login');
  sb.auth.onAuthStateChange((event, session) => {
    if (event === 'SIGNED_OUT' && currentUser){ currentUser = null; myRole = null; unsubscribeRealtime(); showScreen('login'); }
    if (event === 'TOKEN_REFRESHED' && session?.user) currentUser = session.user;
  });
});
