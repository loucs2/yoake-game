// ごほうびの演出。画面全体に重ねる薄い板に、コイン・紙吹雪・大きな文字を出す(操作のじゃまはしない)
import { $, h } from './ui.js';
import { sfx, snd } from './audio.js';
import { draw } from './art.js';
import { RC } from './scene.js';
const TAU = Math.PI * 2, still = matchMedia('(prefers-reduced-motion: reduce)');
export const lively = () => snd.show && !still.matches; // 派手な演出を出してよいか
export const buzz = (p) => { if (snd.vib) try { navigator.vibrate?.(p); } catch { /* 振動できない端末 */ } };
let cv, c, list = [], going = false, last = 0, room = 260; // room=同時に出す粒の上限。重い端末では自動で減らす
function board() {
  if (!cv) { cv = h('canvas', { id: 'juice', 'aria-hidden': 'true' }); document.body.append(cv); c = cv.getContext('2d'); addEventListener('resize', fit); fit(); }
}
function fit() { const d = Math.min(1.5, devicePixelRatio || 1); cv.width = innerWidth * d; cv.height = innerHeight * d; c.setTransform(d, 0, 0, d, 0, 0); }
function go() { if (!going) { going = true; last = performance.now(); requestAnimationFrame(frame); } }
function frame(n) {
  const ms = n - last; room = Math.max(60, Math.min(260, ms > 34 ? room * 0.94 : room + 0.5)); const dt = Math.min(0.05, ms / 1000); last = n; c.clearRect(0, 0, innerWidth, innerHeight);
  for (const o of list) { o.t += dt; if (o.t >= 0) o.draw(o, dt); } list = list.filter((o) => o.t < o.l); c.globalAlpha = 1;
  if (list.length) requestAnimationFrame(frame); else { going = false; c.clearRect(0, 0, innerWidth, innerHeight); }
}
const add = (o) => { if (list.length < room) list.push(o); };
export const mid = (el) => { const r = el?.getBoundingClientRect(); return r && r.width ? [r.left + r.width / 2, r.top + r.height / 2] : null; };

function gem(k, r) { // 資源ごとの形: 鉱石=ひし形、部品=輪、知識=本
  c.fillStyle = RC[k]; c.strokeStyle = 'rgba(255,255,255,.8)'; c.lineWidth = 1.4; c.beginPath();
  if (k === 'ore') { c.moveTo(0, -r); c.lineTo(r * 0.75, -r * 0.2); c.lineTo(0, r); c.lineTo(-r * 0.75, -r * 0.2); c.closePath(); c.fill(); c.stroke(); } else if (k === 'parts') { c.arc(0, 0, r * 0.85, 0, TAU); c.arc(0, 0, r * 0.35, 0, TAU, true); c.fill(); c.stroke(); } else { c.rect(-r * 0.8, -r * 0.65, r * 1.6, r * 1.3); c.fill(); c.stroke(); c.beginPath(); c.moveTo(0, -r * 0.65); c.lineTo(0, r * 0.65); c.stroke(); }
}
// from から資源の表示へ、はじけてから吸いこまれる
export function coins(from, k, n) {
  const el = $('#res-' + k), to = mid(el?.querySelector('.ic')); if (!from || !to || !lively()) return; board();
  for (let i = 0; i < n; i++) {
    const a = Math.random() * TAU, d = 24 + Math.random() * 60, bx = from[0] + Math.cos(a) * d, by = from[1] + Math.sin(a) * d - 20, sp = Math.random() * 6;
    add({ t: -i * 0.022, l: 0.62 + Math.random() * 0.25, draw(o) {
      const q = o.t / o.l, e = q < 0.3 ? 1 - (1 - q / 0.3) ** 2 : 1, g = q < 0.3 ? 0 : ((q - 0.3) / 0.7) ** 2.2, x = from[0] + (bx - from[0]) * e, y = from[1] + (by - from[1]) * e;
      c.save(); c.translate(x + (to[0] - x) * g, y + (to[1] - y) * g); c.rotate(sp + o.t * 5); gem(k, 9 - 3 * g); c.restore();
      if (o.t + 0.03 >= o.l && !o.hit) { o.hit = 1; bump(el); sfx('coin'); }
    } });
  } go();
}
export function bump(el) { if (!el || el._b > performance.now()) return; el._b = performance.now() + 90; el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.09)', filter: 'brightness(1.5)' }, { transform: 'scale(1)' }], { duration: 170 }); }
export function sparks(at, color, n = 10, sp = 1) {
  if (!at || !lively()) return; board();
  for (let i = 0; i < n; i++) { const a = Math.random() * TAU, v = (70 + Math.random() * 190) * sp; let x = at[0], y = at[1], vx = Math.cos(a) * v, vy = Math.sin(a) * v - 50; add({ t: 0, l: 0.35 + Math.random() * 0.35, draw(o, dt) { const px = x, py = y; x += vx * dt; y += vy * dt; vy += 420 * dt; vx *= 0.97; c.globalAlpha = 1 - o.t / o.l; c.strokeStyle = color; c.lineWidth = 3; c.lineCap = 'round'; c.beginPath(); c.moveTo(px - vx * 0.02, py - vy * 0.02); c.lineTo(x, y); c.stroke(); c.globalAlpha = 1; } }); } go();
}
const PAPER = ['#ffcf6b', '#ff8f6b', '#6fe0c0', '#a9b4ff', '#f08fe0', '#fff3cf'];
export function confetti(n = 80) {
  if (!lively()) return; board(); const W = innerWidth, H = innerHeight;
  for (let i = 0; i < n; i++) { const side = i % 2 ? 1 : -1; let x = side > 0 ? -10 : W + 10, y = H * (0.45 + Math.random() * 0.2), vx = side * (0.35 + Math.random() * 0.75) * Math.min(W, 1100), vy = -(0.55 + Math.random() * 0.7) * H * 0.9; const col = PAPER[i % PAPER.length], s = 5 + Math.random() * 6, f = 4 + Math.random() * 9; add({ t: -Math.random() * 0.15, l: 2.1 + Math.random() * 0.8, draw(o, dt) { vx *= 1 - 1.5 * dt; vy = Math.min(190, vy + 1100 * dt); x += (vx + Math.sin(o.t * f) * 30) * dt; y += vy * dt; c.save(); c.translate(x, y); c.rotate(o.t * f * 0.6); c.scale(1, Math.cos(o.t * f)); c.globalAlpha = Math.min(1, (o.l - o.t) * 2); c.fillStyle = col; c.fillRect(-s / 2, -s / 3, s, s * 0.66); c.restore(); c.globalAlpha = 1; } }); } go();
}
export function rain(k) { // フィーバー中、上から資源が降る
  if (!lively()) return; board(); const x = Math.random() * innerWidth, s = 7 + Math.random() * 5, v = 260 + Math.random() * 240, r = Math.random() * 6; add({ t: 0, l: innerHeight / v + 0.1, draw(o) { c.save(); c.globalAlpha = 0.65; c.translate(x, -12 + v * o.t); c.rotate(r + o.t * 3); gem(k, s); c.restore(); c.globalAlpha = 1; } }); go();
}

