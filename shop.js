/* =========================================================
   CODEA — shop
   Products & stock, reports & expenses (owner), settings:
   account, language, shop details, staff, trash, history,
   backups, sync and data tools.
   ========================================================= */

// ---------- PRODUCTS ----------
let prodFilter = 'all';
function stockBadge(p){
  if (p.stock === null || p.stock === undefined) return '';
  const cls = p.stock <= 0 ? 'out' : p.stock <= 3 ? 'low' : '';
  return `<span class="stock-badge ${cls}">${escapeHTML(p.stock <= 0 ? t('Out of stock') : tn('{n} left', '{n} left', p.stock))}</span>`;
}
function soldCount(productId){
  return loadCustomers().reduce((s, c) => s + (c.items || []).filter(i => i.productId === productId).reduce((a, i) => a + qtyOf(i), 0), 0);
}
function renderProducts(){
  const box = $('productsContent');
  const all = loadProducts();
  if (!box.querySelector('#prodSearch')){
    box.innerHTML = `
      <div class="search-bar">
        <input type="search" id="prodSearch" placeholder="${escapeHTML(t('Search products'))}" />
        <div class="filter-row"><div class="chips" id="prodChips"></div>${isOwner() ? `<button type="button" class="tool-btn" id="prodImportBtn" onclick="importProductsExcel()" aria-label="${escapeHTML(t('Import from Excel'))}" title="${escapeHTML(t('Import from Excel'))}"><svg width="16" height="16"><use href="#i-upload"/></svg><span>${escapeHTML(t('Import from Excel'))}</span></button>` : ''}</div>
      </div>
      <p class="list-summary" id="prodSummary"></p>
      <div id="prodList" class="list"></div>`;
    $('prodSearch').addEventListener('input', renderProducts);
  } else { $('prodSearch').placeholder = t('Search products'); const ib = $('prodImportBtn'); if (ib) ib.querySelector('span').textContent = t('Import from Excel'); }
  const chips = [['all', 'All'], ['low', 'Low stock'], ['out', 'Out of stock'], ['hidden', 'Hidden']];
  $('prodChips').innerHTML = chips.map(([k, l]) => `<button type="button" class="chip ${k === prodFilter ? 'on' : ''}" data-k="${k}">${escapeHTML(t(l))}</button>`).join('');
  $('prodChips').querySelectorAll('.chip').forEach(b => b.onclick = () => { prodFilter = b.dataset.k; renderProducts(); });

  const q = $('prodSearch').value.trim().toLowerCase();
  const rows = all.filter(p => !q || (p.name + ' ' + (p.sku || '')).toLowerCase().includes(q)).filter(p => {
    const tracked = p.stock !== null && p.stock !== undefined;
    if (prodFilter === 'hidden') return p.active === false;
    if (p.active === false) return false;
    if (prodFilter === 'low') return tracked && p.stock > 0 && p.stock <= 3;
    if (prodFilter === 'out') return tracked && p.stock <= 0;
    return true;
  }).sort((a, b) => a.name.localeCompare(b.name, lang()));
  const stockValue = all.filter(p => p.active !== false && p.stock > 0).reduce((s, p) => s + p.stock * Number(isOwner() ? (p.cost || 0) : 0), 0);
  $('prodSummary').textContent = tn('{n} product', '{n} products', rows.length) + (isOwner() && stockValue ? ' · ' + t('stock worth {amount} at cost', { amount: fmt(stockValue) }) : '');
  const listEl = $('prodList');
  if (!all.length){
    listEl.innerHTML = (isOwner() ? emptyHTML('i-box', t('Save the things you sell often, with their cost, price and stock.'), t('Add product'), 'openProductForm()') : emptyHTML('i-box', t('No products yet.'))).replace(/<span class="empty-ic">.*?<\/span>/, LOADERS.tag())
      .replace(/<\/div>$/, isOwner() ? `<button type="button" class="btn ghost" onclick="importProductsExcel()">${escapeHTML(t('Import from Excel'))}</button></div>` : '</div>');
    return;
  }
  listEl.innerHTML = rows.map(p => `
    <div class="card" data-pid="${escapeHTML(p.id)}" ${isOwner() ? 'tabindex="0" role="button"' : ''}>
      ${hasImage(p.photo) ? `<img class="card-photo" ${photoAttrs(p.photo)} alt="">` : `<div class="card-photo"><svg width="20" height="20"><use href="#i-box"/></svg></div>`}
      <div class="card-body">
        <div class="card-name">${escapeHTML(p.name)}</div>
        <div class="card-sub">${[p.sku ? `<span data-latin>${escapeHTML(p.sku)}</span>` : '', isOwner() && p.cost ? escapeHTML(t('cost') + ' ' + fmt(p.cost)) : '', escapeHTML(tn('{n} sold', '{n} sold', soldCount(p.id)))].filter(Boolean).join(' · ')}</div>
      </div>
      <div class="card-right"><div class="card-amount">${fmt(p.price)}</div>${stockBadge(p)}</div>
    </div>`).join('') || `<div class="empty small">${escapeHTML(t('No product matches.'))}</div>`;
  if (isOwner()) listEl.querySelectorAll('[data-pid]').forEach(el => el.onclick = () => openProductForm(el.dataset.pid));
}

