/* =========================================================
   CODEA — customers
   Home, customer list, add/edit form, customer page,
   payments, notes, order status, WhatsApp, photo viewer.
   ========================================================= */

const STATUS_LABEL = { paid: 'Paid', partial: 'Partly paid', unpaid: 'Unpaid' };
const ORDER_LABEL  = { ordered: 'Ordered', ready: 'Ready', delivered: 'Delivered' };

function payState(c){ return computeStatus(c.total, paidOf(c)); }
function statusBadge(c){ const s = payState(c); return `<span class="badge ${s}">${escapeHTML(t(STATUS_LABEL[s]))}</span>`; }
function orderBadge(c){ const s = c.orderStatus || 'ordered'; return `<span class="pill order-${s}">${escapeHTML(t(ORDER_LABEL[s]))}</span>`; }
function initialsOf(name){ return (name || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0] || '').join('').toUpperCase(); }
function firstImage(c){ return (c.items || []).find(hasImage) || null; }

// ---------- WHATSAPP ----------
function waNumber(phone){
  let d = String(phone || '').replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  else if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('961')) { /* already international */ }
  else if (d.startsWith('0')) d = '961' + d.slice(1);
  else if (d.length >= 7 && d.length <= 8) d = '961' + d;
  return d.length >= 8 ? d : '';
}
function openWhatsApp(phone, text){
  const n = waNumber(phone);
  const url = `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
  window.open(url, '_blank', 'noopener');
  flashLoader('ticks', t('Opening WhatsApp…'), 1300);
}
function waMessage(kind, c){
  const owed = owedOf(c);
  const vars = {
    name: (c.name || '').split(' ')[0] || c.name || '',
    shop: shop.shop_name || 'Codea',
    amount: fmt(owed), lbp: fmtLBP(owed),
    order: c.service ? (lang() === 'ar' ? ` (${c.service})` : ` (${c.service})`) : '',
    total: fmt(c.total), paid: fmt(paidOf(c)),
    invoice: c.invoiceNo ? 'INV-' + String(c.invoiceNo).padStart(4, '0') : ''
  };
  if (kind === 'reminder') return t('Hello {name}, this is {shop}. A friendly reminder that {amount} ({lbp}) is still due for your order{order}. Thank you!', vars);
  if (kind === 'ready')    return owed > 0
    ? t('Hello {name}, your order{order} from {shop} is ready. Remaining to pay: {amount} ({lbp}).', vars)
    : t('Hello {name}, your order{order} from {shop} is ready. See you soon!', vars);
  if (kind === 'thanks')   return t('Hello {name}, thank you for your payment. Total {total}, paid {paid}. {shop}', vars);
  return t('Hello {name}, ', vars);
}
function openWhatsAppSheet(id){
  const c = loadAll('customers').find(x => x.id === id); if (!c) return;
  if (!waNumber(c.phone)){ toast(t('Add a phone number for this customer first.'), 'error'); return; }
  const owed = owedOf(c);
  const opts = [
    owed > 0 ? ['reminder', t('Payment reminder'), waMessage('reminder', c)] : null,
    ['ready', t('Order is ready'), waMessage('ready', c)],
    owed <= 0 ? ['thanks', t('Thank you for paying'), waMessage('thanks', c)] : null
  ].filter(Boolean);
  const sheet = openSheet(`
    <div class="sheet-head"><h3>${escapeHTML(t('Message on WhatsApp'))}</h3><button class="sheet-x" onclick="closeSheet()" aria-label="${escapeHTML(t('Close'))}">×</button></div>
    <div class="sheet-body">
      <div class="choice-list">
        ${opts.map(([k, label, text]) => `
          <button type="button" class="choice" data-k="${k}">
            <span class="choice-title">${escapeHTML(label)}</span>
            <span class="choice-sub">${escapeHTML(text)}</span>
          </button>`).join('')}
      </div>
      <button type="button" class="btn ghost block" id="waInvoiceBtn"><svg width="16" height="16"><use href="#i-doc"/></svg>${escapeHTML(t('Send invoice PDF'))}</button>
    </div>`);
  sheet.querySelectorAll('.choice').forEach(b => b.addEventListener('click', () => {
    const o = opts.find(x => x[0] === b.dataset.k);
    closeSheet(); openWhatsApp(c.phone, o[2]); logEvent(c.id, 'reminder');
  }));
  sheet.querySelector('#waInvoiceBtn').addEventListener('click', () => { closeSheet(); openInvoice(c.id, { whatsapp: true }); });
}

// ---------- HOME ----------
function renderTopItems(list){
  const el = $('topItemsList'); if (!el) return;
  const items = [];
  list.forEach(c => allLines(c).forEach(it => {
    if (Number(it.price || 0) <= 0) return;
    items.push({ it, profit: lineSales(it) - lineCost(it), price: lineSales(it), customer: c.name || '', customerId: c.id });
  }));
  items.sort((a, b) => b.profit - a.profit);
  const top = items.slice(0, 5);
  if (!top.length){ el.innerHTML = `<div class="empty">${escapeHTML(t('Add a cost and price to items to see which earn you the most.'))}</div>`; return; }
  el.innerHTML = top.map(x => {
    const margin = x.price > 0 ? (x.profit / x.price * 100) : 0;
    const thumb = hasImage(x.it) ? `<img class="card-photo" ${photoAttrs(x.it)} alt="">` : `<div class="card-photo"><svg width="20" height="20"><use href="#i-box"/></svg></div>`;
    return `
      <div class="card" onclick="navigate('detail',{id:'${escapeHTML(x.customerId)}'})">
        ${thumb}
        <div class="card-body">
          <div class="card-name">${escapeHTML(x.it.name || t('Item'))}${qtyOf(x.it) > 1 ? ` × ${qtyOf(x.it)}` : ''}</div>
          <div class="card-sub">${escapeHTML(x.customer)}, ${escapeHTML(t('{n}% margin', { n: margin.toFixed(0) }))}</div>
        </div>
        <div class="card-right">
          <div class="card-amount profit-pos">+${fmt(x.profit)}</div>
          <div class="card-meta">${escapeHTML(t('sold for {amount}', { amount: fmt(x.price) }))}</div>
        </div>
      </div>`;
  }).join('');
}

let chartRange = '14d', _chartBars = [], _chartPick = null;
function chartBuckets(list){
  const rtl = lang() === 'ar';
  let buckets = [];
  if (chartRange === '12m'){
    const ym = today().slice(0, 7);
    for (let i = 11; i >= 0; i--) buckets.push({ key: shiftMonth(ym, -i), v: 0 });
    const idx = Object.fromEntries(buckets.map((b, i) => [b.key, i]));
    list.forEach(c => { const k = saleDate(c).slice(0, 7); if (k in idx) buckets[idx[k]].v += customerProfit(c); });
    buckets.forEach(b => { const [y, m] = b.key.split('-').map(Number); b.label = new Date(y, m - 1, 15).toLocaleDateString(rtl ? 'ar-LB-u-nu-latn' : 'en-GB', { month: 'short', year: '2-digit' }); });
  } else {
    const n = chartRange === '30d' ? 30 : chartRange === '7d' ? 7 : 14;
    for (let i = n - 1; i >= 0; i--){ const d = new Date(); d.setDate(d.getDate() - i); buckets.push({ key: localDate(d), v: 0 }); }
    const idx = Object.fromEntries(buckets.map((b, i) => [b.key, i]));
    list.forEach(c => { const d = saleDate(c); if (d in idx) buckets[idx[d]].v += customerProfit(c); });
    buckets.forEach(b => { b.label = new Date(b.key + 'T12:00:00').toLocaleDateString(rtl ? 'ar-LB-u-nu-latn' : 'en-GB', { weekday: n <= 7 ? 'short' : undefined, day: 'numeric', month: 'short' }); });
  }
  if (rtl) buckets.reverse();
  return buckets;
}
function renderProfitChart(list){
  const canvas = $('profitChart'); if (!canvas || !canvas.offsetParent) return;
  const ctx = canvas.getContext('2d');
  const dpr = window.devicePixelRatio || 1;
  const cssW = canvas.clientWidth || 300, cssH = 160;
  canvas.width = cssW * dpr; canvas.height = cssH * dpr; canvas.style.height = cssH + 'px';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const rtl = lang() === 'ar';
  const buckets = chartBuckets(list);
  const W = cssW, H = cssH, padL = rtl ? 4 : 44, padR = rtl ? 44 : 4, padT = 24, padB = 22;
  const chartW = W - padL - padR, chartH = H - padT - padB;
  const maxRaw = Math.max(0, ...buckets.map(b => b.v));
  const niceMax = (v => { if (v <= 0) return 10; const p = Math.pow(10, Math.floor(Math.log10(v))); return Math.ceil(v / p * 2) / 2 * p; })(maxRaw);
  const cText = cssVar('--text-3'), cLine = cssVar('--line'), cBar = cssVar('--ink'), cToday = cssVar('--accent');
  ctx.clearRect(0, 0, W, H);
  ctx.font = `500 11px ${cssVar('--font') || 'system-ui'}`;
  ctx.textBaseline = 'middle';
  [0, 0.5, 1].forEach(f => {
    const y = Math.round(padT + chartH - chartH * f) + 0.5;
    ctx.strokeStyle = cLine; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(padL, y); ctx.lineTo(W - padR, y); ctx.stroke();
    ctx.fillStyle = cText;
    const v = niceMax * f;
    ctx.textAlign = rtl ? 'left' : 'right';
    ctx.fillText('$' + (v >= 1000 ? (v / 1000).toFixed(v % 1000 ? 1 : 0) + 'k' : Math.round(v)), rtl ? W - padR + 8 : padL - 8, y);
  });
  const slot = chartW / buckets.length, barW = Math.max(3, Math.min(22, slot * 0.6));
  const lastIdx = rtl ? 0 : buckets.length - 1;
  _chartBars = [];
  buckets.forEach((b, i) => {
    const x = padL + slot * i + (slot - barW) / 2;
    const h = b.v > 0 ? Math.max(2, (b.v / niceMax) * chartH) : 0;
    _chartBars.push({ x0: padL + slot * i, x1: padL + slot * (i + 1), cx: x + barW / 2, top: padT + chartH - h, b });
    const picked = _chartPick === b.key;
    if (h > 0){
      ctx.fillStyle = picked || i === lastIdx ? cToday : cBar;
      ctx.globalAlpha = picked || i === lastIdx ? 1 : (_chartPick ? 0.45 : 0.85);
      const r = Math.min(4, barW / 2, h), y = padT + chartH - h;
      ctx.beginPath(); ctx.moveTo(x, padT + chartH); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.lineTo(x + barW - r, y); ctx.quadraticCurveTo(x + barW, y, x + barW, y + r); ctx.lineTo(x + barW, padT + chartH);
      ctx.closePath(); ctx.fill(); ctx.globalAlpha = 1;
    } else { ctx.fillStyle = picked ? cToday : cLine; ctx.fillRect(x, padT + chartH - 2, barW, 2); }
  });
  ctx.fillStyle = cText; ctx.textBaseline = 'top';
  const marks = [[0, 'left'], [Math.floor(buckets.length / 2), 'center'], [buckets.length - 1, 'right']];
  marks.forEach(([i, align]) => {
    ctx.textAlign = align;
    const x = align === 'left' ? padL + (slot - barW) / 2 : align === 'right' ? W - padR - (slot - barW) / 2 : padL + slot * i + slot / 2;
    ctx.fillText(i === lastIdx ? (chartRange === '12m' ? t('This month') : t('Today')) : buckets[i].label, x, padT + chartH + 7);
  });
  // tapped bar: value bubble
  const pick = _chartBars.find(x => x.b.key === _chartPick);
  if (pick){
    const text = `${pick.b.label}: ${fmt(pick.b.v).replace(/[⁦⁩]/g, '')}`;
    ctx.font = `600 12px ${cssVar('--font') || 'system-ui'}`;
    const tw = ctx.measureText(text).width + 16;
    const bx = Math.max(2, Math.min(W - tw - 2, pick.cx - tw / 2)), by = Math.max(0, Math.min(pick.top - 26, padT + chartH - 26));
    ctx.fillStyle = cssVar('--text'); ctx.beginPath(); ctx.roundRect ? ctx.roundRect(bx, by, tw, 22, 6) : ctx.rect(bx, by, tw, 22); ctx.fill();
    ctx.fillStyle = cssVar('--bg'); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, bx + tw / 2, by + 11);
  }
  if (!canvas._tap){
    canvas._tap = true;
    canvas.addEventListener('click', e => {
      const r = canvas.getBoundingClientRect(), x = e.clientX - r.left;
      const hit = _chartBars.find(b => x >= b.x0 && x < b.x1);
      _chartPick = hit && hit.b.key !== _chartPick ? hit.b.key : null;
      renderProfitChart(loadCustomers());
    });
  }
}
function setChartRange(r){
  chartRange = r; _chartPick = null;
  document.querySelectorAll('#chartRange .seg').forEach(b => b.classList.toggle('on', b.dataset.r === r));
  renderProfitChart(loadCustomers());
}
let _chartTimer = null;
function redrawChartSoon(){ clearTimeout(_chartTimer); _chartTimer = setTimeout(() => { if (currentUser && isOwner() && currentView === 'dashboard') renderProfitChart(loadCustomers()); }, 150); }
window.addEventListener('resize', redrawChartSoon);
window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', redrawChartSoon);

// ---------- CUSTOMER LIST ----------
let listFilter = 'all', listSort = 'recent';
const FILTERS = [
  ['all', 'All'], ['owes', 'Owes money'], ['paid', 'Paid'],
  ['ordered', 'Ordered'], ['ready', 'Ready'], ['delivered', 'Delivered']
];
const SORTS = [['recent', 'Recently updated'], ['oldest', 'Waiting longest'], ['owed', 'Owes the most'], ['name', 'Name A–Z']];

function showOwedList(){ listFilter = 'owes'; listSort = 'oldest'; navigate('customers'); }

function customerMatches(c, q){
  if (!q) return true;
  const digits = q.replace(/\D/g, '');
  const hay = [c.name, c.service, c.notes, ...(c.items || []).map(i => i.name), ...(c.files || []).map(f => f.name),
    ...(c.notesLog || []).map(n => n.text), c.invoiceNo ? 'inv-' + String(c.invoiceNo).padStart(4, '0') : ''].join(' ').toLowerCase();
  if (hay.includes(q)) return true;
  if (digits.length >= 3 && String(c.phone || '').replace(/\D/g, '').includes(digits)) return true;
  return false;
}
$('searchInput').addEventListener('input', () => renderCustomers());

// ---------- FORM ----------
let formState = { customerId: '', isNew: true, items: [], files: [], added: [], removed: [], saved: true, orderStatus: 'ordered' };

// ---- drafts: unsaved form changes survive leaving the screen or closing the app ----
function loadDraft(){ return readCache('draft', null); }
function clearDraft(){ try { localStorage.removeItem(cacheKey('draft')); } catch {} }
function snapshotForm(){
  const keep = arr => arr.filter(x => !x._uploading).map(({ _local, _uploading, ...r }) => r);
  return { customerId: formState.customerId, isNew: formState.isNew, savedAt: nowISO(),
    name: $('fName').value, phone: $('fPhone').value, service: $('fService').value, total: $('fTotal').value,
    received: $('fReceived').value, receivedCur: $('fReceivedCur').value, notes: $('fNotes').value,
    orderStatus: formState.orderStatus, items: keep(formState.items), files: keep(formState.files),
    added: formState.added.slice(), removed: formState.removed.slice() };
}
let _draftTimer = null;
function markDirty(){
  if (currentView !== 'form' || formState.saved) return;
  formState.dirty = true;
  clearTimeout(_draftTimer);
  _draftTimer = setTimeout(() => { if (currentView === 'form' && !formState.saved) writeCache('draft', snapshotForm()); }, 400);
}
function applyDraft(d){
  $('fName').value = d.name || ''; $('fPhone').value = d.phone || ''; $('fService').value = d.service || '';
  $('fTotal').value = d.total || ''; $('fReceived').value = d.received || ''; $('fReceivedCur').value = d.receivedCur || 'USD';
  $('fNotes').value = d.notes || '';
  formState.items = d.items || []; formState.files = d.files || [];
  formState.added = d.added || []; formState.removed = d.removed || [];
  formState.orderStatus = d.orderStatus || 'ordered'; formState.dirty = true;
  renderOrderStatusPicker(); renderItems(); renderFiles(); checkDuplicate();
}
function discardDraft(d){
  const saved = loadAll('customers').find(x => x.id === d.customerId);
  const keep = new Set(saved ? allLines(saved).map(i => i.sbPath).filter(Boolean) : []);
  deleteFromStorage((d.added || []).filter(p => !keep.has(p)));
  clearDraft();
}
function showDraftBanner(d, restored){
  const b = $('draftBanner');
  b.innerHTML = restored
    ? `<span>${escapeHTML(t('Your unsaved changes were restored.'))}</span><button type="button" class="link-btn" id="draftDiscard">${escapeHTML(t('Discard them'))}</button>`
    : `<span>${escapeHTML(t('You didn’t finish adding “{name}”.', { name: d.name || t('a customer') }))}</span><span class="draft-actions"><button type="button" class="link-btn" id="draftUse">${escapeHTML(t('Continue'))}</button><button type="button" class="link-btn muted-link" id="draftDiscard">${escapeHTML(t('Discard'))}</button></span>`;
  b.hidden = false;
  $('draftUse')?.addEventListener('click', () => { formState.customerId = d.customerId; applyDraft(d); b.hidden = true; });
  $('draftDiscard').addEventListener('click', () => { discardDraft(d); b.hidden = true; formState.added = []; formState.removed = []; openForm(d.isNew ? null : d.customerId); });
}

function leaveForm(){
  if (!formState.saved){
    if (formState.cancelled || !formState.dirty){
      if (formState.added.length) deleteFromStorage(formState.added);
      const d = loadDraft(); if (d && d.customerId === formState.customerId) clearDraft();
    } else {
      clearTimeout(_draftTimer); writeCache('draft', snapshotForm());
      toast(t('Your changes are kept as a draft.'));
    }
  }
  formState.added = []; formState.saved = true;
}

function openForm(id){
  const c = id ? loadAll('customers').find(x => x.id === id) : null;
  formState = {
    customerId: c ? c.id : uid('c'), isNew: !c,
    items: c ? JSON.parse(JSON.stringify(c.items || [])) : [],
    files: c ? JSON.parse(JSON.stringify(c.files || [])) : [],
    added: [], removed: [], saved: false, dirty: false, cancelled: false,
    orderStatus: c?.orderStatus || 'ordered'
  };
  $('draftBanner').hidden = true; $('dupHint').innerHTML = '';
  $('customerId').value = c ? c.id : '';
  $('fName').value = c?.name || '';
  $('fPhone').value = c?.phone || '';
  $('fService').value = c?.service || '';
  $('fTotal').value = c ? Number(c.total || 0).toFixed(2) : '';
  $('fReceived').value = '';
  $('fReceivedCur').value = 'USD';
  $('fNotes').value = c?.notes || '';
  document.body.classList.toggle('form-new', !c);
  document.body.classList.toggle('form-edit', !!c);
  renderOrderStatusPicker();
  renderItems(); renderFiles();
  fillItemSuggestions();
  const d = loadDraft();
  if (d && c && d.customerId === c.id){ applyDraft(d); showDraftBanner(d, true); }
  else if (d && !c && d.isNew){ showDraftBanner(d, false); }
  formState._ready = true;
  setTimeout(() => { if (!c && !('ontouchstart' in window)) $('fName').focus(); }, 50);
}

// ---- duplicate customer warning ----
function checkDuplicate(){
  const hint = $('dupHint'); if (!hint) return;
  if (!formState.isNew){ hint.innerHTML = ''; return; }
  const name = $('fName').value.trim().toLowerCase();
  const digits = $('fPhone').value.replace(/\D/g, '').replace(/^(961|0)/, '');
  const match = loadCustomers().find(c =>
    (name.length >= 3 && (c.name || '').trim().toLowerCase() === name) ||
    (digits.length >= 7 && String(c.phone || '').replace(/\D/g, '').replace(/^(961|0)/, '') === digits));
  hint.innerHTML = match ? `<svg width="16" height="16" aria-hidden="true"><use href="#i-alert"/></svg><span>${escapeHTML(t('{name} is already a customer.', { name: match.name }))}</span><button type="button" class="link-btn" onclick="formState.cancelled=true;navigate('detail',{id:'${escapeHTML(match.id)}'})">${escapeHTML(t('Open their page'))}</button>` : '';
}
['fName', 'fPhone'].forEach(id => $(id).addEventListener('input', checkDuplicate));
$('customerForm').addEventListener('input', markDirty);
$('customerForm').addEventListener('change', markDirty);

// ---- item name suggestions (products + items sold before) ----
function fillItemSuggestions(){
  const names = new Map();
  loadProducts().filter(p => p.active !== false).forEach(p => names.set(p.name.trim().toLowerCase(), p.name));
  loadCustomers().forEach(c => (c.items || []).forEach(i => { const n = (i.name || '').trim(); if (n && !/^(IMG|WhatsApp Image|Screenshot)/i.test(n)) names.set(n.toLowerCase(), n); }));
  $('itemNames').innerHTML = [...names.values()].slice(0, 300).map(n => `<option value="${escapeHTML(n)}"></option>`).join('');
}
window.itemNameChosen = function(i, value){
  const it = formState.items[i]; if (!it || it.productId) return;
  const p = loadProducts().find(x => x.active !== false && x.name.trim().toLowerCase() === String(value).trim().toLowerCase());
  if (!p || Number(it.price || 0)) return;
  Object.assign(it, { productId: p.id, price: Number(p.price || 0), ...(isOwner() ? { cost: Number(p.cost || 0) } : {}) });
  if (!it.sbPath && !it._local && p.photo?.sbPath) Object.assign(it, { sbPath: p.photo.sbPath, type: 'image/jpeg' });
  renderItems(); markDirty();
  toast(t('Price filled in from your products.'));
};
function renderOrderStatusPicker(){
  if (formState._ready) markDirty();
  const box = $('fOrderStatus');
  box.innerHTML = ORDER_STATUSES.map(s => `<button type="button" role="radio" aria-checked="${s === formState.orderStatus}" class="seg ${s === formState.orderStatus ? 'on' : ''}" data-s="${s}">${escapeHTML(t(ORDER_LABEL[s]))}</button>`).join('');
  box.querySelectorAll('.seg').forEach(b => b.onclick = () => { formState.orderStatus = b.dataset.s; renderOrderStatusPicker(); });
}

function itemCardHTML(it, i){
  const price = Number(it.price || 0), cost = Number(it.cost || 0), q = qtyOf(it);
  const profit = (price - cost) * q, margin = price > 0 ? ((price - cost) / price * 100) : 0;
  const prod = it.productId ? loadProducts().find(p => p.id === it.productId) : null;
  return `
  <div class="item-card" data-i="${i}">
    <div class="item-photo">
      ${hasImage(it) ? `<img ${photoAttrs(it)} alt="" onclick="openLightbox(${i},'form')">` : `<div class="item-noimg"><svg width="22" height="22"><use href="#i-box"/></svg></div>`}
      ${it._uploading ? `<div class="uploading">${LOADERS.tank()}<div>${escapeHTML(t('Uploading…'))}</div></div>` : ''}
    </div>
    <div class="item-fields">
      <div class="item-top">
        <input type="text" class="item-name-input" placeholder="${escapeHTML(t('Item name'))}" value="${escapeHTML(it.name || '')}" oninput="updateItemField(${i},'name',this.value)" onchange="itemNameChosen(${i},this.value)" list="itemNames" />
        <button type="button" class="icon-mini danger" onclick="removeItem(${i})" aria-label="${escapeHTML(t('Remove item'))}"><svg width="16" height="16"><use href="#i-trash"/></svg></button>
      </div>
      ${prod ? `<div class="item-from">${escapeHTML(t('From products'))}${prod.stock !== null && prod.stock !== undefined ? ', ' + escapeHTML(tn('{n} left', '{n} left', prod.stock)) : ''}</div>` : ''}
      <div class="item-price-row">
        <div class="item-price-col qty-col">
          <label>${escapeHTML(t('Qty'))}</label>
          <div class="stepper">
            <button type="button" onclick="stepQty(${i},-1)" aria-label="−">−</button>
            <input type="number" min="1" step="1" value="${q}" inputmode="numeric" oninput="updateItemField(${i},'qty',this.value)" />
            <button type="button" onclick="stepQty(${i},1)" aria-label="+">+</button>
          </div>
        </div>
        <div class="item-price-col owner-only">
          <label>${escapeHTML(t('Cost'))}</label>
          <input type="number" step="0.01" min="0" value="${cost || ''}" placeholder="0" inputmode="decimal" oninput="updateItemField(${i},'cost',this.value)" />
        </div>
        <div class="item-price-col">
          <label>${escapeHTML(t('Price'))}</label>
          <input type="number" step="0.01" min="0" value="${price || ''}" placeholder="0" inputmode="decimal" oninput="updateItemField(${i},'price',this.value)" />
        </div>
      </div>
      <div class="item-profit-row owner-only ${profit > 0 ? 'positive' : (profit < 0 ? 'negative' : '')}">
        <span>${escapeHTML(t('Profit'))}: <b>${fmt(profit)}</b></span>${price > 0 ? `<span class="item-margin">${margin.toFixed(0)}%</span>` : ''}
      </div>
    </div>
  </div>`;
}
function renderItems(){
  if (formState._ready) markDirty();
  const n = formState.items.length;
  $('itemCount').textContent = n ? String(n) : '';
  $('itemList').innerHTML = formState.items.map(itemCardHTML).join('');
  ['addPhotoBtn', 'addProductBtn', 'addPlainItemBtn'].forEach(id => $(id).classList.toggle('disabled', n >= MAX_ITEMS));
  updateItemsTotal();
}
function refreshItemRow(i){
  const it = formState.items[i]; const card = document.querySelector(`#itemList .item-card[data-i="${i}"]`); if (!it || !card) return;
  const price = Number(it.price || 0), cost = Number(it.cost || 0), q = qtyOf(it);
  const profit = (price - cost) * q, margin = price > 0 ? ((price - cost) / price * 100) : 0;
  const row = card.querySelector('.item-profit-row');
  row.className = 'item-profit-row owner-only ' + (profit > 0 ? 'positive' : (profit < 0 ? 'negative' : ''));
  row.innerHTML = `<span>${escapeHTML(t('Profit'))}: <b>${fmt(profit)}</b></span>${price > 0 ? `<span class="item-margin">${margin.toFixed(0)}%</span>` : ''}`;
}
window.updateItemField = function(i, field, value){
  const it = formState.items[i]; if (!it) return;
  if (field === 'name') it.name = value;
  else if (field === 'qty') it.qty = Math.max(1, Math.round(num(value)) || 1);
  else it[field] = num(value);
  refreshItemRow(i); updateItemsTotal(); markDirty();
};
window.stepQty = function(i, d){
  const it = formState.items[i]; if (!it) return;
  it.qty = Math.max(1, qtyOf(it) + d);
  const input = document.querySelector(`#itemList .item-card[data-i="${i}"] .stepper input`);
  if (input) input.value = it.qty;
  refreshItemRow(i); updateItemsTotal(); markDirty();
};
window.removeItem = async function(i){
  const it = formState.items[i]; if (!it) return;
  if (it._uploading){ toast(t('Please wait for the upload to finish.'), 'error'); return; }
  if (!await appConfirm(t('Remove “{name}”?', { name: it.name || t('this item') }), { ok: t('Remove'), danger: true })) return;
  if (it.sbPath && !it.productId){
    const k = formState.added.indexOf(it.sbPath);
    if (k > -1){ formState.added.splice(k, 1); deleteFromStorage(it.sbPath); }
    else formState.removed.push(it.sbPath);
  }
  formState.items.splice(i, 1);
  renderItems();
};

