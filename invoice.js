/* =========================================================
   CODEA — invoices
   Built as an HTML page (so Arabic renders correctly), turned into
   a PDF with html2canvas + jsPDF, then downloaded or shared.
   Invoice numbers come from the database (INV-0001, INV-0002 …).
   ========================================================= */

const LIBS = {
  jspdf: 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  html2canvas: 'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
  xlsx: 'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js'
};
const _loaded = {};
function loadScript(name){
  if (_loaded[name]) return _loaded[name];
  _loaded[name] = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = LIBS[name]; s.onload = res; s.onerror = () => { delete _loaded[name]; rej(new Error(t('Could not load a needed file. Check your connection.'))); };
    document.head.appendChild(s);
  });
  return _loaded[name];
}

function invoiceLabel(c){ return c.invoiceNo ? 'INV-' + String(c.invoiceNo).padStart(4, '0') : t('Draft'); }

async function ensureInvoiceNo(c){
  if (c.invoiceNo || !sb || !navigator.onLine) return c;
  // The customer must exist on the server first
  for (let i = 0; i < 20 && (pendingCount() || _flushing); i++){
    if (!_flushing) await flushQueue(); else await new Promise(r => setTimeout(r, 250));
  }
  if (pendingCount()) return c;   // not on the server yet: keep it a draft
  const { data, error } = await sb.rpc('assign_invoice_no', { cid: c.id });
  if (error){ console.warn('invoice no', error); return c; }
  // Store locally without queueing a change (the server already has it)
  const all = loadAll('customers'); const x = all.find(y => y.id === c.id);
  if (x){ x.invoiceNo = data; writeCache('customers', all); }
  c.invoiceNo = data;
  logEvent(c.id, 'invoice', invoiceLabel(c));
  return c;
}

