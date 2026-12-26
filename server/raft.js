// よあけいかだ(だべりながら釣るゲーム)の進行。計算はすべてここで行う
import { SEAS, CATCH, CATCHES, poolOf, GOOD, HATS, SKIES, VAL, HP, KIRA, DOZE, AWAY, COST, SAIL, statsOf, paceOf, wants, shadowAt, RSTAMPS } from '../shared/raft.js';
import { TALKS, TALK_SEC } from '../shared/talk.js';
import { cleanName } from './engine.js';

const BOX_SEC = 45;
const okd = { ok: true }, no = (err) => ({ ok: false, err });
const DISH = [(a, b) => `${a}と${b}のみそ煮こみ`, (a, b) => `${a}のせ ${b}カレー`, (a, b) => `${b}入り ${a}スープ`, (a, b) => `${a}の${b}風いため`, (a, b) => `季節の${a} 〜${b}をそえて〜`, (a, b) => `${a}と${b}の闇なべ`];
const fresh = (n) => ({ night: n, sea: 0, own: {}, shell: 0, shadows: [], sn: 0, boss: null, box: null, sky: null, dish: null, pot: [], potAt: 0, nextEv: 75, evBag: [], dawn: null, canBuyAt: 0, startSec: 0 });

export class Raft {
  constructor(s) { this.s = s; this.fx = []; this.st = statsOf(s.own, s.night); }
  static create(id, code, now, seed = 1) { return new Raft({ v: 1, kind: 'raft', id, code, inv: id.slice(0, 8), createdAt: now, seed: seed >>> 0 || 1, last: now, time: 0, load: 1, players: {}, dex: {}, chat: [], chatN: 0, talk: null, talkBag: [], crown: null, race: { end: 240, best: null }, log: [], total: 0, count: 0, ...fresh(1) }); }
  static load(s) { for (const p of Object.values(s.players)) { p.online = false; p.line = null; p.got = null; } s.shadows = []; return new Raft(s); }
  save() { return JSON.stringify(this.s); }
  rnd() { let t = (this.s.seed = (this.s.seed + 0x6d2b79f5) >>> 0); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  pick(a) { return a[Math.floor(this.rnd() * a.length)]; }
  bag(k, all) { if (!this.s[k].length) { const a = [...all]; while (a.length) this.s[k].push(a.splice(Math.floor(this.rnd() * a.length), 1)[0]); } return this.s[k].pop(); } // 全部出るまで同じ物を出さない
  emit(k, d = {}, to = null) { this.fx.push({ to, k, ...d }); if (this.fx.length > 400) this.fx.splice(0, 200); }
  log(text) { const l = this.s.log; l.push({ i: (l.at(-1)?.i || 0) + 1, text }); if (l.length > 20) l.shift(); }

  // ---- 人 ----
  addPlayer(id, token, name, now) {
    const used = new Set(this.members().map((p) => p.hue)), hue = [...Array(9).keys()].find((h) => !used.has(h)) ?? 0;
    this.log(`${name}が乗ってきた`);
    return (this.s.players[id] = { id, token, name, hue, online: false, gone: false, act: now, seen: now, joined: now, line: null, got: null, castAt: now + 3000, n: 0, help: 0, best: null, hat: null, hats: [], quota: 12, qAt: now, say: [] });
  }
  members() { return Object.values(this.s.players).filter((p) => !p.gone); }
  here() { return this.members().filter((p) => p.online); }
  setOnline(id, on, now) { const p = this.s.players[id]; if (!p || p.online === on) return; p.online = on; if (on) { p.act = now; p.castAt = now + 3000; } else { p.seen = now; this.freeLine(p); } }
  refresh() { /* 本体側と同じ呼び出し口 */ }
  awake(p, now) { return p.online && now - p.act < DOZE; }
  pace() { return paceOf(this.s.sea, this.st); }
  earn(v) { const s = this.s; v = Math.max(1, Math.round(v)); s.shell += v; s.total += v; return v; }
  buff() { return this.s.dish && this.s.time < this.s.dish.end ? 1.5 : 1; }

  // ---- 進行 ----
  tick(now) {
    const s = this.s, gap = Math.max(0, (now - s.last) / 1000); s.last = Math.max(s.last, now); if (!gap) return;
    if (gap > 10) { const v = Math.floor(SEAS[s.sea].base * this.st.val * this.st.auto * Math.min(gap, 7200) * 0.5); if (v) { this.earn(v); if (gap > 120) this.emit('welcome', { v, sec: Math.round(gap) }); } for (const p of this.members()) if (p.line) this.freeLine(p); s.shadows = []; return; } // 留守の間
    s.time += gap; const here = this.here(), on = here.filter((p) => this.awake(p, now)).length;
    s.load += (Math.max(1, on) - s.load) * Math.min(1, gap / 20);
    this.frac = (this.frac || 0) + SEAS[s.sea].base * this.st.val * this.st.auto * this.buff() * gap; if (this.frac >= 1) { const v = Math.floor(this.frac); this.frac -= v; s.shell += v; s.total += v; }
    if (!here.length) return;
    this.shadows(now); for (const p of here) this.fish(p, now, gap);
    this.events(now, gap, here); this.table(now, here); this.idleBuy(now, here);
  }
  shadows(now) {
    const s = this.s, many = s.sky?.k === 'many', want = Math.round((4 + Math.min(6, s.load)) * (many ? 2 : 1));
    s.shadows = s.shadows.filter((h) => { if (h.by) return true; const x = shadowAt(h, now)[0]; return h.v > 0 ? x < 1.1 : x > -0.1; });
    if (s.shadows.length >= want || (this.spawnAt || 0) > now) return; this.spawnAt = now + (many ? 350 : 900);
    const l = this.st.luck * (s.sky?.k === 'big' ? 2.5 : 1), r = this.rnd(), z = r < 0.09 * l ? 2 : r < 0.09 * l + 0.3 ? 1 : 0, left = this.rnd() < 0.5, x0 = s.sn < 5 ? 0.2 + this.rnd() * 0.6 : left ? -0.08 : 1.08;
    s.shadows.push({ i: ++s.sn, z, x: x0, y: 0.12 + this.rnd() * 0.8, v: (left ? 1 : -1) * (0.022 + this.rnd() * 0.022), at: now, by: null });
  }
  freeLine(p) { const h = p.line && this.s.shadows.find((x) => x.i === p.line.i); if (h) this.s.shadows.splice(this.s.shadows.indexOf(h), 1); p.line = null; }
  cast(p, now, x, y, h) {
    const l = (p.line = { x, y, at: now, i: null, z: 0, bite: 0, hp: 0, max: 0, help: {} });
    if (h) { h.by = p.id; [h.x, h.y] = shadowAt(h, now); h.at = now; l.i = h.i; l.z = h.z; l.bite = now + (1600 + this.rnd() * 1800) * this.st.bite; }
    else { const r = this.rnd(); l.z = r < 0.07 * this.st.luck ? 2 : r < 0.35 ? 1 : 0; l.bite = now + (18000 + this.rnd() * 16000) * this.st.bite; }
  }
  fish(p, now, dt) {
    const l = p.line; if (p.got && now - p.got.at > 6000) p.got = null;
    if (!l) { if (now >= p.castAt) this.cast(p, now, 0.12 + this.rnd() * 0.76, 0.25 + this.rnd() * 0.5, null); return; }
    if (!l.max) { if (now < l.bite) return; l.max = l.hp = HP[l.z]; l.at = now; l.kira = this.rnd() < (this.s.sky?.k === 'kira' ? 0.35 : 0.04); this.emit('bite', { z: l.z }, p.id); return; }
    if (now - l.at > 10000) { l.hp -= dt * 1.2; if (l.hp <= 0) this.land(p, now); } // 手がはなせない時は、竿が自分で引く
  }
  land(p, now) {
    const s = this.s, l = p.line, x = this.rare(poolOf(s.sea, l.z)), size = 0.6 + this.rnd() ** 2 * 1.4, cm = Math.max(1, Math.round(x.cm * size)), help = Object.keys(l.help), first = !s.dex[x.id], self = !!l.self;
    const v = this.earn(SEAS[s.sea].base * this.st.val * this.buff() * VAL[l.z] * (0.8 + size * 0.2) * (l.kira ? KIRA : 1) * (self ? 1 : 0.6) * (1 + help.length * 0.25) / s.load ** 0.9);
    this.freeLine(p); p.n++; s.count++; p.got = { id: x.id, cm, kira: !!l.kira, at: now, first }; p.castAt = now + (now - p.act < AWAY ? 9000 : 3500);
    const d = (s.dex[x.id] ??= { n: 0, cm: 0, by: '', k: 0 }); d.n++; if (l.kira) d.k++; let rec = false; if (cm > d.cm) { rec = !first; d.cm = cm; d.by = p.name; }
    if (first) { const b = this.earn(this.pace() * 12); this.log(`${p.name}が「${x.name}」をはじめて釣った`); this.emit('first', { id: x.id, who: p.id, v: b }); }
    if (!s.race.best || cm > s.race.best.cm) s.race.best = { cm, pid: p.id, id: x.id }; if (!p.best || cm > p.best.cm) p.best = { cm, id: x.id };
    this.emit('land', { who: p.id, id: x.id, cm, v, kira: !!l.kira, z: l.z, first, rec, x: l.x, y: l.y, help });
    if (l.z === 2 && this.rnd() < 0.3) this.giveHat(p);
    if (this.st.pot) { s.pot.push(x.name); if (s.pot.length >= 5 + Math.round(s.load) && s.time - s.potAt > 70) this.cook(); }
  }
  rare(a) { const w = a.map((_, i) => 1 / (1 + i) ** 1.4); let r = this.rnd() * w.reduce((x, y) => x + y, 0); return a[w.findIndex((v) => (r -= v) <= 0)] || a[0]; } // 表の後ろの物ほど珍しい
  giveHat(p) { const left = HATS.filter(([k]) => !p.hats.includes(k)); if (!left.length) return; const [k, name] = this.pick(left); p.hats.push(k); p.hat = k; this.log(`${p.name}が「${name}」を拾った`); this.emit('hat', { who: p.id, name }); }
  cook() {
    const s = this.s, a = s.pot.at(-1), b = s.pot.slice(0, -1).reverse().find((x) => x !== a) || '海水', name = this.pick(DISH)(a, b);
    s.pot = []; s.potAt = s.time; s.dish = { name, stars: 1 + Math.floor(this.rnd() * 5), end: s.time + 45, n: (s.dish?.n || 0) + 1, ate: {} }; this.log(`できた:「${name}」`); this.emit('dish', { name, stars: s.dish.stars });
  }

  // ---- ときどき起こること ----
  events(now, dt, here) {
    const s = this.s, b = s.boss;
    if (b) { b.hp -= (b.max / (b.sun ? 80 : 55)) * dt; if (b.hp <= 0) this.bossUp(now); return; }
    if (s.dawn) return;
    if (s.box && s.time > s.box.end) this.openBox(null);
    if (s.sky && s.time > s.sky.end) s.sky = null;
    if (s.time < s.nextEv) return;
    s.nextEv = s.time + 85 + this.rnd() * 40; const k = this.bag('evBag', ['boss', 'box', 'sky', 'box', 'boss', 'sky']);
    if (k === 'box') { s.box = { x: 0.2 + this.rnd() * 0.6, y: 0.2 + this.rnd() * 0.5, end: s.time + BOX_SEC }; this.emit('box'); }
    else if (k === 'sky') { const t = this.pick(Object.keys(SKIES)); s.sky = { k: t, end: s.time + 50 }; this.log(SKIES[t].name); this.emit('sky', { t }); }
    else this.startBoss(poolOf(s.sea, 3)[0], (18 + 12 * here.length), false);
  }
  startBoss(x, hp, sun) { this.s.boss = { hp, max: hp, sun, by: {}, id: x.id }; this.emit('boss', { sun }); }
  bossUp(now) {
    const s = this.s, b = s.boss, x = CATCHES[b.id]; s.boss = null; const size = 0.7 + this.rnd() * 0.9, cm = Math.round(x.cm * (b.sun ? 1 : size)), first = !s.dex[x.id], v = this.earn(this.pace() * 45), d = (s.dex[x.id] ??= { n: 0, cm: 0, by: '', k: 0 }); d.n++; if (cm > d.cm) { d.cm = cm; d.by = 'みんな'; }
    this.log(b.sun ? 'みんなで太陽を釣り上げた。朝だ' : `みんなで「${x.name}」を釣り上げた`); this.emit('bossUp', { id: x.id, cm, v, first, sun: b.sun });
    if (b.sun) { s.dawn = { at: now, sec: Math.round(s.time - s.startSec), n: s.count, dex: Object.keys(s.dex).length }; this.emit('dawn'); }
  }
  openBox(p) {
    const s = this.s; s.box = null; const v = this.earn(this.pace() * (p ? 22 : 12)); this.emit('boxUp', { who: p?.id || null, v });
    if (p) { this.log(`${p.name}が流れてきた箱を開けた`); if (this.rnd() < 0.45) this.giveHat(p); }
  }
  table(now, here) { // だべり台と、大きさくらべ
    const s = this.s; if (!s.talk || s.time > s.talk.end) this.newTalk();
    if (s.time > s.race.end) { const b = s.race.best; if (b && here.length > 1) { const same = s.crown?.pid === b.pid; s.crown = { ...b }; this.log(`大きさくらべ: ${s.players[b.pid]?.name ?? ''}の「${CATCHES[b.id].name}」`); this.emit('crown', { who: b.pid, id: b.id, cm: b.cm, same }); } s.race = { end: s.time + 240, best: null }; }
  }
  newTalk() { const s = this.s, t = TALKS[this.bag('talkBag', TALKS.map((_, i) => i))]; s.talk = { ...t, n: (s.talk?.n || 0) + 1, end: s.time + TALK_SEC, ans: {}, paid: false }; }
  idleBuy(now, here) { // だれも買わない時は、そのうち勝手に進む
    const s = this.s; if (s.dawn || s.boss?.sun) return; const w = wants(s), g = w.length ? w.reduce((a, b) => (COST[a.id] < COST[b.id] ? a : b)) : null, cost = g ? COST[g.id] : SAIL[s.sea];
    if (s.shell < cost) { s.canBuyAt = 0; return; } if (!s.canBuyAt) s.canBuyAt = s.time; const wait = here.some((p) => now - p.act < AWAY) ? 90 : 12;
    if (s.time - s.canBuyAt >= wait) { if (g) this.buy(null, g.id); else this.sail(null); }
  }
  buy(p, id) {
    const s = this.s, g = Object.hasOwn(GOOD, id) ? GOOD[id] : null; if (!g || s.own[id] || !wants(s).includes(g)) return no('bad'); if (s.shell < COST[id]) return no('short');
    s.shell -= COST[id]; s.own[id] = 1; s.canBuyAt = 0; this.st = statsOf(s.own, s.night); this.log(`${p ? p.name : '猫'}が「${g.name}」を買った`); this.emit('buy', { id, who: p?.id || null }); return okd;
  }
  sail(p) {
    const s = this.s; if (wants(s).length || s.boss?.sun || s.dawn) return no('bad'); if (s.shell < SAIL[s.sea]) return no('short'); s.shell -= SAIL[s.sea]; s.canBuyAt = 0; for (const q of this.members()) if (q.line) this.freeLine(q);
    if (s.sea === SEAS.length - 1) { s.sky = s.box = null; this.startBoss(CATCH.at(-1), 50 + 25 * this.here().length, true); return okd; }
    s.sea++; s.shadows = []; s.box = s.sky = null; s.boss = null; s.nextEv = s.time + 50; this.log(`${p ? p.name + 'が帆を上げた。' : ''}「${SEAS[s.sea].name}」に着いた`); this.emit('sail', { sea: s.sea }); return okd;
  }

  // ---- 命令 ----
  act(pid, m, now) {
    const p = this.s.players[pid]; if (!p || p.gone) return no('bad'); const f = Object.hasOwn(ACTS, m.a) ? ACTS[m.a] : null; if (!f) return no('unknown');
    if (m.a !== 'here') p.act = now; return f(this, p, m, now) || okd;
  }
  view() {
    const s = this.s, d = { kind: 'raft', code: s.code, inv: s.inv, night: s.night, sea: s.sea, own: s.own, shell: Math.floor(s.shell), auto: Math.round(SEAS[s.sea].base * this.st.val * this.st.auto * this.buff() * 10) / 10, time: Math.floor(s.time), shadows: s.shadows, box: s.box, sky: s.sky, dish: s.dish, pot: s.pot.length, dex: s.dex, chat: s.chat, talk: s.talk, crown: s.crown, race: s.race, log: s.log, dawn: s.dawn, count: s.count };
    d.boss = s.boss ? { hp: Math.ceil(s.boss.hp), max: s.boss.max, sun: s.boss.sun } : null; d.players = {}; // 何がかかったかは、上がるまで教えない
    for (const p of this.members()) d.players[p.id] = { id: p.id, name: p.name, hue: p.hue, online: p.online, idle: !this.awake(p, s.last), n: p.n, best: p.best, hat: p.hat, hats: p.hats, got: p.got, line: p.line ? { x: p.line.x, y: p.line.y, i: p.line.i, z: p.line.max ? p.line.z : 0, hp: Math.ceil(p.line.hp), max: p.line.max, help: Object.keys(p.line.help).length } : null };
    return d;
  }
}
const unit = (v) => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;
const spend = (p, now) => { p.quota = Math.min(12, p.quota + ((now - p.qAt) / 1000) * 12); p.qAt = now; if (p.quota < 1) return false; p.quota--; return true; }; // 毎秒12回まで
const say = (R, p, text, now) => { p.say = p.say.filter((t) => now - t < 10000); if (p.say.length >= 6) return no('wait'); p.say.push(now); const s = R.s; s.chat.push({ i: ++s.chatN, pid: p.id, name: p.name, hue: p.hue, text }); if (s.chat.length > 40) s.chat.shift(); R.emit('say', { who: p.id, text }); };
export const ACTS = {
  here() { /* 画面を開いている合図 */ },
  cast(R, p, m, now) {
    if (!unit(m.x) || !unit(m.y)) return no('bad'); if (R.s.boss) return no('busy'); if (p.line?.max) return no('busy'); let h = null;
    if (m.i !== undefined && m.i !== null) { h = R.s.shadows.find((x) => x.i === m.i); if (!h || h.by) return no('gone'); }
    if (p.line) { if (p.line.i && now - p.line.at < 6000) return no('busy'); R.freeLine(p); } p.got = null; R.cast(p, now, m.x, m.y, h);
  },
  pull(R, p, m, now) {
    if (!spend(p, now)) return no('fast'); const s = R.s;
    if (s.boss) { s.boss.hp -= 1; s.boss.by[p.id] = 1; if (s.boss.hp <= 0) R.bossUp(now); return okd; }
    if (p.line?.max) { p.line.self = true; p.line.hp -= 1; if (p.line.hp <= 0) R.land(p, now); return okd; }
    const q = R.here().filter((o) => o !== p && o.line?.max && o.line.z === 2).sort((a, b) => a.line.at - b.line.at)[0]; if (!q) return no('none');
    if (!q.line.help[p.id]) { q.line.help[p.id] = 1; p.help++; R.emit('help', { who: p.id, to2: q.id }); } q.line.hp -= 1; if (q.line.hp <= 0) R.land(q, now);
  },
  box(R, p) { if (!R.s.box) return no('gone'); R.openBox(p); },
  buy: (R, p, m) => (typeof m.id === 'string' ? R.buy(p, m.id) : no('bad')),
  sail: (R, p) => R.sail(p),
  say(R, p, m, now) { if (typeof m.text !== 'string') return no('bad'); const t = [...m.text.replace(/[\p{C}\p{Zl}\p{Zp}]/gu, ' ').trim()].slice(0, 60).join(''); return t ? say(R, p, t, now) : no('bad'); },
  stamp(R, p, m, now) { return Number.isInteger(m.i) && RSTAMPS[m.i] ? say(R, p, RSTAMPS[m.i], now) : no('bad'); },
  talk(R, p, m) { const t = R.s.talk; if (!t?.a || (m.v !== 'a' && m.v !== 'b')) return no('bad'); t.ans[p.id] = m.v; R.emit('say', { who: p.id, text: t[m.v] }); const on = R.here().filter((q) => R.awake(q, R.s.last)); if (on.length > 1 && !t.paid && on.every((q) => t.ans[q.id])) { t.paid = true; const same = new Set(on.map((q) => t.ans[q.id])).size === 1; R.emit('talkDone', { v: R.earn(R.pace() * 15), same }); } },
  nexttalk(R, p, m, now) { if (now - (R.talkAt || 0) < 1500) return no('wait'); R.talkAt = now; R.newTalk(); },
  eat(R, p, m) { const d = R.s.dish; if (!d || (m.v !== 'good' && m.v !== 'bad') || d.ate[p.id]) return no('bad'); d.ate[p.id] = m.v; R.emit('say', { who: p.id, text: m.v === 'good' ? 'うまい!' : 'まずい…' }); },
  poke(R, p, m) { const q = typeof m.id === 'string' && Object.hasOwn(R.s.players, m.id) ? R.s.players[m.id] : null; if (!q || !q.online || q === p) return no('bad'); R.emit('poke', { who: p.id, to2: q.id }); },
  hat(R, p, m) { if (m.k !== null && !p.hats.includes(m.k)) return no('bad'); p.hat = m.k; },
  rename(R, p, m) { const n = cleanName(m.name); if (!n) return no('bad'); p.name = n; },
  next(R, p, m, now) { const s = R.s; if (!s.dawn || now - s.dawn.at < 3000) return no('bad'); Object.assign(s, fresh(s.night + 1)); s.startSec = s.time; s.nextEv = s.time + 75; s.potAt = s.time; R.st = statsOf(s.own, s.night); for (const q of R.members()) { q.line = null; q.castAt = now + 4000; } R.log(`第${s.night}夜が始まった`); R.emit('night', { n: s.night }); },
};