function updateItemsTotal(){
  const lines = [...formState.items, ...formState.files];
  const priced = lines.some(it => Number(it.price || 0) > 0);
  const sales = lines.reduce((s, it) => s + lineSales(it), 0);
  const cost = lines.reduce((s, it) => s + lineCost(it), 0);
  const tot = $('fTotal');
  if (priced){ tot.value = sales.toFixed(2); tot.readOnly = true; }
  else { tot.readOnly = false; }
  const summary = $('itemsSummary');
  summary.style.display = lines.length ? 'grid' : 'none';
  summary.classList.toggle('one', !isOwner());
  summary.innerHTML = `
    <div class="items-sum-cell"><span>${escapeHTML(t('Sales'))}</span><b>${fmt(sales)}</b></div>
    <div class="items-sum-cell owner-only"><span>${escapeHTML(t('Cost'))}</span><b>${fmt(cost)}</b></div>
    <div class="items-sum-cell owner-only ${sales - cost >= 0 ? 'positive' : 'negative'}"><span>${escapeHTML(t('Profit'))}</span><b>${fmt(sales - cost)}</b></div>`;
  updateFormBalance();
}
function updateFormBalance(){
  const total = num($('fTotal').value);
  const existing = !formState.isNew ? loadAll('customers').find(x => x.id === formState.customerId) : null;
  const paid = existing ? paidOf(existing) : toUSD($('fReceived').value, $('fReceivedCur').value);
  const left = Math.max(0, total - paid);
  $('formBalance').innerHTML = total > 0
    ? `${escapeHTML(t('Paid'))} <b>${fmt(paid)}</b> · ${escapeHTML(t('Remaining'))} <b class="${left > 0 ? 'owes' : 'paid'}">${fmt(left)}</b>${left > 0 ? ` <span class="muted">(${fmtLBP(left)})</span>` : ''}`
    : '';
}
['fTotal', 'fReceived'].forEach(id => $(id).addEventListener('input', updateFormBalance));
$('fReceivedCur').addEventListener('change', updateFormBalance);

