// ゲーム本体。通信も時計も知らない純粋な部品で、時刻 now(ミリ秒)は必ず外から渡す(シミュレーションでも同じ物を使う)
import { Big, B } from '../shared/big.js';
import {
  RES, RES_INFO, EQUIP, EQ, UP, SECTIONS, STEPS, FIRST_STEPS, CARDS, CARD, PERKS, PERK, perkMax, xpNeed, DESTS, EXP_KINDS, LETTERS, BEASTS, BEAST, LORD, LORD_SEC, beastForm, RELIC_NAMES,
  POWER_KEYS, POWER_START, GEAR_KINDS, DRONE_JOBS, HEAT, RECAST_MIN, recastMult, TRADES, DRY_SEC, NIGHTS, NIGHT, STARS, STAR, STAMPS,
  ACTIVE_MS, HAND_MS, CHAIN_SEC, LENGTHS, lenOf, SKIES, SKY, SKY_SEC, ACHS, SPOT, ASSIST_SEC, VOTE_AUTO, INVITE_SEC, FEVER, CHESTS, CHEST_LUCK, CHEST_MS, CRIT, CRIT_BIG, CRIT_BIG_P, HOT_GAIN, ROLE_CD, VOTE_SEC,
} from '../shared/data.js';
import { MINI } from './minigames.js';
import { FISH, FISHES, RANKS, FISH_WAIT, FISH_HOLD } from '../shared/fish.js';
import { TALKS, TALK_SEC } from '../shared/talk.js';
import { compute, eqCost, eqMax, eqVisible, upVisible, visibleUpgrades, stepNeed, tapOf, paceOf, skillCd, powerMax, gearCost, nextMilestone, canBuy, unlockOf, STAR_FROM_SHARDS } from '../shared/calc.js';

const isInt = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
const zero = () => ({ ore: B(0), parts: B(0), know: B(0) });
const own = (o, k) => typeof k === 'string' && Object.hasOwn(o, k);
const TAP_RATE = 12, TAP_CAP = 24;
const HOUR = 3600;

export function newRun(star = {}, n = 1, type = 'calm') {
  const s = {
    night: { n, type, startedAt: 0 }, time: 0, res: zero(), made: zero(),
    un: { ore: true }, eq: {}, upg: {}, sec: 0, step: 0, poured: zero(), cards: [],
    relic: { ore: 0, parts: 0, know: 0, tap: 0, all: 0 }, relics: 0,
    exp: { offers: [], active: [] }, power: { max: POWER_START, ore: 0, parts: 0, know: 0, tap: 0 },
    beast: { lv: 0, all: 1, tap: 1, next: ['shade', 'rock'], fight: null, readyAt: 0, hurt: 0, hurtId: null }, ignite: null, gears: { cells: Array(9).fill(null), bought: 0 },
    drones: [null, null, null], heat: { lv: 1, temp: 0, down: 0 }, recast: { melted: 0, n: 0 },
    buffs: [], chain: { roles: [], bots: 0, last: 0 }, robots: {}, event: null, nextEvent: 0, lastEvent: '',
    vote: null, voteQ: [], shards: 0, dawn: null, going: null, stepAt: 0, crewN: 1, load: 0, depth: 0, quests: [], qDone: 0, order: [0, 1, 2, 3, 4, 5, 6, 7], lord: false, fever: 0, chest: null, nextChest: 90, luck: 0, sky: null, nextSky: 0, lastSky: '', guide: null, invite: null,
  };
  if (star.box) { s.eq.o1 = 10 * star.box; s.eq.p1 = 10 * star.box; s.eq.k1 = 10 * star.box; }
  if (star.start) { s.un.parts = s.un.know = s.un.skill = true; }
  return s;
}

export class Room {
  constructor(s) { this.s = s; this.fx = []; this.dirty = true; this.rt = null; }

  static create(id, code, now, seed = 1, len = 'long') {
    return new Room({ v: 1, id, code, inv: id.slice(0, 8), createdAt: now, seed: seed >>> 0 || 1, last: now, stars: 0, starsAll: 0, star: {}, players: {}, history: [], len: LENGTHS[len] ? len : 'long', ach: {}, tot: {}, dex: {}, chat: [], talk: null, ...newRun(), log: [] });
  }
  static load(json) {
    const s = typeof json === 'string' ? JSON.parse(json) : json;
    for (const o of [s.res, s.made, s.poured]) for (const k of RES) o[k] = B(o[k]);
    for (const p of Object.values(s.players)) { p.online = false; if (p.away) for (const k of RES) p.away.made[k] = B(p.away.made[k]); }
    s.order ??= [0, 1, 2, 3, 4, 5, 6, 7];
    s.fever ??= 0; s.chest ??= null; s.nextChest ??= s.time + 30; s.luck ??= 0; s.len ??= 'long'; s.ach ??= {}; s.tot ??= {}; s.sky ??= null; s.nextSky ??= 0; s.lastSky ??= ''; s.guide = null; s.invite ??= null; s.dex ??= {}; s.chat ??= []; s.talk ??= null; // 前の版の記録
    return new Room(s);
  }
  save() { return JSON.stringify(this.s); }