function openProductForm(id){
  if (!isOwner()) return;
  const p = id ? loadProducts().find(x => x.id === id) : null;
  const draft = p ? JSON.parse(JSON.stringify(p)) : { id: uid('p'), name: '', sku: '', price: 0, cost: 0, stock: null, photo: null, active: true };
  let newPhotoPath = null;
  const sheet = openSheet(`
    <div class="sheet-head"><h3>${escapeHTML(t(p ? 'Edit product' : 'New product'))}</h3><button class="sheet-x" onclick="closeSheet()" aria-label="${escapeHTML(t('Close'))}">×</button></div>
    <form class="sheet-body form" id="prodForm" novalidate>
      <div class="prod-photo-row">
        <div class="prod-photo" id="pfPhoto">${hasImage(draft.photo) ? `<img ${photoAttrs(draft.photo)} alt="">` : `<svg width="26" height="26"><use href="#i-camera"/></svg>`}<input type="file" accept="image/*" id="pfPhotoInput" aria-label="${escapeHTML(t('Photo'))}"></div>
        <div style="flex:1;min-width:0">
          <label for="pfName">${escapeHTML(t('Name'))}</label>
          <input id="pfName" value="${escapeHTML(draft.name)}" required>
        </div>
      </div>
      <label for="pfSku">${escapeHTML(t('Code or barcode (optional)'))}</label>
      <div class="input-btn"><input id="pfSku" value="${escapeHTML(draft.sku || '')}">${canScan() ? `<button type="button" class="icon-btn" id="pfScan" aria-label="${escapeHTML(t('Scan barcode'))}"><svg width="18" height="18"><use href="#i-scan"/></svg></button>` : ''}</div>
      <div class="row">
        <div class="col"><label for="pfCost">${escapeHTML(t('Cost'))} (USD)</label><input id="pfCost" type="number" step="0.01" min="0" inputmode="decimal" value="${draft.cost || ''}"></div>
        <div class="col"><label for="pfPrice">${escapeHTML(t('Price'))} (USD)</label><input id="pfPrice" type="number" step="0.01" min="0" inputmode="decimal" value="${draft.price || ''}"></div>
      </div>
      <p class="hint" id="pfMargin"></p>
      <label class="check"><input type="checkbox" id="pfTrack" ${draft.stock !== null && draft.stock !== undefined ? 'checked' : ''}> ${escapeHTML(t('Keep count of stock'))}</label>
      <div id="pfStockWrap"><label for="pfStock">${escapeHTML(t('In stock now'))}</label><input id="pfStock" type="number" step="1" inputmode="numeric" value="${draft.stock ?? ''}"></div>
      <label class="check"><input type="checkbox" id="pfActive" ${draft.active !== false ? 'checked' : ''}> ${escapeHTML(t('Show in product list'))}</label>
      <div class="sheet-actions">
        <button type="submit" class="btn primary">${escapeHTML(t('Save product'))}</button>
        ${p ? `<button type="button" class="btn danger" id="pfDelete">${escapeHTML(t('Delete product'))}</button>` : ''}
      </div>
    </form>`, { onClose: () => { if (newPhotoPath) sb.storage.from(BUCKET).remove([newPhotoPath]); } });
  const margin = () => {
    const c = num($('pfCost').value), pr = num($('pfPrice').value);
    $('pfMargin').textContent = pr > 0 ? t('Profit per item: {p} ({m}%)', { p: fmt(pr - c), m: ((pr - c) / pr * 100).toFixed(0) }) : '';
  };
  const track = () => { $('pfStockWrap').style.display = $('pfTrack').checked ? '' : 'none'; };
  ['pfCost', 'pfPrice'].forEach(i => $(i).addEventListener('input', margin)); $('pfTrack').addEventListener('change', track);
  margin(); track();
  $('pfScan')?.addEventListener('click', async () => { const code = await scanBarcode(); if (code) $('pfSku').value = code; });
  $('pfPhotoInput').addEventListener('change', async e => {
    const f = e.target.files[0]; if (!f) return;
    const box = $('pfPhoto');
    box.classList.add('busy');
    try {
      const blob = await downscaleImage(f, 1200);
      const up = await uploadToStorage(new File([blob], 'product.jpg', { type: 'image/jpeg' }), 'products', draft.id);
      if (newPhotoPath) sb.storage.from(BUCKET).remove([newPhotoPath]);
      newPhotoPath = up.sbPath;
      draft.photo = { sbPath: up.sbPath, type: 'image/jpeg', _local: await readAsDataURL(blob) };
      box.querySelector('img, svg')?.remove();
      box.insertAdjacentHTML('afterbegin', `<img src="${draft.photo._local}" alt="">`);
    } catch(err){ toast(t('Photo upload failed') + ': ' + friendlyError(err), 'error'); }
    box.classList.remove('busy');
  });
  $('prodForm').addEventListener('submit', e => {
    e.preventDefault();
    const name = $('pfName').value.trim();
    if (!name){ $('pfName').focus(); return; }
    const oldPath = p?.photo?.sbPath;
    Object.assign(draft, {
      name, sku: $('pfSku').value.trim(), cost: num($('pfCost').value), price: num($('pfPrice').value),
      stock: $('pfTrack').checked ? Math.round(num($('pfStock').value)) : null,
      active: $('pfActive').checked, updatedAt: nowISO(), createdAt: draft.createdAt || nowISO()
    });
    if (draft.photo) delete draft.photo._local;
    newPhotoPath = null;
    putRecord('products', draft);
    if (oldPath && draft.photo?.sbPath !== oldPath && !loadCustomers().some(c => (c.items || []).some(i => i.sbPath === oldPath))) sb.storage.from(BUCKET).remove([oldPath]);
    closeSheet(); toast(t('Saved')); renderProducts();
  });
  $('pfDelete')?.addEventListener('click', async () => {
    if (!await appConfirm(t('Delete “{name}”? Past sales keep their details.', { name: p.name }), { ok: t('Delete'), danger: true })) return;
    saveColl('products', loadProducts().filter(x => x.id !== p.id));
    if (p.photo?.sbPath && !loadCustomers().some(c => (c.items || []).some(i => i.sbPath === p.photo.sbPath))) sb.storage.from(BUCKET).remove([p.photo.sbPath]);
    closeSheet(); toast(t('Deleted')); renderProducts();
  });
}