// Photos → items
$('photoInput').addEventListener('change', async e => {
  const files = Array.from(e.target.files || []); e.target.value = '';
  if (!navigator.onLine){ toast(t('You are offline. Photos can be added when you are back online.'), 'error'); return; }
  for (const file of files){
    if (formState.items.length >= MAX_ITEMS){ toast(t('You can add up to {n} items.', { n: MAX_ITEMS }), 'error'); break; }
    let blob; try { blob = await downscaleImage(file); } catch { blob = file; }
    const rawName = (file.name || 'photo').replace(/\.[^.]+$/, '');
    const entry = { id: uid('it'), _local: await readAsDataURL(blob), _uploading: true, name: /^(IMG|image|photo|PXL|DSC)[-_ ]?\d/i.test(rawName) ? '' : rawName, price: 0, cost: 0, qty: 1, size: blob.size, type: 'image/jpeg' };
    formState.items.push(entry); renderItems();
    try {
      const up = await uploadToStorage(new File([blob], (rawName || 'photo') + '.jpg', { type: 'image/jpeg' }), 'customers', formState.customerId);
      entry.sbPath = up.sbPath; entry.uploadedAt = up.uploadedAt; entry._uploading = false;
      formState.added.push(up.sbPath);
    } catch(err){
      toast(t('Photo upload failed') + ': ' + friendlyError(err), 'error');
      const i = formState.items.indexOf(entry); if (i > -1) formState.items.splice(i, 1);
    }
    renderItems();
  }
});
$('addPlainItemBtn').addEventListener('click', () => {
  if (formState.items.length >= MAX_ITEMS) return;
  formState.items.push({ id: uid('it'), name: '', price: 0, cost: 0, qty: 1 });
  renderItems();
  const inputs = document.querySelectorAll('#itemList .item-name-input'); inputs[inputs.length - 1]?.focus();
});
$('addProductBtn').addEventListener('click', () => openProductPicker(p => {
  formState.items.push({
    id: uid('it'), productId: p.id, name: p.name, price: Number(p.price || 0), cost: isOwner() ? Number(p.cost || 0) : undefined, qty: 1,
    ...(p.photo?.sbPath ? { sbPath: p.photo.sbPath, type: 'image/jpeg' } : {})
  });
  renderItems();
}));

