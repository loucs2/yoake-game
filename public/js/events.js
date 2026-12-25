// 連打ではない全員イベントの画面: 影ねずみ・灯りの暗号・圧力弁
import { h, set, cls, css } from './ui.js';
import { net, act } from './net.js';
import { pressure } from '/shared/puzzle.js';
import { sfx } from './audio.js';
import { buzz } from './juice.js';
export const MOUSE = '<svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="16" cy="20" r="11" fill="#8d86c9"/><circle cx="48" cy="20" r="11" fill="#8d86c9"/><circle cx="16" cy="20" r="6" fill="#ffb3c7"/><circle cx="48" cy="20" r="6" fill="#ffb3c7"/><ellipse cx="32" cy="38" rx="21" ry="19" fill="#6f67b5"/><circle cx="24" cy="35" r="4.5" fill="#ffe39a"/><circle cx="40" cy="35" r="4.5" fill="#ffe39a"/><circle cx="24" cy="35" r="2" fill="#1b0f3a"/><circle cx="40" cy="35" r="2" fill="#1b0f3a"/><circle cx="32" cy="45" r="3" fill="#ffb3c7"/></svg>';
export const CAT = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M10 6l14 12H40L54 6v26H10z" fill="#ffb45e"/><ellipse cx="32" cy="36" rx="23" ry="20" fill="#ffb45e"/><path d="M19 33q5-6 10 0M35 33q5-6 10 0" stroke="#40204a" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M32 41l-3-3h6zM32 41v4M32 45q-4 4-7 0M32 45q4 4 7 0" stroke="#40204a" stroke-width="2" fill="#ff7d95"/><path d="M4 38l11 2M4 46l11-2M60 38l-11 2M60 46l-11-2" stroke="#fff3cf" stroke-width="2"/></svg>';
const LAMP = ['赤', '青', '黄', '緑'], MARK = ['●', '◆', '▲', '■'];
const lag = () => Math.round(Math.min(200, Math.max(0, net.rtt / 2)));
export const EV = {
  mole: {
    name: '影ねずみ', build(o) { o.done = {}; return h('div.moles', {}, o.b = Array.from({ length: 9 }, (_, i) => h('button.evb.hole', { 'data-i': i, 'aria-label': '穴' + (i + 1), onclick: () => { const e = net.s.event, t = net.now() - e.start, j = e.m?.findIndex((x, k) => x[1] === i && !(k in e.hit) && !o.done[k] && t >= x[0] && t < x[0] + e.stay + 250) ?? -1; if (j < 0) return; o.done[j] = 1; act('hit', { j }); if (e.m[j][2]) { sfx('no'); buzz([30, 30]); cls(o.b[i], 'oops', true); setTimeout(() => cls(o.b[i], 'oops', false), 400); } else { sfx('hit'); buzz(12); } } }, h('span')))); },
    tick(o, e, t) { const up = Array(9).fill(-1); e.m.forEach((x, j) => { if (!(j in e.hit) && !o.done[j] && t >= x[0] && t < x[0] + e.stay) up[x[1]] = j; }); up.forEach((j, i) => { const b = o.b[i], sp = b.firstChild, k = j < 0 ? '' : e.m[j][2] ? 'cat' : 'mouse'; if (b._k !== k) { b._k = k; if (k) sp.innerHTML = k === 'cat' ? CAT : MOUSE; cls(b, 'up', !!k); b.dataset.k = k; } }); },
    text: (e, pre, left) => [pre ? `影ねずみが来る! ${left}秒前` : `影ねずみ ${e.got}/${e.goal}匹`, pre ? 'ねずみだけを押そう。猫は押さないで!' : `ねずみを押す。猫を押すと1匹もどる ・ あと${left}秒`, e.got / e.goal],
  },
  code: {
    name: '灯りの暗号', build(o) { o.seq = -1; return h('div.codeb', {}, o.d = h('div.cd'), h('div.lampg', {}, o.b = LAMP.map((n, i) => h('button.evb.cl.c' + i, { 'aria-label': n, onclick: () => { const e = net.s.event, t = net.now() - e.start, r = e.r?.findIndex((x) => t >= x.go && t <= x.to) ?? -1; if (r < 0) { sfx('no'); return; } if ((e.pos[net.pid]?.[r] ?? 0) < 0) return; act('hit', { k: i }); sfx('buy', i * 3); cls(o.b[i], 'on', true); setTimeout(() => cls(o.b[i], 'on', false), 180); } }, MARK[i])))); },
    round(e, t) { let i = e.r.findIndex((x) => t <= x.to + 500); return i < 0 ? e.r.length - 1 : i; },
    tick(o, e, t) { const i = this.round(e, t), r = e.r[i], q = Math.floor((t - r.at) / e.step), show = t >= r.at && t < r.go, k = show && (t - r.at) % e.step < 460 ? r.k[q] : -1; o.b.forEach((b, j) => { if (show || k >= 0) cls(b, 'on', j === k); cls(b, 'wait', t < r.go); }); if (show && k >= 0 && o.seq !== i * 10 + q) { o.seq = i * 10 + q; sfx('buy', k * 3); } if (o.sh && !show) o.b.forEach((b) => cls(b, 'on', false)); o.sh = show; const p = e.pos[net.pid]?.[i] ?? 0, n = r.k.length, key = [i, p, n].join(); if (o.k !== key) { o.k = key; o.d.replaceChildren(...r.k.map((_, j) => h('i' + (p < 0 ? (j < -1 - p ? '.ok' : '.ng') : j < p ? '.ok' : '')))); } },
    text(e, pre, left, t) { if (pre) return [`灯りの暗号 ${left}秒前`, '光った順番を覚えて、同じ順に押そう', 0]; const i = this.round(e, t), r = e.r[i], p = e.pos[net.pid]?.[i] ?? 0; return [`灯りの暗号 ${i + 1}/${e.r.length}問目`, t < r.go ? 'よく見て! 順番を覚えよう' : p < 0 ? 'まちがえた…次の問題をがんばろう' : p >= r.k.length ? '正解! 仲間を待っている' : `同じ順に押そう ・ あと${Math.max(0, Math.ceil((r.to - t) / 1000))}秒`, i / e.r.length]; },
  },
  valve: {
    name: '圧力弁', build(o) { return h('div.valve', {}, h('div.vg', {}, o.f = h('i.vf'), h('i.vl'), o.p = h('b'), o.who = h('div.vw')), o.b = h('button.evb.pri', { id: 'valve-stop', onclick: () => { const e = net.s.event; if (!e || net.now() < e.start + e.rs || e.pop !== null || net.pid in e.lock) return; act('hit', { lag: lag() }); buzz(20); } }, '止める')); },
    tick(o, e, t) { const x = e.pop !== null ? e.pop : Math.min(100, pressure(t - e.rs)); css(o.f, 'height', x + '%'); set(o.p, Math.floor(x)); cls(o.p.parentNode, 'burst', e.pop !== null && e.burst); cls(o.p.parentNode, 'hot', x > 35); const k = JSON.stringify(e.lock); if (o.k !== k) { o.k = k; o.who.replaceChildren(...Object.entries(e.lock).map(([id, v]) => h('span', { style: `bottom:${Math.min(92, v)}%`, text: `${net.s.players[id]?.name || ''} ${v}` }))); } const mine = net.pid in e.lock; set(o.b, e.pop !== null ? (e.burst && !mine ? '間に合わなかった' : '次へ…') : mine ? `${e.lock[net.pid]}で止めた!` : '止める'); cls(o.b, 'did', mine || e.pop !== null); },
    text: (e, pre, left) => [pre ? `圧力弁 ${left}秒前` : `圧力弁 ${e.i + 1}/3回目`, pre ? '破裂する前に「止める」。高いほど得' : e.pop !== null ? (e.burst ? `${e.pop}で破裂した!` : '全員が止めた!') : '35を過ぎたら、いつ破裂するかわからない', e.i / 3],
  },
};