// ---------- IMPORT PRODUCTS FROM EXCEL ----------
// Reads .xlsx, .xls or .csv. Finds the columns by their titles (English or Arabic),
// shows what will be added or updated, then saves everything in one go.
const IMPORT_COLS = {
  name:  ['name', 'product', 'item', 'description', 'title', 'اسم', 'الاسم', 'المنتج', 'الصنف'],
  sku:   ['code', 'sku', 'barcode', 'bar code', 'ref', 'reference', 'الرمز', 'رمز', 'باركود', 'الباركود'],
  cost:  ['cost', 'buy', 'purchase', 'الكلفة', 'كلفة', 'التكلفة', 'سعر الشراء'],
  price: ['price', 'sell', 'sale', 'retail', 'السعر', 'سعر', 'سعر البيع'],
  stock: ['stock', 'qty', 'quantity', 'in stock', 'المخزون', 'الكمية', 'كمية']
};
function matchImportCol(h){
  const x = String(h || '').trim().toLowerCase(); if (!x) return null;
  // cost before price, so "cost price" counts as cost
  for (const key of ['cost', 'sku', 'stock', 'price', 'name']) if (IMPORT_COLS[key].some(w => x === w || x.includes(w))) return key;
  return null;
}
function importNumber(v){
  if (typeof v === 'number') return v;
  const s = String(v ?? '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\d.\-]/g, '');
  return s === '' || s === '-' || s === '.' ? null : Number(s);
}
function readProductRows(rows){
  let head = -1, map = {};
  for (let r = 0; r < Math.min(rows.length, 12); r++){
    const m = {}; rows[r].forEach((h, i) => { const k = matchImportCol(h); if (k && m[k] === undefined) m[k] = { i, lbp: /lbp|l\.l|ل\.ل|ليرة/i.test(String(h)) }; });
    if (m.name){ head = r; map = m; break; }
  }
  if (head < 0) return null;
  const out = [];
  rows.slice(head + 1).forEach(row => {
    const cell = k => map[k] ? row[map[k].i] : undefined;
    const name = String(cell('name') ?? '').trim(); if (!name) return;
    const money = k => { const n = importNumber(cell(k)); return n === null || isNaN(n) ? null : Math.round((map[k].lbp ? n / rate() : n) * 100) / 100; };
    const st = map.stock ? importNumber(cell('stock')) : null;
    out.push({ name, sku: map.sku ? String(cell('sku') ?? '').trim() : '', price: map.price ? money('price') : null, cost: map.cost ? money('cost') : null,
      stock: st === null || isNaN(st) ? null : Math.round(st) });
  });
  return { rows: out, cols: Object.keys(map) };
}
window.importProductsExcel = function(){
  if (!isOwner()) return;
  const inp = document.createElement('input');
  inp.type = 'file'; inp.accept = '.xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel,text/csv';
  inp.onchange = async () => {
    const file = inp.files[0]; if (!file) return;
    const ld = showLoader('calc', t('Reading your file…'), { minMs: 1100 });
    let parsed;
    try {
      await loadScript('xlsx');
      const wb = XLSX.read(await file.arrayBuffer(), { type: 'array' });
      for (const name of wb.SheetNames){
        parsed = readProductRows(XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, defval: '', raw: true }));
        if (parsed && parsed.rows.length) break;
      }
    } catch(e){ ld.done(); toast(t('This file can’t be read. Save it as .xlsx or .csv and try again.'), 'error'); return; }
    ld.done();
    if (!parsed){ appAlert(t('No “Name” column was found. Put the titles in the first row: Name, Code, Cost, Price, Stock.')); return; }
    if (!parsed.rows.length){ appAlert(t('The file has no products under the titles.')); return; }
    previewProductImport(parsed, file.name);
  };
  inp.click();
};
function planProductImport(rows, updateExisting){
  const existing = loadProducts();
  const bySku = new Map(existing.filter(p => p.sku).map(p => [p.sku.toLowerCase(), p]));
  const byName = new Map(existing.map(p => [p.name.trim().toLowerCase(), p]));
  const seen = new Set(); const plan = [];
  rows.forEach(r => {
    const key = (r.sku || r.name).toLowerCase();
    if (seen.has(key)) return; seen.add(key);
    const match = (r.sku && bySku.get(r.sku.toLowerCase())) || byName.get(r.name.toLowerCase());
    plan.push({ r, match, kind: match ? (updateExisting ? 'update' : 'skip') : 'new' });
  });
  return plan;
}
function previewProductImport(parsed, fileName){
  let update = true;
  const sheet = openSheet(`<div class="sheet-head"><h3>${escapeHTML(t('Import products'))}</h3><button class="sheet-x" onclick="closeSheet()" aria-label="${escapeHTML(t('Close'))}">×</button></div>
    <div class="sheet-body" id="impBody"></div>`);
  const draw = () => {
    const plan = planProductImport(parsed.rows, update);
    const n = { new: 0, update: 0, skip: 0 }; plan.forEach(x => n[x.kind]++);
    const missing = ['price', 'cost', 'stock', 'sku'].filter(k => !parsed.cols.includes(k));
    const label = { name: 'Name', sku: 'Code', cost: 'Cost', price: 'Price', stock: 'Stock' };
    $('impBody').innerHTML = `
      <p class="imp-file"><svg width="16" height="16"><use href="#i-upload"/></svg>${escapeHTML(fileName)}</p>
      <div class="imp-stats">
        <div><b>${n.new}</b><span>${escapeHTML(t('new'))}</span></div>
        <div><b>${n.update}</b><span>${escapeHTML(t('to update'))}</span></div>
        ${n.skip ? `<div><b>${n.skip}</b><span>${escapeHTML(t('skipped'))}</span></div>` : ''}
      </div>
      <p class="hint">${escapeHTML(t('Columns found: {list}.', { list: parsed.cols.map(c => t(label[c])).join(', ') }))}${missing.length ? ' ' + escapeHTML(t('Not in the file, so left as they are: {list}.', { list: missing.map(c => t(label[c])).join(', ') })) : ''}</p>
      <div class="imp-table">
        ${plan.slice(0, 50).map(({ r, kind, match }) => `<div class="imp-row ${kind}">
          <div class="imp-name"><span>${escapeHTML(r.name)}</span><small>${escapeHTML([r.sku, r.cost !== null ? t('cost') + ' ' + fmt(r.cost) : '', r.stock !== null ? tn('{n} in stock', '{n} in stock', r.stock) : ''].filter(Boolean).join(' · '))}</small></div>
          <div class="imp-right"><b>${r.price !== null ? escapeHTML(fmt(r.price)) : (match ? escapeHTML(fmt(match.price)) : '—')}</b><span class="imp-tag">${escapeHTML(t(kind === 'new' ? 'New' : kind === 'update' ? 'Update' : 'Skip'))}</span></div>
        </div>`).join('')}
        ${plan.length > 50 ? `<p class="hint" style="text-align:center">${escapeHTML(t('and {n} more', { n: plan.length - 50 }))}</p>` : ''}
      </div>
      ${n.update + n.skip ? `<label class="check-row"><input type="checkbox" id="impUpd" ${update ? 'checked' : ''}> ${escapeHTML(t('Update products that are already in the app (same code or name)'))}</label>` : ''}
      <button type="button" class="btn primary block" id="impGo" ${n.new + n.update ? '' : 'disabled'}>${escapeHTML(tn('Import {n} product', 'Import {n} products', n.new + n.update))}</button>
      <button type="button" class="link-btn imp-tpl" onclick="downloadProductTemplate()">${escapeHTML(t('Download an example file'))}</button>`;
    $('impUpd')?.addEventListener('change', e => { update = e.target.checked; draw(); });
    $('impGo').onclick = () => runProductImport(planProductImport(parsed.rows, update));
  };
  draw();
}
function runProductImport(plan){
  const list = loadProducts().map(p => ({ ...p }));
  const byId = new Map(list.map(p => [p.id, p]));
  let added = 0, updated = 0;
  plan.forEach(({ r, match, kind }) => {
    if (kind === 'skip') return;
    if (kind === 'update'){
      const p = byId.get(match.id);
      p.name = r.name; if (r.sku) p.sku = r.sku;
      if (r.price !== null) p.price = r.price; if (r.cost !== null) p.cost = r.cost; if (r.stock !== null) p.stock = r.stock;
      p.updatedAt = nowISO(); updated++;
    } else {
      list.push({ id: uid('p'), name: r.name, sku: r.sku || '', price: r.price ?? 0, cost: r.cost ?? 0, stock: r.stock, photo: null, active: true, createdAt: nowISO(), updatedAt: nowISO() });
      added++;
    }
  });
  saveColl('products', list);
  closeSheet(); prodFilter = 'all'; renderProducts();
  const msg = [added ? tn('{n} product added', '{n} products added', added) : '', updated ? tn('{n} updated', '{n} updated', updated) : ''].filter(Boolean).join(' · ');
  flashLoader('bag', msg || t('Nothing to import'), 1600);
}
window.downloadProductTemplate = async function(){
  try { await loadScript('xlsx'); } catch(e){ toast(e.message, 'error'); return; }
  const ws = XLSX.utils.aoa_to_sheet([['Name', 'Code', 'Cost USD', 'Price USD', 'Stock'], ['Phone case', 'PC-001', 4, 10, 25], ['USB-C cable', '6291234567890', 2.5, 7, 40]]);
  ws['!cols'] = [{ wch: 24 }, { wch: 16 }, { wch: 10 }, { wch: 10 }, { wch: 8 }];
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Products');
  downloadBlob(new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'codea-products-example.xlsx');
};