// Files
function renderFiles(){
  if (formState._ready) markDirty();
  const n = formState.files.length;
  $('fileCount').textContent = n ? `${n} / ${MAX_FILES}` : '';
  $('addFileBtn').classList.toggle('disabled', n >= MAX_FILES);
  $('fileList').innerHTML = formState.files.map((f, i) => `
    <div class="file-item">
      <div class="file-icon">${fileIcon(f.type, f.name)}</div>
      <div class="file-body">
        <input type="text" class="file-name-input" value="${escapeHTML(f.name || '')}" oninput="formState.files[${i}].name=this.value" aria-label="${escapeHTML(t('File name'))}" />
        <div class="file-meta">${humanSize(f.size)}${f._uploading ? ' · ' + escapeHTML(t('Uploading…')) : ''}</div>
      </div>
      <div class="file-actions">
        ${f._uploading ? LOADERS.tank() : `
          ${(f.sbPath || f.url) ? `<button type="button" onclick="previewFile(${i},'form')" aria-label="${escapeHTML(t('Open'))}"><svg width="14" height="14"><use href="#i-search"/></svg></button>` : ''}
          <button type="button" class="del" onclick="removeFile(${i})" aria-label="${escapeHTML(t('Remove file'))}"><svg width="14" height="14"><use href="#i-trash"/></svg></button>`}
      </div>
    </div>`).join('');
  updateItemsTotal();
}
window.removeFile = async function(i){
  const f = formState.files[i]; if (!f || f._uploading) return;
  if (!await appConfirm(t('Remove “{name}”?', { name: f.name || t('this file') }), { ok: t('Remove'), danger: true })) return;
  if (f.sbPath){ const k = formState.added.indexOf(f.sbPath); if (k > -1){ formState.added.splice(k, 1); deleteFromStorage(f.sbPath); } else formState.removed.push(f.sbPath); }
  formState.files.splice(i, 1); renderFiles();
};
$('fileInput').addEventListener('change', async e => {
  const files = Array.from(e.target.files || []); e.target.value = '';
  if (!navigator.onLine){ toast(t('You are offline. Files can be added when you are back online.'), 'error'); return; }
  for (const file of files){
    if (formState.files.length >= MAX_FILES){ toast(t('You can attach up to {n} files.', { n: MAX_FILES }), 'error'); break; }
    if (file.size > 20 * 1024 * 1024){ toast(t('“{name}” is larger than 20 MB.', { name: file.name }), 'error'); continue; }
    const entry = { id: uid('f'), _uploading: true, name: file.name, size: file.size, type: file.type };
    formState.files.push(entry); renderFiles();
    try {
      const up = await uploadToStorage(file, 'customers', formState.customerId);
      entry.sbPath = up.sbPath; entry.uploadedAt = up.uploadedAt; entry._uploading = false;
      formState.added.push(up.sbPath);
    } catch(err){
      toast(t('File upload failed') + ': ' + friendlyError(err), 'error');
      const i = formState.files.indexOf(entry); if (i > -1) formState.files.splice(i, 1);
    }
    renderFiles();
  }
});

