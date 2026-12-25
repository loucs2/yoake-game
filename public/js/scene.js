// 装置・空・仲間を描く。眠っている太陽が、装置が直るほど目を覚ましていく
import { SPOT, RES, SECTIONS, STEPS, beastForm } from '/shared/data.js';
import { net } from './net.js';
import { draw as art } from './art.js';
import { snd } from './audio.js';
export const HUES = ['#ff8f6b', '#ffd05c', '#8fe07a', '#5fd8c4', '#6fb8ff', '#a99bff', '#f08fe0', '#ff7d95', '#d9c7a3'];
export const RC = { ore: '#ffa95e', parts: '#6fe0c0', know: '#a9b4ff' };
const SKY = [ // 夜の底 → 朝
  ['#070a1f', '#0f1536', '#1b2150'], ['#080c25', '#131a42', '#272a60'], ['#0a1030', '#1a2050', '#38306c'], ['#0e1538', '#262560', '#503876'],
  ['#141b44', '#352c6c', '#70437c'], ['#1c2452', '#4b3576', '#955280'], ['#283263', '#6c4580', '#bf6a7e'], ['#3a4a7e', '#96608a', '#e99574'], ['#6fa3d8', '#f3c3a0', '#ffe6a8'],
];
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const x = hex(a), y = hex(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`; };
const TAU = Math.PI * 2;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

export class Scene {
  constructor(cv) {
    this.cv = cv; this.c = cv.getContext('2d'); this.fl = []; this.pt = []; this.pulse = 0; this.flash = 0; this.hop = {}; this.say = {}; this.rot = [0, 0, 0, 0]; this.prog = 0; this.t = 0; this.shake = 0; this.squint = 0; this.fv = 0; this.combo = 0; this.comboT = 0; this.eqN = {}; this.eqHop = {};
    this.stars = Array.from({ length: 110 }, () => [Math.random(), Math.random() ** 1.4 * 0.8, Math.random() * 1.3 + 0.4, Math.random() * TAU]);
    this.town = Array.from({ length: 34 }, (_, i) => ({ x: i / 34 + Math.random() * 0.02, w: 0.02 + Math.random() * 0.03, h: 0.04 + Math.random() * 0.09, roof: Math.random() < 0.5, win: Math.random() }));
    new ResizeObserver(() => this.size()).observe(cv); this.size();
    let last = performance.now();
    const loop = (n) => { const dt = Math.max(0, Math.min(0.1, (n - last) / 1000)); last = n; if (cv.offsetParent && document.visibilityState === 'visible') this.draw(dt); requestAnimationFrame(loop); };
    requestAnimationFrame(loop);
  }
  size() { const r = this.cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1); if (!r.width) return; this.W = r.width; this.H = r.height; this.cv.width = Math.round(r.width * d); this.cv.height = Math.round(r.height * d); this.c.setTransform(d, 0, 0, d, 0, 0); }
  get geo() { const W = this.W, H = this.H; if (this.top) { const R = Math.max(18, Math.min(W * 0.3, (H - 58 - this.top) * 0.46)); return { W, H, R, x: W / 2, y: Math.max(this.top + R * 0.9, H - 58 - R * 1.05) }; } const R = Math.max(18, Math.min(W * 0.36, (H - 70) * 0.36, 230)); return { W, H, R, x: W / 2, y: Math.min(H - 58 - R * 0.9, Math.max(R * 1.16 + 14, (H - 58) * 0.54)) }; }
  float(text, color, big = false, x = null, y = null) { if (!this.W) return; const g = this.geo; if (big) { const half = Math.min(this.W / 2, [...text].length * 14 + 8); x = Math.max(half, Math.min(this.W - half, x ?? g.x + (Math.random() - 0.5) * g.R)); } if (this.fl.length > 26) this.fl.shift(); this.fl.push({ text, color, big, x: x ?? g.x + (Math.random() - 0.5) * g.R * 1.3, y: y ?? g.y - g.R * 0.2, t: 0 }); }
  burst(n, color, x = null, y = null, sp = 1) { if (calm.matches || !this.W) return; const g = this.geo; for (let i = 0; i < n && this.pt.length < 260; i++) { const a = Math.random() * TAU, v = (40 + Math.random() * 180) * sp; this.pt.push({ x: x ?? g.x, y: y ?? g.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40, t: 0, l: 0.5 + Math.random() * 0.7, color, r: 1.5 + Math.random() * 2.5 }); } }
  tapFx(role, x, y) { this.pulse = 1; this.burst(3, RC[role], x, y, 0.6); }
  weather(c, id, W, H, t) { // 空もようごとの、降る物と空の色
    const tint = { orerain: '255,150,70', gearwind: '90,224,190', starnear: '150,165,255', thunder: '190,150,255', market: '255,225,140', hotnight: '255,95,80' }[id]; c.fillStyle = `rgba(${tint},.13)`; c.fillRect(0, 0, W, H); c.fillStyle = c.strokeStyle = `rgba(${tint},.85)`; c.lineWidth = 2;
    for (let i = 0; i < 26; i++) { const a = (i * 0.618) % 1, sp = 0.16 + ((i * 7) % 10) / 45, y = ((t * sp + a) % 1) * (H + 30) - 15, x = ((i * 0.381) % 1) * W;
      if (id === 'orerain') { c.beginPath(); c.moveTo(x, y); c.lineTo(x - 4, y + 13); c.stroke(); } else if (id === 'gearwind') { const u = ((t * sp * 0.7 + a) % 1) * (W + 40) - 20, v = x / W * H * 0.8; c.save(); c.translate(u, v); c.rotate(t * 2 + i); for (let k = 0; k < 3; k++) { c.rotate(Math.PI / 3); c.fillRect(-6, -1.5, 12, 3); } c.restore(); } else if (id === 'starnear' || id === 'market') { const r = (id === 'market' ? 3 : 2) + 2 * Math.abs(Math.sin(t * 2 + i)); c.beginPath(); c.arc(x, a * H * 0.8, r, 0, TAU); c.fill(); } else if (id === 'hotnight') { c.beginPath(); c.arc(x + Math.sin(t * 2 + i) * 8, H - y, 2.5, 0, TAU); c.fill(); } }
    if (id === 'thunder' && t % 2.6 < 0.16) { let x = W * (0.2 + 0.6 * ((Math.floor(t / 2.6) * 0.618) % 1)), y = 0; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y); for (let k = 0; k < 6; k++) { x += ((k % 2) * 2 - 1) * 16; y += H * 0.09; c.lineTo(x, y); } c.stroke(); }
  }
  // 急所: 光る所をねらって押す。小さく映っている時と、全員イベントの間は出さない
  spots(s, c, x, y, R, dt) {
    const on = R > 52 && !s.event && !s.ignite && !s.dawn; if (!on) { this.sp = null; return; } this.spWait = Math.max(0, (this.spWait ?? 0.6) - dt);
    if (!this.sp) { if (this.spWait) return; const gold = ((this.spN || 0) + 1) % SPOT.every === 0; let a, k, n = 0; do { a = Math.random() * TAU; k = 0.2 + Math.random() * 0.62; } while (++n < 8 && this.spL && Math.hypot(Math.cos(a) * k - this.spL[0], Math.sin(a) * k - this.spL[1]) < 0.5); this.spL = [Math.cos(a) * k, Math.sin(a) * k]; this.sp = { u: this.spL[0], v: this.spL[1], t: 0, l: gold ? 1.7 : 2.4, gold }; }
    const o = this.sp; o.t += dt; if (o.t > o.l) { this.sp = null; this.spN = 0; this.spWait = 0.7; return; }
    o.x = x + o.u * R; o.y = y + o.v * R; const r = Math.max(17, R * 0.15) * (o.gold ? 1.2 : 1), left = 1 - o.t / o.l, pop = Math.min(1, o.t / 0.14), col = o.gold ? '255,215,80' : '255,255,255';
    c.save(); c.translate(o.x, o.y); const g = c.createRadialGradient(0, 0, 0, 0, 0, r * 2); g.addColorStop(0, `rgba(${col},.95)`); g.addColorStop(0.35, `rgba(${col},.6)`); g.addColorStop(1, `rgba(${col},0)`); c.fillStyle = g; c.beginPath(); c.arc(0, 0, r * 2 * pop, 0, TAU); c.fill();
    c.fillStyle = o.gold ? '#fff0a8' : '#ffffff'; c.rotate(this.t * 1.5); c.beginPath(); for (let i = 0; i < 8; i++) { const q = i % 2 ? r * 0.34 : r * 0.9 * pop; c.lineTo(Math.cos((i * TAU) / 8) * q, Math.sin((i * TAU) / 8) * q); } c.fill(); c.rotate(-this.t * 1.5);
    c.strokeStyle = o.gold ? '#ffd75a' : '#ff8f4a'; c.lineWidth = 4; c.beginPath(); c.arc(0, 0, r * 1.35, -Math.PI / 2, -Math.PI / 2 + TAU * left); c.stroke(); c.restore();
    if (!this.spSeen || o.gold) { c.font = '700 15px "Zen Maru Yoake", sans-serif'; c.textAlign = 'center'; c.lineWidth = 5; c.strokeStyle = '#1b0f3a'; const w = o.gold ? '金色×3!' : 'ここ!', ty = o.y - r * 1.7 - 4; c.strokeText(w, o.x, ty); c.fillStyle = '#ffe39a'; c.fillText(w, o.x, ty); }
  }
  hitSpot(x, y) { const o = this.sp; if (!o || o.x === undefined || Math.hypot(x - o.x, y - o.y) > Math.max(30, this.geo.R * 0.2)) return null; this.sp = null; this.spWait = 0.38; this.spN = (this.spN || 0) + 1; this.spSeen = true; return o; }
  bubble(pid, text, keep = 2.4) { this.say[pid] = { text, t: 0, keep }; }

  draw(dt) {
    const s = net.s; if (!s || !this.W || this.H < 90) return;
    const c = this.c, { W, H, R, x: cx, y: cy } = this.geo; this.t += dt; const t = this.t, slow = calm.matches ? 0.25 : 1;
    const need = this.need; const part = need ? RES.reduce((a, k) => a + (need[k].isZero() ? 1 : Math.min(1, s.poured[k].div(need[k]).num())), 0) / 3 : 0;
    const goal = s.dawn ? 1 : (s.sec * STEPS + s.step + part) / 40; this.prog += (goal - this.prog) * Math.min(1, dt * 2); const p = this.prog;
    this.pulse *= Math.pow(0.002, dt); this.flash = Math.max(0, this.flash - dt * 1.4); this.shake = Math.max(0, this.shake - dt * 2); this.squint = Math.max(0, this.squint - dt);
    c.save(); this.fv += ((s.buffs.some((b) => b.id === 'fever' && b.until > net.now()) ? 1 : 0) - this.fv) * Math.min(1, dt * 5); if (this.shake && !calm.matches && snd.show) c.translate((Math.random() - 0.5) * 10 * this.shake, (Math.random() - 0.5) * 10 * this.shake);
    // 空
    const q = Math.max(0, p) * 8, i = Math.min(7, Math.floor(q)), f = q - i, col = [0, 1, 2].map((k) => mix(SKY[i][k], SKY[i + 1][k], f));
    const horizon = H - 58, g = c.createLinearGradient(0, 0, 0, horizon); g.addColorStop(0, col[0]); g.addColorStop(0.55, col[1]); g.addColorStop(1, col[2]); c.fillStyle = g; c.fillRect(-12, -12, W + 24, H + 24);
    for (const [a, b, r, ph] of this.stars) { const al = (0.35 + 0.35 * Math.sin(t * 1.6 * slow + ph)) * (1 - p) + 0.05; if (al <= 0.02) continue; c.globalAlpha = al; c.fillStyle = '#fff'; c.fillRect(a * W, b * horizon, r, r); } c.globalAlpha = 1;
    const sun = c.createRadialGradient(cx, horizon, 0, cx, horizon, W * 0.75); sun.addColorStop(0, `rgba(255,${170 + p * 60},${90 + p * 60},${0.12 + p * 0.55})`); sun.addColorStop(1, 'rgba(255,170,90,0)'); c.fillStyle = sun; c.fillRect(0, 0, W, H);
    // 町。設備が増えるほど窓に灯りがともる
    const eq = Object.values(s.eq).reduce((a, b) => a + b, 0), lit = Math.min(1, Math.log10(1 + eq) / 3.2);
    c.fillStyle = mix('#0a0d24', '#4c3a5e', p);
    for (const b of this.town) { const x = b.x * W, w = b.w * W + 8, h = b.h * H; c.fillRect(x, horizon - h, w, h + 4); if (b.roof) { c.beginPath(); c.moveTo(x - 3, horizon - h); c.lineTo(x + w / 2, horizon - h - w * 0.45); c.lineTo(x + w + 3, horizon - h); c.fill(); } }
    c.fillStyle = '#ffd98a'; for (const b of this.town) if (b.win < lit) { c.globalAlpha = 0.75 + 0.2 * Math.sin(t * 2 * slow + b.x * 50); c.fillRect(b.x * W + b.w * W * 0.3 + 2, horizon - b.h * H * 0.7, 4, 5); } c.globalAlpha = 1;
    c.fillStyle = mix('#05071a', '#3a2c48', p); c.fillRect(-12, horizon, W + 24, H - horizon + 12);
    if (this.fv > 0.02) this.rays(c, cx, cy, W, H, t * slow);
    if (s.sky && s.sky.end > net.now()) this.weather(c, s.sky.id, W, horizon, t * slow);
    this.machine(s, c, cx, cy, R, t, dt * slow, p, part);
    this.beast(s, c, cx, cy, R, t);
    this.spots(s, c, cx, cy, R, dt);
    this.works(s, c, W, horizon, dt, t * slow);
    this.crew(s, c, W, H, horizon, dt, t);
    this.chainOfTaps(c, cx, cy, R, dt);
    // 粒と数字
    for (const o of this.pt) { o.t += dt; o.x += o.vx * dt; o.y += o.vy * dt; o.vy += 260 * dt; c.globalAlpha = Math.max(0, 1 - o.t / o.l); c.fillStyle = o.color; c.beginPath(); c.arc(o.x, o.y, o.r, 0, TAU); c.fill(); } this.pt = this.pt.filter((o) => o.t < o.l);
    c.textAlign = 'center'; c.lineJoin = 'round';
    for (const o of this.fl) { o.t += dt; const k = o.t / (o.big ? 1.5 : 0.9); c.globalAlpha = Math.max(0, 1 - k * k); c.font = `700 ${o.big ? 28 : 18}px "Zen Maru Yoake", sans-serif`; const y = o.y - k * (o.big ? 70 : 54), x = Math.max(50, Math.min(W - 50, o.x)); c.lineWidth = 4; c.strokeStyle = 'rgba(8,10,30,.75)'; c.strokeText(o.text, x, y); c.fillStyle = o.color; c.fillText(o.text, x, y); } this.fl = this.fl.filter((o) => o.t < (o.big ? 1.5 : 0.9));
    c.globalAlpha = 1;
    if (this.flash) { c.fillStyle = `rgba(255,232,170,${this.flash * 0.5})`; c.fillRect(-12, -12, W + 24, H + 24); }
    c.restore();
  }

  rays(c, x, y, W, H, t) { // フィーバー中の光の帯
    const L = Math.hypot(W, H), g = c.createRadialGradient(x, y, 0, x, y, L * 0.6); g.addColorStop(0, `rgba(255,214,110,${0.6 * this.fv})`); g.addColorStop(1, `rgba(255,120,90,${0.14 * this.fv})`); c.fillStyle = g; c.save(); c.translate(x, y); c.rotate(t * 0.25); for (let i = 0; i < 14; i++) { c.rotate(TAU / 14); c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, L, -0.11, 0.11); c.fill(); } c.restore();
  }
  works(s, c, W, hor, dt, t) { // 買った設備が町にならんで動く。入りきらない時は、進んだ設備から見せる
    const own = []; for (let q = 6; q; q--) for (const l of ['o', 'p', 'k']) if (s.eq[l + q]) own.push(l + q); if (!own.length) return;
    const k = W < 600 ? 0.62 : 0.86, gap = 50 * k, show = own.slice(0, Math.floor((W - 12) / gap)).sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0])), n = show.length;
    show.forEach((id, i) => { const x = W / 2 + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * gap + (n % 2 ? 0 : -gap / 2) * (n > 1 ? 1 : 0), was = this.eqN[id]; if (was !== undefined && s.eq[id] > was) this.eqHop[id] = 1; const z = (this.eqHop[id] = Math.max(0, (this.eqHop[id] || 0) - dt * 3)), j = Math.sin(z * Math.PI) * 0.32; c.save(); c.translate(x, hor + 3 - Math.abs(Math.sin(t * 7 + i)) * 4 * this.fv); c.scale(k * (1 - j * 0.4), k * (1 + j)); art(c, id, t * (1 + this.fv * 1.5) + i); c.restore(); });
    for (const id in s.eq) this.eqN[id] = s.eq[id];
  }
  chainOfTaps(c, x, y, R, dt) { // 連打の数。続くほど大きく、色も変わる
    this.comboT = Math.max(0, this.comboT - dt); if (!this.comboT) { this.combo = 0; return; } const n = this.combo; if (n < 10) return;
    const lv = n >= 300 ? 4 : n >= 150 ? 3 : n >= 60 ? 2 : n >= 25 ? 1 : 0, col = ['#ffffff', '#ffe39a', '#ffb05c', '#ff7d95', '#d9a4ff'][lv], z = 24 + lv * 4 + this.pulse * 7; c.save(); c.globalAlpha = Math.min(1, this.comboT * 3); c.translate(Math.min(this.W - 46, x + R * 0.98), y + R * 0.72); c.rotate(-0.1); c.textAlign = 'center'; c.lineJoin = 'round'; c.strokeStyle = 'rgba(8,10,30,.85)'; c.fillStyle = col;
    for (const [tx, fz, dy] of [[String(n), z, 0], ['連打', 13, 16]]) { c.font = `700 ${fz}px "Zen Maru Yoake", sans-serif`; c.lineWidth = 5; c.strokeText(tx, 0, dy); c.fillText(tx, 0, dy); } c.restore();
  }

  machine(s, c, x, y, R, t, dt, p, part) {
    const down = s.un.heat && s.heat.down > net.now(), rt = s.rt, trip = s.buffs.some((b) => b.id === 'triple');
    const spd = (k) => (down ? 0.05 : 1) * Math.min(1.5, 0.06 + Math.max(0, rt.rate[k].log10()) * 0.035);
    this.rot[0] += dt * (0.03 + s.sec * 0.02) * (down ? 0.1 : 1); RES.forEach((k, i) => { this.rot[i + 1] += dt * spd(k) * (i % 2 ? -1 : 1); });
    c.save(); c.translate(x, y);
    const glow = c.createRadialGradient(0, 0, R * 0.2, 0, 0, R * 1.7); glow.addColorStop(0, `rgba(255,205,110,${0.16 + p * 0.3 + (trip ? 0.25 : 0)})`); glow.addColorStop(1, 'rgba(255,205,110,0)'); c.fillStyle = glow; c.fillRect(-R * 1.8, -R * 1.8, R * 3.6, R * 3.6);
    // 外の歯
    c.save(); c.rotate(this.rot[0]); c.fillStyle = mix('#2a2f58', '#8a6a4c', p); for (let i = 0; i < 32; i++) { c.rotate(TAU / 32); c.beginPath(); c.roundRect(-R * 0.045, -R * 1.13, R * 0.09, R * 0.12, 3); c.fill(); } c.restore();
    c.beginPath(); c.arc(0, 0, R * 1.05, 0, TAU); c.fillStyle = mix('#1b2047', '#6b5145', p); c.fill();
    // 8区画
    for (let i = 0; i < 8; i++) {
      const a = -Math.PI / 2 + (i * TAU) / 8 + 0.035, b = a + TAU / 8 - 0.07, done = i < s.sec || s.dawn, cur = i === s.sec && !s.dawn;
      c.beginPath(); c.arc(0, 0, R * 0.99, a, b); c.arc(0, 0, R * 0.78, b, a, true); c.closePath(); c.fillStyle = done ? '#ffc65c' : '#11153a'; c.globalAlpha = done ? 0.86 + 0.14 * Math.sin(t * 2 + i) : 1; c.fill(); c.globalAlpha = 1;
      if (cur) { for (let j = 0; j < 5; j++) { const fa = a + ((b - a) * j) / 5 + 0.012, fb = a + ((b - a) * (j + 1)) / 5 - 0.012, k = j < s.step ? 1 : j === s.step ? part : 0; c.beginPath(); c.arc(0, 0, R * 0.965, fa, fb); c.arc(0, 0, R * 0.805, fb, fa, true); c.closePath(); c.fillStyle = '#232a5e'; c.fill(); if (k > 0) { c.beginPath(); c.arc(0, 0, R * (0.805 + 0.16 * k), fa, fb); c.arc(0, 0, R * 0.805, fb, fa, true); c.closePath(); c.fillStyle = k >= 1 ? '#ffd879' : '#ff9d57'; c.fill(); } } c.strokeStyle = `rgba(255,220,140,${0.5 + 0.4 * Math.sin(t * 4)})`; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, R * 0.99, a, b); c.arc(0, 0, R * 0.78, b, a, true); c.closePath(); c.stroke(); } else if (!done) { c.strokeStyle = 'rgba(120,130,200,.28)'; c.lineWidth = 1.2; const m = (a + b) / 2; c.beginPath(); c.moveTo(Math.cos(m - 0.12) * R * 0.97, Math.sin(m - 0.12) * R * 0.97); c.lineTo(Math.cos(m) * R * 0.9, Math.sin(m) * R * 0.9); c.lineTo(Math.cos(m + 0.05) * R * 0.86, Math.sin(m + 0.05) * R * 0.86); c.lineTo(Math.cos(m) * R * 0.8, Math.sin(m) * R * 0.8); c.stroke(); }
    }
    // 3つの資源の輪
    RES.forEach((k, i) => { if (!s.un[k]) return; const r = R * (0.72 - i * 0.075); c.save(); c.rotate(this.rot[i + 1]); c.strokeStyle = RC[k]; c.lineWidth = R * 0.028; c.lineCap = 'round'; for (let j = 0; j < 3; j++) { c.globalAlpha = 0.85; c.beginPath(); c.arc(0, 0, r, (j * TAU) / 3, (j * TAU) / 3 + 0.5 + Math.min(1.3, Math.max(0, rt.rate[k].log10()) * 0.06)); c.stroke(); } c.restore(); });
    // 熱気の輪
    const hot = net.me()?.hot || 0; if (hot > 0.03) { c.strokeStyle = hot >= 1 ? '#ff7a45' : '#ffb36b'; c.lineWidth = R * (hot >= 1 ? 0.05 + 0.012 * Math.sin(t * 14) : 0.03); c.lineCap = 'round'; c.beginPath(); c.arc(0, 0, R * 0.535, -Math.PI / 2, -Math.PI / 2 + TAU * hot); c.stroke(); if (hot >= 1 && Math.random() < 0.25) this.burst(1, '#ff9d57', x + (Math.random() - 0.5) * R, y, 0.5); }
    // 眠る太陽
    const r = R * 0.46 * (1 + 0.02 * Math.sin(t * 1.4) + this.pulse * 0.07), awake = Math.max(this.fv, Math.max(0, Math.min(1, (p - 0.35) / 0.6)));
    c.save(); c.rotate(t * 0.05); c.fillStyle = mix('#c98a4a', '#ffd873', 0.25 + p * 0.75); for (let i = 0; i < 12; i++) { c.rotate(TAU / 12); c.beginPath(); c.moveTo(-r * 0.13, -r * 0.95); c.quadraticCurveTo(0, -r * (1.16 + 0.12 * p + 0.03 * Math.sin(t * 3 + i)), r * 0.13, -r * 0.95); c.fill(); } c.restore();
    const face = c.createRadialGradient(-r * 0.25, -r * 0.3, r * 0.1, 0, 0, r); face.addColorStop(0, mix('#e8b06a', '#fff3c0', 0.2 + p * 0.8)); face.addColorStop(1, down ? '#c2513b' : mix('#a8643a', '#ffb93f', 0.2 + p * 0.8)); c.fillStyle = face; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
    c.strokeStyle = c.fillStyle = '#4a2330'; c.lineWidth = Math.max(2, r * 0.055); c.lineCap = 'round';
    for (const d of [-1, 1]) {
      const ex = d * r * 0.36, ey = -r * 0.05, blink = Math.sin(t * 0.9) > 0.985;
      if ((this.pulse > 0.45 && this.fv < 0.5) || down) { c.beginPath(); c.moveTo(ex - r * 0.1, ey - r * 0.08 * d); c.lineTo(ex + r * 0.1, ey + r * 0.0); c.moveTo(ex - r * 0.1, ey + r * 0.08 * d); c.lineTo(ex + r * 0.1, ey); c.stroke(); } else if (awake < 0.12 || blink) { c.beginPath(); c.arc(ex, ey - r * 0.04, r * 0.13, 0.25, Math.PI - 0.25); c.stroke(); } else { c.beginPath(); c.ellipse(ex, ey, r * 0.075, r * 0.15 * awake + r * 0.02, 0, 0, TAU); c.fill(); }
      c.globalAlpha = 0.35; c.fillStyle = '#ff6f5c'; c.beginPath(); c.arc(d * r * 0.56, r * 0.2, r * 0.13, 0, TAU); c.fill(); c.globalAlpha = 1; c.fillStyle = '#4a2330';
    }
    c.beginPath(); if (this.fv > 0.5) { c.arc(0, r * 0.14, r * (0.22 + this.pulse * 0.05), 0, Math.PI); c.closePath(); c.fillStyle = '#7a2436'; c.fill(); c.stroke(); } else if (awake > 0.5) { c.arc(0, r * 0.16, r * 0.2, 0.15, Math.PI - 0.15); c.stroke(); } else { c.ellipse(0, r * 0.3, r * 0.06, r * (0.04 + 0.03 * (1 + Math.sin(t * 1.4))), 0, 0, TAU); c.fill(); }
    if (awake < 0.12) { c.fillStyle = 'rgba(255,245,215,.85)'; for (let i = 0; i < 3; i++) { const k = (t * 0.28 + i / 3) % 1; c.globalAlpha = Math.sin(k * Math.PI) * 0.8; c.font = `700 ${Math.round(r * (0.16 + 0.14 * k))}px "Zen Maru Yoake", sans-serif`; c.textAlign = 'center'; c.fillText('z', r * (0.55 + 0.45 * k), -r * (0.45 + 0.65 * k)); } c.globalAlpha = 1; }
    c.restore();
  }

  crew(s, c, W, H, hor, dt, t) { // 仲間はランタンを持った小人。タップすると跳ねる
    const ps = Object.values(s.players).filter((p) => p.online).sort((a, b) => a.hue - b.hue), bots = s.rt.robots, n = ps.length + bots.length; if (!n) return;
    const gap = Math.min(84, (W - 20) / n), x0 = W / 2 - (gap * (n - 1)) / 2, base = hor + 26;
    ps.forEach((p, i) => {
      const x = x0 + i * gap, h = (this.hop[p.id] ??= { v: 0, taps: p.run.taps }); if (p.run.taps !== h.taps) { h.taps = p.run.taps; h.v = 1; } h.v = Math.max(0, h.v - dt * 1.6);
      const y = base - Math.abs(Math.sin(h.v * Math.PI * 3)) * 9 * Math.min(1, h.v * 2); c.globalAlpha = p.idle ? 0.45 : 1;
      c.fillStyle = HUES[p.hue]; c.beginPath(); c.moveTo(x - 9, y + 4); c.quadraticCurveTo(x - 9, y - 20, x, y - 24); c.quadraticCurveTo(x + 9, y - 20, x + 9, y + 4); c.fill();
      c.fillStyle = '#1a1433'; c.beginPath(); c.ellipse(x, y - 11, 5, 5.5, 0, 0, TAU); c.fill(); c.fillStyle = '#fff'; if (p.idle) { c.fillRect(x - 3.5, y - 11, 2.5, 1); c.fillRect(x + 1, y - 11, 2.5, 1); } else { c.fillRect(x - 3, y - 12.5, 2, 3); c.fillRect(x + 1.2, y - 12.5, 2, 3); }
      if (p.fish && !s.event && !s.beast.fight) { // 星つりの糸。空にうかぶ星がウキ
        const bite = p.fish.bite, big = p.fish.big, side = i - (n - 1) / 2 >= 0 ? 1 : -1, rx = x + side * 17, ry = y - 33, fx = Math.max(14, Math.min(W - 14, x + side * Math.min(46, gap * 0.45))), fy = Math.max((this.top || 0) + 30, hor * 0.42 + (i % 3) * 13) + Math.sin(t * (bite ? 22 : 1.3) + i) * (bite ? 4 : 5);
        c.lineCap = 'round'; c.strokeStyle = '#c99a64'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(x + side * 6, y - 8); c.quadraticCurveTo(x + side * 13, y - 24, rx, ry); c.stroke(); c.strokeStyle = bite ? '#ffe39a' : 'rgba(255,255,255,.5)'; c.lineWidth = bite ? 1.8 : 1; c.beginPath(); c.moveTo(rx, ry); c.quadraticCurveTo(rx + (bite ? 0 : side * 9), (ry + fy) / 2, fx, fy); c.stroke();
        c.fillStyle = bite ? (big ? '#ff9be8' : '#ffd75a') : '#cfd6ff'; if (bite) { c.shadowColor = c.fillStyle; c.shadowBlur = 16; } const q = bite ? (big ? 10 : 7) : 4; c.beginPath(); for (let k = 0; k < 10; k++) { const a = (k * Math.PI) / 5 - Math.PI / 2, z = k % 2 ? q * 0.45 : q; c.lineTo(fx + Math.cos(a) * z, fy + Math.sin(a) * z); } c.fill(); c.shadowBlur = 0;
        if (bite) { c.font = '700 22px "Zen Maru Yoake", sans-serif'; c.textAlign = 'center'; c.lineWidth = 5; c.strokeStyle = '#1b0f3a'; c.strokeText('!', x, y - 34); c.fillStyle = '#ffd75a'; c.fillText('!', x, y - 34); }
      }
      const lx = x + 13; c.fillStyle = RC[p.role]; c.shadowColor = RC[p.role]; c.shadowBlur = 9; c.beginPath(); c.arc(lx, y - 3 + Math.sin(t * 2 + i) * 1, 3.8, 0, TAU); c.fill(); c.shadowBlur = 0; c.strokeStyle = 'rgba(255,255,255,.5)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x + 8, y - 11); c.lineTo(lx, y - 7); c.stroke();
      if (p.id === net.pid || gap >= 58) { c.font = '600 11px "Zen Maru Yoake", sans-serif'; c.textAlign = 'center'; c.fillStyle = p.id === net.pid ? '#ffe39a' : 'rgba(255,255,255,.8)'; c.fillText(p.name.length > 6 ? p.name.slice(0, 6) + '…' : p.name, x, base + 21); } c.globalAlpha = 1;
      const b = this.say[p.id]; if (b) { b.t += dt; if (b.t > b.keep) delete this.say[p.id]; else { c.font = '700 13px "Zen Maru Yoake", sans-serif'; const w = c.measureText(b.text).width + 18, bx = Math.max(w / 2 + 4, Math.min(W - w / 2 - 4, x)), by = y - 48 - Math.min(1, b.t * 8) * 4; c.fillStyle = '#fff7e2'; c.beginPath(); c.roundRect(bx - w / 2, by - 13, w, 24, 12); c.fill(); c.beginPath(); c.moveTo(x - 5, by + 10); c.lineTo(x + 5, by + 10); c.lineTo(x, by + 17); c.fill(); c.fillStyle = '#33203f'; c.textAlign = 'center'; c.fillText(b.text, bx, by + 4); } }
    });
    bots.forEach((k, i) => { const x = x0 + (ps.length + i) * gap, y = base - Math.abs(Math.sin(t * 2.2 + i)) * 3; c.fillStyle = '#8b93b8'; c.beginPath(); c.roundRect(x - 9, y - 16, 18, 19, 5); c.fill(); c.fillStyle = RC[k]; c.fillRect(x - 5, y - 11, 3, 4); c.fillRect(x + 2, y - 11, 3, 4); c.strokeStyle = '#8b93b8'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(x, y - 16); c.lineTo(x, y - 22); c.stroke(); c.beginPath(); c.arc(x, y - 23, 2.4, 0, TAU); c.fill(); if (gap >= 40) { c.font = '600 11px "Zen Maru Yoake", sans-serif'; c.textAlign = 'center'; c.fillStyle = 'rgba(255,255,255,.55)'; c.fillText('助手', x, base + 21); } });
  }

  beast(s, c, x, y, R, t) { // 太陽を飲みこもうとする影。弱るほど小さくなり、太陽が見えてくる
    const f = s.beast.fight; this.bv = (this.bv || 0) + ((f ? 1 : 0) - (this.bv || 0)) * 0.08; if (this.bv < 0.02) return;
    if (f) { const hp = Math.max(0, f.hp / f.max); this.bh = (this.bh ?? hp) + (hp - (this.bh ?? hp)) * 0.1; this.bw = f.weak; this.bk = beastForm(f); this.bhd = f.heads; } const k = this.bv, col = RC[this.bw || 'ore'], S = R * (0.42 + 0.72 * (this.bh ?? 1)) * (f?.id === 'lord' ? 1.25 : 1) * k * (1 - this.pulse * 0.06);
    const K = this.bk, SH = { shade: '#07051a', rock: '#2a2233', wind: '#0c2238', tri: '#160a24' }[K] || '#07051a';
    const head = (hx, hy, S, col, shut) => {
      c.save(); c.translate(hx, hy); c.globalAlpha = 0.94 * k; c.fillStyle = SH; c.beginPath();
      if (K === 'rock') { for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU + 0.2, w = S * (i % 2 ? 0.86 : 1.02); c.lineTo(Math.cos(a) * w, Math.sin(a) * w * 0.92); } } else { const sp = K === 'wind' ? 5 : 2, am = K === 'wind' ? 0.13 : 0.07; for (let i = 0; i <= 72; i++) { const a = (i / 72) * TAU, w = S * (0.9 + am * Math.sin(a * 9 + t * sp) + 0.05 * Math.sin(a * 5 - t * 3)); c.lineTo(Math.cos(a) * w, Math.sin(a) * w * 0.9); } } c.fill();
      if (K === 'rock') { c.strokeStyle = '#4b3f5c'; c.lineWidth = S * 0.03; for (const [a, b, d, e] of [[-0.6, 0.5, -0.2, 0.7], [0.3, -0.75, 0.6, -0.5], [0.45, 0.6, 0.75, 0.3]]) { c.beginPath(); c.moveTo(a * S, b * S); c.lineTo((a + d) * 0.5 * S + S * 0.06, (b + e) * 0.5 * S); c.lineTo(d * S, e * S); c.stroke(); } c.fillStyle = SH; }
      for (const d of [-1, 1]) { c.beginPath(); c.moveTo(d * S * 0.3, -S * 0.7); c.quadraticCurveTo(d * S * 0.62, -S * 0.95, d * S * 0.6, -S * 1.32); c.quadraticCurveTo(d * S * 1.02, -S * 1.0, d * S * 0.74, -S * 0.45); c.fill(); }
      c.globalAlpha = k * (shut ? 0.35 : 1); c.fillStyle = col; c.shadowColor = col; c.shadowBlur = 24; const hurt = this.pulse > 0.5 || shut ? 0.3 : 1;
      for (const d of [-1, 1]) { c.beginPath(); c.ellipse(d * S * 0.34, -S * 0.12, S * 0.17, S * (0.08 + Math.abs(Math.sin(t * 1.3)) * 0.03) * hurt, d * 0.38, 0, TAU); c.fill(); } c.shadowBlur = 0;
      c.strokeStyle = col; c.lineWidth = Math.max(2, S * 0.035); c.lineJoin = 'round'; c.beginPath(); for (let i = 0; i <= 8; i++) c.lineTo((i / 8 - 0.5) * S * 0.9, S * (0.32 + (i % 2) * 0.1)); c.stroke(); c.restore();
    };
    const sway = Math.sin(t * 1.1) * R * (K === 'wind' ? 0.22 : 0.05);
    if (K === 'tri' && this.bhd) { const L = R * 0.56 * k; head(x - R * 0.68, y + R * 0.12, L, RC.ore, this.bhd.ore <= 0); head(x + R * 0.68, y + R * 0.12, L, RC.know, this.bhd.know <= 0); head(x, y - R * 0.22, L * 1.12, RC.parts, this.bhd.parts <= 0); } else head(x + sway, y, S, K === 'rock' ? '#ffcf6b' : col, false);
  }
}