// ---------- REPORTS ----------
let reportMonth = null;
function monthName(ym){
  const [y, m] = ym.split('-').map(Number);
  return new Date(y, m - 1, 15).toLocaleDateString(lang() === 'ar' ? 'ar-LB-u-nu-latn' : 'en-GB', { month: 'long', year: 'numeric' });
}
function shiftMonth(ym, d){ const [y, m] = ym.split('-').map(Number); const x = new Date(y, m - 1 + d, 15); return localDate(x).slice(0, 7); }
function monthStats(ym){
  const custs = loadCustomers();
  const inMonth = custs.filter(c => saleDate(c).startsWith(ym));
  const sales = inMonth.reduce((s, c) => s + Number(c.total || 0), 0);
  const profit = inMonth.reduce((s, c) => s + customerProfit(c), 0);
  const received = custs.reduce((s, c) => s + (c.payments || []).filter(p => String(p.date || '').startsWith(ym)).reduce((a, p) => a + Number(p.amount || 0), 0), 0);
  const exps = isOwner() ? loadExpenses().filter(e => String(e.date || '').startsWith(ym)) : [];
  const expenses = exps.reduce((s, e) => s + Number(e.amount || 0), 0);
  const byCategory = {};
  exps.forEach(e => { byCategory[e.category] = (byCategory[e.category] || 0) + Number(e.amount || 0); });
  const prodQty = {};
  inMonth.forEach(c => (c.items || []).forEach(i => { const k = i.productId || ('name:' + (i.name || '').trim().toLowerCase()); if (!i.name && !i.productId) return; prodQty[k] = prodQty[k] || { name: i.name, qty: 0, sales: 0 }; prodQty[k].qty += qtyOf(i); prodQty[k].sales += lineSales(i); }));
  return { ym, customers: inMonth, sales, profit, received, expenses, net: profit - expenses, exps, byCategory,
    topCustomers: [...inMonth].sort((a, b) => Number(b.total || 0) - Number(a.total || 0)).slice(0, 5),
    topProducts: Object.values(prodQty).sort((a, b) => b.qty - a.qty || b.sales - a.sales).slice(0, 5) };
}
function renderReports(){
  if (!isOwner()) return;
  reportMonth = reportMonth || today().slice(0, 7);
  const m = monthStats(reportMonth);
  const isCurrent = reportMonth === today().slice(0, 7);
  const maxCat = Math.max(1, ...Object.values(m.byCategory));
  $('reportsContent').innerHTML = `
    <div class="month-switch">
      <button class="icon-btn" onclick="reportMonth=shiftMonth(reportMonth,-1);renderReports()" aria-label="${escapeHTML(t('Previous month'))}"><svg width="18" height="18" class="flip"><use href="#i-chevron"/></svg></button>
      <h2>${escapeHTML(monthName(reportMonth))}</h2>
      <button class="icon-btn" ${isCurrent ? 'disabled' : ''} onclick="reportMonth=shiftMonth(reportMonth,1);renderReports()" aria-label="${escapeHTML(t('Next month'))}"><svg width="18" height="18"><use href="#i-chevron"/></svg></button>
    </div>

    <div class="balance compact">
      <p class="balance-label">${escapeHTML(t('Net profit'))}</p>
      <p class="balance-value ${m.net < 0 ? 'neg' : ''}">${m.net < 0 ? '−' : ''}${moneyHTML(Math.abs(m.net))}</p>
      <p class="balance-sub">${escapeHTML(t('Profit on items minus expenses'))}</p>
    </div>

    <div class="figure-table">
      <div><span>${escapeHTML(t('Sales'))}</span><b>${fmt(m.sales)}</b><small>${escapeHTML(tn('{n} customer', '{n} customers', m.customers.length))}</small></div>
      <div><span>${escapeHTML(t('Money received'))}</span><b>${fmt(m.received)}</b><small>${escapeHTML(t('payments dated this month'))}</small></div>
      <div><span>${escapeHTML(t('Profit on items'))}</span><b class="profit-pos">${fmt(m.profit)}</b><small>${m.sales > 0 ? escapeHTML(t('{n}% margin', { n: (m.profit / m.sales * 100).toFixed(0) })) : ''}</small></div>
      <div><span>${escapeHTML(t('Expenses'))}</span><b class="profit-neg">${fmt(m.expenses)}</b><small>${escapeHTML(tn('{n} expense', '{n} expenses', m.exps.length))}</small></div>
    </div>

    <h2 class="section-title">${escapeHTML(t('Net profit, last 6 months'))}</h2>
    <div class="chart-wrap"><canvas id="netChart" height="150"></canvas></div>

    <h2 class="section-title"><span>${escapeHTML(t('Expenses'))}</span><button class="link-btn" onclick="openExpenseForm()">${escapeHTML(t('Add expense'))}</button></h2>
    ${Object.keys(m.byCategory).length ? `<div class="cat-bars">${Object.entries(m.byCategory).sort((a, b) => b[1] - a[1]).map(([k, v]) => `
      <div class="cat-bar"><span>${escapeHTML(t(k))}</span><div class="bar"><i style="width:${(v / maxCat * 100).toFixed(1)}%"></i></div><b>${fmt(v)}</b></div>`).join('')}</div>` : ''}
    <div class="list" id="expList">
      ${m.exps.length ? m.exps.sort((a, b) => String(b.date).localeCompare(String(a.date))).map(e => `
        <div class="card" data-eid="${escapeHTML(e.id)}" tabindex="0" role="button">
          <div class="card-photo cat">${escapeHTML(t(e.category).slice(0, 2))}</div>
          <div class="card-body"><div class="card-name">${escapeHTML(t(e.category))}${e.note ? ` <span class="muted">· ${escapeHTML(e.note)}</span>` : ''}</div><div class="card-sub">${escapeHTML(niceDate(e.date))}</div></div>
          <div class="card-right"><div class="card-amount">${fmt(e.amount)}</div>${e.currency === 'LBP' && e.original ? `<div class="card-meta">${escapeHTML(fmtLBPRaw(e.original))}</div>` : ''}</div>
        </div>`).join('') : `<div class="empty">${escapeHTML(t('No expenses this month. Add rent, stock purchases or delivery costs to see your real profit.'))}</div>`}
    </div>

    ${m.topCustomers.length ? `<h2 class="section-title">${escapeHTML(t('Biggest customers this month'))}</h2>
      <div class="list" id="topCustList">${m.topCustomers.map(c => cardHTML(c)).join('')}</div>` : ''}

    ${m.topProducts.length ? `<h2 class="section-title">${escapeHTML(t('Best sellers this month'))}</h2>
      <div class="list">${m.topProducts.map(p => `<div class="card static"><div class="card-body"><div class="card-name">${escapeHTML(p.name || t('Item'))}</div></div><div class="card-right"><div class="card-amount">${escapeHTML(tn('{n} sold', '{n} sold', p.qty))}</div><div class="card-meta">${fmt(p.sales)}</div></div></div>`).join('')}</div>` : ''}

    <h2 class="section-title">${escapeHTML(t('For your accountant'))}</h2>
    <div class="btn-col">
      <button class="btn ghost block" onclick="exportExcel('${reportMonth}')"><svg width="16" height="16"><use href="#i-download"/></svg>${escapeHTML(t('Excel file for {month}', { month: monthName(reportMonth) }))}</button>
      <button class="btn ghost block" onclick="exportExcel()"><svg width="16" height="16"><use href="#i-download"/></svg>${escapeHTML(t('Excel file with everything'))}</button>
    </div>`;
  $('expList').querySelectorAll('[data-eid]').forEach(el => el.onclick = () => openExpenseForm(el.dataset.eid));
  if ($('topCustList')) attachCardClicks($('topCustList'));
  drawNetChart();
}
function drawNetChart(){
  const canvas = $('netChart'); if (!canvas) return;
  const rtl = lang() === 'ar';
  let months = []; for (let i = 5; i >= 0; i--) months.push(shiftMonth(reportMonth, -i));
  const vals = months.map(ym => monthStats(ym).net);
  if (rtl){ months = months.reverse(); vals.reverse(); }
  const dpr = window.devicePixelRatio || 1, W = canvas.clientWidth || 300, H = 150;
  canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.height = H + 'px';
  const ctx = canvas.getContext('2d'); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const padT = 14, padB = 22, chartH = H - padT - padB;
  const maxAbs = Math.max(1, ...vals.map(Math.abs));
  const hasNeg = vals.some(v => v < 0);
  const zeroY = hasNeg ? padT + chartH / 2 : padT + chartH;
  const scale = hasNeg ? chartH / 2 / maxAbs : chartH / maxAbs;
  const slot = W / months.length, barW = Math.min(36, slot * 0.55);
  ctx.clearRect(0, 0, W, H);
  ctx.strokeStyle = cssVar('--line'); ctx.beginPath(); ctx.moveTo(0, zeroY + 0.5); ctx.lineTo(W, zeroY + 0.5); ctx.stroke();
  ctx.font = `500 11px ${cssVar('--font')}`; ctx.textAlign = 'center';
  vals.forEach((v, i) => {
    const x = slot * i + (slot - barW) / 2, h = Math.abs(v) * scale;
    const isSel = months[i] === reportMonth;
    ctx.fillStyle = v < 0 ? cssVar('--unpaid') : (isSel ? cssVar('--accent') : cssVar('--ink'));
    ctx.globalAlpha = isSel ? 1 : 0.8;
    ctx.fillRect(x, v >= 0 ? zeroY - h : zeroY, barW, Math.max(v ? 2 : 0, h));
    ctx.globalAlpha = 1;
    ctx.fillStyle = cssVar('--text-3'); ctx.textBaseline = 'top';
    const [y, mo] = months[i].split('-').map(Number);
    ctx.fillText(rtl ? `${mo}/${String(y).slice(2)}` : new Date(y, mo - 1, 15).toLocaleDateString('en-GB', { month: 'short' }), slot * i + slot / 2, H - padB + 7);
  });
}