$('cancelBtn').addEventListener('click', () => {
  formState.cancelled = true;
  const id = $('customerId').value;
  navigate(id ? 'detail' : 'customers', id ? { id } : undefined);
});

$('customerForm').addEventListener('submit', e => {
  e.preventDefault();
  if (formState.items.some(x => x._uploading) || formState.files.some(x => x._uploading)){ toast(t('Please wait until all uploads finish, then save.'), 'error'); return; }
  const name = $('fName').value.trim();
  if (!name){ $('fName').focus(); toast(t('Enter the customer’s name.'), 'error'); return; }
  const all = loadAll('customers');
  const existing = all.find(x => x.id === formState.customerId);
  const strip = arr => arr.map(({ _local, _uploading, ...rest }) => rest).filter(x => x.sbPath || x.url || x.name || Number(x.price || 0));
  const items = strip(formState.items), files = strip(formState.files);
  const priced = [...items, ...files].some(x => Number(x.price || 0) > 0);
  const total = priced ? [...items, ...files].reduce((s, x) => s + lineSales(x), 0) : num($('fTotal').value);

  const payments = existing ? (existing.payments || []).slice() : [];
  if (existing && !payments.length && Number(existing.received || 0) > 0){
    payments.push({ id: uid('p'), date: existing.date || today(), amount: Number(existing.received), currency: 'USD', note: t('Earlier payments'), createdAt: existing.createdAt || nowISO() });
  }
  if (!existing){
    const cur = $('fReceivedCur').value, raw = num($('fReceived').value);
    if (raw > 0) payments.push({ id: uid('p'), date: today(), amount: toUSD(raw, cur), currency: cur, ...(cur === 'LBP' ? { original: raw, rate: rate() } : {}), note: t('Paid when ordered'), createdAt: nowISO(), by: currentUser?.email || '' });
  }
  const received = paymentTotal(payments);
  const rec = {
    ...(existing || {}),
    id: formState.customerId, name,
    phone: $('fPhone').value.trim(), service: $('fService').value.trim(),
    total, received, payments,
    date: payments.length ? sortPayments(payments).slice(-1)[0].date : (existing?.date || ''),
    notes: $('fNotes').value.trim(),
    orderStatus: formState.orderStatus,
    notesLog: existing?.notesLog || [],
    items, files,
    createdAt: existing?.createdAt || nowISO(), updatedAt: nowISO(), deletedAt: null
  };
  putRecord('customers', rec);
  if (formState.removed.length) deleteFromStorage(formState.removed);
  formState.added = []; formState.removed = []; formState.saved = true;
  clearDraft();
  buzz(15);
  if (!existing) flashLoader('bag', t('Order saved'), 1500); else toast(t('Saved'));
  navigate('detail', { id: rec.id });
});

