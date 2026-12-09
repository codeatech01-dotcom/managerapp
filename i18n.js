/* =========================================================
   CODEA — languages
   English is written directly in the code; AR maps each English
   phrase to Arabic. Missing phrases fall back to English.
   ========================================================= */
const LANG_KEY = 'codea_lang';
function lang(){ try { return localStorage.getItem(LANG_KEY) === 'ar' ? 'ar' : 'en'; } catch { return 'en'; } }
function t(key, vars){
  let s = (lang() === 'ar' && window.AR && AR[key]) || key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? vars[k] : m));
  return s;
}
// Plural helper: tn('{n} item', '{n} items', n)
function tn(one, many, n, vars){ return t(n === 1 ? one : many, { n, ...(vars || {}) }); }

// Translate static HTML: data-i18n (text), data-i18n-ph (placeholder), data-i18n-aria (aria-label)
function applyI18n(root){
  const L = lang();
  document.documentElement.lang = L;
  document.documentElement.dir = L === 'ar' ? 'rtl' : 'ltr';
  (root || document).querySelectorAll('[data-i18n]').forEach(el => {
    if (!el.dataset.i18nSrc) el.dataset.i18nSrc = el.dataset.i18n || el.textContent.trim();
    el.textContent = t(el.dataset.i18nSrc);
  });
  (root || document).querySelectorAll('[data-i18n-ph]').forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
  (root || document).querySelectorAll('[data-i18n-aria]').forEach(el => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); el.title = t(el.dataset.i18nAria); });
}
function setLang(L){
  try { localStorage.setItem(LANG_KEY, L === 'ar' ? 'ar' : 'en'); } catch {}
  applyI18n();
  fixDigits(document.body);
  if (typeof navigate === 'function' && typeof currentView !== 'undefined' && currentUser && myRole) navigate(currentView, currentCtx);
  if (typeof setSyncStatus === 'function') setSyncStatus(_syncStatus);
}

/* ---------- Numbers follow the language ----------
   Arabic shows Arabic-Indic digits (١٢٣, ١٬٢٥٠٫٥٠); English shows 123.
   Every text on screen is converted as it appears, so money, dates,
   counts, charts and invoices all switch together. Typed values in
   boxes are left as they are. */
const AR_D = '٠١٢٣٤٥٦٧٨٩';
function toArabicDigits(str){
  return String(str)
    .replace(/(\d),(?=\d)/g, '$1٬').replace(/(\d)\.(?=\d)/g, '$1٫').replace(/(\d)%/g, '$1٪')
    .replace(/\d/g, d => AR_D[d]);
}
function toLatinDigits(str){
  return String(str).replace(/[٠-٩]/g, d => AR_D.indexOf(d)).replace(/٬/g, ',').replace(/٫/g, '.').replace(/٪/g, '%');
}
const SKIP_DIGITS = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'CODE', 'PRE']);
function fixDigits(root, L = lang()){
  if (!root) return;
  const conv = L === 'ar' ? toArabicDigits : toLatinDigits;
  const test = L === 'ar' ? /\d/ : /[٠-٩٬٫٪]/;
  const fix = node => { if (test.test(node.nodeValue)){ const v = conv(node.nodeValue); if (v !== node.nodeValue) node.nodeValue = v; } };
  if (root.nodeType === 3){ if (!SKIP_DIGITS.has(root.parentNode?.nodeName) && !root.parentNode?.closest?.('[data-latin]')) fix(root); return; }
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => SKIP_DIGITS.has(n.parentNode.nodeName) || n.parentNode.closest('[data-latin]') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  let n; while ((n = w.nextNode())) fix(n);
}
(function watchDigits(){
  const start = () => {
    fixDigits(document.body);
    new MutationObserver(list => {
      if (lang() !== 'ar') return;
      for (const m of list){
        if (m.type === 'characterData') fixDigits(m.target);
        else m.addedNodes.forEach(n => fixDigits(n));
      }
    }).observe(document.body, { childList: true, subtree: true, characterData: true });
  };
  if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
})();