function openExpenseForm(id){
  const e = id ? loadExpenses().find(x => x.id === id) : null;
  const cur = e?.currency || 'USD';
  openSheet(`
    <div class="sheet-head"><h3>${escapeHTML(t(e ? 'Edit expense' : 'New expense'))}</h3><button class="sheet-x" onclick="closeSheet()" aria-label="${escapeHTML(t('Close'))}">×</button></div>
    <form class="sheet-body form" id="expForm" novalidate>
      <label>${escapeHTML(t('Category'))}</label>
      <div class="chips wrap" id="exCats">${EXPENSE_CATEGORIES.map(k => `<button type="button" class="chip ${k === (e?.category || 'Stock') ? 'on' : ''}" data-k="${k}">${escapeHTML(t(k))}</button>`).join('')}</div>
      <label for="exAmt">${escapeHTML(t('Amount'))}</label>
      <div class="amount-cur">
        <input id="exAmt" type="number" step="0.01" min="0" inputmode="decimal" value="${e ? (cur === 'LBP' ? e.original : e.amount) : ''}">
        <select id="exCur" aria-label="${escapeHTML(t('Currency'))}"><option value="USD" ${cur === 'USD' ? 'selected' : ''}>USD</option><option value="LBP" ${cur === 'LBP' ? 'selected' : ''}>LBP</option></select>
      </div>
      <p class="hint" id="exConv"></p>
      <label for="exDate">${escapeHTML(t('Date'))}</label>
      <input id="exDate" type="date" value="${e?.date || today()}">
      <label for="exNote">${escapeHTML(t('Note (optional)'))}</label>
      <input id="exNote" value="${escapeHTML(e?.note || '')}">
      <div class="sheet-actions">
        <button type="submit" class="btn primary">${escapeHTML(t('Save expense'))}</button>
        ${e ? `<button type="button" class="btn danger" id="exDel">${escapeHTML(t('Delete'))}</button>` : ''}
      </div>
    </form>`);
  let cat = e?.category || 'Stock';
  $('exCats').querySelectorAll('.chip').forEach(b => b.onclick = () => { cat = b.dataset.k; $('exCats').querySelectorAll('.chip').forEach(x => x.classList.toggle('on', x === b)); });
  const conv = () => { $('exConv').textContent = $('exCur').value === 'LBP' && num($('exAmt').value) ? '= ' + fmt(toUSD($('exAmt').value, 'LBP')) : ''; };
  $('exAmt').addEventListener('input', conv); $('exCur').addEventListener('change', conv); conv();
  $('expForm').addEventListener('submit', ev => {
    ev.preventDefault();
    const raw = num($('exAmt').value), c = $('exCur').value;
    if (raw <= 0){ $('exAmt').focus(); toast(t('Enter an amount.'), 'error'); return; }
    putRecord('expenses', {
      id: e?.id || uid('e'), category: cat, date: $('exDate').value || today(), note: $('exNote').value.trim(),
      amount: toUSD(raw, c), currency: c, original: c === 'LBP' ? raw : null, rate: c === 'LBP' ? rate() : null,
      createdAt: e?.createdAt || nowISO(), updatedAt: nowISO()
    });
    closeSheet(); toast(t('Saved')); renderReports();
  });
  $('exDel')?.addEventListener('click', async () => {
    if (!await appConfirm(t('Delete this expense?'), { ok: t('Delete'), danger: true })) return;
    saveColl('expenses', loadExpenses().filter(x => x.id !== e.id));
    closeSheet(); renderReports();
  });
}

async function exportExcel(ym){
  if (!isOwner()) return;
  const ld = showLoader('calc', t('Preparing Excel file…'), { minMs: 1800 });
  try { await loadScript('xlsx'); } catch(e){ ld.done(); toast(e.message, 'error'); return; }
  try { await buildExcel(ym); } finally { ld.done(); }
}
async function buildExcel(ym){
  const inRange = d => !ym || String(d || '').startsWith(ym);
  const custs = loadCustomers();
  const csel = custs.filter(c => inRange(saleDate(c)));
  const wb = XLSX.utils.book_new();
  const add = (name, rows) => { const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{}]); XLSX.utils.book_append_sheet(wb, ws, name); };
  if (ym){
    const m = monthStats(ym);
    add(t('Summary'), [
      { [t('Item')]: t('Sales'), USD: m.sales }, { [t('Item')]: t('Money received'), USD: m.received },
      { [t('Item')]: t('Profit on items'), USD: m.profit }, { [t('Item')]: t('Expenses'), USD: m.expenses },
      { [t('Item')]: t('Net profit'), USD: m.net }
    ]);
  }
  add(t('Customers'), csel.map(c => ({
    [t('Name')]: c.name, [t('Phone')]: c.phone, [t('Order')]: c.service, [t('Order status')]: t(ORDER_LABEL[c.orderStatus || 'ordered']),
    [t('Added')]: saleDate(c), [t('Invoice')]: c.invoiceNo ? 'INV-' + String(c.invoiceNo).padStart(4, '0') : '',
    [t('Total') + ' USD']: Number(c.total || 0), [t('Paid') + ' USD']: paidOf(c), [t('Remaining') + ' USD']: owedOf(c),
    [t('Cost') + ' USD']: customerCost(c), [t('Profit') + ' USD']: customerProfit(c)
  })));
  add(t('Items'), csel.flatMap(c => allLines(c).map(i => ({
    [t('Date')]: saleDate(c), [t('Customer')]: c.name, [t('Item')]: i.name, [t('Qty')]: qtyOf(i),
    [t('Price') + ' USD']: Number(i.price || 0), [t('Cost') + ' USD']: Number(i.cost || 0), [t('Profit') + ' USD']: lineSales(i) - lineCost(i)
  }))));
  add(t('Payments'), custs.flatMap(c => (c.payments || []).filter(p => inRange(p.date)).map(p => ({
    [t('Date')]: p.date, [t('Customer')]: c.name, ['USD']: Number(p.amount || 0), [t('Currency')]: p.currency || 'USD',
    ['LBP']: p.currency === 'LBP' ? p.original : '', [t('Note')]: p.note || ''
  }))));
  add(t('Expenses'), loadExpenses().filter(e => inRange(e.date)).map(e => ({
    [t('Date')]: e.date, [t('Category')]: t(e.category), ['USD']: e.amount, [t('Currency')]: e.currency,
    ['LBP']: e.currency === 'LBP' ? e.original : '', [t('Note')]: e.note
  })));
  if (!ym) add(t('Products'), loadProducts().map(p => ({ [t('Name')]: p.name, [t('Code')]: p.sku, [t('Price') + ' USD']: p.price, [t('Cost') + ' USD']: p.cost || 0, [t('In stock now')]: p.stock ?? '' })));
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
  downloadBlob(new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), `codea-${ym || 'all-' + today()}.xlsx`);
}

// ---------- SETTINGS (grouped rows; each opens a panel) ----------
const SET_ICONS = { shop: ['i-home', 'navy'], rate: ['i-cash', 'green'], goal: ['i-chart', 'amber'], staff: ['i-users', 'blue'],
  language: ['i-globe', 'purple'], password: ['i-settings', 'grey'], sync: ['i-restore', 'green'],
  backups: ['i-download', 'blue'], history: ['i-clock', 'grey'], trash: ['i-trash', 'red'], data: ['i-upload', 'navy'], excel: ['i-download', 'green'] };