// ---------- CUSTOMER PAGE ----------
function updateCustomer(id, fn){
  const all = loadAll('customers');
  const c = all.find(x => x.id === id); if (!c) return null;
  fn(c);
  c.updatedAt = nowISO();
  saveColl('customers', all);
  return c;
}

function toastAction(msg, actionLabel, fn){
  toast(msg);
  const box = $('toast');
  const b = document.createElement('button');
  b.className = 'toast-action'; b.textContent = actionLabel;
  b.onclick = () => { box.classList.remove('show'); fn(); };
  box.appendChild(b);
  clearTimeout(box._t); box._t = setTimeout(() => box.classList.remove('show'), 6000);
}

// ---------- PRODUCT PICKER (used by the form) ----------
function openProductPicker(onPick){
  const prods = loadProducts().filter(p => p.active !== false);
  if (!prods.length){
    toast(isOwner() ? t('No products yet. Add them in the Products tab.') : t('No products yet.'), 'error');
    return;
  }
  const sheet = openSheet(`
    <div class="sheet-head"><h3>${escapeHTML(t('Choose a product'))}</h3><button class="sheet-x" onclick="closeSheet()" aria-label="${escapeHTML(t('Close'))}">×</button></div>
    <div class="sheet-body">
      <div class="input-btn"><input type="search" class="sheet-search" placeholder="${escapeHTML(t('Search products'))}" />${canScan() ? `<button type="button" class="icon-btn" id="pickScan" aria-label="${escapeHTML(t('Scan barcode'))}"><svg width="18" height="18"><use href="#i-scan"/></svg></button>` : ''}</div>
      <div class="list picker-list"></div>
    </div>`);
  const listEl = sheet.querySelector('.picker-list'), search = sheet.querySelector('.sheet-search');
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    const rows = prods.filter(p => !q || (p.name + ' ' + (p.sku || '')).toLowerCase().includes(q));
    listEl.innerHTML = rows.map(p => `
      <div class="card" data-pid="${escapeHTML(p.id)}">
        ${hasImage(p.photo) ? `<img class="card-photo" ${photoAttrs(p.photo)} alt="">` : `<div class="card-photo"><svg width="20" height="20"><use href="#i-box"/></svg></div>`}
        <div class="card-body"><div class="card-name">${escapeHTML(p.name)}</div><div class="card-sub" data-latin>${escapeHTML(p.sku || '')}</div></div>
        <div class="card-right"><div class="card-amount">${fmt(p.price)}</div>${p.stock !== null && p.stock !== undefined ? `<span class="stock-badge ${p.stock <= 0 ? 'out' : p.stock <= 3 ? 'low' : ''}">${escapeHTML(p.stock <= 0 ? t('Out of stock') : tn('{n} left', '{n} left', p.stock))}</span>` : ''}</div>
      </div>`).join('') || `<div class="empty small">${escapeHTML(t('No product matches.'))}</div>`;
    listEl.querySelectorAll('[data-pid]').forEach(el => el.onclick = async () => {
      const p = prods.find(x => x.id === el.dataset.pid);
      if (p.stock !== null && p.stock !== undefined && p.stock <= 0 && !await appConfirm(t('This product is out of stock. Add it anyway?'), { ok: t('Add anyway') })) return;
      closeSheet(); onPick(p);
    });
  };
  search.addEventListener('input', draw); draw();
  sheet.querySelector('#pickScan')?.addEventListener('click', async () => {
    const code = await scanBarcode(); if (!code) return;
    const p = prods.find(x => (x.sku || '').trim() === code.trim());
    if (p){ closeSheet(); onPick(p); } else { search.value = code; draw(); toast(t('No product has the code {code}.', { code }), 'error'); }
  });
}