  rnd() { // 保存しても続きから同じ並びになる乱数
    let t = (this.s.seed = (this.s.seed + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  pick(a) { return a[Math.floor(this.rnd() * a.length)]; }
  sample(a, n) { a = [...a]; const o = []; while (o.length < n && a.length) o.push(a.splice(Math.floor(this.rnd() * a.length), 1)[0]); return o; }

  emit(k, d = {}, to = null) { this.fx.push({ to, k, ...d }); if (this.fx.length > 400) this.fx.splice(0, 200); }
  log(text) { this.s.log.push({ i: (this.s.log.at(-1)?.i || 0) + 1, text }); if (this.s.log.length > 25) this.s.log.shift(); }

  // ---- 人 ----
  addPlayer(id, token, name, now) {
    const used = new Set(Object.values(this.s.players).filter((p) => !p.gone).map((p) => p.hue));
    const hue = [...Array(9).keys()].find((h) => !used.has(h)) ?? 0;
    const p = { id, token, name, hue, role: 'ore', roleAt: 0, lv: 1, xp: 0, perks: [], offer: null, skillAt: 0, online: false, gone: false, act: now, seen: now, joined: now, run: this.freshRun(), away: null };
    if (this.s.un.parts) { // 途中参加の人は、いちばん人の少ない役割から始める
      const n = { ore: 0, parts: 0, know: 0 };
      for (const q of this.members()) n[q.role]++;
      p.role = RES.filter((k) => this.s.un[k]).reduce((a, k) => (n[k] < n[a] ? k : a), 'ore');
    }
    this.s.players[id] = p; this.dirty = true;
    this.log(`${name}が加わった`);
    return p;
  }
  freshRun() { return { taps: 0, pour: 0, skill: 0, hits: 0, beast: 0, buy: 0, chain: 0, fish: 0 }; }
  members() { return Object.values(this.s.players).filter((p) => !p.gone); }
  setOnline(id, on, now) {
    const p = this.s.players[id]; if (!p || p.online === on) return;
    if (on) {
      p.online = true; p.act = now;
      const a = p.away; p.away = null;
      if (a && now - a.at > 20000) {
        const got = {}; const same = a.night === this.s.night.n;
        for (const k of RES) got[k] = same ? this.s.made[k].sub(a.made[k]).max(0) : this.s.made[k];
        this.emit('welcome', { sec: Math.round((now - a.at) / 1000), got, steps: same ? this.s.sec * STEPS + this.s.step - a.steps : 0, nights: this.s.night.n - a.night }, id);
      }
    } else {
      p.online = false; p.seen = now;
      p.away = { at: now, made: { ...this.s.made }, steps: this.s.sec * STEPS + this.s.step, night: this.s.night.n };
    }
    this.dirty = true;
  }
  isActive(p, now) { return p.online && now - p.act < ACTIVE_MS; }
  hands(now) { return this.members().filter((p) => p.online && now - p.act < HAND_MS); }
  active(now) { return this.members().filter((p) => this.isActive(p, now)); }
  crew(now) {
    const a = this.active(now), roles = new Set(a.map((p) => p.role));
    const open = RES.filter((k) => this.s.un[k]);
    const robots = this.s.un.skill ? open.filter((k) => !roles.has(k)) : [];
    return { humans: a.length, robots: robots.length, roles: roles.size, robotRoles: robots, list: a };
  }

  // ---- 時間を進める ----
  tick(now) {
    const s = this.s, ms = now - s.last;
    if (ms <= 0) { if (ms < -5000) s.last = now; if (!this.rt) this.refresh(now); return; }
    s.last = now;
    if (ms > 15000) { this.catchUp(ms / 1000, now); return; }
    this.step(ms / 1000, now);
  }
  here() { return this.members().some((p) => p.online); } // だれかが画面を開いている(さわっていなくてもよい)
  refresh(now) { this.crewNow = this.crew(now); this.rt = compute(this.s, now, this.crewNow); return this.rt; }

  catchUp(sec, now) { // 誰もいなかった時間・PCの休止などをまとめて反映
    const s = this.s;
    s.buffs = s.buffs.filter((b) => b.until > now);
    if (s.heat.lv > 1) s.heat.lv = 1;
    const rt = this.refresh(now);
    const rate = 0.5 + 0.1 * (s.star.dream || 0);
    const eff = Math.min(sec, 600) + rate * Math.max(0, Math.min(sec, 12 * HOUR) - 600);
    for (const k of RES) this.gain(k, rt.rate[k].mul(eff));
    if (s.event) s.event = null;
    if (s.beast.fight) s.beast.fight = null;
    if (s.ignite) s.ignite.end = now;
    s.nextEvent = Math.max(s.nextEvent, s.time + 30);
    this.expeditions(now);
    this.dirty = true;
  }

  gain(k, v) { const s = this.s; v = B(v); if (v.m <= 0) return; s.res[k] = s.res[k].add(v); s.made[k] = s.made[k].add(v); }
  gainSec(sec, mul = 1) { const got = {}; for (const k of RES) if (this.s.un[k]) { got[k] = this.rt.rate[k].add(this.rt.taps[k].mul(2)).mul(sec * mul); this.gain(k, got[k]); } return got; }

  step(dt, now) {
    const s = this.s;
    s.time += dt;
    if (s.buffs.length) s.buffs = s.buffs.filter((b) => b.until > now);
    const rt = this.refresh(now);
    for (const k of RES) this.gain(k, rt.rate[k].mul(dt));
    if (s.un.skill && this.members().some((p) => p.online)) {
      for (const k of this.crewNow.robotRoles) this.gain(k, rt.taps[k].mul(1.5 * rt.robot * dt));
    }
    for (const k of RES) { // 助手ロボの特技(人のあとに続く)
      const r = s.robots[k];
      if (r?.at && now >= r.at) { r.at = 0; if (this.crewNow.robotRoles.includes(k)) { r.ready = now + 60000; this.castSkill(k, null, now); } }
    }
    if (s.un.drones) { this.droneT = (this.droneT || 0) + dt; if (this.droneT >= 1) { const t = this.droneT; this.droneT = 0; this.drones(Math.min(t, 3), now); } }
    if (s.un.heat) this.heat(dt, now);
    this.crewSize(now);
    const need = this.need();
    if (s.ignite) this.igniteTick(now); else if (need && !s.poured.ore.isZero() && RES.every((k) => s.poured[k].gte(need[k]))) this.filled(now); // 追い風で必要量が下がって届いた時
    for (const p of this.members()) if (p.hot && now - (p.tapAt || 0) > 1500) p.hot = Math.max(0, p.hot - 0.25 * dt);
    this.guides(now);
    this.dry(dt, now);
    this.quests(now);
    this.chests(now);
    this.skies(now);
    this.fishing(now);
    this.assist(now);
    this.talks(now);
    this.expeditions(now);
    this.beastTick(now);
    this.events(now);
    this.votes(now);
    this.dirty = true;
  }

  // ---- 命令の入口 ----
  act(pid, m, now) {
    const p = this.s.players[pid];
    if (!p || p.gone || !m || typeof m !== 'object') return { ok: false, err: 'bad' };
    const f = own(ACTIONS, m.a) ? ACTIONS[m.a] : null;
    if (!f) return { ok: false, err: 'unknown' };
    if (!this.rt) this.refresh(now);
    const err = f(this, p, m, now);
    if (err) return { ok: false, err };
    const was = this.isActive(p, now);
    p.act = now; this.dirty = true;
    if (!was || REFRESH.has(m.a)) this.refresh(now);
    return { ok: true };
  }
  bucket(p, n, now) { // 1人(端末が何台でも)あたり毎秒12回まで
    const b = (this.buckets ??= {})[p.id] ??= { v: TAP_CAP, t: now };
    b.v = Math.min(TAP_CAP, b.v + (Math.max(0, now - b.t) / 1000) * TAP_RATE); b.t = now;
    const k = Math.min(n, Math.floor(b.v)); b.v -= k; return k;
  }
  xp(p, n) {
    p.xp += n;
    while (p.xp >= xpNeed(p.lv)) {
      p.xp -= xpNeed(p.lv); p.lv++;
      this.emit('level', { lv: p.lv }, p.id);
      if (!p.offer && Math.floor(p.lv / 4) > p.perks.length) this.offerPerk(p);
    }
  }
  offerPerk(p) {
    const o = PERKS.filter((k) => p.perks.filter((x) => x === k.id).length < perkMax);
    p.offer = o.length ? this.sample(o, 3).map((x) => x.id) : null;
  }
  buff(id, sec, now, d) {
    const b = this.s.buffs.find((x) => x.id === id);
    if (b) { b.until = Math.max(b.until, now + sec * 1000); Object.assign(b, d); } else this.s.buffs.push({ id, until: now + sec * 1000, ...d });
  }

  dry(dt, now) { // 買える物も選べる事もない時間が続いたら、小さな選択を届ける
    const s = this.s; this.dryT = (this.dryT || 0) + dt; if (this.dryT < 1) return; const t = this.dryT; this.dryT = 0;
    if (s.vote || s.dawn || !this.crewNow.humans || canBuy(s, this.rt.cost)) { this.dryFor = 0; return; }
    this.dryFor = (this.dryFor || 0) + t; if (this.dryFor < DRY_SEC || !s.un.parts || s.event || s.ignite) return; // 全員イベントの間は数えるだけにして、終わったらすぐ出す
    this.dryFor = 0; this.ask({ kind: 'box', title: '夜風が箱を運んできた', opts: ['res', 'sale', 'tap'], ttl: 180 }, now);
  }

  // ---- 初めての説明 ----
  // まだ見ていない人がいたら説明を出し、読み終わるまで true(始めるのを待つ)。返事のない人は45秒、席を外していそうな人は20秒で先へ進む
  teach(k, now) {
    const s = this.s; if (s.guide) return true; if (this.taught?.k === k && now < this.taught.until) return false;
    if (!this.active(now).some((p) => p.guide && !p.saw?.[k])) return false;
    if (CALM.has(k) && now < (this.guideAt || 0) + 60000) return true; // 勝手に起こる物の説明は、1分に1つまで
    this.guideAt = now; s.guide = { k, at: now, end: now + 45000 }; this.emit('guide', { g: k }); return true;
  }
  guides(now) {
    const s = this.s, g = s.guide; if (!g) return; const yet = (a) => a.filter((p) => p.guide && !p.saw?.[g.k]), a = yet(this.hands(now));
    if (now < g.end && (a.length || (now < g.at + 20000 && yet(this.active(now)).length))) return;
    for (const p of a) (p.saw ??= {})[g.k] = 1; s.guide = null; this.taught = { k: g.k, until: now + 3000 }; // 席を外していた人には、次の時にもう一度出す
    if (g.then && s.players[g.then.who]) ACTIONS.beast(this, s.players[g.then.who], g.then, now);
  }
  // ---- 星つり ----
  // 糸は自動でたれる。かかったら自分で引き上げると2倍。急がなくてよく、しばらくすると助手が上げてくれる
  fishing(now) {
    for (const p of this.members()) {
      if (!p.online) { p.fish = null; continue; }
      const f = p.fish; if (!f) { p.fish = this.cast(p, now, p.run.fish ? null : 40); continue; }
      if (!f.id && now >= f.at) { if (this.teach('fish', now)) continue; this.bite(p, f, now); continue; }
      if (f.id && now > f.at + FISH_HOLD * 1000) this.reel(p, false, now);
    }
  }
  cast(p, now, sec = null) { const [a, b] = FISH_WAIT; return { n: (p.fishN = (p.fishN || 0) + 1), at: now + Math.round((sec ?? a + this.rnd() * (b - a)) * 1000), id: null, help: {} }; }
  bite(p, f, now) { // 何がかかったかは、引き上げるまで秘密
    const s = this.s, luck = 1 + 0.05 * Math.min(20, p.lv); let r = this.rnd(), k = RANKS.length - 1; while (k > 0 && r >= RANKS[k].p * luck) { r -= RANKS[k].p * luck; k--; }
    const can = (x) => (s.night.n > 1 || x.sec <= s.sec) && (!x.sky || x.sky === s.sky?.id); let a = FISH.filter((x) => x.rank === k && can(x)); while (!a.length) a = FISH.filter((x) => x.rank === --k && can(x));
    const own = a.filter((x) => x.sky), fresh = a.filter((x) => !s.dex[x.id]), pick = own.length && this.rnd() < 0.5 ? this.pick(own) : fresh.length && this.rnd() < 0.45 ? this.pick(fresh) : this.pick(a); // その空だけの物と、まだ見ていない物は出やすい
    f.id = pick.id; f.big = pick.rank >= 3; f.at = now; this.emit('bite', { who: p.id, big: f.big });
  }
  reel(p, hand, now) {
    const s = this.s, f = p.fish, x = FISHES[f.id], R0 = RANKS[x.rank], h = Object.keys(f.help).length, first = !s.dex[x.id], cm = Math.round(x.cm * (0.6 + 0.5 * this.rnd() + 0.5 * this.rnd()) * (1 + 0.08 * h) * 10) / 10;
    const n = Math.max(1, this.members().filter((q) => q.online).length), got = this.gainSec(R0.sec * (hand ? 1 : 0.5) * (1 + 0.5 * h) * (first ? 2 : 1) * (2 / (n + 1)));
    const d = (s.dex[x.id] ??= { n: 0, cm: 0, who: '' }); d.n++; const best = cm > d.cm; if (best) { d.cm = cm; d.who = p.name; }
    p.run.fish = (p.run.fish || 0) + 1; this.xp(p, hand ? 8 : 4); this.tally('fish'); this.count('fish'); if (first) this.tally('dex'); if (hand) this.heatUp(12, now);
    for (const id of Object.keys(f.help)) if (s.players[id]) { this.xp(s.players[id], 15); this.tally('help'); }
    this.emit('catch', { who: p.id, id: x.id, cm, first, best: best && !first, hand, help: h, got }); if (x.rank >= 2 || first) this.log(`${p.name}が「${x.name}」(${cm}cm)を釣った${first ? '。図鑑に初めてのった' : best ? '。大きさの新記録' : ''}`);
    p.fish = this.cast(p, now); this.refresh(now);
  }
  // ---- 助手 ----
  // だれも買い物をしていない間は、助手がゆっくり代わりに進める(だべっていても町が育つ)
  assist(now) {
    const s = this.s; if (now < (this.asAt || 0)) return; this.asAt = now + 2000; const on = !s.dawn && this.members().some((p) => p.online && p.guide !== undefined) && now - (s.handAt ??= now) > ASSIST_SEC * (s.night.n === 1 && !s.sec ? 2.5 : 1) * 1000; if (s.helper !== on) s.helper = on; if (!on) return; // 最初の区画では、遊び方を読む時間を長めにとる
    if (!s.un.skill) this.gain('ore', this.rt.taps.ore.mul(3)); const need = this.need(); if (need) { const left = Object.fromEntries(RES.map((k) => [k, need[k].sub(s.poured[k]).max(0)])); if (RES.every((k) => s.res[k].gte(left[k].mul(1.02)))) { for (let i = 0; i < 12; i++) if (this.pour(null, 0.5, now)) break; this.refresh(now); return; } if (RES.every((k) => { const lack = left[k].mul(1.03).sub(s.res[k]); return lack.m <= 0 || (this.rt.rate[k].m > 0 && lack.div(this.rt.rate[k]).num() < 60); })) return; } // あと1分でたまる時は、使わずに待つ
    const u = visibleUpgrades(s).sort((a, b) => a.cost - b.cost).find((x) => s.res[x.res].gte(x.cost)); if (u) { s.res[u.res] = s.res[u.res].sub(u.cost); s.upg[u.id] = 1; this.emit('buyUp', { id: u.id, who: null }); this.refresh(now); return; }
    const list = EQUIP.filter((e) => eqVisible(s, e) === 'open' && this.rt.each[e.id]).map((e) => { const n = s.eq[e.id] || 0, c = eqCost(e.id, n, 1, this.rt.cost); return { e, n, v: this.rt.each[e.id].m > 0 ? c.div(this.rt.each[e.id]).num() : 1e12 }; }).sort((a, b) => a.v - b.v); let done = 0;
    for (const { e, n } of list) { const k = Math.min(8, eqMax(e.id, n, s.res[e.res].mul(0.5), this.rt.cost)); if (k > 0) { s.res[e.res] = s.res[e.res].sub(eqCost(e.id, n, k, this.rt.cost)); s.eq[e.id] = n + k; if (++done >= 3) break; } }
    if (s.un.exp && s.exp.active.length < this.expSlots() && s.exp.offers.length) this.sendExp(this.pick([0, 1, 2]), now);
    if (s.un.power) { const used = POWER_KEYS.reduce((a, k) => a + s.power[k], 0); if (used < powerMax(s)) s.power[['ore', 'parts', 'know'].sort((a, b) => s.power[a] - s.power[b])[0]]++; }
    this.refresh(now);
  }
  sendExp(i, now) {
    const s = this.s, o = s.exp.offers[i], k = lenOf(s).gap * Math.pow(0.65, s.cards.filter((x) => x.id === 'travel').length) * Math.pow(0.88, s.star.path || 0);
    s.exp.active.push({ ...o, id: (s.expN = (s.expN || 0) + 1), letter: this.rnd() < 0.45 ? this.pick(LETTERS) : null, start: now, end: now + Math.round(o.dur * k) * 1000 });
    s.exp.offers = [this.expOffer(), this.expOffer(), this.expOffer()];
    if (s.exp.offers.every((x) => x.dur === s.exp.offers[0].dur)) s.exp.offers[0] = this.expOffer(s.exp.offers[0].dur === 90 ? 3 : 0);
    this.emit('expGo', { dest: o.dest });
  }
  hand(now) { this.s.handAt = now; } // だれかが自分で掘ったり買ったりした
  // ---- だべる ----
  say(p, text, now) {
    const s = this.s; text = String(text).replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, ' ').replace(/\s+/g, ' ').trim(); if (!text) return 'bad'; text = [...text].slice(0, 60).join('');
    const w = ((this.sayAt ??= {})[p.id] ??= []); while (w.length && now - w[0] > 10000) w.shift(); if (w.length >= 6) return 'wait'; w.push(now);
    s.chat.push({ i: (s.chatN = (s.chatN || 0) + 1), who: p.id, name: p.name, text }); if (s.chat.length > 40) s.chat.shift(); this.emit('say', { who: p.id, text });
  }
  talks(now) {
    const s = this.s, on = this.members().filter((p) => p.online); if (!on.length) return; if (!s.talk || now > s.talk.end) { if (s.un.parts && !(on.length > 1 && this.teach('talk', now))) this.newTalk(now); return; }
    const t = s.talk, v = Object.keys(t.votes); if (TALKS[t.i].a && !t.done && v.length > 1 && on.every((p) => p.id in t.votes)) { t.done = true; this.gainSec(60); this.emit('talkDone', { same: new Set(Object.values(t.votes)).size === 1 }); }
  }
  newTalk(now) { const s = this.s, used = (s.talkLog ??= []); if (used.length >= TALKS.length - 5) used.splice(0, 20); let i; do i = Math.floor(this.rnd() * TALKS.length); while (used.includes(i)); used.push(i); s.talk = { n: (s.talk?.n || 0) + 1, i, votes: {}, end: now + TALK_SEC * 1000 }; this.emit('talk', { i }); }
  // ---- 夜空の気まぐれ ----
  skies(now) {
    const s = this.s; if (s.sky && now > s.sky.end) s.sky = null; if (!s.un.event || s.dawn || s.sky || !this.here()) return;
    if (!s.nextSky) { s.nextSky = s.time + 45; return; } if (s.time < s.nextSky || s.ignite || s.beast.fight || s.event || this.teach('sky', now)) return;
    const g = lenOf(s).gap; s.nextSky = s.time + SKY_SEC + (110 + this.rnd() * 80) * g; const id = this.pick(SKIES.filter((x) => x.id !== s.lastSky && (!x.need || s.un[x.need]))).id; this.setSky(id, now);
  }
  setSky(id, now) { const s = this.s, k = SKY[id], b = {}; for (const f of ['line', 'mul', 'crit', 'cost', 'tap']) if (k[f]) b[f] = k[f]; s.lastSky = id; s.sky = { id, end: now + SKY_SEC * 1000 }; this.buff('sky', SKY_SEC, now, { name: k.name, ...b }); this.emit('sky', { id }); this.log(`空もようが「${k.name}」に変わった(${k.desc})`); this.refresh(now); }
  // ---- 実績帳 ----
  tally(kind, n = 1) {
    const s = this.s, v = (s.tot[kind] = (s.tot[kind] || 0) + n);
    for (const a of ACHS) if (a.key === kind && v >= a.goal && !s.ach[a.id]) { s.ach[a.id] = 1; this.emit('ach', { id: a.id }); this.log(`実績「${a.name}」を達成! 全生産+3%`); }
  }
  // ---- フィーバーと宝箱 ----
  heatUp(n, now) { // みんなのタップで、部屋のゲージをためる
    const s = this.s; if (s.dawn || s.buffs.some((b) => b.id === 'fever')) return;
    s.fever = Math.min(1, s.fever + n / (FEVER.need * Math.max(1, this.members().filter((p) => p.online && now - (p.tapAt || 0) < 60000).length))); if (s.fever >= 1 && !this.teach('fever', now)) this.startFever(now);
  }
  startFever(now) { this.s.fever = 0; this.tally('fever'); this.buff('fever', FEVER.sec, now, { tap: FEVER.tap, all: FEVER.all, name: 'フィーバー' }); this.emit('fever', {}); this.refresh(now); }
  chests(now) {
    const s = this.s; if (!s.un.parts || s.dawn) { s.chest = null; return; }
    if (s.chest) { if (now > s.chest.end) this.openChest(null, now); return; }
    if (s.time < s.nextChest || !this.here() || s.event || s.ignite || s.beast.fight) return;
    if (this.teach('chest', now)) return;
    s.nextChest = s.time + 50 + this.rnd() * 35; s.chest = { id: (s.chestN = (s.chestN || 0) + 1), end: now + CHEST_MS }; this.emit('chest', {});
  }
  openChest(p, now) { // 最初に押した1人が開け、中身は全員がもらう
    const s = this.s; let r = this.rnd(), t = CHESTS.length - 1; while (t > 0 && r >= CHESTS[t].p) { r -= CHESTS[t].p; t--; }
    if (s.luck >= CHEST_LUCK) t = Math.max(2, t); s.luck = t >= 2 ? 0 : s.luck + 1; s.chest = null; this.tally('chest'); if (t >= 2) this.tally('gold');
    const got = this.gainSec(CHESTS[t].sec); for (const q of this.active(now)) this.xp(q, CHESTS[t].xp);
    this.emit('chestOpen', { tier: t, got, who: p?.id || null }); if (t >= 2) this.log(`${p?.name || '助手'}が${CHESTS[t].name}を開けた! ${CHESTS[t].win}`);
    if (t === 3) this.startFever(now);
  }

  // ---- お題 ----
  quests(now) {
    const s = this.s; if (!s.un.skill || s.dawn) { s.quests = []; return; }
    for (const q of s.quests) if (q.kind === 'own') q.have = Math.max(q.have, s.eq[q.arg] || 0);
    const done = s.quests.filter((q) => q.have >= q.goal);
    for (const q of done) {
      s.qDone++; this.tally('quest'); const shard = s.qDone % 10 === 0; if (shard) s.shards++;
      const got = this.gainSec(45); for (const p of this.active(now)) this.xp(p, 12);
      this.emit('quest', { q, got, shard });
    }
    s.quests = s.quests.filter((q) => !done.includes(q));
    while (s.quests.length < 2) s.quests.push(this.newQuest());
  }
  newQuest() {
    const s = this.s, n = Math.max(1, this.crewNow.humans), used = new Set([s.lastQ, ...s.quests.map((q) => q.kind)]), o = [];
    const add = (kind, goal, w = 1, arg = null) => { if (!used.has(kind)) for (let i = 0; i < w; i++) o.push({ kind, goal, arg, have: 0 }); };
    const es = EQUIP.filter((e) => eqVisible(s, e) === 'open').map((e) => [nextMilestone(s.eq[e.id] || 0) - (s.eq[e.id] || 0), e]).sort((a, b) => a[0] - b[0]).slice(0, 3);
    if (es.length) { const e = this.pick(es)[1]; add('own', nextMilestone(s.eq[e.id] || 0), 3, e.id); }
    add('tap', 120 * n); add('crit', 4 + 2 * n); add('hot', 1);
    add('fish', n, 2);
    if (s.un.know && visibleUpgrades(s).length > 1) add('up', 2);
    if (s.un.skill) { add('skill', 2 + n); add('triple', 1, 2); }
    if (s.un.event) add('event', 1, 2);
    const q = o.length ? this.pick(o) : { kind: 'tap', goal: 150 * n, arg: null, have: 0 }; s.lastQ = q.kind; return q;
  }
  count(kind, n = 1) { if (['tap', 'triple', 'event', 'perfect'].includes(kind)) this.tally(kind, n); for (const q of this.s.quests) if (q.kind === kind) q.have = Math.min(q.goal, q.have + n); }

  // ---- 特技と連携 ----
  castSkill(role, p, now) {
    const s = this.s, rt = this.rt, c = s.chain;
    const win = (CHAIN_SEC + 5 * s.cards.filter((x) => x.id === 'chain').length) * 1000;
    if (now - c.last > win) { c.roles = []; c.bots = 0; }
    if (!c.roles.includes(role)) { c.roles.push(role); if (!p) c.bots++; }
    c.last = now;
    const n = c.roles.length;
    let amt = rt.rate[role].mul(20).add(rt.taps[role].mul(40)).mul([0, 1, 1.5, 2.5][n] * rt.skill * (p ? 1 : 0.5));
    if (p) amt = amt.mul(1 + 0.4 * p.perks.filter((x) => x === 'voice').length);
    this.gain(role, amt);
    if (role === 'ore') this.buff('sk_ore', 15, now, { tap: 2, name: '大発破' });
    if (role === 'parts') this.buff('sk_parts', 15, now, { cost: 0.85, name: '突貫工事' });
    if (role === 'know') this.buff('sk_know', 15, now, { all: 1.3, name: 'ひらめき' });
    this.emit('skill', { role, who: p?.id || null, amt, n });
    if (s.beast.fight) this.hitBeast(role, (p ? 14 : 6) * n, now, true);
    if (n === 3) {
      const mul = c.bots === 0 ? 3 : 2;
      this.buff('triple', 15, now, { all: mul, name: '三重連携' });
      this.emit('triple', { mul }); this.count('triple');
      for (const q of this.active(now)) q.run.chain++;
      c.roles = []; c.bots = 0;
    } else if (p) { // 人がいない役割の助手ロボが続く
      let d = 2200;
      for (const k of this.crew(now).robotRoles) {
        const r = (s.robots[k] ??= { ready: 0, at: 0 });
        if (!r.at && r.ready <= now && !c.roles.includes(k)) { r.at = now + d; d += 2200; }
      }
    }
    this.refresh(now);
  }

  // ---- 装置の修復 ----
  need() { return this.s.sec >= SECTIONS.length ? null : stepNeed(this.s, this.rt.pour); }
  pour(p, share, now) {
    const s = this.s, need = this.need(); if (!need || s.ignite || s.beast.fight?.id === 'lord') return 'done';
    let any = false;
    const bonus = p ? 1 + 0.08 * p.perks.filter((x) => x === 'pour').length : 1;
    for (const k of RES) {
      const left = need[k].sub(s.poured[k]);
      if (left.m <= 0 || s.res[k].m <= 0) continue;
      const pay = left.div(bonus).min(need[k].mul(share)).min(s.res[k]);
      if (pay.m <= 0) continue;
      s.res[k] = s.res[k].sub(pay).max(0); s.poured[k] = s.poured[k].add(pay.mul(bonus)); any = true;
    }
    if (!any && !RES.every((k) => s.poured[k].gte(need[k]))) return 'short';
    if (RES.every((k) => s.poured[k].gte(need[k].mul(0.999999)))) this.filled(now);
    return null;
  }
  filled(now) { // 区画の最後だけは、全員の「点火」で仕上げる
    const s = this.s;
    if (s.beast.fight) return;
    if (s.sec === SECTIONS.length - 1 && s.step === STEPS - 1 && this.crewNow.humans) { // 最後の最後は「夜の主」
      if (s.event || this.teach('lord', now)) return;
      const max = Math.round(this.beastHp(6) * LORD.hp);
      s.beast.fight = { id: 'lord', hp: max, max, end: now + LORD_SEC * 1000, weak: this.pick(RES), turn: now + 9000, dmg: {} };
      this.emit('beast', { lv: 0, id: 'lord' }); this.log('夜の主が、最後の明かりをのみこもうとしている!'); return;
    }
    if (s.step === STEPS - 1 && this.teach('ignite', now)) return;
    if (s.step === STEPS - 1 && this.hands(now).length) { s.ignite = { end: now + 12000, hit: {} }; this.emit('ignite', { sec: s.sec }); } else this.completeStep(now);
  }
  igniteTick(now) {
    const s = this.s, g = s.ignite, a = this.hands(now), all = a.length > 0 && a.every((p) => g.hit[p.id]);
    if (!all && now < g.end) return;
    s.ignite = null;
    if (all) this.buff('ignite', 40, now, { all: 3, name: '全員点火' }); else this.buff('ignite', 25, now, { all: 2, name: '点火' });
    this.emit('ignited', { all }); this.completeStep(now);
  }
  crewSize(now) { // 必要量を決める人数。この3分に動いた人を数える。段階の途中では減る方向にだけ変える
    const s = this.s, n = Math.max(1, this.members().filter((p) => p.online && now - p.act < 180000).length);
    if (n < s.crewN || (s.sec === 0 && s.step === 0)) s.crewN = n;
  }
  open(key) { this.s.un[key] = true; }
  completeStep(now) {
    const s = this.s; const sec = s.sec, step = s.step;
    s.poured = zero(); s.step++; s.stepAt = s.time; s.crewN = Math.max(1, this.crewNow.humans);
    if (sec === 0) { const f = FIRST_STEPS[step]; if (f.unlock !== 'exp') { this.open(f.unlock); this.emit('unlock', { key: f.unlock, name: f.name, desc: f.desc }); this.log(`「${f.name}」が開いた`); } if (f.unlock === 'event') s.nextEvent = s.time + 25; }
    this.emit('step', { sec, step });
    if (step === 2) this.offerCards(now);
    if (s.step >= STEPS) {
      s.step = 0; s.sec++;
      const S = unlockOf(s, sec); this.open(S.unlock);
      this.emit('section', { sec, key: S.unlock, name: S.unlockName, desc: S.unlockDesc, stars: this.standouts() });
      this.log(`${SECTIONS[sec].name}が直った! 「${S.unlockName}」が開いた`);
      if (S.unlock === 'exp') { s.exp.offers = [this.expOffer(0), this.expOffer(1), this.expOffer(3)]; }
      if (S.unlock === 'dawn') this.dawn(now); else this.offerCards(now);
    }
    s.load = paceOf(s); s.depth += Math.max(0, s.load);
    this.refresh(now);
  }

  standouts() { // この区画でいちばん活躍した人(2人以上の時)。同じ人は1回だけ
    const ps = this.members().filter((p) => p.online), out = [], used = new Set();
    for (const [k, t] of [['fish', '釣った数'], ['pour', '注いだ回数'], ['taps', 'タップ'], ['hits', 'イベントの活躍'], ['skill', '特技'], ['buy', '買った数']]) { const a = ps.map((p) => [p.run[k] - (p.mark?.[k] || 0), p]).filter(([n, p]) => n > 0 && !used.has(p.id)).sort((x, y) => y[0] - x[0])[0]; if (a && ps.length > 1 && out.length < 3) { used.add(a[1].id); out.push({ who: a[1].id, t, n: a[0] }); } }
    for (const p of this.members()) p.mark = { ...p.run }; return out;
  }

  // ---- 投票 ----
  ask(v, now) { // v: {kind, title, opts:[{id}], ttl?}
    const s = this.s;
    v = { id: (s.voteN = (s.voteN || 0) + 1), votes: {}, end: 0, expire: v.ttl ? now + v.ttl * 1000 : 0, ...v };
    if (s.vote) s.voteQ.push(v); else { s.vote = v; this.emit('vote', { kind: v.kind }); }
  }
  offerCards(now) {
    const s = this.s, n = 3 + (s.star.eye || 0);
    const pool = CARDS.filter((c) => (!c.need || s.un[c.need]) && (c.night || 1) <= s.night.n && s.cards.filter((x) => x.id === c.id).length < 2);
    this.ask({ kind: 'card', title: '導きを1枚えらぶ', opts: this.sample(pool, n).map((c) => c.id) }, now);
  }
  votes(now) {
    const s = this.s, v = s.vote; if (!v) return;
    const cast = Object.keys(v.votes);
    if (!cast.length) {
      if (!v.expire && v.kind !== 'recast') { v.auto ||= now + VOTE_AUTO * 1000; if (now > v.auto) { s.vote = null; const i = v.kind === 'night' ? 0 : Math.floor(this.rnd() * v.opts.length); this.emit('voteEnd', { kind: v.kind, opt: v.opts[i], auto: true }); this.decide(v.kind, v.opts[i], now, v.ref); this.nextVote(now); return; } }
      if (v.expire && now > v.expire) { s.vote = null; this.emit('voteEnd', { kind: v.kind, opt: null }); this.nextVote(now); }
      return;
    }
    const waiting = this.hands(now).filter((p) => !(p.id in v.votes));
    if (waiting.length && now < v.end) return;
    const tally = v.opts.map(() => 0);
    for (const pid of cast) tally[v.votes[pid]]++;
    const top = Math.max(...tally), i = this.pick(tally.map((t, j) => (t === top ? j : -1)).filter((j) => j >= 0));
    s.vote = null;
    this.emit('voteEnd', { kind: v.kind, opt: v.opts[i], n: top });
    this.decide(v.kind, v.opts[i], now, v.ref);
    this.nextVote(now);
  }
  nextVote(now) { const s = this.s; if (!s.vote && s.voteQ.length) { s.vote = s.voteQ.shift(); if (s.vote.expire) s.vote.expire = now + 180000; this.emit('vote', { kind: s.vote.kind }); } }
  decide(kind, id, now, ref) {
    const s = this.s;
    if (kind === 'card') {
      const n = s.night.type === 'twin' ? 2 : 1;
      for (let i = 0; i < n; i++) s.cards.push({ id, t: s.time });
      this.log(`導き「${CARD[id].name}」を選んだ`);
    } else if (kind === 'trade') this.trade(id, now);
    else if (kind === 'box') { if (id === 'res') this.gainSec(40); if (id === 'sale') this.buff('sale', 45, now, { cost: 0.65, name: '割引の札' }); if (id === 'tap') this.buff('coffee', 45, now, { tap: 3, name: '缶コーヒー' }); }
    else if (kind === 'exp') this.letter(id, ref, now);
    else if (kind === 'recast' && id === 'yes') this.recast(now);
    else if (kind === 'keep') s.keep = id;
    else if (kind === 'night') this.nextNight(id, now);
    this.refresh(now);
  }

  // ---- 遠征 ----
  expOffer(i) {
    const k = i !== undefined ? EXP_KINDS[i] : this.pick(EXP_KINDS);
    const o = { dest: this.pick(DESTS), dur: k.dur, kind: k.kind, chance: k.chance };
    if (k.kind === 'haul') o.sec = k.sec; else { o.type = this.pick(k.dur > 300 ? ['ore', 'parts', 'know', 'all', 'tap'] : ['ore', 'parts', 'know', 'tap']); o.pow = o.type === 'all' ? k.pow * 0.6 : k.pow; }
    return o;
  }
  expSlots() { return this.s.sec >= 5 ? 2 : 1; }
  expeditions(now) {
    const s = this.s;
    for (const x of s.exp.active) if (x.letter && now > (x.start + x.end) / 2) { if (now < x.end - 5000 && !s.dawn) this.ask({ kind: 'exp', title: `${x.dest}から便り:「${x.letter}」`, opts: ['go', 'back'], ref: x.id, ttl: 180 }, now); x.letter = null; }
    for (const x of s.exp.active.filter((e) => e.end <= now)) {
      s.exp.active = s.exp.active.filter((e) => e !== x);
      const win = this.rnd() < x.chance; let got = null;
      if (x.kind === 'haul') got = this.gainSec(x.sec * (win ? 1 : 0.35));
      else { const pw = win ? x.pow : 0.05; s.relic[x.type] += pw; s.relics++; }
      this.emit('expEnd', { x, win, got });
      this.log(`遠征隊が${x.dest}から帰った${x.kind === 'relic' && win ? `。「${RELIC_NAMES[x.type]}」を発見` : win ? '' : '(半ばで引き返した)'}`);
      this.refresh(now);
    }
  }

  letter(id, ref, now) { // 遠征の途中で届く便りへの返事
    const x = this.s.exp.active.find((e) => e.id === ref); if (!x) return;
    if (id === 'go') { x.chance = Math.round(x.chance * 75) / 100; if (x.sec) x.sec = Math.round(x.sec * 1.7); else x.pow = Math.round(x.pow * 170) / 100; } else { x.end = now; x.chance = 1; if (x.sec) x.sec = Math.round(x.sec * 0.7); else x.pow = Math.round(x.pow * 70) / 100; }
  }

  // ---- イベント ----
  events(now) {
    const s = this.s;
    if (!s.un.event) return;
    const e = s.event;
    if (!e) {
      const n = Math.max(1, this.hands(now).length); if (s.beast.fight || s.ignite || s.dawn) return;
      if (s.invite && now > s.invite.end) { const got = this.gainSec(25); this.emit('robotEvent', { type: s.invite.type, got }); s.invite = null; }
      if (!s.going) { // ときどき誘いの札を出す。だれも押さなければ、助手だけで少し片付ける
        if (s.invite || s.time < s.nextEvent || !this.here() || this.dryFor > 15) return; const t = this.pick(this.eventBag(['trade', ...GAMES])); s.lastEvent = t; this.schedule();
        if (t !== 'trade') { s.invite = { type: t, end: now + INVITE_SEC * 1000 }; this.emit('invite', { type: t }); return; } s.going = { k: t };
      }
      const type = s.going.k; if (this.teach(type, now)) return; s.going = null;
      if (type === 'trade') {
        this.emit('event', { type });
        this.ask({ kind: 'trade', title: '行商人がやって来た', opts: ['gift', ...this.sample(['boost', 'relic', 'gamble', 'shard'], 2)], ttl: 180 }, now);
        return;
      }
      const ev = { id: (s.evN = (s.evN || 0) + 1), type, start: now + 5000, n, hits: {} };
      if (type === 'meteor') { ev.end = ev.start + 20000; ev.goal = Math.round(4 + 11 * n); ev.got = 0; }
      if (type === 'fuse') { ev.end = ev.start + 25000; const g = Math.round(10 + 14 * n); ev.goal = g; ev.f = { ore: 0, parts: 0, know: 0 }; }
      if (MINI[type]) { MINI[type].make(ev, n, this); ev.len = ev.end; ev.end += ev.start; }
      if (type === 'sync') { ev.beats = [2500, 5000, 7200, 9200, 11000].map((d) => ev.start + d); ev.end = ev.start + 12200; ev.score = {}; }
      s.event = ev; this.emit('event', { type });
      return;
    }
    let c = null;
    if (e.type === 'meteor') { if (e.got >= e.goal) c = 1; else if (now > e.end) c = e.got / e.goal; }
    if (e.type === 'fuse') { const sum = RES.reduce((a, k) => a + Math.min(1, e.f[k] / e.goal), 0) / 3; if (sum >= 1) c = 1; else if (now > e.end) c = sum; }
    if (e.type === 'sync' && now > e.end) {
      const sc = Object.values(e.score).map((a) => a.reduce((x, y) => x + y, 0) / e.beats.length);
      c = sc.length ? Math.min(1, (sc.reduce((a, b) => a + b, 0) / sc.length) * 1.15) : 0;
    }
    if (MINI[e.type]) c = MINI[e.type].done(e, now - e.start, this);
    if (c === null) return;
    s.event = null;
    const part = Object.keys(e.type === 'sync' ? e.score : e.hits);
    if (!part.length) { this.emit('eventEnd', { type: e.type, c: 0, missed: true }); return; }
    const f = Math.pow(1.6, s.cards.filter((x) => x.id === 'fest').length);
    const got = this.gainSec(75 * c * f);
    const win = c >= (MINI[e.type]?.win || 0.8);
    if (win) { this.buff('fest', 45, now, { all: 2, name: 'おまつり' }); s.shards++; this.count('event'); }
    for (const id of part) if (s.players[id]) this.xp(s.players[id], win ? 40 : 20);
    this.emit('eventEnd', { type: e.type, c, win, got });
    this.log(win ? `全員で${EVENT_NAMES[e.type]}を成功させた! 全生産×2` : `${EVENT_NAMES[e.type]}: 達成度${Math.round(c * 100)}%`);
    this.refresh(now);
  }
  eventBag(all) { // 7種を1回りするまで、同じ物は出さない
    const s = this.s; let left = all.filter((t) => !(s.evBag ||= []).includes(t)); if (!left.length) { s.evBag = []; left = all.filter((t) => t !== s.lastEvent); } return left;
  }
  schedule() {
    const s = this.s; (s.evBag ||= []).push(s.lastEvent); let d = (165 + this.rnd() * 55) * lenOf(s).gap;
    d *= Math.pow(1 / 1.4, s.cards.filter((x) => x.id === 'fest').length);
    if (s.night.type === 'star') d /= 2;
    s.nextEvent = s.time + d;
  }
  trade(id, now) {
    const s = this.s;
    const half = (k) => { s.res[k] = s.res[k].mul(0.5); };
    if (id === 'boost') { half('ore'); this.buff('sake', 180, now, { all: 2, name: '月の酒' }); }
    if (id === 'relic') { half('parts'); const k = this.pick(RES); s.relic[k] += 0.2; s.relics++; this.emit('toast', { text: `遺物「${RELIC_NAMES[k]}」 ${RES_INFO[k].name}+20%` }); }
    if (id === 'gift') this.gainSec(90);
    if (id === 'gamble') { if (this.rnd() < 0.5) { this.gainSec(300); this.emit('toast', { text: '大当たり! 5分ぶんの資源' }); } else this.emit('toast', { text: '外れ…カードは白紙だった' }); }
    if (id === 'shard') { half('know'); s.shards += 2; }
    this.log(`行商人と取引:「${TRADES.find((t) => t.id === id).name}」`);
  }

  // ---- 夜の獣 ----
  beastHp(lv = this.s.beast.lv, n = this.crewNow?.humans || 1) { return Math.round((70 + 28 * Math.min(lv, 4) + 9 * Math.max(0, lv - 4)) * Math.pow(Math.max(1, n), 0.85)); }
  hitBeast(role, n, now, skill = false) {
    const s = this.s, f = s.beast.fight; if (!f) return;
    if (beastForm(f) === 'rock') n *= skill ? 5 : 0.5;
    if (f.heads) { const k = f.heads[role] > 0 ? role : RES.find((r) => f.heads[r] > 0); if (k !== role) n *= 0.5; f.heads[k] = Math.max(0, f.heads[k] - n * 1.5); f.hp = RES.reduce((a, r) => a + f.heads[r], 0); } else f.hp -= n * (role === f.weak ? 3 : 1);
    if (f.hp > 0.001) return;
    if (f.id === 'lord') { this.lordEnd(true, now); return; }
    const d = BEAST[f.id]; this.tally('beast'); Object.assign(s.beast, { fight: null, lv: s.beast.lv + 1, hurt: 0, hurtId: null, readyAt: now + 150000 * lenOf(s).gap, all: s.beast.all * d.all, tap: s.beast.tap * d.tap });
    s.power.max += d.volt || 0; s.shards += d.shard || 0; s.beast.next = this.sample(BEASTS.filter((x) => x.id !== f.id), 2).map((x) => x.id);
    this.emit('beastEnd', { win: true, lv: s.beast.lv, id: f.id }); this.log(`${d.name}を追い払った! ${d.prize}`);
    for (const id of Object.keys(f.dmg)) if (s.players[id]) this.xp(s.players[id], 50);
    this.refresh(now);
  }
  lordEnd(win, now) {
    const s = this.s, f = s.beast.fight; s.beast.fight = null; s.lord = win;
    this.emit('beastEnd', { win, id: 'lord', left: f.hp / f.max }); this.log(win ? '夜の主を追い払った! 曙光×1.3' : '夜の主は、朝日の中に消えていった');
    if (win) for (const id of Object.keys(f.dmg)) if (s.players[id]) this.xp(s.players[id], 120);
    this.completeStep(now);
  }
  beastTick(now) {
    const s = this.s, f = s.beast.fight; if (!f) return;
    if (now > f.end && f.id === 'lord') { this.lordEnd(false, now); return; }
    if (now > f.end) {
      const hurt = Math.min(0.7, 1 - f.hp / f.max); Object.assign(s.beast, { fight: null, readyAt: now + 75000, hurt, hurtId: f.id, next: [f.id, this.pick(BEASTS.filter((x) => x.id !== f.id)).id] });
      this.emit('beastEnd', { win: false, left: f.hp / f.max }); this.log(`${BEAST[f.id].name}は闇に消えた。傷は残っている`); return;
    }
    if (now >= f.turn) { f.weak = this.pick(RES.filter((k) => k !== f.weak)); f.turn = now + (beastForm(f) === 'wind' ? 4000 : 9000); }
    const t = Math.floor(now / 500);
    if (t !== this.beastT) { this.beastT = t; for (const k of this.crewNow.robotRoles) this.hitBeast(k, 0.8, now); }
  }

  // ---- ドローン・炉・鋳直し ----
  drones(dt, now) {
    const s = this.s;
    for (const job of s.drones) {
      if (!job) continue;
      if (RES.includes(job)) {
        const es = EQUIP.filter((e) => e.line === job && eqVisible(s, e) === 'open').reverse();
        for (const e of es) {
          const n = s.eq[e.id] || 0, budget = s.res[e.res].mul(0.2);
          const k = Math.min(10, eqMax(e.id, n, budget, this.rt.cost));
          if (k > 0) { s.res[e.res] = s.res[e.res].sub(eqCost(e.id, n, k, this.rt.cost)); s.eq[e.id] = n + k; break; }
        }
      } else if (job === 'upg') {
        const u = visibleUpgrades(s).sort((a, b) => a.cost - b.cost).find((x) => s.res[x.res].gte(x.cost));
        if (u) { s.res[u.res] = s.res[u.res].sub(u.cost); s.upg[u.id] = 1; this.emit('buyUp', { id: u.id, who: null }); }
      } else if (job === 'pour') this.pour(null, 0.03 * dt, now);
      else if (job === 'tap') for (const k of RES) this.gain(k, this.rt.taps[k].mul(1.5 * dt));
      else if (job === 'cool') { s.heat.temp = Math.max(0, s.heat.temp - 1.8 * dt); if (s.heat.temp > 88 && s.heat.lv > 1) s.heat.lv = 1; }
    }
    this.refresh(now);
  }
  heat(dt, now) {
    const h = this.s.heat;
    if (h.down > now) { h.temp = Math.max(0, h.temp - 3 * dt); return; }
    if (h.down) { h.down = 0; h.lv = 1; }
    h.temp = Math.max(0, h.temp + (HEAT[h.lv].heat - 1) * dt);
    if (h.temp >= 100) { h.temp = 100; h.down = now + 35000; h.lv = 0; this.emit('overheat'); this.log('炉が止まった! 35秒間、全生産×0.4'); this.refresh(now); }
  }
  meltable() { return Object.values(this.s.eq).reduce((a, b) => a + b, 0); }
  recast(now) {
    const s = this.s, n = this.meltable(); if (n < RECAST_MIN) return;
    const before = recastMult(s.recast.melted);
    s.recast.melted += n; s.recast.n++; s.eq = {};
    this.emit('recast', { from: before, to: recastMult(s.recast.melted) });
    this.log(`設備${n}個を鋳直した。倍率×${recastMult(s.recast.melted).toFixed(2)}`);
  }

  // ---- 夜明け(周回) ----
  dawnStars() {
    const s = this.s;
    const base = 8 + 3 * (s.night.n - 1) + Math.floor(s.shards / STAR_FROM_SHARDS) + Math.floor(s.beast.lv / 3) + Math.floor(s.depth / 4);
    return Math.max(1, Math.round(base * (s.lord ? 1.3 : 1) * NIGHT[s.night.type].star * lenOf(s).star * (1 + 0.15 * (s.star.omen || 0))));
  }
  dawn(now) {
    const s = this.s, got = this.dawnStars();
    s.stars += got; s.starsAll += got;
    const ps = this.members(), T = [['fish', '夜のつり人'], ['taps', '黄金の指'], ['pour', '注ぎの名人'], ['chain', '連携の要'], ['hits', '星をつかむ手'], ['beast', '獣をしずめた人'], ['skill', '頼れる特技'], ['buy', '設備の目利き']];
    const titles = {}, free = new Set(ps.map((p) => p.id));
    for (const [k, t] of T) { const b = ps.filter((p) => free.has(p.id) && p.run[k] > 0).sort((a, c) => c.run[k] - a.run[k])[0]; if (b) { titles[b.id] = t; free.delete(b.id); } }
    for (const id of free) titles[id] = '朝を見とどけた人';
    s.dawn = { got, time: Math.round(s.time), night: s.night.n, titles, taps: ps.reduce((a, p) => a + p.run.taps, 0), beasts: s.beast.lv, shards: s.shards, lord: s.lord };
    s.history.push({ n: s.night.n, type: s.night.type, time: Math.round(s.time) }); if (s.history.length > 30) s.history.shift();
    s.voteQ = []; s.vote = null; s.sky = null; this.tally('dawn');
    this.log(`夜明け! 曙光を${got}得た`);
    this.emit('dawn', { got });
    const kept = this.sample([...new Set(s.cards.map((c) => c.id))], 4);
    if (kept.length > 1) this.ask({ kind: 'keep', title: '形見に持っていく1枚', opts: kept }, now);
    this.ask({ kind: 'night', title: '次の夜をえらぶ', opts: ['calm', ...this.sample(NIGHTS.slice(1), 2).map((x) => x.id)] }, now);
  }
  nextNight(type, now) {
    const s = this.s, n = s.night.n + 1;
    Object.assign(s, newRun(s.star, n, type));
    s.order = [...this.sample([0, 1, 2, 3, 4, 5], 6), 6, 7]; // 仕掛けの開く順番は、夜ごとに変わる
    if (s.keep) { s.cards.push({ id: s.keep, t: 0 }); s.keep = null; }
    s.night.startedAt = now;
    for (const p of Object.values(s.players)) { p.run = this.freshRun(); p.mark = null; p.skillAt = 0; if (!s.un[p.role]) p.role = 'ore'; }
    this.emit('night', { n, type });
    this.log(`第${n}夜「${NIGHT[type].name}」が始まった`);
  }
}
const GAMES = ['meteor', 'sync', 'fuse', 'mole', 'code', 'valve'];
export const EVENT_NAMES = { mole: '影ねずみ', code: '灯りの暗号', valve: '圧力弁', meteor: '流星群', sync: 'せーの!', fuse: '停電', trade: '行商人' };
const REFRESH = new Set(['buy', 'up', 'power', 'gearMove', 'gearDrop', 'gearBuy', 'heat', 'star', 'role', 'perk', 'drone']);

// 命令の一覧。成功なら undefined、失敗なら理由を返す
const CALM = new Set(['fish', 'talk', 'chest', 'fever', 'sky']);
export const ACTIONS = {
  tap(R, p, m, now) {
    if (!isInt(m.n, 1, 30)) return 'bad';
    const n = R.bucket(p, m.n, now); if (!n) return 'limit';
    const s = R.s, chance = R.rt.crit + 0.04 * p.perks.filter((x) => x === 'crit').length;
    let k = 0, c = 0, big = 0;
    for (let i = 0; i < n; i++) if (R.rnd() < chance) { c++; if (R.rnd() < CRIT_BIG_P) { big++; R.tally('hyper'); k += CRIT_BIG; } else k += CRIT; } else k++;
    const amt = tapOf(p, R.rt.taps[p.role]).mul(k);
    R.gain(p.role, amt); p.run.taps += n; R.xp(p, n);
    if ((p.hot || 0) < 1) { p.hot = Math.min(1, (p.hot || 0) + HOT_GAIN * n); if (p.hot >= 1) { R.emit('hot', { who: p.id }); R.count('hot'); } }
    R.hand(now); p.tapAt = now; R.heatUp(n + c * 4, now); R.count('tap', n); if (c) R.count('crit', c);
    if (c) R.emit('crit', { amt: tapOf(p, R.rt.taps[p.role]).mul(big ? CRIT_BIG : CRIT), c, big }, p.id);
    if (s.beast.fight) { const f = s.beast.fight, d = n * (1 + 0.5 * p.perks.filter((x) => x === 'party').length); f.dmg[p.id] = (f.dmg[p.id] || 0) + d; p.run.beast += d; R.hitBeast(p.role, d, now); }
  },
  spot(R, p, m, now) { // 太陽の急所に当てた
    const s = R.s, gap = now - (p.spotAt || 0); if (gap < SPOT.wait) return 'limit'; if (s.dawn) return 'done';
    p.streak = gap < SPOT.keep ? (p.streak || 0) + 1 : 1; p.spotAt = now; const gold = p.streak % SPOT.every === 0, k = gold ? SPOT.gold : 1;
    const amt = tapOf(p, R.rt.taps[p.role]).mul(SPOT.taps * k * (1 + 0.1 * Math.min(10, p.streak - 1))); R.gain(p.role, amt); p.run.spot = (p.run.spot || 0) + 1; p.tapAt = now; R.hand(now); R.xp(p, 2); R.heatUp(4 * k, now); R.tally('spot');
    if (s.beast.fight) { const f = s.beast.fight, d = 7 * k; f.dmg[p.id] = (f.dmg[p.id] || 0) + d; p.run.beast += d; R.hitBeast(p.role, d, now); }
    R.emit('spot', { amt, n: p.streak, gold }, p.id);
  },
  reel(R, p, m, now) { const f = p.fish; if (!f?.id) return 'early'; if (m.n !== f.n) return 'gone'; R.reel(p, true, now); },
  help(R, p, m, now) { const q = own(R.s.players, m.who) ? R.s.players[m.who] : null, f = q?.fish; if (!f?.id || !f.big || q === p) return 'gone'; if (f.help[p.id]) return 'limit'; f.help[p.id] = 1; f.at = Math.max(f.at, now - 25000); R.emit('helped', { who: p.id, to: q.id }); },
  say(R, p, m, now) { return typeof m.text === 'string' ? R.say(p, m.text, now) : 'bad'; },
  talk(R, p, m, now) { const t = R.s.talk; if (!t || t.n !== m.n || !TALKS[t.i].a) return 'gone'; if (!isInt(m.v, 0, 1)) return 'bad'; if (!(p.id in t.votes)) R.xp(p, 10); t.votes[p.id] = m.v; },
  nexttalk(R, p, m, now) { if (now < (R.talkAt || 0)) return 'wait'; R.talkAt = now + 4000; R.newTalk(now); },
  play(R, p, m, now) { // みんなで遊ぶ: 誘いに乗る。または、好きな時に自分から始める
    const s = R.s; if (!s.un.event) return 'locked'; if (s.event || s.beast.fight || s.ignite || s.dawn) return 'busy'; let k = s.invite?.type;
    if (m.k !== undefined) { if (!GAMES.includes(m.k)) return 'bad'; if (now < (s.playAt || 0)) return 'wait'; k = m.k; } if (!k) return 'gone';
    p.act = now; s.playAt = now + 90000; s.invite = null; s.going = { k, by: p.id }; R.events(now);
  },
  saw(R, p, m) { if (typeof m.k !== 'string' || !/^[a-z]{2,12}$/.test(m.k)) return 'bad'; if (Object.keys(p.saw ??= {}).length < 60) p.saw[m.k] = 1; },
  chest(R, p, m, now) { if (!R.s.chest || R.s.chest.id !== m.id) return 'gone'; R.openChest(p, now); },
  buy(R, p, m, now) {
    if (!own(EQ, m.id)) return 'bad';
    if (m.n !== 'max' && !isInt(m.n, 1, 1000)) return 'bad';
    const s = R.s, e = EQ[m.id]; if (eqVisible(s, e) !== 'open') return 'locked';
    const cm = R.rt.cost * Math.pow(0.96, p.perks.filter((x) => x === 'deal').length), have = s.eq[e.id] || 0;
    const n = m.n === 'max' ? eqMax(e.id, have, s.res[e.res], cm) : m.n;
    if (n < 1) return 'short';
    const cost = eqCost(e.id, have, n, cm);
    if (s.res[e.res].lt(cost)) return 'short';
    s.res[e.res] = s.res[e.res].sub(cost).max(0); s.eq[e.id] = have + n; p.run.buy += n; R.tally('buy', n); R.xp(p, Math.min(5, n));
    R.hand(now); R.emit('buyEq', { id: e.id, n, from: have, who: p.id });
  },
  up(R, p, m, now) {
    if (!own(UP, m.id)) return 'bad';
    const s = R.s, u = UP[m.id]; if (!upVisible(s, u)) return 'locked';
    if (s.res[u.res].lt(u.cost)) return 'short';
    s.res[u.res] = s.res[u.res].sub(u.cost).max(0); s.upg[u.id] = 1; R.count('up'); R.hand(now); p.run.buy++; R.xp(p, 5);
    R.emit('buyUp', { id: u.id, who: p.id });
  },
  pour(R, p, m, now) {
    const err = R.pour(p, 0.1, now); if (err) return err;
    p.run.pour++; R.xp(p, 3); R.hand(now);
  },
  role(R, p, m, now) {
    if (!RES.includes(m.r)) return 'bad';
    if (!R.s.un[m.r]) return 'locked';
    if (p.role === m.r) return 'same';
    if (now < p.roleAt) return 'wait';
    p.role = m.r; p.roleAt = now + ROLE_CD * 1000;
  },
  skill(R, p, m, now) {
    if (!R.s.un.skill) return 'locked';
    if (now < p.skillAt) return 'wait';
    p.skillAt = now + skillCd(R.s, p) * 1000; p.run.skill++; R.count('skill'); R.xp(p, 15);
    R.castSkill(p.role, p, now);
  },
  vote(R, p, m, now) {
    const v = R.s.vote; if (!v || v.id !== m.id) return 'gone';
    if (!isInt(m.i, 0, v.opts.length - 1)) return 'bad';
    if (!Object.keys(v.votes).length) v.end = now + VOTE_SEC * 1000;
    v.votes[p.id] = m.i; p.act = now;
    R.votes(now);
  },
  perk(R, p, m) {
    if (!p.offer || !isInt(m.i, 0, p.offer.length - 1)) return 'bad';
    p.perks.push(p.offer[m.i]); p.offer = null;
    if (Math.floor(p.lv / 4) > p.perks.length) R.offerPerk(p);
  },
  hit(R, p, m, now) { // イベントでの操作
    const e = R.s.event; if (!e) return 'gone';
    if (!isInt(m.n ?? 1, 1, 10)) return 'bad';
    if (now < e.start || now > e.end) return 'early';
    if (MINI[e.type]) { const err = MINI[e.type].hit(e, p, m, now - e.start, R); if (!err) R.events(now); return err || undefined; }
    const boost = 1 + 0.5 * p.perks.filter((x) => x === 'party').length;
    if (e.type === 'meteor') { const n = R.bucket(p, m.n ?? 1, now); if (!n) return 'limit'; e.got += n * boost; e.hits[p.id] = (e.hits[p.id] || 0) + n; p.run.hits += n; } else if (e.type === 'fuse') {
      if (!RES.includes(m.r)) return 'bad';
      const n = R.bucket(p, m.n ?? 1, now); if (!n) return 'limit';
      e.f[m.r] = Math.min(e.goal, e.f[m.r] + n * boost * (m.r === p.role ? 2 : 1)); e.hits[p.id] = (e.hits[p.id] || 0) + n; p.run.hits += n;
    } else if (e.type === 'sync') {
      const lag = isInt(m.lag, 0, 200) ? m.lag : 0, t = now - lag; // 通信の遅れは0.2秒まで差し引く
      let b = -1, best = 1e9; e.beats.forEach((x, i) => { const d = Math.abs(t - x); if (d < best) { best = d; b = i; } });
      if (best > 900) return 'early';
      const a = (e.score[p.id] ??= e.beats.map(() => 0)), used = ((R.syncUsed ??= {})[e.id] ??= {}), key = p.id + b;
      if (used[key]) return 'limit'; used[key] = 1;
      a[b] = best < 180 ? 1 : best < 380 ? 0.7 : best < 650 ? 0.3 : 0;
      p.run.hits++; R.emit('beat', { who: p.id, b, sc: a[b] });
    }
    R.events(now);
  },
  exp(R, p, m, now) {
    const s = R.s; if (!s.un.exp) return 'locked';
    if (!isInt(m.i, 0, s.exp.offers.length - 1)) return 'bad';
    if (s.exp.active.length >= R.expSlots()) return 'full';
    R.hand(now); R.sendExp(m.i, now);
  },
  ignite(R, p, m, now) {
    const g = R.s.ignite; if (!g) return 'gone';
    if (g.hit[p.id]) return 'same';
    g.hit[p.id] = 1; p.act = now; R.igniteTick(now);
  },
  power(R, p, m) {
    const s = R.s, w = s.power; if (!s.un.power) return 'locked';
    if (!POWER_KEYS.includes(m.k) || (m.d !== 1 && m.d !== -1)) return 'bad';
    const used = POWER_KEYS.reduce((a, k) => a + w[k], 0);
    if (m.d === 1 && used >= powerMax(s)) return 'full';
    if (w[m.k] + m.d < 0) return 'bad';
    w[m.k] += m.d;
  },
  beast(R, p, m, now) {
    const s = R.s; if (!s.un.beast) return 'locked';
    if (s.beast.fight || s.event || s.ignite) return 'busy';
    if (now < s.beast.readyAt) return 'wait';
    if (m.i !== undefined && !isInt(m.i, 0, 1)) return 'bad';
    if (R.teach('beast', now)) { if (s.guide.k === 'beast') s.guide.then ??= { who: p.id, i: m.i ?? 0 }; return; }
    const id = s.beast.next[m.i ?? 0], max = Math.round(R.beastHp(s.beast.lv, R.crew(now).humans) * BEAST[id].hp), hp = max * (s.beast.hurtId === id ? 1 - s.beast.hurt : 1);
    s.beast.fight = { id, hp, max, end: now + 45000, weak: R.pick(RES), turn: now + (id === 'wind' ? 4000 : 9000), dmg: {} };
    if (id === 'tri') s.beast.fight.heads = { ore: hp / 3, parts: hp / 3, know: hp / 3 };
    R.emit('beast', { lv: s.beast.lv + 1, id });
  },
  gearBuy(R, p) {
    const s = R.s; if (!s.un.gears) return 'locked';
    const i = s.gears.cells.indexOf(null); if (i < 0) return 'full';
    const c = gearCost(s); if (s.res.know.lt(c)) return 'short';
    s.res.know = s.res.know.sub(c).max(0); s.gears.bought++;
    s.gears.cells[i] = { k: R.pick(['ore', 'ore', 'parts', 'parts', 'know', 'know', 'amp']), l: 1 };
    R.emit('gear', { i, who: p.id });
  },
  gearMove(R, p, m) {
    const s = R.s; if (!s.un.gears) return 'locked';
    if (!isInt(m.from, 0, 8) || !isInt(m.to, 0, 8) || m.from === m.to) return 'bad';
    const c = s.gears.cells, a = c[m.from], b = c[m.to]; if (!a) return 'gone';
    if (b && a.k === b.k && a.l === b.l) { c[m.to] = { k: a.k, l: a.l + 1 }; c[m.from] = null; R.emit('merge', { i: m.to, l: a.l + 1 }); } else { c[m.to] = a; c[m.from] = b; }
  },
  gearDrop(R, p, m) {
    const s = R.s; if (!s.un.gears) return 'locked';
    if (!isInt(m.i, 0, 8) || !s.gears.cells[m.i]) return 'bad';
    s.gears.cells[m.i] = null;
  },
  drone(R, p, m) {
    const s = R.s; if (!s.un.drones) return 'locked';
    if (!isInt(m.i, 0, s.drones.length - 1)) return 'bad';
    if (m.job !== null && !DRONE_JOBS.some((j) => j.id === m.job && (!j.need || s.un[j.need]))) return 'bad';
    s.drones[m.i] = m.job;
  },
  heat(R, p, m, now) {
    const s = R.s; if (!s.un.heat) return 'locked';
    if (!isInt(m.lv, 0, HEAT.length - 1)) return 'bad';
    if (s.heat.down > now) return 'wait';
    s.heat.lv = m.lv;
  },
  cool(R, p, m, now) {
    const s = R.s; if (!s.un.heat) return 'locked';
    if (!isInt(m.n, 1, 30)) return 'bad';
    const n = R.bucket(p, m.n, now); if (!n) return 'limit';
    s.heat.temp = Math.max(0, s.heat.temp - (0.9 * n) / Math.sqrt(Math.max(1, R.crewNow?.humans || 1)));
    p.run.taps += n; R.xp(p, n);
  },
  recast(R, p, m, now) {
    const s = R.s; if (!s.un.recast || s.dawn) return 'locked';
    if (R.meltable() < RECAST_MIN) return 'short';
    if ([s.vote, ...s.voteQ].some((v) => v?.kind === 'recast')) return 'busy';
    R.ask({ kind: 'recast', title: '設備をすべて溶かす?', opts: ['yes', 'no'], ttl: 180 }, now);
    if (s.vote?.kind === 'recast') { s.vote.votes[p.id] = 0; s.vote.end = now + VOTE_SEC * 1000; R.votes(now); }
  },
  star(R, p, m) {
    if (!own(STAR, m.id)) return 'bad';
    const s = R.s, d = STAR[m.id], lv = s.star[m.id] || 0;
    if (lv >= d.max) return 'max';
    const c = d.cost(lv); if (s.stars < c) return 'short';
    s.stars -= c; s.star[m.id] = lv + 1;
    R.emit('star', { id: m.id, who: p.id });
  },
  stamp(R, p, m, now) {
    if (!isInt(m.i, 0, STAMPS.length - 1)) return 'bad';
    const w = (R.stampAt ??= {}); if (now < (w[p.id] || 0)) return 'wait'; w[p.id] = now + 800;
    R.emit('stamp', { who: p.id, i: m.i });
  },
  rename(R, p, m) {
    const n = cleanName(m.name); if (!n) return 'bad'; p.name = n;
  },
  here() {}, // 「見ています」の合図
};
export function cleanName(v) {
  if (typeof v !== 'string') return '';
  // 制御文字と見えない文字を除く
  return [...v.normalize('NFKC').replace(/[\p{C}\p{Zl}\p{Zp}]/gu, '').replace(/\s+/g, ' ').trim()].slice(0, 10).join('');
}