let _setKey = null;
function setRow(key, label, value, onclick){
  const [icon, tone] = SET_ICONS[key] || ['i-settings', 'grey'];
  return `<button type="button" class="set-row" onclick="${onclick || `openSettingsSheet('${key}')`}">
    <span class="set-ic ${tone}"><svg width="17" height="17"><use href="#${icon}"/></svg></span>
    <span class="set-label">${escapeHTML(t(label))}</span>
    ${value !== undefined && value !== '' ? `<span class="set-value">${escapeHTML(value)}</span>` : ''}
    <svg class="chev" width="16" height="16"><use href="#i-chevron"/></svg></button>`;
}
function setGroup(title, rows){ const r = rows.filter(Boolean); return r.length ? `<h2 class="group-title plain">${escapeHTML(t(title))}</h2><div class="set-group">${r.join('')}</div>` : ''; }
function renderSettings(){
  const me = members.find(m => m.user_id === currentUser?.id);
  const owner = isOwner();
  const trashN = loadTrash().length;
  const n = pendingCount();
  const name = me?.display_name || (currentUser?.email || '').split('@')[0];
  $('settingsContent').innerHTML = `
    <div class="profile-card">
      <span class="av big t${toneOf(currentUser?.id)}">${escapeHTML(initialsOf(name))}</span>
      <span class="card-body"><span class="card-name">${escapeHTML(name)}</span><span class="card-sub">${escapeHTML(currentUser?.email || '')} · ${escapeHTML(t(owner ? 'Owner' : 'Staff'))}</span></span>
    </div>
    ${setGroup('Shop', [
      setRow('shop', 'Shop details', shop.shop_name || ''),
      setRow('rate', 'Exchange rate', `${rate().toLocaleString('en-US')} LBP`, owner ? `openSettingsSheet('shop')` : `toast('${escapeHTML(t('Only the owner can change this.'))}')`),
      owner && setRow('goal', 'Monthly goal', Number(shop.monthly_goal || 0) ? fmt(shop.monthly_goal) : t('Not set'), `openSettingsSheet('shop')`),
      owner && setRow('staff', 'Staff', tn('{n} person', '{n} people', members.length))
    ])}
    ${setGroup('App', [
      setRow('language', 'Language', lang() === 'ar' ? 'العربية' : 'English'),
      setRow('password', 'Change password'),
      setRow('sync', 'Sync', n ? tn('{n} change waiting', '{n} changes waiting', n) : (navigator.onLine ? t('Up to date') : t('Offline')))
    ])}
    ${owner ? setGroup('Data and safety', [
      setRow('backups', 'Backups', t('Every night')),
      setRow('history', 'Change history'),
      setRow('trash', 'Trash', trashN ? String(trashN) : ''),
      setRow('excel', 'Export to Excel', '', `exportExcel()`),
      setRow('data', 'Backup files and old data')
    ]) : ''}
    <button type="button" class="btn ghost block signout" onclick="signOut()">${escapeHTML(t('Sign out'))}</button>
    <p class="version">Codea 2.1</p>`;
}
function rerenderSettings(){ if (currentView === 'settings') renderSettings(); if (_setKey && $('sheet')) openSettingsSheet(_setKey); }

function settingsBody(key){
  const owner = isOwner();
  if (key === 'shop') return owner ? `
    <p class="hint">${escapeHTML(t('Shown on invoices and WhatsApp messages.'))}</p>
    <label for="sName">${escapeHTML(t('Shop name'))}</label><input id="sName" value="${escapeHTML(shop.shop_name || '')}">
    <label for="sPhone">${escapeHTML(t('Phone'))}</label><input id="sPhone" value="${escapeHTML(shop.phone || '')}" inputmode="tel">
    <label for="sAddr">${escapeHTML(t('Address'))}</label><input id="sAddr" value="${escapeHTML(shop.address || '')}">
    <label for="sEmail">${escapeHTML(t('Email'))}</label><input id="sEmail" value="${escapeHTML(shop.email || '')}" inputmode="email">
    <label for="sRate">${escapeHTML(t('Exchange rate: LBP for 1 USD'))}</label><input id="sRate" type="number" step="100" min="1" inputmode="numeric" value="${rate()}">
    <label for="sGoal">${escapeHTML(t('Monthly sales goal (USD, 0 = none)'))}</label><input id="sGoal" type="number" step="50" min="0" inputmode="decimal" value="${Number(shop.monthly_goal || 0) || ''}">
    <label for="sFooter">${escapeHTML(t('Line at the bottom of invoices'))}</label><input id="sFooter" value="${escapeHTML(shop.invoice_footer || '')}">
    <label>${escapeHTML(t('Invoice colour'))}</label>
    <div class="swatches" id="sColor" role="radiogroup" aria-label="${escapeHTML(t('Invoice colour'))}">${['#111111', '#4fc3ff', '#1d5fd8', '#13205a', '#3d6b0f', '#8a1c3b', '#6d28d9'].map(c => `<button type="button" role="radio" class="sw ${String(shop.invoice_color || '#111111').toLowerCase() === c ? 'on' : ''}" data-c="${c}" style="--c:${c}" aria-label="${c}"></button>`).join('')}<label class="sw custom" title="${escapeHTML(t('Other colour'))}"><input type="color" id="sColorPick" value="${escapeHTML(shop.invoice_color || '#111111')}"></label></div>
    <label>${escapeHTML(t('Usual invoice size'))}</label>
    <div class="seg-row" id="sFormat">${[['a4', 'A4'], ['80mm', '80 mm']].map(([k, l]) => `<button type="button" class="seg ${(shop.invoice_format || 'a4') === k ? 'on' : ''}" data-f="${k}">${l}</button>`).join('')}</div>
    <button type="button" class="btn primary block" onclick="saveShop()">${escapeHTML(t('Save shop details'))}</button>`
    : `<div class="kv"><span>${escapeHTML(t('Shop name'))}</span><b>${escapeHTML(shop.shop_name || '')}</b></div>
       <div class="kv"><span>${escapeHTML(t('Exchange rate'))}</span><b>1 USD = ${rate().toLocaleString('en-US')} LBP</b></div>`;
  if (key === 'language') return `
    <div class="segmented">
      <button type="button" class="seg ${lang() === 'en' ? 'on' : ''}" onclick="setLang('en');rerenderSettings()">English</button>
      <button type="button" class="seg ${lang() === 'ar' ? 'on' : ''}" onclick="setLang('ar');rerenderSettings()">العربية</button>
    </div>`;
  if (key === 'password') return `
    <input type="password" id="newPass" placeholder="${escapeHTML(t('New password, at least 8 characters'))}" autocomplete="new-password">
    <input type="password" id="newPass2" placeholder="${escapeHTML(t('Repeat new password'))}" autocomplete="new-password" style="margin-top:8px">
    <button type="button" class="btn primary block" onclick="changePassword()">${escapeHTML(t('Change password'))}</button>`;
  if (key === 'staff' && owner) return `
    <div class="list">${members.map(m => `
      <div class="card static">
        <span class="av t${toneOf(m.user_id)}">${escapeHTML(initialsOf(m.display_name || m.email))}</span>
        <div class="card-body"><div class="card-name">${escapeHTML(m.display_name || m.email.split('@')[0])}${m.user_id === currentUser.id ? ` <span class="muted">(${escapeHTML(t('you'))})</span>` : ''}</div><div class="card-sub">${escapeHTML(m.email)}</div></div>
        <div class="card-right"><span class="pill ${m.role === 'owner' ? 'order-ready' : ''}">${escapeHTML(t(m.role === 'owner' ? 'Owner' : 'Staff'))}</span>
          ${m.role === 'staff' ? `<div class="mini-actions"><button class="link-btn" onclick="staffResetPassword('${escapeHTML(m.user_id)}')">${escapeHTML(t('New password'))}</button><button class="link-btn danger" onclick="staffRemove('${escapeHTML(m.user_id)}')">${escapeHTML(t('Remove'))}</button></div>` : ''}
        </div>
      </div>`).join('')}</div>
    <p class="hint">${escapeHTML(t('Staff can add customers, items and payments. They can’t see costs, profit, reports or expenses, and can’t delete anything.'))}</p>
    <button type="button" class="btn primary block" onclick="openAddStaff()">${escapeHTML(t('Add staff member'))}</button>`;
  if (key === 'trash' && owner){
    const trash = loadTrash();
    return trash.length ? `
      <p class="hint">${escapeHTML(t('Deleted customers stay here for 30 days, then are removed for good.'))}</p>
      <div class="list">${trash.sort((a, b) => (b.deletedAt || '').localeCompare(a.deletedAt || '')).map(c => `
        <div class="card static">
          <span class="av t${toneOf(c.id)}">${escapeHTML(initialsOf(c.name))}</span>
          <div class="card-body"><div class="card-name">${escapeHTML(c.name || t('(no name)'))}</div><div class="card-sub">${escapeHTML(t('Deleted {date}', { date: niceDate(c.deletedAt) }))} · ${fmt(c.total)}</div></div>
          <div class="card-right mini-actions"><button class="link-btn" onclick="restoreCustomer('${escapeHTML(c.id)}')">${escapeHTML(t('Restore'))}</button><button class="link-btn danger" onclick="purgeCustomer('${escapeHTML(c.id)}')">${escapeHTML(t('Delete forever'))}</button></div>
        </div>`).join('')}</div>` : `<p class="hint">${escapeHTML(t('The trash is empty.'))}</p>`;
  }
  if (key === 'history' && owner) return `<p class="hint">${escapeHTML(t('Who added, changed or deleted what.'))}</p><div id="historyBox"><div class="spinner dark"></div></div>`;
  if (key === 'backups' && owner) return `<p class="hint">${escapeHTML(t('A full copy of your data is saved every night and kept for 30 days.'))}</p><div id="backupBox"><div class="spinner dark"></div></div>`;
  if (key === 'sync'){
    const n = pendingCount();
    return `
      <div class="kv"><span>${escapeHTML(t('Status'))}</span><b>${escapeHTML(!navigator.onLine ? t('Offline') : n ? tn('{n} change waiting', '{n} changes waiting', n) : t('Up to date'))}</b></div>
      <p class="hint">${escapeHTML(t('Changes sync on their own and show up on other phones within seconds. Changes made offline are sent when you reconnect.'))}</p>
      <button type="button" class="btn primary block" onclick="syncNow()">${escapeHTML(t('Sync now'))}</button>
      <button type="button" class="btn ghost block" onclick="testConnection()">${escapeHTML(t('Test connection'))}</button>
      <p id="connResult" class="hint"></p>`;
  }
  if (key === 'data' && owner) return `
    <button type="button" class="btn ghost block" onclick="exportJSON()"><svg width="16" height="16"><use href="#i-download"/></svg>${escapeHTML(t('Export backup file (JSON)'))}</button>
    <button type="button" class="btn ghost block" onclick="$('importFile').click()"><svg width="16" height="16"><use href="#i-upload"/></svg>${escapeHTML(t('Import backup file'))}</button>
    <input type="file" id="importFile" accept="application/json" style="display:none" onchange="importJSON(this)">
    <details class="disclose"><summary>${escapeHTML(t('Move data from the old Firebase app'))}</summary>
      <input type="url" id="legacyFbUrl" value="${escapeHTML(LEGACY_FIREBASE_URL)}">
      <button type="button" class="btn ghost block" onclick="importFirebase()">${escapeHTML(t('Import from Firebase'))}</button>
      <p class="hint">${escapeHTML(t('Copies customers, photos and files into this account. Safe to run more than once.'))}</p>
    </details>`;
  return '';
}
const SET_TITLES = { shop: 'Shop details', language: 'Language', password: 'Change password', staff: 'Staff', trash: 'Trash', history: 'Change history', backups: 'Backups', sync: 'Sync', data: 'Backup files and old data' };
function openSettingsSheet(key){
  _setKey = key;
  const body = settingsBody(key); if (!body) return;
  openSheet(`<div class="sheet-head"><h3>${escapeHTML(t(SET_TITLES[key] || key))}</h3><button class="sheet-x" onclick="closeSheet()" aria-label="${escapeHTML(t('Close'))}">×</button></div>
    <div class="sheet-body settings">${body}</div>`, { onClose: () => { _setKey = null; } });
  if (key === 'shop'){
    document.querySelectorAll('#sColor .sw[data-c]').forEach(b => b.onclick = () => { document.querySelectorAll('#sColor .sw').forEach(x => x.classList.remove('on')); b.classList.add('on'); });
    $('sColorPick')?.addEventListener('input', e => { document.querySelectorAll('#sColor .sw').forEach(x => x.classList.remove('on')); const l = e.target.closest('.sw'); l.classList.add('on'); l.dataset.c = e.target.value; l.style.setProperty('--c', e.target.value); });
    document.querySelectorAll('#sFormat .seg').forEach(b => b.onclick = () => { document.querySelectorAll('#sFormat .seg').forEach(x => x.classList.remove('on')); b.classList.add('on'); try { localStorage.removeItem('codea_inv_format'); } catch {} });
  }
  if (key === 'history') loadHistory();
  if (key === 'backups') loadBackups();
}