// 大きな文字。強い知らせ(lv)が出ている間は、弱い知らせで上書きしない
let now = null;
const place = (el) => { const r = $('#cv')?.getBoundingClientRect(), on = r && r.width && (innerWidth >= 600 || ($('.talkon') && $('#game')?.dataset.tab === 'stage' && r.height > 120)); el.style.left = (on ? r.left + r.width / 2 : innerWidth / 2) + 'px'; el.style.top = (on ? r.top + r.height * 0.4 : innerHeight * 0.4) + 'px'; el.style.maxWidth = (on ? r.width : innerWidth) - 16 + 'px'; };
export function banner(text, sub = '', { lv = 1, kind = '', ms = 1300 } = {}) {
  if (now && now.lv > lv && now.end > performance.now()) return; now?.el.remove();
  const el = h('div.bnr' + (kind ? '.' + kind : ''), { role: 'status' }, h('b', { text }), sub && h('span', { text: sub })); place(el); document.body.append(el); const me = (now = { el, lv, end: performance.now() + ms });
  setTimeout(() => el.classList.add('out'), ms - 200); setTimeout(() => { el.remove(); if (now === me) now = null; }, ms);
}

// 宝箱: 銅→銀→金→虹と光が上がっていき、中身の所で止まって開く
export function reveal(tier, name, win, note, done) {
  now?.el.remove(); $('.cbox')?.remove();
  const S = 190, d = Math.min(2, devicePixelRatio || 1), k = h('canvas', { width: S * d, height: S * d }), x = k.getContext('2d'), t1 = h('b'), t2 = h('span'), el = h('div.cbox', { role: 'status' }, k, t1, t2); place(el); document.body.append(el);
  const STEP = 420, open = 380 + tier * STEP, t0 = performance.now(), end = open + 1500 + tier * 350; now = { el, lv: 9, end: t0 + end }; const me = now; let lv = -1, opened = false;
  const loop = (n) => {
    if (!el.isConnected) { if (!opened) done(null); return; } const t = Math.max(0, n - t0), l = Math.min(tier, Math.floor(t / STEP)), into = t - l * STEP;
    if (l !== lv && !opened) { lv = l; el.dataset.l = l; sfx('chest', l); buzz(12 + l * 14); if (l) sparks(mid(k), CH[l], 12 + l * 8, 1.3); }
    if (t >= open && !opened) { opened = true; t1.textContent = win; t2.textContent = note; el.classList.add('open'); el.setAttribute('aria-label', `${name} ${win}`); done(mid(k)); }
    x.setTransform(d, 0, 0, d, 0, 0); x.clearRect(0, 0, S, S); x.translate(S / 2, S * 0.78); const a = opened ? Math.min(1, (t - open) / 160) : 0, sh = !opened && lively() ? Math.sin(t / 22) * (1 + l * 1.6) : 0, pop = 1 + Math.max(0, 0.22 - into / 900) * (lively() ? 1 : 0);
    if (opened && lively()) { x.save(); x.translate(0, -34); x.rotate(t / 1500); for (let i = 0; i < 12; i++) { x.rotate(TAU / 12); x.fillStyle = tier === 3 ? `hsla(${i * 30},90%,72%,${0.42 * a})` : CH[tier] + '55'; x.beginPath(); x.moveTo(0, 0); x.lineTo(-13, -92 * a); x.lineTo(13, -92 * a); x.fill(); } x.restore(); }
    x.rotate((sh * Math.PI) / 180); x.scale(2.5 * pop, 2.5 * pop); draw(x, 'c' + (opened ? tier : l), t / 1000, a);
    if (t < end) requestAnimationFrame(loop); else { el.classList.add('out'); setTimeout(() => { el.remove(); if (now === me) now = null; }, 220); }
  }; requestAnimationFrame(loop);
}
export const CH = ['#d98f5c', '#cfd8f4', '#ffcf4a', '#ff9be8'];
