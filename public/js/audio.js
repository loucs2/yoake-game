// 効果音と音楽。音のファイルは使わず、その場で合成する
import { store } from './net.js';
export const snd = { fx: store.get('yoake.fx', true), music: store.get('yoake.music', true), show: store.get('yoake.show', true), vib: store.get('yoake.vib', true), lit: 0, fever: false };
let ctx = null, out, mus, next = 0, step = 0;
export function wakeAudio() {
  if (!ctx) {
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    ctx = new A(); out = ctx.createDynamicsCompressor(); out.connect(ctx.destination);
    mus = ctx.createGain(); mus.gain.value = 0.5;
    const d = ctx.createDelay(1), g = ctx.createGain(); d.delayTime.value = 0.42; g.gain.value = 0.35; mus.connect(out); mus.connect(d); d.connect(g); g.connect(d); g.connect(out);
    setInterval(music, 200);
  }
  if (ctx.state === 'suspended') ctx.resume();
}
function tone(f, t = 0, len = 0.12, vol = 0.12, type = 'sine', to = null, dest = out) {
  const o = ctx.createOscillator(), g = ctx.createGain(), at = ctx.currentTime + t;
  o.type = type; o.frequency.setValueAtTime(f, at); if (to) o.frequency.exponentialRampToValueAtTime(to, at + len);
  g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(vol, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
  o.connect(g); g.connect(dest); o.start(at); o.stop(at + len + 0.02);
}
function noise(len = 0.2, vol = 0.1, f = 1200, t = 0) {
  const n = Math.floor(ctx.sampleRate * len), b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
  const s = ctx.createBufferSource(), g = ctx.createGain(), q = ctx.createBiquadFilter(); q.type = 'bandpass'; q.frequency.value = f; g.gain.value = vol;
  s.buffer = b; s.connect(q); q.connect(g); g.connect(out); s.start(ctx.currentTime + t);
}
const P = [261.6, 293.7, 329.6, 392, 440, 523.3, 587.3, 659.3, 784, 880, 1046.5];
let lastTap = 0, lastCoin = 0, coinN = 0;
const SCALE = [0, 2, 4, 7, 9]; // 続けるほど音が上がる(どの高さでも曲に合う5音)
const up5 = (n) => Math.pow(2, (SCALE[n % 5] + 12 * Math.floor(n / 5)) / 12);
const S = {
  tap(role, hot = 0, combo = 0) { const n = performance.now(); if (n - lastTap < 55) return; lastTap = n; const r = up5(Math.min(9, Math.floor(combo / 12))) * (1 + Math.random() * 0.03 + hot * 0.06); if (snd.fever) tone(1046 * up5(Math.floor(Math.random() * 5)), 0, 0.1, 0.035, 'sine'); if (role === 'parts') { tone(520 * r, 0, 0.06, 0.07, 'square', 400); } else if (role === 'know') tone(880 * r, 0, 0.1, 0.07, 'sine', 990); else { tone(190 * r, 0, 0.07, 0.13, 'triangle', 90); noise(0.04, 0.05, 2600); } },
  crit() { tone(784, 0, 0.1, 0.1, 'triangle'); tone(1175, 0.06, 0.18, 0.1, 'triangle'); },
  buy(n = 0) { const f = 330 * up5(Math.min(12, n)); tone(f, 0, 0.09, 0.11, 'triangle', f * 1.5); tone(f * 2, 0.03, 0.12, 0.04, 'sine'); },
  coin() { const n = performance.now(); if (n - lastCoin < 42) return; coinN = n - lastCoin > 400 ? 0 : Math.min(12, coinN + 1); lastCoin = n; tone(880 * up5(coinN % 10), 0, 0.09, 0.05, 'sine'); },
  combo(k) { [0, 1, 2, 4].forEach((i, j) => tone(523 * up5(i + Math.min(5, k)), j * 0.045, 0.16, 0.08, 'triangle')); },
  bigcrit() { tone(98, 0, 0.35, 0.24, 'sine', 45); [0, 2, 4, 5, 7].forEach((i, k) => tone(784 * up5(i), k * 0.04, 0.3, 0.08, 'triangle')); noise(0.4, 0.06, 4200); },
  chest(l) { tone(392 * up5(l * 2), 0, 0.2, 0.12, 'triangle'); tone(784 * up5(l * 2), 0.05, 0.24, 0.07, 'sine'); noise(0.08, 0.05, 900 + l * 900); },
  prize(l) { for (let i = 0; i < 4 + l * 3; i++) tone(523 * up5(i), i * 0.05, 0.35, 0.08, 'triangle'); if (l > 1) { tone(65, 0, 0.8, 0.25, 'sine', 38); noise(0.9, 0.05, 5200, 0.1); } },
  fever() { tone(130, 0, 0.6, 0.16, 'sawtooth', 780); for (let i = 0; i < 12; i++) tone(523 * up5(i), 0.25 + i * 0.04, 0.3, 0.07, 'triangle'); tone(60, 0.5, 0.7, 0.28, 'sine', 36); noise(0.8, 0.06, 5000, 0.5); },
  mile() { [0, 2, 4, 7].forEach((i, k) => tone(P[i + 3] || 800, k * 0.05, 0.16, 0.09, 'triangle')); },
  up() { [0, 3, 5].forEach((i, k) => tone(P[i + 3], k * 0.06, 0.2, 0.1, 'sine')); },
  pour() { tone(240, 0, 0.12, 0.08, 'sine', 420); },
  no() { tone(140, 0, 0.1, 0.09, 'square', 110); },
  step() { [0, 2, 4, 5, 7].forEach((i, k) => tone(P[i + 1], k * 0.08, 0.4, 0.11, 'triangle')); },
  section() { [[0, 3, 5], [2, 4, 7], [3, 5, 8], [5, 7, 10]].forEach((c, k) => c.forEach((i) => tone(P[i], k * 0.24, 0.8, 0.09, 'triangle'))); noise(1.2, 0.03, 5000, 0.7); },
  skill(n) { for (let i = 0; i < 4; i++) tone(P[i * 2 + (n || 1) - 1], i * 0.05, 0.25, 0.09, 'sawtooth'); noise(0.3, 0.05, 1800); },
  triple() { for (let i = 0; i < 10; i++) tone(P[i], i * 0.045, 0.5, 0.08, 'triangle'); tone(65, 0, 0.7, 0.25, 'sine', 40); },
  alert() { [0, 0.18].forEach((t) => { tone(587, t, 0.14, 0.12, 'triangle'); tone(880, t + 0.07, 0.16, 0.1, 'triangle'); }); },
  beat(k) { tone(k ? 1046 : 523, 0, 0.09, 0.14, 'square'); },
  hit() { tone(990 + Math.random() * 300, 0, 0.12, 0.1, 'triangle', 1600); },
  win() { [0, 2, 4, 7, 9].forEach((i, k) => tone(P[i + 1], k * 0.09, 0.45, 0.11, 'triangle')); },
  lose() { tone(330, 0, 0.3, 0.09, 'triangle', 220); },
  beast() { tone(70, 0, 1.1, 0.28, 'sawtooth', 38); noise(0.9, 0.07, 300); },
  over() { for (let i = 0; i < 4; i++) tone(i % 2 ? 330 : 440, i * 0.16, 0.15, 0.12, 'square'); },
  recast() { tone(90, 0, 1, 0.25, 'sawtooth', 500); noise(1, 0.09, 700); },
  dawn() { P.forEach((f, i) => tone(f, i * 0.16, 1.8, 0.07, 'triangle')); [130.8, 196, 261.6].forEach((f) => tone(f, 0, 4, 0.08, 'sine')); },
  stamp() { tone(660, 0, 0.08, 0.08, 'sine', 990); },
};
export function sfx(k, ...a) { if (ctx && snd.fx && ctx.state === 'running') S[k]?.(...a); }
function music() { // 装置が直るほど音数が増えるオルゴール
  if (!snd.music || document.visibilityState !== 'visible' || ctx.state !== 'running') { next = 0; return; }
  if (!next || next < ctx.currentTime) next = ctx.currentTime + 0.1;
  while (next < ctx.currentTime + 0.5) {
    const bar = Math.floor(step / 16) % 4, i = step % 16, t = next - ctx.currentTime, roots = [130.8, 110, 87.3, 98];
    if (i === 0) { tone(roots[bar], t, 3.6, 0.05, 'sine', null, mus); tone(roots[bar] * 1.5, t, 3.4, 0.025, 'sine', null, mus); }
    if (snd.fever) { if (i % 4 === 0) tone(105, t, 0.14, 0.16, 'sine', 42, mus); if (i % 4 === 2) tone(P[[0, 2, 4, 5][bar] + 3], t, 0.12, 0.03, 'square', null, mus); }
    const den = snd.fever ? 0.75 : 0.16 + snd.lit * 0.4;
    if (Math.random() < den * (i % 4 === 0 ? 1.6 : i % 2 ? 0.5 : 1)) { const c = [[0, 2, 4, 5], [1, 2, 4, 6], [0, 3, 4, 5], [1, 3, 5, 6]][bar]; tone(P[c[Math.floor(Math.random() * 4)] + (Math.random() < 0.3 ? 4 : 0)] || 880, t, 1.4, 0.032, 'triangle', null, mus); }
    step++; next += snd.fever ? 0.15 : 0.27;
  }
}
export const setSnd = (k, v) => { snd[k] = v; store.set('yoake.' + k, v); };