window.changePassword = async function(){
  const p1 = $('newPass').value, p2 = $('newPass2').value;
  if (p1.length < 8){ toast(t('Use at least 8 characters.'), 'error'); return; }
  if (p1 !== p2){ toast(t('The two passwords don’t match.'), 'error'); return; }
  const { error } = await sb.auth.updateUser({ password: p1 });
  if (error){ toast(friendlyError(error), 'error'); return; }
  $('newPass').value = $('newPass2').value = '';
  toast(t('Password changed.'));
};
window.saveShop = async function(){
  const r = Math.round(num($('sRate').value));
  if (r < 1){ toast(t('Enter the exchange rate.'), 'error'); return; }
  const patch = { shop_name: $('sName').value.trim() || 'Codea', phone: $('sPhone').value.trim(), address: $('sAddr').value.trim(),
    email: $('sEmail').value.trim(), lbp_rate: r, invoice_footer: $('sFooter').value.trim(), monthly_goal: Math.max(0, num($('sGoal').value)), updated_at: nowISO(),
    invoice_color: (document.querySelector('#sColor .sw.on')?.dataset.c || $('sColorPick')?.value || '#111111').toLowerCase(),
    invoice_format: document.querySelector('#sFormat .seg.on')?.dataset.f || 'a4' };
  const { error } = await sb.from('business_settings').update(patch).eq('id', 1);
  if (error){ toast(friendlyError(error), 'error'); return; }
  const rateChanged = Number(shop.lbp_rate) !== r;
  shop = { ...shop, ...patch }; writeCache('shop', shop);
  closeSheet(); renderSettings();
  if (rateChanged) flashLoader('rate', t('Exchange rate saved'), 1800, { value: r }); else toast(t('Shop details saved.'));
};

async function callStaffFn(body){
  const ld = showLoader('orbit', t('Updating your team…'), { minMs: 1000 });
  const { data, error } = await sb.functions.invoke('manage-staff', { body }).finally(() => ld.done());
  if (error){
    let msg = error.message;
    try { const j = await error.context?.json?.(); if (j?.error) msg = j.error; } catch {}
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);
  return data;
}
window.openAddStaff = function(){
  openSheet(`
    <div class="sheet-head"><h3>${escapeHTML(t('Add staff member'))}</h3><button class="sheet-x" onclick="closeSheet()" aria-label="${escapeHTML(t('Close'))}">×</button></div>
    <form class="sheet-body form" id="staffForm" novalidate>
      <label for="stName">${escapeHTML(t('Name'))}</label><input id="stName" autocomplete="off">
      <label for="stEmail">${escapeHTML(t('Email'))}</label><input id="stEmail" type="email" autocomplete="off">
      <label for="stPass">${escapeHTML(t('Password'))}</label><input id="stPass" type="text" autocomplete="off" placeholder="${escapeHTML(t('At least 8 characters'))}">
      <p class="hint">${escapeHTML(t('Give them this email and password so they can sign in. They can change the password later.'))}</p>
      <div class="sheet-actions"><button type="submit" class="btn primary" id="stSave">${escapeHTML(t('Add staff member'))}</button></div>
    </form>`);
  $('staffForm').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = $('stSave'); btn.disabled = true;
    try {
      await callStaffFn({ action: 'create', name: $('stName').value.trim(), email: $('stEmail').value.trim(), password: $('stPass').value });
      closeSheet(); toast(t('Staff member added.'));
      await pullFromServer(); renderSettings(); openSettingsSheet('staff');
    } catch(err){ toast(friendlyError(err), 'error'); btn.disabled = false; }
  });
};
window.staffResetPassword = async function(userId){
  const p = await appPrompt(t('New password for this staff member (at least 8 characters):'), { placeholder: t('At least 8 characters') });
  if (!p) return;
  try { await callStaffFn({ action: 'reset_password', user_id: userId, password: p }); toast(t('Password changed.')); }
  catch(err){ toast(friendlyError(err), 'error'); }
};
window.staffRemove = async function(userId){
  const m = members.find(x => x.user_id === userId);
  if (!await appConfirm(t('Remove {name}? They won’t be able to sign in any more. Their past work stays.', { name: m?.display_name || m?.email || '' }), { ok: t('Remove'), danger: true })) return;
  try { await callStaffFn({ action: 'remove', user_id: userId }); toast(t('Removed.')); await pullFromServer(); rerenderSettings(); }
  catch(err){ toast(friendlyError(err), 'error'); }
};

