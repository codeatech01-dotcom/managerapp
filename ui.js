/* =========================================================
   CODEA — pro UI
   New home, loading placeholders, list sections + swipe actions,
   customer page with payment ring + timeline, number pad for
   payments, wide-screen split view, shortcuts, pull to refresh.
   ========================================================= */

let _pulledOnce = false;
const SKEL_ROW = `<div class="card static"><div class="sk av-sk"></div><div class="card-body"><div class="sk" style="width:60%;height:14px"></div><div class="sk" style="width:38%;height:12px;margin-top:8px"></div></div><div class="sk" style="width:54px;height:16px"></div></div>`;
function skeletonList(n = 4){ return `<div class="list">${Array(n).fill(SKEL_ROW).join('')}</div>`; }
function showingSkeleton(){ return !_pulledOnce && navigator.onLine && !loadAll('customers').length; }

// ---------- avatars ----------
function toneOf(id){ let h = 0; for (const ch of String(id || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0; return h % 6; }
function avatarHTML(c, cls = ''){ return `<span class="av t${toneOf(c.id)} ${cls}" aria-hidden="true">${escapeHTML(initialsOf(c.name))}</span>`; }
function progressHTML(c){
  const total = Number(c.total || 0); if (total <= 0) return '';
  const pct = Math.max(0, Math.min(100, paidOf(c) / total * 100));
  return `<span class="mini-bar"><i style="width:${pct.toFixed(0)}%"></i></span>`;
}

// ---------- period maths ----------
function shiftDays(dateStr, n){ const d = new Date(dateStr + 'T12:00:00'); d.setDate(d.getDate() + n); return localDate(d); }
function rangeStats(from, to){
  const in_ = d => d >= from && d <= to;
  const custs = loadCustomers();
  const sold = custs.filter(c => in_(saleDate(c)));
  return {
    sales: sold.reduce((s, c) => s + Number(c.total || 0), 0),
    profit: sold.reduce((s, c) => s + customerProfit(c), 0),
    received: custs.reduce((s, c) => s + (c.payments || []).filter(p => in_(String(p.date || ''))).reduce((a, p) => a + Number(p.amount || 0), 0), 0),
    count: sold.length
  };
}
function owedOn(dateStr){
  return loadCustomers().filter(c => saleDate(c) <= dateStr).reduce((s, c) => {
    const paid = (c.payments || []).filter(p => String(p.date || '') <= dateStr).reduce((a, p) => a + Number(p.amount || 0), 0);
    return s + Math.max(0, Number(c.total || 0) - paid);
  }, 0);
}
function deltaHTML(now, before, invert = false){
  if (!before && !now) return '<span class="delta flat">—</span>';
  if (!before) return `<span class="delta up">${escapeHTML(t('new'))}</span>`;
  const pct = Math.round((now - before) / Math.abs(before) * 100);
  if (!pct) return `<span class="delta flat">${escapeHTML(t('same'))}</span>`;
  const good = invert ? pct < 0 : pct > 0;
  return `<span class="delta ${good ? 'up' : 'down'}">${pct > 0 ? '↑' : '↓'} ${ltr(Math.abs(pct) + '%')}</span>`;
}
function myName(){
  const me = members.find(m => m.user_id === currentUser?.id);
  return (me?.display_name || (currentUser?.email || '').split('@')[0] || '').split(' ')[0];
}

// ---------- HOME ----------
function renderDashboard(){
  const box = $('homeContent');
  if (showingSkeleton()){
    box.innerHTML = `<div class="greet"><div class="sk" style="width:130px;height:14px"></div><div class="sk" style="width:220px;height:26px;margin-top:8px"></div></div>
      <div class="hero-card skel"><div class="sk light" style="width:140px;height:14px"></div><div class="sk light" style="width:190px;height:44px;margin-top:12px"></div><div class="sk light" style="width:160px;height:12px;margin-top:12px"></div></div>
      <div class="sk" style="width:150px;height:16px;margin:28px 4px 12px"></div>${skeletonList(4)}`;
    return;
  }
  const list = loadCustomers();
  const td = today(), monthStart = td.slice(0, 8) + '01';
  const dayN = Number(td.slice(8, 10));
  const prevMonthStart = shiftMonth(td.slice(0, 7), -1) + '-01';
  const prevSameDay = (() => { const d = new Date(prevMonthStart + 'T12:00:00'); d.setDate(Math.min(dayN, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate())); return localDate(d); })();
  const cur = rangeStats(monthStart, td), prev = rangeStats(prevMonthStart, prevSameDay);
  const owed = list.reduce((s, c) => s + owedOf(c), 0);
  const owing = list.filter(c => owedOf(c) > 0.004);
  const weekAgo = owedOn(shiftDays(td, -7));
  const owedDelta = owed - weekAgo;
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning, {name}' : hour < 18 ? 'Good afternoon, {name}' : 'Good evening, {name}';
  const longDate = new Date().toLocaleDateString(lang() === 'ar' ? 'ar-LB-u-nu-latn' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  // goal
  const goal = Number(shop.monthly_goal || 0);
  const daysInMonth = new Date(Number(td.slice(0, 4)), Number(td.slice(5, 7)), 0).getDate();
  const daysLeft = daysInMonth - dayN;
  let goalHTML = '';
  if (goal > 0){
    const pct = Math.min(100, cur.sales / goal * 100);
    const perDay = daysLeft > 0 ? Math.max(0, goal - cur.sales) / daysLeft : 0;
    goalHTML = `<div class="panel goal">
      <div class="goal-head"><b>${escapeHTML(t('{month} goal', { month: monthName(td.slice(0, 7)).split(' ')[0] }))}</b><span><b>${fmt(cur.sales)}</b> ${escapeHTML(t('of'))} ${fmt(goal)}</span></div>
      <div class="goal-bar"><i style="width:${pct.toFixed(1)}%"></i></div>
      <p class="hint">${escapeHTML(cur.sales >= goal ? t('Goal reached. Well done!') : t('{p}% there, {d} days left. About {x} a day to reach it.', { p: pct.toFixed(0), d: daysLeft, x: fmt(perDay) }))}</p></div>`;
  } else if (isOwner()){
    goalHTML = `<button class="panel goal-empty" onclick="openSettingsSheet('shop')"><b>${escapeHTML(t('Set a monthly sales goal'))}</b><span>${escapeHTML(t('See each day how close you are.'))}</span></button>`;
  }

  // today
  const ready = list.filter(c => c.orderStatus === 'ready');
  const late = owing.filter(c => daysSince(saleDate(c)) > 30);
  const prods = loadProducts().filter(p => p.active !== false && p.stock !== null && p.stock !== undefined);
  const out = prods.filter(p => p.stock <= 0), low = prods.filter(p => p.stock > 0 && p.stock <= 3);
  const todayRows = [
    ready.length && { icon: 'i-box', tone: 'blue', go: "listFilter='ready';navigate('customers')", title: tn('{n} order ready for pickup', '{n} orders ready for pickup', ready.length), sub: ready.slice(0, 3).map(c => c.name).join(', ') },
    late.length && { icon: 'i-clock', tone: 'amber', go: 'showOwedList()', title: tn('{n} customer waiting over 30 days', '{n} customers waiting over 30 days', late.length), sub: t('{amount} in total · send reminders', { amount: fmt(late.reduce((s, c) => s + owedOf(c), 0)) }) },
    out.length && { icon: 'i-alert', tone: 'red', go: "prodFilter='out';navigate('products')", title: out.length === 1 ? t('{name} is out of stock', { name: out[0].name }) : tn('{n} product out of stock', '{n} products out of stock', out.length), sub: out.length > 1 ? out.slice(0, 3).map(p => p.name).join(', ') : t('Restock it soon') },
    low.length && { icon: 'i-box', tone: 'amber', go: "prodFilter='low';navigate('products')", title: tn('{n} product running low', '{n} products running low', low.length), sub: low.slice(0, 3).map(p => `${p.name} (${p.stock})`).join(', ') }
  ].filter(Boolean);

  const thirdStat = isOwner()
    ? `<div><span>${escapeHTML(t('Profit'))}</span><b>${fmt(cur.profit)}</b>${deltaHTML(cur.profit, prev.profit)}</div>`
    : `<div><span>${escapeHTML(t('Customers'))}</span><b>${ltr(cur.count)}</b>${deltaHTML(cur.count, prev.count)}</div>`;

  const waiting = [...owing].sort((a, b) => saleDate(a).localeCompare(saleDate(b))).slice(0, 4);
  const recent = [...list].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')).slice(0, 5);

  box.innerHTML = `
    <div class="greet">
      <p>${escapeHTML(longDate)}</p>
      <h1>${escapeHTML(myName() ? t(greet, { name: myName() }) : t('Welcome back'))}</h1>
    </div>

    <div class="hero-card">
      <div class="hero-top"><span>${escapeHTML(t('Customers owe you'))}</span>
        ${Math.abs(owedDelta) >= 1 ? `<span class="hero-chip ${owedDelta > 0 ? 'up' : 'down'}">${owedDelta > 0 ? '↑' : '↓'} ${escapeHTML(t('{amount} since last week', { amount: fmt(Math.abs(owedDelta)) }))}</span>` : ''}</div>
      <p class="hero-value" id="heroValue">${moneyHTML(window._lastOwed ?? owed)}</p>
      <p class="hero-sub">${owed > 0 ? escapeHTML(fmtLBP(owed)) + ' · ' : ''}${escapeHTML(owing.length ? tn('{n} customer', '{n} customers', owing.length) : (list.length ? t('Everyone has paid in full') : t('Add a customer to start tracking payments')))}</p>
      <div class="hero-actions">
        <button onclick="showOwedList()">${escapeHTML(t('See who owes'))}</button>
        <button class="ghost" onclick="openPaymentPicker()">${escapeHTML(t('Add payment'))}</button>
      </div>
    </div>

    <div class="trend-grid">
      <div><span>${escapeHTML(t('Sales'))}</span><b>${fmt(cur.sales)}</b>${deltaHTML(cur.sales, prev.sales)}</div>
      <div><span>${escapeHTML(t('Received'))}</span><b>${fmt(cur.received)}</b>${deltaHTML(cur.received, prev.received)}</div>
      ${thirdStat}
    </div>
    <p class="trend-note">${escapeHTML(t('This month so far, compared with the same days of {month}', { month: monthName(prevMonthStart.slice(0, 7)).split(' ')[0] }))}</p>

    ${goalHTML}

    <h2 class="section-title">${escapeHTML(t('Today'))}</h2>
    <div class="list">${todayRows.length ? todayRows.map(r => `
      <button class="card today-row" onclick="${r.go}">
        <span class="ic ${r.tone}"><svg width="18" height="18"><use href="#${r.icon}"/></svg></span>
        <span class="card-body"><span class="card-name">${escapeHTML(r.title)}</span><span class="card-sub">${escapeHTML(r.sub)}</span></span>
        <svg class="chev" width="16" height="16"><use href="#i-chevron"/></svg>
      </button>`).join('') : `<div class="card static"><span class="ic green"><svg width="18" height="18"><use href="#i-check"/></svg></span><span class="card-body"><span class="card-name">${escapeHTML(t('Nothing needs you right now'))}</span><span class="card-sub">${escapeHTML(t('No ready orders, late payments or stock problems.'))}</span></span></div>`}</div>

    <h2 class="section-title"><span>${escapeHTML(t('Waiting longest to pay'))}</span>${owing.length ? `<button class="link-btn" onclick="showOwedList()">${escapeHTML(t('See all'))}</button>` : ''}</h2>
    <div class="list" id="owedList">${waiting.length ? waiting.map(c => cardHTML(c, { showAge: true, wa: true })).join('') : `<div class="empty">${escapeHTML(t('Nobody owes you money right now.'))}</div>`}</div>

    ${isOwner() ? `
      <h2 class="section-title"><span>${escapeHTML(t('Profit'))}</span>
        <span class="segmented mini" id="chartRange">${[['7d', t('7 days')], ['14d', t('14 days')], ['30d', t('30 days')], ['12m', t('12 months')]].map(([k, l]) => `<button type="button" class="seg ${chartRange === k ? 'on' : ''}" data-r="${k}" onclick="setChartRange('${k}')">${escapeHTML(l)}</button>`).join('')}</span></h2>
      <div class="chart-wrap"><canvas id="profitChart" width="600" height="160" aria-label="${escapeHTML(t('Profit chart. Tap a bar to see its amount.'))}"></canvas></div>
      <h2 class="section-title">${escapeHTML(t('Most profitable items'))}</h2>
      <div id="topItemsList" class="list"></div>` : ''}

    <h2 class="section-title">${escapeHTML(t('Recently updated'))}</h2>
    <div class="list" id="recentList">${recent.length ? recent.map(c => cardHTML(c)).join('') : `<div class="empty">${escapeHTML(t('No customers yet. Tap + to add your first one.'))}</div>`}</div>`;
  attachCardClicks(box);
  if (isOwner()){ renderTopItems(list); renderProfitChart(list); }
  countUp($('heroValue'), window._lastOwed ?? 0, owed);
  window._lastOwed = owed;
}
function countUp(el, from, to){
  if (!el || Math.abs(to - from) < 0.005 || window.matchMedia('(prefers-reduced-motion: reduce)').matches){ if (el) el.innerHTML = moneyHTML(to); return; }
  const t0 = performance.now(), dur = 700;
  const step = now => {
    if (!el.isConnected) return;
    const k = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - k, 3);
    el.innerHTML = moneyHTML(from + (to - from) * e);
    if (k < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
function lastReminder(c){ const r = (c.notesLog || []).filter(n => n.kind === 'reminder').map(n => n.at).sort().pop(); return r || null; }
function relTime(iso){
  const d = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (d < 1) return t('just now');
  if (d < 60) return tn('{n} minute ago', '{n} minutes ago', d);
  if (d < 1440) return tn('{n} hour ago', '{n} hours ago', Math.floor(d / 60));
  const days = Math.floor(d / 1440);
  return days === 1 ? t('yesterday') : tn('{n} day ago', '{n} days ago', days);
}
function emptyHTML(icon, text, btnLabel, onclick){
  return `<div class="empty rich"><span class="empty-ic"><svg width="26" height="26"><use href="#${icon}"/></svg></span><p>${escapeHTML(text)}</p>${btnLabel ? `<button type="button" class="btn primary" onclick="${onclick}">${escapeHTML(btnLabel)}</button>` : ''}</div>`;
}

// ---------- CUSTOMER ROWS ----------
function cardHTML(c, opts = {}){
  const owed = owedOf(c);
  const parts = [];
  if (opts.showAge && owed > 0.004){ const dd = daysSince(saleDate(c)); parts.push(escapeHTML(dd ? tn('{n} day', '{n} days', dd) : t('today'))); }
  const rem = owed > 0.004 ? lastReminder(c) : null;
  if (rem) parts.push(escapeHTML(t('reminded {when}', { when: relTime(rem) })));
  else if (c.service) parts.push(escapeHTML(c.service));
  else if (c.phone) parts.push(escapeHTML(ltr(c.phone)));
  const sel = opts.selected ? ' selected' : '';
  const row = `
    <div class="card${sel}" data-id="${escapeHTML(c.id)}" tabindex="0" role="button">
      ${avatarHTML(c)}
      <div class="card-body">
        <div class="card-name">${escapeHTML(c.name || t('(no name)'))} ${c.orderStatus === 'ready' ? orderBadge(c) : ''}</div>
        <div class="card-sub">${parts.join(' · ') || escapeHTML(t('No details yet'))}</div>
        ${owed > 0.004 ? progressHTML(c) : ''}
      </div>
      <div class="card-right">
        <div class="card-amount">${fmt(c.total)}</div>
        ${owed > 0.004 ? `<div class="card-meta owes">${escapeHTML(t('{amount} owed', { amount: fmt(owed) }))}</div>` : statusBadge(c)}
      </div>
      ${opts.wa && owed > 0.004 && waNumber(c.phone) ? `<button type="button" class="card-wa" data-wa="${escapeHTML(c.id)}" aria-label="${escapeHTML(t('Payment reminder'))}"><svg width="18" height="18"><use href="#i-wa"/></svg></button>` : ''}
    </div>`;
  if (!opts.swipe) return row;
  return `<div class="swipe" data-sid="${escapeHTML(c.id)}">
    <div class="swipe-actions">
      <button type="button" class="sa pay" data-act="pay" data-cid="${escapeHTML(c.id)}"><svg width="18" height="18"><use href="#i-card"/></svg>${escapeHTML(t('Payment'))}</button>
      ${waNumber(c.phone) ? `<button type="button" class="sa wa" data-act="wa" data-cid="${escapeHTML(c.id)}"><svg width="18" height="18"><use href="#i-wa"/></svg>${escapeHTML(t(owed > 0.004 ? 'Remind' : 'Message'))}</button>` : ''}
    </div>${row}</div>`;
}
function attachCardClicks(container){
  container.querySelectorAll('.card[data-id]').forEach(el => {
    el.addEventListener('click', e => {
      const wa = e.target.closest('[data-wa]');
      if (wa){ e.stopPropagation(); const c = loadCustomers().find(x => x.id === wa.dataset.wa); if (c){ openWhatsApp(c.phone, waMessage('reminder', c)); logEvent(c.id, 'reminder'); } return; }
      const sw = el.closest('.swipe');
      if (sw && sw.classList.contains('open')){ closeSwipes(); return; }
      navigate('detail', { id: el.dataset.id });
    });
    el.addEventListener('keydown', e => { if (e.key === 'Enter') navigate('detail', { id: el.dataset.id }); });
  });
  container.querySelectorAll('.sa').forEach(b => b.addEventListener('click', e => {
    e.stopPropagation();
    const c = loadCustomers().find(x => x.id === b.dataset.cid); if (!c) return;
    closeSwipes();
    if (b.dataset.act === 'pay') openKeypad(c.id);
    else { openWhatsApp(c.phone, waMessage(owedOf(c) > 0.004 ? 'reminder' : 'ready', c)); logEvent(c.id, 'reminder'); }
  }));
  container.querySelectorAll('.swipe').forEach(enableSwipe);
}
function closeSwipes(except){
  document.querySelectorAll('.swipe.open').forEach(s => { if (s !== except){ s.classList.remove('open'); s.querySelector('.card').style.transform = ''; } });
}
function enableSwipe(sw){
  const card = sw.querySelector('.card');
  const dir = () => (lang() === 'ar' ? 1 : -1);
  const width = () => sw.querySelector('.swipe-actions').offsetWidth || 152;
  let x0 = 0, y0 = 0, dx = 0, active = false, decided = false;
  card.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; y0 = e.touches[0].clientY; dx = 0; active = true; decided = false; card.style.transition = 'none'; }, { passive: true });
  card.addEventListener('touchmove', e => {
    if (!active) return;
    const mx = e.touches[0].clientX - x0, my = e.touches[0].clientY - y0;
    if (!decided){ if (Math.abs(mx) < 8 && Math.abs(my) < 8) return; decided = true; if (Math.abs(my) > Math.abs(mx)){ active = false; return; } closeSwipes(sw); }
    const base = sw.classList.contains('open') ? dir() * width() : 0;
    dx = Math.max(-width(), Math.min(width(), base + mx));
    if (dir() < 0) dx = Math.min(0, dx); else dx = Math.max(0, dx);
    card.style.transform = `translateX(${dx}px)`;
  }, { passive: true });
  card.addEventListener('touchend', () => {
    card.style.transition = '';
    if (!active || !decided){ active = false; return; }
    active = false;
    const open = Math.abs(dx) > width() / 2.5;
    sw.classList.toggle('open', open);
    card.style.transform = open ? `translateX(${dir() * width()}px)` : '';
    if (open) card.addEventListener('click', ev => ev.stopImmediatePropagation(), { once: true, capture: true });
  });
}

// ---------- CUSTOMER LIST ----------
function renderCustomers(){
  const chips = $('filterChips');
  chips.innerHTML = FILTERS.map(([k, label]) =>
    `<button type="button" role="tab" aria-selected="${k === listFilter}" class="chip ${k === listFilter ? 'on' : ''}" data-k="${k}">${escapeHTML(t(label))}</button>`).join('');
  chips.querySelectorAll('.chip').forEach(b => b.onclick = () => { listFilter = b.dataset.k; if (listFilter === 'owes' && listSort === 'recent') listSort = 'oldest'; renderCustomers(); });
  const sel = $('sortSelect');
  sel.innerHTML = SORTS.map(([k, label]) => `<option value="${k}" ${k === listSort ? 'selected' : ''}>${escapeHTML(t(label))}</option>`).join('');
  sel.onchange = () => { listSort = sel.value; renderCustomers(); };
  const el = $('customerList'), summary = $('listSummary');
  if (showingSkeleton()){ summary.textContent = ''; el.className = ''; el.innerHTML = inlineLoader('gather', t('Bringing in your customers…')) + skeletonList(3); return; }
  el.className = 'list-wrap';

  const q = ($('searchInput').value || '').trim().toLowerCase();
  const selId = currentView === 'detail' ? currentCtx?.id : null;
  let list = loadCustomers().filter(c => customerMatches(c, q)).filter(c => {
    if (listFilter === 'owes') return owedOf(c) > 0.004;
    if (listFilter === 'paid') return owedOf(c) <= 0.004 && Number(c.total || 0) > 0;
    if (ORDER_STATUSES.includes(listFilter)) return (c.orderStatus || 'ordered') === listFilter;
    return true;
  });
  const sorters = {
    recent: (a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''),
    oldest: (a, b) => (owedOf(b) > 0.004) - (owedOf(a) > 0.004) || saleDate(a).localeCompare(saleDate(b)),
    owed:   (a, b) => owedOf(b) - owedOf(a),
    name:   (a, b) => (a.name || '').localeCompare(b.name || '', lang())
  };
  list.sort(sorters[listSort] || sorters.recent);

  if (listFilter === 'owes' && list.length){
    summary.textContent = tn('{n} customer owes {amount} in total', '{n} customers owe {amount} in total', list.length, { amount: fmt(list.reduce((s, c) => s + owedOf(c), 0)) });
  } else summary.textContent = list.length ? tn('{n} customer', '{n} customers', list.length) : '';
  summary.parentElement?.classList.toggle('is-empty', !list.length);

  if (!list.length){
    el.innerHTML = q ? emptyHTML('i-search', t('No customer matches “{q}”.', { q }))
      : listFilter === 'all' ? emptyHTML('i-users', t('No customers yet. Add your first one to start tracking orders and payments.'), t('Add customer'), "navigate('form')")
      : listFilter === 'owes' ? emptyHTML('i-check', t('Nobody owes you money. Everyone is paid up.'))
      : listFilter === 'paid' ? emptyHTML('i-cash', t('No one has paid in full yet.'))
      : listFilter === 'ready' ? emptyHTML('i-box', t('No orders are waiting for pickup.'))
      : listFilter === 'ordered' ? emptyHTML('i-clock', t('No orders in progress.'))
      : listFilter === 'delivered' ? emptyHTML('i-check', t('No delivered orders yet.'))
      : emptyHTML('i-check', t('No customers here.'));
    return;
  }
  const row = c => cardHTML(c, { swipe: true, showAge: listFilter === 'owes' || listSort === 'oldest', selected: c.id === selId });
  if (listFilter === 'all' && listSort === 'recent' && !q){
    const owes = list.filter(c => owedOf(c) > 0.004).sort(sorters.oldest);
    const ready = list.filter(c => owedOf(c) <= 0.004 && c.orderStatus === 'ready');
    const rest = list.filter(c => owedOf(c) <= 0.004 && c.orderStatus !== 'ready');
    const group = (title, cls, arr, extra) => arr.length ? `<h2 class="group-title ${cls}"><span>${escapeHTML(title)}</span><span>${escapeHTML(extra)}</span></h2><div class="list">${arr.map(row).join('')}</div>` : '';
    el.innerHTML = group(t('Owes money'), 'owes', owes, `${owes.length} · ${fmt(owes.reduce((s, c) => s + owedOf(c), 0))}`)
      + group(t('Ready for pickup'), 'ready', ready, String(ready.length))
      + group(t('Paid'), 'paid', rest, String(rest.length));
  } else if (listSort === 'name' && list.length > 8){
    const groups = new Map();
    list.forEach(c => { const L = ((c.name || '#').trim()[0] || '#').toLocaleUpperCase(); if (!groups.has(L)) groups.set(L, []); groups.get(L).push(c); });
    el.innerHTML = [...groups].map(([L, arr]) => `<h2 class="group-title letter">${escapeHTML(L)}</h2><div class="list">${arr.map(row).join('')}</div>`).join('');
  } else {
    el.innerHTML = `<div class="list">${list.map(row).join('')}</div>`;
  }
  attachCardClicks(el);
}

// ---------- TIMELINE EVENTS ----------
function logEvent(id, kind, text = ''){
  const all = loadAll('customers'); const c = all.find(x => x.id === id); if (!c) return;
  c.notesLog = c.notesLog || [];
  c.notesLog.push({ at: nowISO(), by: currentUser?.email || '', kind, text });
  c.updatedAt = nowISO();
  saveColl('customers', all);
  if (currentView === 'detail' && currentCtx?.id === id) renderDetail(id);
}
function timelineItems(c){
  const items = [];
  (c.payments || []).forEach(p => items.push({ at: p.createdAt || (p.date + 'T12:00:00'), kind: 'payment', p }));
  (c.notesLog || []).forEach(n => items.push({ at: n.at, kind: n.kind || 'note', n }));
  items.push({ at: c.createdAt, kind: 'created' });
  return items.filter(i => i.at).sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
function who(email){ if (!email) return ''; const m = members.find(x => x.email === email); return m?.display_name || String(email).split('@')[0]; }
function timelineHTML(c){
  return timelineItems(c).map(it => {
    let icon = 'i-note', tone = 'amber', title = '', sub = niceDateTime(it.at), extra = '';
    if (it.kind === 'payment'){
      const p = it.p; icon = 'i-cash'; tone = Number(p.amount) < 0 ? 'red' : 'green';
      title = `<b>${escapeHTML(t('Paid {amount}', { amount: paymentLabel(p) }))}</b>`;
      sub = [niceDate(p.date), p.note, p.by ? who(p.by) : ''].filter(Boolean).join(' · ');
      if (isOwner()) extra = `<button type="button" class="icon-mini" onclick="deletePayment('${escapeHTML(c.id)}','${escapeHTML(p.id || p.createdAt || '')}')" aria-label="${escapeHTML(t('Delete payment'))}"><svg width="15" height="15"><use href="#i-trash"/></svg></button>`;
    } else if (it.kind === 'status'){
      icon = 'i-check'; tone = 'blue';
      title = `<b>${escapeHTML(t('Marked {s}', { s: t(ORDER_LABEL[it.n.text] || it.n.text).toLowerCase() }))}</b>${it.n.by ? ' · ' + escapeHTML(who(it.n.by)) : ''}`;
    } else if (it.kind === 'reminder'){
      icon = 'i-wa'; tone = 'wa';
      title = `<b>${escapeHTML(t('WhatsApp message sent'))}</b>${it.n.by ? ' · ' + escapeHTML(who(it.n.by)) : ''}`;
    } else if (it.kind === 'invoice'){
      icon = 'i-doc'; tone = 'blue';
      title = `<b>${escapeHTML(t('Invoice {no} made', { no: it.n.text || '' }))}</b>`;
    } else if (it.kind === 'created'){
      icon = 'i-plus'; tone = 'grey';
      title = `<b>${escapeHTML(t('Customer added'))}</b>`;
    } else {
      title = `<b>${escapeHTML(t('Note'))}:</b> ${escapeHTML(it.n.text)}`;
      sub = [niceDateTime(it.at), it.n.by ? who(it.n.by) : ''].filter(Boolean).join(' · ');
    }
    return `<div class="tl-row"><span class="ic small ${tone}"><svg width="15" height="15"><use href="#${icon}"/></svg></span><span class="tl-body"><span class="tl-title">${title}</span><span class="tl-sub">${escapeHTML(sub)}</span></span>${extra}</div>`;
  }).join('');
}

// ---------- CUSTOMER PAGE ----------
function ringSVG(pct, size = 116){
  const r = 52, circ = 2 * Math.PI * r, len = Math.max(0, Math.min(1, pct)) * circ;
  return `<svg width="${size}" height="${size}" viewBox="0 0 120 120" role="img" aria-label="${Math.round(pct * 100)}%">
    <circle cx="60" cy="60" r="${r}" fill="none" stroke="var(--line)" stroke-width="12"/>
    ${len > 0 ? `<circle cx="60" cy="60" r="${r}" fill="none" stroke="var(--paid)" stroke-width="12" stroke-linecap="round" stroke-dasharray="${len.toFixed(1)} ${circ.toFixed(1)}" transform="rotate(-90 60 60)"/>` : ''}
  </svg>`;
}
function renderDetail(id){
  const box = $('detailContent');
  if (!id){ box.innerHTML = `<div class="detail-empty"><svg width="40" height="40"><use href="#i-users"/></svg><p>${escapeHTML(t('Choose a customer to see their details.'))}</p></div>`; return; }
  const c = loadAll('customers').find(x => x.id === id);
  if (!c){ if (document.body.classList.contains('split')) renderDetail(null); else navigate('customers'); return; }
  const paid = paidOf(c), owed = owedOf(c), total = Number(c.total || 0);
  const pct = total > 0 ? paid / total : (paid > 0 ? 1 : 0);
  const hasPhone = !!waNumber(c.phone);
  window._detailItems = c.items || [];
  window._detailFiles = c.files || [];
  const sales = customerSales(c), profit = sales - customerCost(c);
  const tel = escapeHTML(String(c.phone || '').replace(/[^\d+]/g, ''));
  const cid = escapeHTML(c.id);
  const deleted = !!c.deletedAt;
  if (!document.body.classList.contains('split')) $('pageTitle').textContent = c.name || t('Customer');
  const editor = members.find(m => m.user_id === c.updatedBy);

  box.innerHTML = `
    ${deleted ? `<div class="banner">${escapeHTML(t('This customer is in the trash.'))} <button class="link-btn" onclick="restoreCustomer('${cid}');renderDetail('${cid}')">${escapeHTML(t('Restore'))}</button></div>` : ''}
    <div class="detail-card">
      <div class="detail-body">
        <div class="ring-head">
          <div class="ring">${ringSVG(pct)}<span class="ring-label"><b>${total > 0 ? Math.round(pct * 100) + '%' : '—'}</b><small>${escapeHTML(t('paid'))}</small></span></div>
          <div class="ring-info">
            <h2>${escapeHTML(c.name || t('(no name)'))}</h2>
            <div class="phone">${c.phone ? `<a dir="ltr" data-latin href="tel:${tel}">${escapeHTML(c.phone)}</a>` : escapeHTML(t('No phone number'))}</div>
            <p class="ring-paid">${escapeHTML(t('{paid} of {total} paid', { paid: fmt(paid), total: fmt(total) }))}</p>
            ${owed > 0.004 ? `<p class="ring-left">${escapeHTML(t('{amount} left', { amount: fmt(owed) }))} · ${escapeHTML(fmtLBP(owed))}</p>` : (total > 0 ? `<p class="ring-done">${escapeHTML(t('Paid in full'))}</p>` : '')}
          </div>
        </div>

        <div class="segmented order-seg" role="radiogroup" aria-label="${escapeHTML(t('Order status'))}">
          ${ORDER_STATUSES.map(s => `<button type="button" role="radio" aria-checked="${s === (c.orderStatus || 'ordered')}" class="seg ${s === (c.orderStatus || 'ordered') ? 'on' : ''}" onclick="setOrderStatus('${cid}','${s}')">${escapeHTML(t(ORDER_LABEL[s]))}</button>`).join('')}
        </div>

        <div class="quick-actions">
          ${hasPhone ? `<button class="qa wa" onclick="openWhatsAppSheet('${cid}')"><svg width="20" height="20"><use href="#i-wa"/></svg><span>${escapeHTML(t('WhatsApp'))}</span></button>` : ''}
          ${c.phone ? `<a class="qa" href="tel:${tel}"><svg width="20" height="20"><use href="#i-phone"/></svg><span>${escapeHTML(t('Call'))}</span></a>` : ''}
          <button class="qa" onclick="openInvoice('${cid}')"><svg width="20" height="20"><use href="#i-doc"/></svg><span>${escapeHTML(t('Invoice'))}</span></button>
          <button class="qa" onclick="navigate('form',{id:'${cid}'})"><svg width="20" height="20"><use href="#i-edit"/></svg><span>${escapeHTML(t('Edit'))}</span></button>
        </div>

        ${c.service ? `<div class="detail-row"><span class="k">${escapeHTML(t('Order'))}</span><span class="v">${escapeHTML(c.service)}</span></div>` : ''}
        ${owed > 0.004 ? `<div class="detail-row"><span class="k">${escapeHTML(t('Waiting since'))}</span><span class="v">${escapeHTML(niceDate(saleDate(c)))} <small>${escapeHTML(daysSince(saleDate(c)) ? tn('{n} day ago', '{n} days ago', daysSince(saleDate(c))) : t('today'))}</small></span></div>` : ''}
        ${c.invoiceNo ? `<div class="detail-row"><span class="k">${escapeHTML(t('Invoice'))}</span><span class="v">INV-${String(c.invoiceNo).padStart(4, '0')}</span></div>` : ''}
        ${c.notes ? `<div class="detail-row"><span class="k">${escapeHTML(t('Notes'))}</span><span class="v" style="max-width:65%">${escapeHTML(c.notes)}</span></div>` : ''}
        ${c.updatedAt ? `<div class="detail-row"><span class="k">${escapeHTML(t('Last changed'))}</span><span class="v">${escapeHTML(relTime(c.updatedAt))}${editor ? ` <small>${escapeHTML(t('by {name}', { name: editor.display_name || editor.email.split('@')[0] }))}</small>` : ''}</span></div>` : ''}
      </div>
    </div>

    ${(c.items || []).length ? `
      <h2 class="section-title"><span>${escapeHTML(t('Items'))}</span>${isOwner() && sales > 0 ? `<span class="title-note">${escapeHTML(t('Profit'))} <b class="${profit >= 0 ? 'profit-pos' : 'profit-neg'}">${fmt(profit)}</b></span>` : ''}</h2>
      <div class="item-strip">${(c.items || []).map((it, i) => `
        <div class="strip-item">
          ${hasImage(it) ? `<img ${photoAttrs(it)} alt="" onclick="openLightbox(${i},'detail')">` : `<div class="strip-noimg"><svg width="22" height="22"><use href="#i-box"/></svg></div>`}
          <div class="strip-name">${escapeHTML(it.name || t('Item'))}</div>
          <div class="strip-price">${qtyOf(it) > 1 ? qtyOf(it) + ' × ' : ''}${fmt(it.price)}</div>
        </div>`).join('')}</div>` : ''}

    ${(c.files || []).length ? `
      <h2 class="section-title">${escapeHTML(t('Files'))}</h2>
      <div class="list">${(c.files || []).map((f, i) => `
        <div class="card static">
          <span class="ic grey"><svg width="18" height="18"><use href="#i-doc"/></svg></span>
          <div class="card-body"><div class="card-name">${escapeHTML(f.name || t('File'))}</div><div class="card-sub">${humanSize(f.size)}${!f.sbPath && f.oldUrl ? ' · ' + escapeHTML(t('still on the old app')) : ''}</div></div>
          ${f.sbPath || f.url ? `<div class="file-actions">
            <button type="button" onclick="previewFile(${i},'detail')" aria-label="${escapeHTML(t('Open'))}"><svg width="14" height="14"><use href="#i-search"/></svg></button>
            <button type="button" onclick="downloadFile(${i},'detail')" aria-label="${escapeHTML(t('Download'))}"><svg width="14" height="14"><use href="#i-download"/></svg></button></div>` : ''}
        </div>`).join('')}</div>` : ''}

    <h2 class="section-title">${escapeHTML(t('Timeline'))}</h2>
    <div class="panel timeline">
      <form class="add-note" onsubmit="event.preventDefault();addNote('${cid}')">
        <input type="text" id="newNote" placeholder="${escapeHTML(t('Add a note, e.g. “Will pay Friday”'))}" />
        <button class="btn ghost" type="submit">${escapeHTML(t('Add'))}</button>
      </form>
      ${timelineHTML(c)}
    </div>

    ${isOwner() && !deleted ? `<button class="btn danger block" style="margin-top:20px" onclick="trashCustomer('${cid}')"><svg width="16" height="16"><use href="#i-trash"/></svg>${escapeHTML(t('Move to trash'))}</button>` : ''}

    ${deleted ? '' : `<div class="detail-bar">
      ${hasPhone && owed > 0.004 ? `<button class="bar-wa" onclick="openWhatsApp('${escapeHTML(c.phone)}', waMessage('reminder', loadCustomers().find(x=>x.id==='${cid}')));logEvent('${cid}','reminder')" aria-label="${escapeHTML(t('Payment reminder'))}"><svg width="22" height="22"><use href="#i-wa"/></svg></button>` : ''}
      <button class="bar-pay" onclick="openKeypad('${cid}')"><svg width="20" height="20"><use href="#i-plus"/></svg>${escapeHTML(t('Add payment'))}</button>
    </div>`}`;
}

window.setOrderStatus = function(id, s){
  const all = loadAll('customers'); const c = all.find(x => x.id === id); if (!c || c.orderStatus === s) return;
  c.orderStatus = s; c.notesLog = c.notesLog || [];
  c.notesLog.push({ at: nowISO(), by: currentUser?.email || '', kind: 'status', text: s });
  c.updatedAt = nowISO(); saveColl('customers', all);
  buzz(12);
  renderDetail(id); if (document.body.classList.contains('split')) renderCustomers();
  if (s === 'ready' && waNumber(c.phone)) toastAction(t('Marked as ready.'), t('Tell them on WhatsApp'), () => { openWhatsApp(c.phone, waMessage('ready', c)); logEvent(id, 'reminder'); });
  else toast(t('Order marked as {s}.', { s: t(ORDER_LABEL[s]).toLowerCase() }));
};
window.addNote = function(id){
  const text = $('newNote').value.trim(); if (!text) return;
  logEvent(id, 'note', text);
};
window.trashCustomer = function(id){
  if (!isOwner()) return;
  updateCustomer(id, c => { c.deletedAt = nowISO(); });
  toastAction(t('Moved to trash.'), t('Undo'), () => { updateCustomer(id, c => { c.deletedAt = null; }); navigate('detail', { id }); });
  navigate('customers');
};
window.deletePayment = function(id, pid){
  if (!isOwner()) return;
  const all = loadAll('customers'); const c = all.find(x => x.id === id); if (!c) return;
  const p = (c.payments || []).find(x => (x.id || x.createdAt || '') === pid); if (!p) return;
  c.payments = c.payments.filter(x => x !== p); c.received = paymentTotal(c.payments); c.updatedAt = nowISO();
  saveColl('customers', all); renderDetail(id);
  toastAction(t('Payment deleted.'), t('Undo'), () => updateCustomer(id, x => { x.payments.push(p); x.received = paymentTotal(x.payments); renderDetail(id); }));
};

// ---------- PAYMENT: choose customer, then number pad ----------
function openPaymentPicker(){
  const custs = loadCustomers().sort((a, b) => (owedOf(b) > 0.004) - (owedOf(a) > 0.004) || saleDate(a).localeCompare(saleDate(b)));
  if (!custs.length){ toast(t('Add a customer first.'), 'error'); return; }
  const sheet = openSheet(`
    <div class="sheet-head"><h3>${escapeHTML(t('Payment from…'))}</h3><button class="sheet-x" onclick="closeSheet()" aria-label="${escapeHTML(t('Close'))}">×</button></div>
    <div class="sheet-body"><input type="search" class="sheet-search" placeholder="${escapeHTML(t('Search name, phone or item'))}"><div class="list picker-list"></div></div>`);
  const listEl = sheet.querySelector('.picker-list'), search = sheet.querySelector('.sheet-search');
  const draw = () => {
    const q = search.value.trim().toLowerCase();
    listEl.innerHTML = custs.filter(c => customerMatches(c, q)).slice(0, 60).map(c => cardHTML(c, { showAge: true })).join('') || `<div class="empty small">${escapeHTML(t('No customers here.'))}</div>`;
    listEl.querySelectorAll('.card[data-id]').forEach(el => el.onclick = () => { closeSheet(); openKeypad(el.dataset.id); });
  };
  search.addEventListener('input', draw); draw();
}

function openKeypad(id){
  const c = loadAll('customers').find(x => x.id === id); if (!c) return;
  const owed = owedOf(c);
  const st = { amt: '', cur: 'USD', date: today(), note: '' };
  const sheet = openSheet(`<div class="keypad" id="keypad"></div>`);
  sheet.classList.add('tall');
  const fmtUSD = v => fmt(v);
  const draw = () => {
    const n = Number(st.amt || 0);
    const usd = st.cur === 'LBP' ? Math.round(n / rate() * 100) / 100 : n;
    const left = Math.max(0, owed - usd);
    const display = st.cur === 'LBP' ? `${(st.amt ? Number(st.amt).toLocaleString('en-US') : '0')} ${t('LBP')}` : `$${st.amt || '0'}`;
    const hint = !st.amt ? t('Type the amount')
      : st.cur === 'LBP' ? t('= {usd} at {rate}', { usd: fmtUSD(usd), rate: rate().toLocaleString('en-US') })
      : t('= {usd} at {rate}', { usd: fmtLBPRaw(n * rate()), rate: rate().toLocaleString('en-US') });
    const hint2 = !st.amt || st.cur === 'LBP' ? ''
      : owed > 0.004 && usd > owed + 0.004 ? t('More than they owe')
      : owed > 0.004 ? (left > 0.004 ? t('{amount} will still be owed', { amount: fmtUSD(left) }) : t('Pays it off in full')) : '';
    const chips = owed > 0.004 ? (st.cur === 'LBP'
      ? [[t('Full'), Math.round(owed * rate() / 1000) * 1000], [t('Half'), Math.round(owed / 2 * rate() / 1000) * 1000], ['1,000,000', 1000000]]
      : [[t('Full') + ' ' + fmtUSD(owed), Math.round(owed * 100) / 100], [t('Half') + ' ' + fmtUSD(owed / 2), Math.round(owed / 2 * 100) / 100], ['$10', 10]]) : [];
    const keys = ['1','2','3','4','5','6','7','8','9', st.cur === 'LBP' ? '000' : '.', '0', 'del'];
    $('keypad').innerHTML = `
      <div class="kp-head">
        <button class="sheet-x" onclick="closeSheet()" aria-label="${escapeHTML(t('Close'))}">×</button>
        <div><b>${escapeHTML(t('Add payment'))}</b><span>${escapeHTML(c.name)}${owed > 0.004 ? ' · ' + escapeHTML(t('owes {amount}', { amount: fmtUSD(owed) })) : ''}</span></div>
      </div>
      <div class="kp-cur segmented"><button type="button" class="seg ${st.cur === 'USD' ? 'on' : ''}" data-cur="USD">USD</button><button type="button" class="seg ${st.cur === 'LBP' ? 'on' : ''}" data-cur="LBP">LBP</button></div>
      <div class="kp-amount ${st.amt ? '' : 'empty'} ${display.length > 12 ? 'long' : ''}" dir="ltr" aria-live="polite">${escapeHTML(display)}</div>
      <div class="kp-hint">${escapeHTML(hint)}</div>${hint2 ? `<div class="kp-hint kp-hint2">${escapeHTML(hint2)}</div>` : ''}
      <div class="kp-chips">${chips.map(([l, v]) => `<button type="button" class="chip" data-v="${v}">${escapeHTML(l)}</button>`).join('')}</div>
      <details class="kp-more"><summary>${escapeHTML(t('Date and note'))}${st.date !== today() || st.note ? ' ✓' : ''}</summary>
        <div class="kp-more-body"><input type="date" id="kpDate" value="${st.date}" aria-label="${escapeHTML(t('Date'))}"><input type="text" id="kpNote" value="${escapeHTML(st.note)}" placeholder="${escapeHTML(t('Note (optional)'))}"></div></details>
      <div class="kp-keys" dir="ltr">${keys.map(k => `<button type="button" data-k="${k}" aria-label="${k === 'del' ? escapeHTML(t('Delete')) : k}">${k === 'del' ? '⌫' : k}</button>`).join('')}</div>
      <button type="button" class="btn primary kp-add" ${n > 0 ? '' : 'disabled'}>${escapeHTML(n > 0 ? t('Add {amount}', { amount: fmtUSD(usd) }) : t('Add payment'))}</button>`;
    const k = $('keypad');
    k.querySelectorAll('[data-cur]').forEach(b => b.onclick = () => { st.cur = b.dataset.cur; st.amt = ''; draw(); });
    k.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { st.amt = String(b.dataset.v); draw(); });
    k.querySelectorAll('[data-k]').forEach(b => b.onclick = () => press(b.dataset.k));
    const d = $('kpDate'), nt = $('kpNote');
    d.onchange = () => { st.date = d.value || today(); };
    nt.oninput = () => { st.note = nt.value; };
    k.querySelector('.kp-more').addEventListener('toggle', e => { st._open = e.target.open; });
    if (st._open) k.querySelector('.kp-more').open = true;
    k.querySelector('.kp-add').onclick = submit;
  };
  const press = key => {
    let a = st.amt;
    if (key === 'del') a = a.slice(0, -1);
    else if (key === '.') { if (st.cur === 'LBP' || a.includes('.')) return; a = (a || '0') + '.'; }
    else if (key === '000') { if (!a) return; a += '000'; }
    else { if (a.includes('.') && a.split('.')[1].length >= 2) return; if (a.replace('.', '').length >= 11) return; a = a === '0' ? key : a + key; }
    st.amt = a; draw();
  };
  const onKey = e => {
    if (!$('keypad')) { document.removeEventListener('keydown', onKey); return; }
    if (e.target.matches('input')) return;
    if (/^[0-9]$/.test(e.key)) press(e.key);
    else if (e.key === '.' || e.key === ',') press('.');
    else if (e.key === 'Backspace') press('del');
    else if (e.key === 'Enter') submit();
  };
  document.addEventListener('keydown', onKey);
  const submit = () => {
    const n = Number(st.amt || 0); if (n <= 0) return;
    const amount = toUSD(n, st.cur);
    const pay = { id: uid('p'), date: st.date || today(), amount, currency: st.cur, ...(st.cur === 'LBP' ? { original: n, rate: rate() } : {}), note: st.note.trim(), createdAt: nowISO(), by: currentUser?.email || '' };
    const after = updateCustomer(id, x => { x.payments = x.payments || []; x.payments.push(pay); x.received = paymentTotal(x.payments); x.date = sortPayments(x.payments).slice(-1)[0].date; });
    document.removeEventListener('keydown', onKey);
    const left = owedOf(after);
    const full = left <= 0.004;
    $('keypad').innerHTML = `
      <div class="kp-done">
        ${full ? LOADERS.stamp() : `<div class="ld-cash" aria-hidden="true"><div class="ld-notes"><i></i><i></i><i></i><i></i><i></i></div><div class="ld-cash-amt" id="kpCount">$0</div></div>`}
        <h2>${escapeHTML(t(full ? 'Paid in full' : 'Payment added'))}</h2>
        <p>${escapeHTML(full ? t('{name} has paid everything.', { name: after.name }) : t('{name} still owes {amount}.', { name: after.name, amount: fmt(left) }))}</p>
        ${waNumber(after.phone) ? `<button class="btn wa-btn block" id="kpWa"><svg width="20" height="20"><use href="#i-wa"/></svg>${escapeHTML(t(full ? 'Send a thank-you' : 'Send them the new balance'))}</button>` : ''}
        <button class="btn ghost block" id="kpDone">${escapeHTML(t('Done'))}</button>
      </div>`;
    $('kpWa')?.addEventListener('click', () => { openWhatsApp(after.phone, waMessage(full ? 'thanks' : 'reminder', after)); logEvent(id, 'reminder'); });
    $('kpDone').onclick = closeSheet;
    if (!full){ const el = $('kpCount'); const target = amount; const t0 = performance.now(); const dur = reducedMotion() ? 0 : 1100;
      const step = now => { if (!el.isConnected) return; const p = dur ? Math.min(1, (now - t0) / dur) : 1; el.textContent = fmt(target * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step); }
    if (currentView === 'detail' && currentCtx?.id === id) renderDetail(id);
    if (navigator.vibrate) try { navigator.vibrate(full ? [20, 60, 30] : 15); } catch {}
    if (isOwner()) toastAction(t('Payment of {amount} added.', { amount: fmt(amount) }), t('Undo'), () => {
      updateCustomer(id, x => { x.payments = (x.payments || []).filter(p => p.id !== pay.id); x.received = paymentTotal(x.payments); });
      closeSheet(); refreshCurrentView();
    });
  };
  draw();
}

// ---------- WIDE SCREENS: list + customer side by side ----------
const WIDE = window.matchMedia('(min-width: 1024px)');
function isWide(){ return WIDE.matches; }
WIDE.addEventListener?.('change', () => { if (currentUser && myRole) navigate(currentView === 'customers' && document.body.classList.contains('split') ? 'customers' : currentView, currentCtx); });

// ---------- SHORTCUTS ----------
document.addEventListener('keydown', e => {
  if (!currentUser || !myRole || $('sheet') || $('lightbox')) return;
  if (e.target.matches('input, textarea, select') || e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key.toLowerCase();
  if (k === 'n'){ e.preventDefault(); navigate('form'); }
  else if (k === '/'){ e.preventDefault(); if (currentView !== 'customers' && currentView !== 'detail') navigate('customers'); setTimeout(() => $('searchInput').focus(), 30); }
  else if (k === 'p'){ e.preventDefault(); if (currentView === 'detail' && currentCtx?.id) openKeypad(currentCtx.id); else openPaymentPicker(); }
});

// ---------- PULL TO REFRESH ----------
(function(){
  let y0 = null, pulling = false, dy = 0;
  const ind = document.createElement('div');
  ind.id = 'ptr'; ind.innerHTML = LOADERS.chase();
  document.addEventListener('DOMContentLoaded', () => document.body.appendChild(ind));
  window.addEventListener('touchstart', e => {
    if (!currentUser || !myRole || $('sheet') || $('lightbox') || !['dashboard', 'customers', 'products', 'detail'].includes(currentView)) return;
    if (window.scrollY > 0 || e.target.closest('.swipe, .chips, canvas')) return;
    y0 = e.touches[0].clientY; pulling = true; dy = 0;
  }, { passive: true });
  window.addEventListener('touchmove', e => {
    if (!pulling) return;
    dy = Math.max(0, e.touches[0].clientY - y0);
    if (window.scrollY > 0){ pulling = false; ind.style.transform = ''; return; }
    const d = Math.min(90, dy * 0.5);
    ind.style.transform = `translate(-50%, ${d}px)`; ind.style.opacity = Math.min(1, d / 50);
  }, { passive: true });
  window.addEventListener('touchend', async () => {
    if (!pulling) return; pulling = false;
    if (dy * 0.5 > 60 && navigator.onLine){
      ind.classList.add('busy');
      await flushQueue(); await pullFromServer(); refreshCurrentView();
      ind.classList.remove('busy');
    }
    ind.style.transform = ''; ind.style.opacity = 0;
  });
})();


// ---------- OFFLINE BANNER ----------
function updateOfflineBanner(){
  let b = $('offlineBanner');
  if (!b){ b = document.createElement('div'); b.id = 'offlineBanner'; b.setAttribute('role', 'status'); document.body.appendChild(b); }
  const off = !navigator.onLine && !!currentUser;
  b.textContent = t('Offline. Changes will sync later.');
  b.classList.toggle('show', off);
  document.body.classList.toggle('is-offline', off);
}
window.addEventListener('online', updateOfflineBanner);
window.addEventListener('offline', updateOfflineBanner);
document.addEventListener('DOMContentLoaded', () => setTimeout(updateOfflineBanner, 500));

// ---------- BARCODE SCANNER (phones with camera; Chrome on Android) ----------
const canScan = () => 'BarcodeDetector' in window && !!navigator.mediaDevices?.getUserMedia;
async function scanBarcode(){
  if (!canScan()){ toast(t('This phone’s browser can’t scan barcodes. Type the code instead.'), 'error'); return null; }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }); }
  catch { toast(t('Allow camera access to scan barcodes.'), 'error'); return null; }
  return new Promise(resolve => {
    const wrap = document.createElement('div');
    wrap.className = 'scan-wrap';
    wrap.innerHTML = `<video playsinline muted></video><div class="scan-frame"><div class="scan-laser"></div></div>
      <p class="scan-hint">${escapeHTML(t('Point the camera at the barcode'))}</p>
      <button type="button" class="btn ghost scan-close">${escapeHTML(t('Cancel'))}</button>`;
    document.body.appendChild(wrap);
    const video = wrap.querySelector('video'); video.srcObject = stream; video.play();
    let stop = false;
    const finish = v => { stop = true; stream.getTracks().forEach(tr => tr.stop()); wrap.remove(); resolve(v); };
    wrap.querySelector('.scan-close').onclick = () => finish(null);
    const det = new BarcodeDetector();
    const loop = async () => {
      if (stop) return;
      try { const codes = await det.detect(video); if (codes.length){ buzz(30); finish(codes[0].rawValue); return; } } catch {}
      setTimeout(loop, 180);
    };
    video.addEventListener('loadeddata', loop, { once: true });
  });
}

// ---------- RESIZABLE SPLIT (wide screens) ----------
(function(){
  const KEY = 'codea_list_w', MIN = 300, DEF = 400;
  const maxW = () => Math.max(MIN, Math.min(760, window.innerWidth - (parseInt(getComputedStyle(document.documentElement).getPropertyValue('--side')) || 230) - 420));
  const apply = w => { w = Math.round(Math.min(maxW(), Math.max(MIN, w))); document.documentElement.style.setProperty('--list-w', w + 'px'); return w; };
  let saved = DEF; try { saved = Number(localStorage.getItem(KEY)) || DEF; } catch {}
  apply(saved);
  const save = w => { try { localStorage.setItem(KEY, String(w)); } catch {} };
  window.addEventListener('resize', () => apply(saved));
  document.addEventListener('DOMContentLoaded', () => {
    const h = document.getElementById('splitHandle'); if (!h) return;
    const sideW = () => document.querySelector('.bottom-nav')?.getBoundingClientRect().width || 0;
    h.addEventListener('pointerdown', e => {
      e.preventDefault(); h.setPointerCapture(e.pointerId); document.body.classList.add('resizing');
      const rtl = document.documentElement.dir === 'rtl';
      const move = ev => { saved = apply(rtl ? window.innerWidth - sideW() - ev.clientX : ev.clientX - sideW()); };
      const up = () => { document.body.classList.remove('resizing'); h.removeEventListener('pointermove', move); h.removeEventListener('pointerup', up); h.removeEventListener('pointercancel', up); save(saved); };
      h.addEventListener('pointermove', move); h.addEventListener('pointerup', up); h.addEventListener('pointercancel', up);
    });
    h.addEventListener('dblclick', () => { saved = apply(DEF); save(saved); });
    h.addEventListener('keydown', e => {
      const rtl = document.documentElement.dir === 'rtl';
      const d = e.key === 'ArrowRight' ? 20 : e.key === 'ArrowLeft' ? -20 : 0; if (!d) return;
      e.preventDefault(); saved = apply(saved + (rtl ? -d : d)); save(saved);
    });
  });
})();
