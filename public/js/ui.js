// 画面づくりの小道具
export const $ = (q, r = document) => r.querySelector(q);
export function h(tag, props = {}, ...kids) {
  const [t, ...cls] = tag.split('.'); const e = document.createElement(t || 'div'); if (cls.length) e.className = cls.join(' ');
  for (const [k, v] of Object.entries(props || {})) { if (v === null || v === undefined || v === false) continue; if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (k === 'text') e.textContent = v; else if (k === 'style') e.style.cssText = v; else e.setAttribute(k, v === true ? '' : v); }
  if (t === 'button' && !props?.type) e.type = 'button';
  e.append(...kids.flat().filter((x) => x !== null && x !== undefined && x !== false)); return e;
}
export function icon(id, cls = 'ic') { const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), u = document.createElementNS('http://www.w3.org/2000/svg', 'use'); s.setAttribute('class', cls); s.setAttribute('aria-hidden', 'true'); u.setAttribute('href', '#i-' + id); s.append(u); return s; }
export const set = (e, t) => { t = String(t); if (e._t !== t) { e._t = t; e.textContent = t; } };
export const cls = (e, c, on) => { if (e.classList.contains(c) !== !!on) e.classList.toggle(c, !!on); };
export const css = (e, k, v) => { if ((e._s ??= {})[k] !== v) { e._s[k] = v; e.style.setProperty(k, v); } };
// キーで対応をとりながら一覧を更新する(押している最中の要素を作り直さない)
export function list(parent, items, key, make, update) {
  const old = (parent._m ??= new Map()), now = new Map(); let prev = null;
  for (const it of items) { const k = key(it); let e = old.get(k); if (!e) e = make(it); now.set(k, e); update?.(e, it); const at = prev ? prev.nextSibling : parent.firstChild; if (at !== e) parent.insertBefore(e, at); prev = e; }
  for (const [k, e] of old) if (!now.has(k)) e.remove(); parent._m = now;
}
// 押すと1回、押し続けるとだんだん速く繰り返す。一覧をスクロールするだけの時は反応しない
export function hold(el, fn, { now = false, first = 360, every = 150, min = 55, gain = 0.88 } = {}) {
  let tm = null, held = false, iv;
  const stop = () => { clearTimeout(tm); tm = null; el.classList.remove('held'); };
  const rep = () => { held = true; el.classList.add('held'); if (!el.isConnected || fn(true) === false) { stop(); return; } iv = Math.max(min, iv * gain); tm = setTimeout(rep, iv); };
  el.addEventListener('pointerdown', (e) => { if (e.button) return; held = false; iv = every; if (now) fn(false, e); clearTimeout(tm); tm = setTimeout(rep, first); });
  for (const k of ['pointerup', 'pointercancel', 'pointerleave']) el.addEventListener(k, stop);
  addEventListener('blur', stop);
  el.addEventListener('click', (e) => { if (now ? e.detail === 0 : !held) fn(false, e); held = false; });
}
export function toast(text, kind = '') {
  let box = $('#toasts'); if (!box) { box = h('div', { id: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.append(box); }
  while (box.children.length > 2) box.firstChild.remove();
  const e = h('div.toast' + (kind ? '.' + kind : ''), { text }); box.append(e); setTimeout(() => e.classList.add('out'), 2600); setTimeout(() => e.remove(), 3000);
}
export async function copy(text) { // http接続のスマホでは新しいコピー機能が使えないため、昔ながらの方法も試す
  try { await navigator.clipboard.writeText(text); toast('コピーしました'); return; } catch { /* 次の方法へ */ }
  const t = h('textarea', { style: 'position:fixed;top:0;opacity:0;font-size:16px' }); t.value = text; document.body.append(t); t.focus(); t.setSelectionRange(0, text.length);
  let ok = false; try { ok = document.execCommand('copy'); } catch { /* 使えない */ } t.remove(); toast(ok ? 'コピーしました' : 'コピーできませんでした。長押しで選んでください');
}
