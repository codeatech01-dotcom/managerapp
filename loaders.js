/* ==========================================================
   Codea loaders — one animation for each moment in the app.
   Neon sign (app opening), dollar–lira coin (signing in),
   dots chasing the loop (syncing), customers gathering (first load),
   receipt printing (invoice), laser (barcode), calculator (Excel),
   circuit (backups), terminal (history), liquid tank (uploads),
   price tag (no products), orbit (staff), and success moments:
   shopping bag (new order), cash counter (payment), PAID stamp,
   WhatsApp ticks (reminder), rate board (exchange rate).
   ========================================================== */
const LOOP_D = 'M12 4c4.6 0 7.4 4.3 12 4.3S31.4 4 36 4a8 8 0 010 16c-4.6 0-7.4-4.3-12-4.3S16.6 20 12 20a8 8 0 010-16z';
const loopSVG = (w, stroke = 'url(#ldGrad)', sw = 4.2, extra = '') =>
  `<svg width="${w}" height="${w / 2}" viewBox="0 0 48 24" aria-hidden="true"><path d="${LOOP_D}" fill="none" stroke="${stroke}" stroke-width="${sw}" stroke-linecap="round" ${extra}/></svg>`;
const reducedMotion = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

const LOADERS = {
  neon: () => `<div class="ld-neon" aria-hidden="true">${'codea'.split('').map((ch, i) => `<span style="--i:${i}">${ch}</span>`).join('')}</div>`,
  coin: () => `<div class="ld-coin" aria-hidden="true"><div class="ld-coin-in"><div class="ld-face">$</div><div class="ld-face back">ل.ل</div></div></div>`,
  chase: () => `<svg class="ld-chase" width="96" height="48" viewBox="0 0 48 24" aria-hidden="true"><path d="${LOOP_D}" fill="none" stroke="var(--ld-track)" stroke-width="3"/>
      <circle r="2.4" fill="#22e6ff"><animateMotion dur="1.4s" repeatCount="indefinite" path="${LOOP_D}"/></circle>
      <circle r="2.4" fill="#4a63ff"><animateMotion dur="1.9s" begin="-0.9s" repeatCount="indefinite" path="${LOOP_D}"/></circle></svg>`,
  gather: () => `<div class="ld-gather" aria-hidden="true">${Array.from({ length: 18 }, (_, i) => `<i style="--k:${i}"></i>`).join('')}${loopSVG(132, 'url(#ldGrad)', 1.6, 'class="ld-gather-loop"')}</div>`,
  receipt: () => `<div class="ld-receipt" aria-hidden="true"><div class="ld-slot"></div><div class="ld-paper-wrap"><div class="ld-paper">
      <div class="ld-paper-logo">${loopSVG(30)}</div><i style="width:80%"></i><i style="width:58%"></i><i style="width:70%"></i>
      <div class="ld-paper-total"><span>TOTAL</span><span>✓</span></div></div></div></div>`,
  calc: () => `<div class="ld-calc" aria-hidden="true"><div class="ld-lcd">0</div><div class="ld-keys">${['7','8','9','÷','4','5','6','×','1','2','3','−','0','.','=','+'].map(k => `<b data-k="${k}">${k}</b>`).join('')}</div></div>`,
  circuit: () => `<svg class="ld-circuit" width="150" height="110" viewBox="0 0 170 120" aria-hidden="true">
      <g fill="none" stroke="url(#ldGrad)" stroke-width="2" stroke-linecap="round">
        <path pathLength="100" d="M0 25H40V48H58"/><path pathLength="100" d="M170 18H130V44H114"/><path pathLength="100" d="M0 100H45V72H60"/>
        <path pathLength="100" d="M170 104H126V76H112"/><path pathLength="100" d="M85 0V38"/><path pathLength="100" d="M85 120V84"/></g>
      <path class="ld-circuit-loop" transform="translate(49 37) scale(1.5)" d="${LOOP_D}" fill="none" stroke-width="3.6"/></svg>`,
  terminal: () => `<div class="ld-term" aria-hidden="true"><span>&gt; codea history</span><span>&nbsp; reading changes .... ok</span><span>&nbsp; sorting by date ..... ok</span><span>&nbsp; ready<i></i></span></div>`,
  tank: () => `<div class="ld-tank" aria-hidden="true"><svg width="54" height="27" viewBox="0 0 48 24"><path d="${LOOP_D}" fill="none" stroke="var(--ld-track)" stroke-width="5"/></svg><div class="ld-tank-fill">${loopSVG(54, 'url(#ldGrad)', 5)}</div></div>`,
  tag: () => `<div class="ld-tag" aria-hidden="true"><span class="ld-pin"></span><div class="ld-tag-swing"><span class="ld-string"></span><div class="ld-tag-card">${loopSVG(38, '#04131f', 4.5)}</div></div></div>`,
  orbit: () => `<div class="ld-orbit" aria-hidden="true">${loopSVG(44)}${['#7de8ff','#b7aef6','#f5b98b','#8fe0b0','#f4a6c0'].map((c, i) => `<i style="--n:${i};background:${c}"></i>`).join('')}</div>`,
  laser: () => `<div class="scan-laser" aria-hidden="true"></div>`,
  bag: () => `<div class="ld-bag" aria-hidden="true"><i style="--d:0s;--x:-16px;background:#4fc3ff"></i><i style="--d:.22s;--x:0px;background:#4a63ff;border-radius:50%"></i><i style="--d:.44s;--x:14px;background:#22e6ff"></i>
      <svg class="ld-bag-body" width="86" height="80" viewBox="0 0 110 100"><path d="M38 22a17 17 0 0134 0" fill="none" stroke="#4fc3ff" stroke-width="5" stroke-linecap="round"/><path d="M10 24h90l-8 72H18z" fill="#4fc3ff"/><g transform="translate(37 52) scale(.75)"><path d="${LOOP_D}" fill="none" stroke="#04131f" stroke-width="4"/></g></svg></div>`,
  ticks: () => `<div class="ld-ticks" aria-hidden="true"><svg width="54" height="34" viewBox="0 0 18 11"><path class="t1" d="M1 6l3 3 6-7" fill="none" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path class="t2" d="M7 9l1 0 6-7" fill="none" stroke-width="1.6" stroke-linecap="round"/></svg></div>`,
  stamp: () => `<div class="ld-stamp" aria-hidden="true"><div class="ld-stamp-paper"><i style="width:70%"></i><i style="width:50%"></i><i style="width:62%"></i></div><div class="ld-stamp-ink">PAID</div></div>`,
  rate: () => `<div class="ld-rate" aria-hidden="true"><div class="ld-flaps"></div><small>LBP / $1</small></div>`,
};