// ---------- PHOTO VIEWER (swipe, arrows, keys) ----------
let _lbIndex = 0, _lbSource = 'detail';
function lbPhotos(){ return (_lbSource === 'form' ? formState.items : (window._detailItems || [])).filter(hasImage); }
window.openLightbox = function(index, source){
  _lbSource = source;
  const all = source === 'form' ? formState.items : (window._detailItems || []);
  const target = all[index];
  _lbIndex = Math.max(0, lbPhotos().indexOf(target));
  showLightbox();
};
function showLightbox(){
  const photos = lbPhotos(); if (!photos.length) return;
  const p = photos[_lbIndex];
  let box = $('lightbox');
  if (!box){
    box = document.createElement('div'); box.id = 'lightbox'; box.className = 'lightbox';
    document.body.appendChild(box);
    let x0 = null, y0 = null;
    box.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; }, { passive: true });
    box.addEventListener('touchend', e => {
      if (x0 === null) return;
      const dx = e.changedTouches[0].clientX - x0, dy = e.changedTouches[0].clientY - y0;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) lbNav((dx < 0 ? 1 : -1) * (lang() === 'ar' ? -1 : 1));
      else if (dy > 90 && Math.abs(dy) > Math.abs(dx)) closeLightbox();
      x0 = null;
    });
    box.addEventListener('click', e => { if (e.target === box) closeLightbox(); });
  }
  box.innerHTML = `
    <button class="lb-close" onclick="closeLightbox()" aria-label="${escapeHTML(t('Close'))}">×</button>
    ${photos.length > 1 ? `<button class="lb-nav prev" onclick="lbNav(-1)" aria-label="${escapeHTML(t('Previous'))}">‹</button><button class="lb-nav next" onclick="lbNav(1)" aria-label="${escapeHTML(t('Next'))}">›</button>` : ''}
    <img ${photoAttrs(p)} alt="">
    <div class="lb-info">${_lbIndex + 1} / ${photos.length}${p.name ? ' · ' + escapeHTML(p.name) : ''}
      <button class="lb-dl" onclick="downloadPhoto()" aria-label="${escapeHTML(t('Download'))}"><svg width="14" height="14"><use href="#i-download"/></svg></button></div>`;
}
window.lbNav = function(d){ const n = lbPhotos().length; if (!n) return; _lbIndex = (_lbIndex + d + n) % n; showLightbox(); };
window.closeLightbox = function(){ $('lightbox')?.remove(); };
window.downloadPhoto = async function(){
  const p = lbPhotos()[_lbIndex]; if (!p) return;
  const name = (p.name || 'photo').replace(/[^\w\- ]/g, '') || 'photo';
  downloadUrl(await mediaUrl(p), name + '.jpg');
};
window.downloadFile = async function(i, source){
  const f = (source === 'detail' ? window._detailFiles : formState.files)[i]; if (!f) return;
  downloadUrl(await mediaUrl(f), f.name);
};
document.addEventListener('keydown', e => {
  if ($('lightbox')){
    if (e.key === 'Escape') closeLightbox();
    if (e.key === 'ArrowRight') lbNav(lang() === 'ar' ? -1 : 1);
    if (e.key === 'ArrowLeft') lbNav(lang() === 'ar' ? 1 : -1);
  }
  if ($('filePreview') && e.key === 'Escape') closeFilePreview();
});