/* ---------- shared helpers ---------- */
const CODEA_TEL = '03 711 621';
function invColor(){ const c = String(shop.invoice_color || '#111111'); return /^#[0-9a-f]{6}$/i.test(c) ? c : '#111111'; }
// Text on the colour: dark on light colours (like the app's sky-blue buttons), white on dark ones
function inkOn(hex){ const n = parseInt(hex.slice(1), 16); const L = (0.2126 * (n >> 16) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255; return L > 0.55 ? '#04131f' : '#ffffff'; }
// Same colour, deep enough to read as small text on white
function readable(hex){ return inkOn(hex) === '#04131f' ? shade(hex, 0.62) : hex; }
function hexA(hex, a){ const n = parseInt(hex.slice(1), 16); return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`; }
function shade(hex, k){ const n = parseInt(hex.slice(1), 16); const f = v => Math.max(0, Math.min(255, Math.round(v * k))); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; }
function invDateTime(d = new Date()){
  const loc = lang() === 'ar' ? 'ar-LB-u-nu-latn' : 'en-GB';
  return d.toLocaleDateString(loc, { day: '2-digit', month: 'short', year: 'numeric' }) + ' · ' + d.toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit', hour12: false });
}
function invLines(c){
  const lines = [...(c.items || []).filter(it => Number(it.price || 0) > 0 || it.name), ...(c.files || []).filter(it => Number(it.price || 0) > 0)];
  return lines.length ? lines : [{ name: c.service || t('Order'), price: Number(c.total || 0), qty: 1 }];
}
const INV_FONT = "'Plus Jakarta Sans',system-ui,-apple-system,'Segoe UI',Tahoma,Arial,sans-serif";

/* ---------- A4 invoice ---------- */
function invoiceA4HTML(c){
  const rtl = lang() === 'ar', e = escapeHTML, S = rtl ? 'right' : 'left', E = rtl ? 'left' : 'right';
  const A = invColor(), tint = A === '#111111' ? '#f1f2f4' : hexA(A, .14), dark = A, ink = inkOn(A), AT = A;
  const paid = paidOf(c), owed = owedOf(c), total = Number(c.total || 0);
  const st = computeStatus(total, paid);
  const mono = A === '#111111';
  const stC = mono ? ['#f1f2f4', '#111111'] : { paid: ['#e3f4ea', '#0b7a4b'], partial: ['#fdf0dc', '#9a5a07'], unpaid: ['#fbe4e7', '#b42336'] }[st];
  const lines = invLines(c);
  const nItems = lines.reduce((n, it) => n + qtyOf(it), 0);
  const payments = sortPayments(c.payments || []);
  const label = rtl ? '' : 'letter-spacing:.14em;text-transform:uppercase;';
  const kv = (k, v, bold) => `<tr><td style="padding:3px 0;color:#6b7280">${k}</td><td style="padding:3px 0;text-align:${E};color:#111;${bold ? 'font-weight:700' : 'font-weight:600'}">${v}</td></tr>`;
  return `
  <div dir="${rtl ? 'rtl' : 'ltr'}" style="width:794px;min-height:1123px;box-sizing:border-box;padding:46px 56px 30px;background:#fff;color:#111;font-family:${INV_FONT};font-size:12.5px;line-height:1.45;display:flex;flex-direction:column">
    <table style="width:100%;border-collapse:collapse"><tr>
      <td style="vertical-align:bottom;padding-bottom:8px">
        <div style="font-size:21px;font-weight:800;letter-spacing:-.01em">${e(shop.shop_name || 'Codea')}</div>
        ${[shop.address, shop.phone, shop.email].filter(Boolean).map(x => `<div style="color:#6b7280;font-size:12px;text-align:${S}">${x === shop.phone || x === shop.email ? `<span dir="ltr" data-latin>${e(x)}</span>` : e(x)}</div>`).join('')}
      </td>
      <td style="vertical-align:top;width:260px">
        <div style="text-align:${E};font-size:30px;font-weight:800;color:${A};${rtl ? '' : 'letter-spacing:.18em;'}line-height:1;margin-bottom:12px">${e(rtl ? t('Invoice') : 'INVOICE')}</div>
        <table style="width:100%;border-collapse:collapse;font-size:12px">
          <tr><td style="color:#6b7280;padding:2px 0;text-align:${E};padding-${E}:14px">${e(t('Invoice no.'))}</td><td style="font-weight:700;text-align:${E};padding:2px 0" dir="ltr">${e(invoiceLabel(c))}</td></tr>
          <tr><td style="color:#6b7280;padding:2px 0;text-align:${E};padding-${E}:14px">${e(t('Date'))}</td><td style="font-weight:700;text-align:${E};padding:2px 0">${e(invDateTime())}</td></tr>
          <tr><td style="color:#6b7280;padding:4px 0;text-align:${E};padding-${E}:14px">${e(t('Status'))}</td><td style="text-align:${E};padding:4px 0"><span style="display:inline-block;padding:2px 10px;border-radius:99px;background:${stC[0]};color:${stC[1]};font-weight:800;font-size:10.5px;${label}">${e(t(STATUS_LABEL[st]))}</span></td></tr>
        </table>
      </td>
    </tr></table>
    <div style="height:3px;background:${A};margin:14px 0 16px"></div>

    <table style="width:100%;border-collapse:separate;border-spacing:0"><tr>
      <td style="width:50%;vertical-align:top;padding-${E}:6px"><div style="background:${tint};border-radius:8px;padding:12px 12px 16px;min-height:62px">
        <div style="font-size:10px;font-weight:800;${label}margin-bottom:6px">${e(t('Bill to'))}</div>
        <div style="font-size:15px;font-weight:700">${e(c.name || t('Walk-in'))}</div>
        ${c.phone ? `<div style="color:#374151;text-align:${S}"><span dir="ltr" data-latin>${e(c.phone)}</span></div>` : ''}
      </div></td>
      <td style="width:50%;vertical-align:top;padding-${S}:6px"><div style="background:${tint};border-radius:8px;padding:12px 12px 16px;min-height:62px">
        <div style="font-size:10px;font-weight:800;${label}margin-bottom:6px">${e(t('Details'))}</div>
        ${c.service ? `<div>${e(t('Order'))}: <b>${e(c.service)}</b></div>` : ''}
        <div>${e(t('Order status'))}: <b>${e(t(ORDER_LABEL[c.orderStatus || 'ordered']))}</b></div>
        <div>${e(t('Items'))}: <b>${nItems}</b></div>
      </div></td>
    </tr></table>

    <table style="width:100%;border-collapse:collapse;margin-top:14px">
      <thead><tr style="color:${ink};font-size:10px;font-weight:800;${label}">
        <th style="background:${dark};padding:8px 0;width:30px;text-align:center;border-radius:${rtl ? '0 6px 6px 0' : '6px 0 0 6px'};font-weight:700">#</th>
        <th style="background:${A};padding:8px 10px;text-align:${S}">${e(t('Description'))}</th>
        <th style="background:${A};padding:8px 10px;text-align:center;width:70px">${e(t('Qty'))}</th>
        <th style="background:${A};padding:8px 10px;text-align:${E};width:110px">${e(t('Unit price'))}</th>
        <th style="background:${A};padding:8px 12px;text-align:${E};width:110px;border-radius:${rtl ? '6px 0 0 6px' : '0 6px 6px 0'}">${e(t('Amount'))}</th>
      </tr></thead>
      <tbody>${lines.map((it, i) => `<tr style="border-bottom:1px solid #e5e7eb">
        <td style="padding:9px 0;text-align:center;color:#9ca3af;vertical-align:top">${i + 1}</td>
        <td style="padding:9px 10px;vertical-align:top"><div style="font-weight:700">${e(it.name || t('Item'))}</div>${it.sku || it.note ? `<div style="color:#6b7280;font-size:11px" ${it.sku ? 'data-latin' : ''}>${e(it.sku || it.note)}</div>` : ''}</td>
        <td style="padding:9px 10px;text-align:center;vertical-align:top">${qtyOf(it)} ${e(t('pcs'))}</td>
        <td style="padding:9px 10px;text-align:${E};vertical-align:top">${fmt(it.price)}</td>
        <td style="padding:9px 12px;text-align:${E};font-weight:700;vertical-align:top">${fmt(lineSales(it))}</td></tr>`).join('')}</tbody>
    </table>

    <table style="width:100%;border-collapse:collapse;margin-top:16px"><tr>
      <td style="vertical-align:top;width:46%;padding-${E}:30px">
        <div style="font-size:10px;font-weight:800;color:${AT};${label}margin-bottom:6px">${e(t('Payment'))}</div>
        <table style="width:100%;border-collapse:collapse">
          ${kv(e(t('Amount paid')), fmt(paid), true)}
          ${owed > 0.004 ? kv(e(t('Balance due')), `<span style="color:${mono ? '#111111' : '#b42336'}">${fmt(owed)}</span>`, true) : ''}
          ${kv(e(t('Exchange rate')), e(t('1$ = {r} LBP', { r: rate().toLocaleString('en-US') })), true)}
        </table>
        ${payments.length ? `<div style="margin-top:8px;border-top:1px dashed #e5e7eb;padding-top:6px">${payments.map(p => `<div style="display:flex;justify-content:space-between;color:#6b7280;font-size:11px;padding:1px 0"><span>${e(niceDate(p.date))}${p.note ? ' · ' + e(p.note) : ''}</span><span style="color:#111;font-weight:600" dir="ltr">${paymentLabel(p)}</span></div>`).join('')}</div>` : ''}
      </td>
      <td style="vertical-align:top">
        <table style="width:100%;border-collapse:collapse">
          <tr><td style="padding:4px 0;color:#6b7280;border-bottom:1px solid #e5e7eb">${e(t('Subtotal'))}</td><td style="padding:4px 0;text-align:${E};font-weight:700;border-bottom:1px solid #e5e7eb">${fmt(total)}</td></tr>
        </table>
        <div style="margin-top:8px;background:${A};color:${ink};border-radius:8px;padding:12px 12px;display:flex;align-items:center;justify-content:space-between">
          <span style="font-size:11px;font-weight:800;${label}">${e(t('Total'))}</span><span style="font-size:22px;font-weight:800">${fmt(total)}</span>
        </div>
        <div style="text-align:${E};color:#9ca3af;font-size:11px;margin-top:4px">${Math.round(total * rate()).toLocaleString('en-US')} ${e(t('LBP'))}</div>
      </td>
    </tr></table>

    ${c.notes ? `<div style="margin-top:18px;color:#374151;font-size:12px"><b>${e(t('Notes'))}:</b> ${e(c.notes)}</div>` : ''}

    <div style="margin-top:auto;padding-top:40px">
      <table style="width:100%;border-collapse:collapse"><tr>
        <td style="width:46%;padding-${E}:8%"><div style="border-top:1px solid #111;padding-top:6px;color:#6b7280;font-size:11px">${e(t('Received by (name and signature)'))}</div></td>
        <td style="width:46%"><div style="border-top:1px solid #111;padding-top:6px;color:#6b7280;font-size:11px">${e(t('For {shop}', { shop: shop.shop_name || 'Codea' }))}</div></td>
      </tr></table>
      <div style="border-top:1px solid #e5e7eb;margin-top:18px;padding-top:12px;text-align:center">
        <div style="color:${AT};font-weight:800;font-size:13px">${e(t(shop.invoice_footer || 'Thank you for your business.'))}</div>
        <div style="margin-top:8px;color:#6b7280;font-size:10.5px;display:flex;align-items:center;justify-content:center;gap:5px" dir="ltr" data-latin><img src="${INV_LOOP_MARK}" width="18" height="9" style="width:18px;height:9px"> POS by <b style="color:#111">Codea</b> · Tel: ${CODEA_TEL}</div>
      </div>
    </div>
  </div>`;
}

/* ---------- 80 mm receipt ---------- */
function receipt80HTML(c){
  const rtl = lang() === 'ar', e = escapeHTML, E = rtl ? 'left' : 'right';
  const paid = paidOf(c), owed = owedOf(c), total = Number(c.total || 0);
  const lines = invLines(c);
  const nItems = lines.reduce((n, it) => n + qtyOf(it), 0);
  const payments = sortPayments(c.payments || []);
  const methods = [...new Set(payments.map(p => p.currency === 'LBP' ? t('Cash LBP') : t('Cash $')))].join(' + ');
  const cap = rtl ? '' : 'letter-spacing:.16em;text-transform:uppercase;';
  const dash = `<div style="border-top:1.5px dashed #9ca3af;margin:10px 0"></div>`;
  const row = (k, v, st = '') => `<div style="display:flex;justify-content:space-between;gap:10px;${st}"><span style="color:#4b5563">${k}</span><span style="font-weight:700;text-align:${E}">${v}</span></div>`;
  return `
  <div dir="${rtl ? 'rtl' : 'ltr'}" style="width:302px;box-sizing:border-box;padding:16px 14px 18px;background:#fff;color:#111;font-family:${INV_FONT};font-size:12.5px;line-height:1.5">
    <div style="text-align:center;font-size:18px;font-weight:800">${e(shop.shop_name || 'Codea')}</div>
    ${shop.address || shop.phone ? `<div style="text-align:center;color:#4b5563;font-size:11px">${[shop.address ? e(shop.address) : '', shop.phone ? `<span dir="ltr" data-latin>${e(shop.phone)}</span>` : ''].filter(Boolean).join(' · ')}</div>` : ''}
    <div style="text-align:center;margin-top:8px"><span style="display:inline-block;border:1.5px solid #111;border-radius:99px;padding:2px 14px;font-size:10.5px;font-weight:800;${cap}">${e(t('Sales receipt'))}</span></div>
    ${dash}
    ${row(e(t('Receipt')), `<span dir="ltr">${e(invoiceLabel(c))}</span>`)}
    ${row(e(t('Date')), e(invDateTime()))}
    ${row(e(t('Customer')), e(c.name || t('Walk-in')))}
    ${dash}
    <div style="display:flex;justify-content:space-between;font-size:10.5px;font-weight:800;${cap}padding-bottom:6px;border-bottom:1.5px solid #111"><span>${e(t('Item'))}</span><span>${e(t('Amount'))}</span></div>
    ${lines.map(it => `<div style="padding-top:8px"><div style="font-weight:700">${e(it.name || t('Item'))}</div>
      <div style="display:flex;justify-content:space-between;color:#4b5563"><span dir="ltr">${qtyOf(it)} × ${fmt(it.price)}</span><span style="color:#111;font-weight:700">${fmt(lineSales(it))}</span></div></div>`).join('')}
    ${dash}
    ${row(e(t('Subtotal')), fmt(total))}
    <div style="border-top:1.5px solid #111;border-bottom:1.5px solid #111;margin:10px 0;padding:10px 0;display:flex;justify-content:space-between;align-items:center">
      <span style="font-size:13px;font-weight:800;${cap}">${e(t('Total'))}</span><span style="font-size:26px;font-weight:800;letter-spacing:-.02em">${fmt(total)}</span>
    </div>
    <div style="text-align:${E};color:#6b7280;font-size:10.5px;margin:-6px 0 6px">= ${Math.round(total * rate()).toLocaleString('en-US')} ${e(t('LBP'))}</div>
    ${methods ? row(e(t('Paid by')), e(methods)) : ''}
    ${row(e(t('Paid')), fmt(paid))}
    ${owed > 0.004 ? row(e(t('Balance due')), fmt(owed)) : ''}
    <div style="margin-top:10px;border:1.5px solid #111;border-radius:8px;padding:8px;text-align:center;font-weight:800;font-size:13px;${cap}">${e(owed > 0.004 ? t('Balance due') + ' ' + fmt(owed) : t('Paid — thank you'))}</div>
    ${dash}
    <div style="text-align:center;font-weight:800">${e(t(shop.invoice_footer || 'Thank you for your business.'))}</div>
    <div style="text-align:center;color:#6b7280;font-size:10.5px">${e(tn('{n} line', '{n} lines', lines.length))} · ${e(tn('{n} item', '{n} items', nItems))}</div>
    ${dash}
    <div style="text-align:center;margin-top:4px">
      <div style="display:inline-block;width:96px;height:28px;background-image:url(${INV_RECEIPT_LOGO});background-repeat:no-repeat;background-size:96px 28px"></div>
      <div style="color:#374151;font-size:10.5px;margin-top:5px" dir="ltr" data-latin>POS by <b style="color:#111">Codea</b> · Tel: ${CODEA_TEL}</div>
    </div>
  </div>`;
}

function invoiceFormat(){ try { return localStorage.getItem('codea_inv_format') || shop.invoice_format || 'a4'; } catch { return shop.invoice_format || 'a4'; } }

async function buildInvoicePDF(c, format = invoiceFormat()){
  await Promise.all([loadScript('jspdf'), loadScript('html2canvas')]);
  const holder = document.createElement('div');
  holder.style.cssText = 'position:fixed;left:-10000px;top:0;z-index:-1';
  holder.innerHTML = format === '80mm' ? receipt80HTML(c) : invoiceA4HTML(c);
  document.body.appendChild(holder);
  fixDigits(holder);
  try {
    await document.fonts?.ready;
    await Promise.all([...holder.querySelectorAll('img')].map(img => img.complete ? null : new Promise(r => { img.onload = img.onerror = r; })));
    const shot = () => window.html2canvas(holder.firstElementChild, { scale: format === '80mm' ? 3 : 2, backgroundColor: '#ffffff', useCORS: true, logging: false });
    let canvas = await shot();
    try { canvas.toDataURL('image/png').slice(0, 1); }
    catch { holder.querySelectorAll('img').forEach(i => i.remove()); holder.querySelectorAll('[style*="background-image"]').forEach(d => d.style.backgroundImage = 'none'); canvas = await shot(); }
    const { jsPDF } = window.jspdf;
    if (format === '80mm'){
      const w = 80, h = Math.max(60, canvas.height / canvas.width * w);
      const pdf = new jsPDF({ unit: 'mm', format: [w, h], orientation: 'portrait' });
      const img = canvas.toDataURL('image/jpeg', 0.9);
      pdf.addImage(img, 'JPEG', 0, 0, w, h);
      return { blob: pdf.output('blob'), preview: img, format };
    }
    const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
    const pageW = 595.28, pageH = 841.89;
    const pxPerPt = canvas.width / pageW;
    const pagePx = Math.floor(pageH * pxPerPt);
    for (let y = 0, page = 0; y < canvas.height - 24; y += pagePx, page++){
      const slice = document.createElement('canvas');
      slice.width = canvas.width; slice.height = Math.min(pagePx, canvas.height - y);
      slice.getContext('2d').drawImage(canvas, 0, y, canvas.width, slice.height, 0, 0, canvas.width, slice.height);
      if (page) pdf.addPage();
      pdf.addImage(slice.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, pageW, slice.height / pxPerPt);
    }
    return { blob: pdf.output('blob'), preview: canvas.toDataURL('image/jpeg', 0.8), format };
  } finally { holder.remove(); }
}

// Print the invoice image at its real size (A4 page or 80 mm roll)
function printInvoice(preview, format){
  const f = document.createElement('iframe');
  f.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(f);
  const page = format === '80mm' ? '@page{size:80mm auto;margin:0}img{width:80mm}' : '@page{size:A4;margin:0}img{width:210mm}';
  f.contentDocument.write(`<!doctype html><html><head><style>${page}html,body{margin:0}img{display:block}</style></head><body><img src="${preview}"></body></html>`);
  f.contentDocument.close();
  const img = f.contentDocument.querySelector('img');
  const go = () => { f.contentWindow.focus(); f.contentWindow.print(); setTimeout(() => f.remove(), 1500); };
  if (img.complete) setTimeout(go, 100); else img.onload = go;
}

async function openInvoice(id, { whatsapp = false } = {}){
  let c = loadAll('customers').find(x => x.id === id); if (!c) return;
  let format = invoiceFormat();
  const sheet = openSheet(`
    <div class="sheet-head"><h3>${escapeHTML(t('Invoice'))}</h3><button class="sheet-x" onclick="closeSheet()" aria-label="${escapeHTML(t('Close'))}">×</button></div>
    <div class="inv-format" role="tablist" aria-label="${escapeHTML(t('Invoice size'))}">
      <button type="button" role="tab" data-f="a4"><b>A4</b><small>${escapeHTML(t('Full page'))}</small></button>
      <button type="button" role="tab" data-f="80mm"><b>80 mm</b><small>${escapeHTML(t('Receipt printer'))}</small></button>
    </div>
    <div class="sheet-body" id="invBody"></div>`);
  sheet.classList.add('tall');
  const tabs = sheet.querySelectorAll('.inv-format button');
  let run = 0;
  const render = async () => {
    const my = ++run;
    tabs.forEach(b => { b.classList.toggle('on', b.dataset.f === format); b.setAttribute('aria-selected', b.dataset.f === format); });
    const body = sheet.querySelector('#invBody');
    body.innerHTML = `<div class="invoice-loading">${LOADERS.receipt()}<span>${escapeHTML(t('Preparing invoice…'))}</span></div>`;
    const t0 = Date.now();
    try {
      c = await ensureInvoiceNo({ ...c });
      const { blob, preview } = await buildInvoicePDF(c, format);
      if (!reducedMotion()) await new Promise(r => setTimeout(r, Math.max(0, 1200 - (Date.now() - t0))));
      if (!$('sheet') || my !== run) return;
      const fileName = `${invoiceLabel(c)} ${safeFileName(c.name || 'customer')}${format === '80mm' ? ' receipt' : ''}.pdf`.replace(/\s+/g, '_');
      const file = new File([blob], fileName, { type: 'application/pdf' });
      const canShareFile = !!(navigator.canShare && navigator.canShare({ files: [file] }));
      const text = t('Invoice {no} from {shop}: total {total}, balance due {due}.', { no: invoiceLabel(c), shop: shop.shop_name || 'Codea', total: fmt(c.total), due: fmt(owedOf(c)) });
      body.innerHTML = `
        <div class="invoice-preview-wrap ${format === '80mm' ? 'roll' : ''}"><img class="invoice-preview" src="${preview}" alt="${escapeHTML(t('Invoice preview'))}"></div>
        ${!c.invoiceNo ? `<p class="hint">${escapeHTML(t('You are offline, so this is a draft without an invoice number.'))}</p>` : ''}
        <div class="sheet-actions">
          ${waNumber(c.phone) ? `<button class="btn primary wa-btn" id="invWa"><svg width="18" height="18"><use href="#i-wa"/></svg>${escapeHTML(t('Send on WhatsApp'))}</button>` : ''}
          <button class="btn ghost" id="invPrint">${escapeHTML(t('Print'))}</button>
          ${canShareFile ? `<button class="btn ghost" id="invShare"><svg width="16" height="16"><use href="#i-share"/></svg>${escapeHTML(t('Share'))}</button>` : ''}
          <button class="btn ghost" id="invDl"><svg width="16" height="16"><use href="#i-download"/></svg>${escapeHTML(t('Download PDF'))}</button>
        </div>`;
      body.querySelector('#invDl').onclick = () => downloadBlob(blob, fileName);
      body.querySelector('#invPrint').onclick = () => printInvoice(preview, format);
      body.querySelector('#invShare')?.addEventListener('click', () => navigator.share({ files: [file], title: fileName, text }).catch(() => {}));
      body.querySelector('#invWa')?.addEventListener('click', async () => {
        if (canShareFile){ try { await navigator.share({ files: [file], text }); return; } catch(e){ if (e.name === 'AbortError') return; } }
        downloadBlob(blob, fileName);
        toast(t('PDF downloaded. Attach it in the WhatsApp chat that opens.'));
        setTimeout(() => openWhatsApp(c.phone, text), 600);
      });
      if (whatsapp && waNumber(c.phone)) body.querySelector('#invWa')?.focus();
      if (currentView === 'detail' && !$('keypad')) renderDetail(c.id);
    } catch(e){
      console.error(e);
      if (my === run) body.innerHTML = `<p class="hint" style="color:var(--unpaid)">${escapeHTML(t('Could not make the invoice') + ': ' + friendlyError(e))}</p>`;
    }
  };
  tabs.forEach(b => b.onclick = () => { if (b.dataset.f === format) return; format = b.dataset.f; try { localStorage.setItem('codea_inv_format', format); } catch {} render(); });
  render();
}