// Small helpers that animate with JS after the markup is placed
function runLoaderScript(kind, root, opts = {}){
  if (kind === 'calc'){
    const lcd = root.querySelector('.ld-lcd'); const keys = [...root.querySelectorAll('.ld-keys b')];
    const seq = ['6','0','.','5','0','=']; let s = ''; let i = 0;
    const tick = () => {
      if (!root.isConnected) return;
      const k = seq[i % seq.length]; const el = keys.find(b => b.dataset.k === k);
      el?.classList.add('hit'); setTimeout(() => el?.classList.remove('hit'), 160);
      if (k === '='){ lcd.textContent = 'xlsx ✓'; s = ''; } else { s += k; lcd.textContent = s; }
      i++; setTimeout(tick, k === '=' ? 900 : 260);
    };
    setTimeout(tick, 200);
  }
  if (kind === 'rate'){
    const box = root.querySelector('.ld-flaps'); const target = Number(opts.value || 0).toLocaleString('en-US');
    box.innerHTML = [...target].map(ch => ch === ',' ? `<span class="comma">,</span>` : `<b data-c="${ch}">0</b>`).join('');
    box.querySelectorAll('b').forEach((b, i) => {
      let n = 0; const stop = 6 + i * 3;
      const iv = setInterval(() => { n++; if (n >= stop){ b.textContent = b.dataset.c; clearInterval(iv); } else b.textContent = Math.floor(Math.random() * 10); }, 60);
    });
  }
  if (kind === 'gather'){
    const path = root.querySelector('path.ld-gather-loop'); if (!path) return;
    const L = path.getTotalLength(); const dots = root.querySelectorAll('i');
    dots.forEach((d, k) => {
      const p = path.getPointAtLength(L * k / dots.length);
      d.style.setProperty('--tx', (p.x * 132 / 48 - 66) + 'px'); d.style.setProperty('--ty', (p.y * 132 / 48 - 33) + 'px');
      d.style.setProperty('--sx', (Math.random() * 180 - 90) + 'px'); d.style.setProperty('--sy', (Math.random() * 120 - 60) + 'px');
    });
  }
}

function loaderBlock(kind, text, opts){
  const wrap = document.createElement('div');
  wrap.className = 'ld-block ld-' + kind + '-block';
  wrap.innerHTML = LOADERS[kind]() + (text ? `<p class="ld-text">${escapeHTML(text)}</p>` : '');
  requestAnimationFrame(() => runLoaderScript(kind, wrap, opts));
  return wrap;
}

/* Full-screen loader while something takes time. Returns { done(), el }.
   Stays at least minMs so the animation can be seen, but never longer than needed after that. */
function showLoader(kind, text, { minMs = 900, ...opts } = {}){
  const ov = document.createElement('div');
  ov.className = 'ld-overlay'; ov.setAttribute('role', 'status'); ov.setAttribute('aria-live', 'polite');
  if (text) ov.setAttribute('aria-label', text);
  ov.appendChild(loaderBlock(kind, text, opts));
  document.body.appendChild(ov);
  const t0 = Date.now();
  return {
    el: ov,
    done(){ const wait = Math.max(0, minMs - (Date.now() - t0)); setTimeout(() => { ov.classList.add('out'); setTimeout(() => ov.remove(), 260); }, reducedMotion() ? 0 : wait); }
  };
}

/* A short success moment (shopping bag, ticks, rate board). Taps close it early. */
function flashLoader(kind, text, ms = 1500, opts = {}){
  if (reducedMotion()){ if (text) toast(text, 'ok'); return; }
  const h = showLoader(kind, text, { minMs: ms, ...opts });
  h.el.classList.add('flash');
  h.el.addEventListener('click', () => { h.el.classList.add('out'); setTimeout(() => h.el.remove(), 200); }, { once: true });
  h.done();
}

/* Inline loader inside a box (backups, history, staff, first load). */
function inlineLoader(kind, text, opts){ return loaderBlock(kind, text, opts).outerHTML; }
function mountInline(el, kind, text, opts){ if (!el) return; el.innerHTML = ''; el.appendChild(loaderBlock(kind, text, opts)); }

/* The opening splash: neon sign, removed once the first screen shows. */
let _splashT0 = Date.now();
function hideSplash(){
  const s = document.getElementById('splash'); if (!s || s.classList.contains('out')) return;
  const wait = reducedMotion() ? 0 : Math.max(0, 1700 - (Date.now() - _splashT0));
  setTimeout(() => { s.classList.add('out'); setTimeout(() => s.remove(), 450); }, wait);
}

setTimeout(() => hideSplash(), 7000);