window.restoreCustomer = function(id){
  updateCustomer(id, c => { c.deletedAt = null; });
  toast(t('Restored.')); rerenderSettings();
};
window.purgeCustomer = async function(id){
  const c = loadAll('customers').find(x => x.id === id); if (!c) return;
  if (!await appConfirm(t('Delete {name} forever? This can’t be undone.', { name: c.name || '' }), { ok: t('Delete forever'), danger: true })) return;
  deleteFromStorage(allLines(c).filter(i => !i.productId).map(i => i.sbPath).filter(Boolean));
  saveColl('customers', loadAll('customers').filter(x => x.id !== id));
  rerenderSettings();
};

const ACTION_LABEL = { created: 'added', updated: 'changed', deleted: 'moved to trash', restored: 'restored', payment: 'added a payment to', status: 'changed the order status of', 'deleted forever': 'deleted forever', insert: 'added', update: 'changed', delete: 'deleted' };
const ENTITY_LABEL = { customers: 'customer', products: 'product', expenses: 'expense', members: 'team member', business_settings: 'shop details' };
window.loadHistory = async function(){
  const box = $('historyBox'); mountInline(box, 'terminal');
  const { data, error } = await sb.from('activity').select('*').order('at', { ascending: false }).limit(100);
  if (error){ box.innerHTML = `<p class="hint">${escapeHTML(friendlyError(error))}</p>`; return; }
  box.innerHTML = data.length ? `<div class="history">${data.map(a => {
    const who = members.find(m => m.user_id === a.user_id);
    const name = who ? (who.display_name || who.email.split('@')[0]) : (a.email === 'system' ? t('Automatic') : (a.email || '').split('@')[0]);
    return `<div class="hist-row"><div><b>${escapeHTML(name)}</b> ${escapeHTML(t(ACTION_LABEL[a.action] || a.action))} ${escapeHTML(t(ENTITY_LABEL[a.entity] || a.entity))} <b>${escapeHTML(a.summary)}</b></div><div class="note-meta">${escapeHTML(niceDateTime(a.at))}</div></div>`;
  }).join('')}</div>` : `<p class="hint">${escapeHTML(t('No changes yet.'))}</p>`;
};
window.loadBackups = async function(){
  const box = $('backupBox'); mountInline(box, 'circuit', t('Loading backups…'));
  const { data, error } = await sb.from('backups').select('id,taken_at').order('taken_at', { ascending: false }).limit(30);
  if (error){ box.innerHTML = `<p class="hint">${escapeHTML(friendlyError(error))}</p>`; return; }
  box.innerHTML = `
    <div class="list">${data.map(b => `<div class="card static"><div class="card-body"><div class="card-name">${escapeHTML(niceDateTime(b.taken_at))}</div></div><div class="card-right"><button class="link-btn" onclick="downloadBackup(${b.id})">${escapeHTML(t('Download'))}</button></div></div>`).join('') || `<div class="empty small">${escapeHTML(t('The first backup runs tonight.'))}</div>`}</div>
    <button type="button" class="btn ghost block" onclick="backupNow()">${escapeHTML(t('Back up now'))}</button>`;
};
window.backupNow = async function(){
  const ld = showLoader('circuit', t('Backing up everything…'), { minMs: 1600 });
  const { error } = await sb.rpc('take_backup'); ld.done();
  if (error){ toast(friendlyError(error), 'error'); return; }
  toast(t('Backup saved.')); loadBackups();
};
window.downloadBackup = async function(id){
  const { data, error } = await sb.from('backups').select('taken_at,data').eq('id', id).single();
  if (error){ toast(friendlyError(error), 'error'); return; }
  downloadBlob(new Blob([JSON.stringify(data.data, null, 2)], { type: 'application/json' }), `codea-backup-${localDate(data.taken_at)}.json`);
};

window.syncNow = async function(){
  const ld = showLoader('chase', t('Syncing…'), { minMs: 1200 });
  await flushQueue();
  const ok = await pullFromServer();
  ld.done();
  const n = pendingCount();
  toast(ok && !n ? t('Up to date.') : t('Not fully synced yet.') + (n ? ' ' + tn('{n} change waiting.', '{n} changes waiting.', n) : ''), ok && !n ? 'ok' : 'error');
  rerenderSettings();
};
window.testConnection = async function(){
  const el = $('connResult'); el.textContent = t('Testing…'); el.style.color = 'var(--accent)';
  const [db, st] = await Promise.all([
    sb.from('customers').select('id', { count: 'exact', head: true }),
    sb.storage.from(BUCKET).list('shop', { limit: 1 })
  ]);
  el.innerHTML = `<span style="color:${db.error ? 'var(--unpaid)' : 'var(--paid)'}">${escapeHTML(t('Database'))}: ${escapeHTML(db.error ? friendlyError(db.error) : t('connected, {n} customers', { n: db.count ?? 0 }))}</span><br>
    <span style="color:${st.error ? 'var(--unpaid)' : 'var(--paid)'}">${escapeHTML(t('Photos and files'))}: ${escapeHTML(st.error ? friendlyError(st.error) : t('working'))}</span>`;
};
window.exportJSON = function(){
  const data = { exportedAt: nowISO(), customers: loadAll('customers'), products: loadProducts(), expenses: loadExpenses(), shop };
  downloadBlob(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }), `codea-data-${today()}.json`);
};
window.importJSON = function(input){
  const f = input.files[0]; input.value = ''; if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    let data; try { data = JSON.parse(r.result); } catch { toast(t('This is not a valid backup file.'), 'error'); return; }
    const custs = Array.isArray(data) ? data : (data.customers || []);
    if (Array.isArray(data?.products) && data.products.length){
      const byId = new Map(loadProducts().map(p => [p.id, p]));
      data.products.forEach(p => byId.set(p.id, { ...byId.get(p.id), ...p }));
      saveColl('products', [...byId.values()]);
    }
    if (Array.isArray(data?.expenses) && data.expenses.length){
      const byId = new Map(loadExpenses().map(e => [e.id, e]));
      data.expenses.forEach(e => byId.set(e.id, { ...byId.get(e.id), ...e }));
      saveColl('expenses', [...byId.values()]);
    }
    if (custs.length) importCustomers(custs, { copyFiles: true });
    else toast(t('Imported.'));
  };
  r.readAsText(f);
};
window.importFirebase = async function(){
  const url = $('legacyFbUrl').value.trim(); if (!url) return;
  if (!await appConfirm(t('Copy all customers, photos and files from the old Firebase app into this account? Customers already here are kept.'), { ok: t('Import') })) return;
  try {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const j = await res.json();
    const arr = Array.isArray(j) ? j : (j && Array.isArray(j.customers) ? j.customers : []);
    if (!arr.length){ toast(t('No customers found at that address.'), 'error'); return; }
    await importCustomers(arr.filter(Boolean), { copyFiles: true });
  } catch(e){ toast(t('Could not read the old Firebase data') + ': ' + friendlyError(e), 'error'); }
};