// ---------- FILE PREVIEW ----------
window.previewFile = async function(i, source){
  const f = (source === 'detail' ? window._detailFiles : formState.files)[i]; if (!f) return;
  const raw = await mediaUrl(f);
  if (!raw){ toast(t('Could not open this file. Check your connection and try again.'), 'error'); return; }
  const url = escapeHTML(raw), name = f.name || t('File'), type = f.type || '';
  const isImg = type.startsWith('image/'), isPDF = type.includes('pdf') || name.toLowerCase().endsWith('.pdf');
  const content = isImg ? `<img src="${url}" alt="">`
    : isPDF ? `<iframe src="${url}" title="${escapeHTML(name)}"></iframe>`
    : `<div class="fp-fallback"><div class="fp-icon">${fileIcon(type, name)}</div><p>${escapeHTML(t('This file can’t be shown here.'))}</p><a href="${url}" target="_blank" class="btn primary">${escapeHTML(t('Open in new tab'))}</a></div>`;
  let box = $('filePreview');
  if (!box){ box = document.createElement('div'); box.id = 'filePreview'; box.className = 'file-preview-modal'; document.body.appendChild(box); }
  box.innerHTML = `
    <div class="fp-inner">
      <div class="fp-header">
        <div class="fp-title">${escapeHTML(name)}</div>
        <a href="${url}" target="_blank" class="btn ghost small">${escapeHTML(t('Download'))}</a>
        <button type="button" class="fp-close" onclick="closeFilePreview()" aria-label="${escapeHTML(t('Close'))}">×</button>
      </div>
      <div class="fp-body">${content}</div>
    </div>`;
  box.onclick = e => { if (e.target === box) closeFilePreview(); };
};
window.closeFilePreview = function(){ $('filePreview')?.remove(); };

// ---------- IMPORT (old data, JSON backups, Firebase) ----------
function normalizeImported(raw){
  const c = { ...raw };
  c.items = (raw.items || raw.photos || (raw.photo ? [{ url: raw.photo, name: 'photo', type: 'image/jpeg' }] : [])).map(x => ({ ...x }));
  c.files = (raw.files || []).map(x => ({ ...x }));
  c.payments = raw.payments || (Number(raw.received || 0) > 0 ? [{ id: uid('p'), date: raw.date || today(), amount: Number(raw.received), currency: 'USD', note: t('Earlier payments'), createdAt: raw.createdAt || nowISO() }] : []);
  c.orderStatus = raw.orderStatus || 'delivered';
  c.notesLog = raw.notesLog || [];
  c.received = paymentTotal(c.payments);
  delete c.photos; delete c.photo; delete c.status;
  return ensureItemIds(c);
}
async function importCustomers(incoming, { copyFiles = false } = {}){
  const all = loadAll('customers');
  const byId = new Map(all.map(c => [c.id, c]));
  let added = 0, updated = 0, copied = 0, failed = 0;
  setSyncStatus('syncing');
  for (const raw of incoming){
    if (!raw || !raw.id) continue;
    const c = normalizeImported(raw);
    if (copyFiles){
      for (const [folder, arr] of [['customers', c.items], ['customers', c.files]]){
        for (const it of arr){
          if (it.sbPath || !it.url) continue;
          try {
            const res = await fetch(it.url); if (!res.ok) throw new Error('HTTP ' + res.status);
            const blob = await res.blob();
            const up = await uploadToStorage(new File([blob], safeFileName(it.name || 'file') + (blob.type.includes('jpeg') && !/\.\w+$/.test(it.name || '') ? '.jpg' : ''), { type: blob.type || it.type || 'application/octet-stream' }), folder, c.id);
            delete it.url; delete it.path;
            it.sbPath = up.sbPath; it.size = up.size; it.type = it.type || up.type;
            copied++;
          } catch(e){ console.warn('copy failed', it.url, e); if (String(it.url).startsWith('data:')) delete it.url; failed++; }
        }
      }
    }
    const ex = byId.get(c.id);
    if (ex){ if ((c.updatedAt || '') > (ex.updatedAt || '')){ Object.assign(ex, c); updated++; } }
    else { all.push(c); byId.set(c.id, c); added++; }
  }
  saveColl('customers', all);
  refreshCurrentView();
  appAlert( t('New: {n}', { n: added }) + '\n' + t('Updated: {n}', { n: updated }) +
    (copyFiles ? '\n' + t('Photos and files copied: {n}', { n: copied }) + (failed ? '\n' + t('Could not copy: {n}', { n: failed }) : '') : ''), t('Import finished.'));
}
async function offerLegacyImport(){
  const flag = 'codea_legacy_checked_' + currentUser.id;
  if (localStorage.getItem(flag)) return;
  localStorage.setItem(flag, '1');
  let legacy = [];
  try { legacy = JSON.parse(localStorage.getItem(LEGACY_STORE) || '[]'); } catch {}
  if (Array.isArray(legacy) && legacy.length && await appConfirm(t('Found {n} customers saved on this phone by the old version. Copy them to your account now?', { n: legacy.length }))){
    importCustomers(legacy, { copyFiles: true });
  }
}
