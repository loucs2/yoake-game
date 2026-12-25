// ボットの判断。シミュレーションと9体テストの両方で使う。中くらいの腕前の人をまねる
import { EQUIP, RES, UPGRADES, STARS, POWER_KEYS, EXP_KINDS, HEAT, recastMult } from '../shared/data.js';
import { eqCost, eqMax, eqVisible, upVisible, stepNeed, tapOf, powerMax, gearCost, compute, neighbors } from '../shared/calc.js';
import { B } from '../shared/big.js';

const CARD_RANK = { trinity: 6, gamble: 6, crowd: 5, weak: 6, deepvein: 5, assembly: 5, library: 5, late: 5, newtech: 7, volt: 4, pour: 3, cheap: 3, hand: 5, fest: 3, chain: 4, hunter: 6, pilgrim: 6, gearheart: 5, fever: 4, fan: 6, robots: 2, travel: 2, crit: 3, early: 4, oldpal: 3 };

const awake = (p, now) => p.online && !p.gone && !p.idle && (p.act === undefined || now - p.act < 45000);

export class Bot {
  constructor(idx, rng, opt = {}) { this.i = idx; this.rng = rng; this.opt = { tap: 4, duty: 0.7, think: 3, ...opt }; this.next = 0; this.tapAcc = 0; this.voted = 0; this.beat = {}; }
  // s: 部屋の状態, rt: 計算結果, me: 自分, now: 時刻, dt: 前回からの秒 → 命令の配列
  decide(s, rt, me, now, dt) {
    const out = [], r = this.rng;
    const e = s.event;
    // タップ
    this.tapAcc += this.opt.tap * this.opt.duty * dt * (0.7 + 0.6 * r());
    let n = Math.floor(this.tapAcc); this.tapAcc -= n;
    if (e && now >= e.start && now <= e.end) {
      if (e.type === 'meteor' && n) { out.push({ a: 'hit', n: Math.min(10, n) }); n = 0; }
      if (e.type === 'fuse' && n) { const k = e.f[me.role] < e.goal ? me.role : RES.find((x) => e.f[x] < e.goal); if (k) out.push({ a: 'hit', r: k, n: Math.min(10, n) }); n = 0; }
      if (e.type === 'sync') for (let b = 0; b < e.beats.length; b++) if (!this.beat[e.id + ':' + b] && now >= e.beats[b] - 100) { this.beat[e.id + ':' + b] = 1; if (now - e.beats[b] < 600) out.push({ a: 'hit', lag: 0 }); }
    }
    if (e && now >= e.start && now <= e.end) { // 連打ではないイベント
      const t = now - e.start, k = e.id + ':';
      if (e.type === 'mole') { n = 0; e.m.forEach((x, j) => { if (!x[2] && !e.hit[j] && !this.beat[k + j] && t > x[0] + 350 + 250 * (this.i % 4) && t < x[0] + e.stay) { this.beat[k + j] = 1; if (r() < 0.75) out.push({ a: 'hit', j }); } }); }
      if (e.type === 'code') { n = 0; const i = e.r.findIndex((x) => t > x.go + 300 && t < x.to), q = e.pos[me.id]?.[i] || 0; if (i >= 0 && q >= 0 && q < e.r[i].k.length && now > (this.key || 0)) { this.key = now + 700; out.push({ a: 'hit', k: r() < 0.94 ? e.r[i].k[q] : (e.r[i].k[q] + 1) % 4 }); } }
      if (e.type === 'valve') { n = 0; const id = k + e.i; this.aim = this.aimId === id ? this.aim : 35 + r() * 25; this.aimId = id; if (e.pop === null && !(me.id in e.lock) && 100 * Math.pow(Math.max(0, t - e.rs) / 8000, 1.3) > this.aim) out.push({ a: 'hit', lag: 0 }); }
    }
    if (s.un.heat && !s.beast.fight && s.heat.lv > 1 && s.heat.temp > 45 && n) { out.push({ a: 'cool', n: Math.min(30, n) }); n = 0; }
    if (s.chest && this.chest !== s.chest.id) { this.cw = (this.cw || 0) + dt; if (this.cw > 2 + this.i % 5) { this.cw = 0; this.chest = s.chest.id; out.push({ a: 'chest', id: s.chest.id }); } }
    if (n) out.push({ a: 'tap', n: Math.min(30, n) });
    if (s.guide && me.saw && !me.saw[s.guide.k] && this.gk !== s.guide.k) { this.gk = s.guide.k; out.push({ a: 'saw', k: s.guide.k }); }
    if (!s.dawn && now > (this.sp || 0) && !(e && now >= e.start)) { this.sp = now + 1300 + r() * 5500; out.push({ a: 'spot' }); }
    if (me.fish && (me.fish.id || me.fish.bite)) { if (this.fn !== me.fish.n) { this.fn = me.fish.n; this.ft = now + 1500 + r() * 20000; } else if (now > this.ft) { this.ft = now + 1e9; out.push({ a: 'reel', n: me.fish.n }); } }
    if (s.invite && this.iv !== s.invite.end) { this.iv = s.invite.end; this.it = now + 3000 + r() * 30000; } else if (s.invite && now > this.it) { this.it = now + 1e9; out.push({ a: 'play' }); }
    if (s.ignite && !s.ignite.hit[me.id]) { this.ig = (this.ig || 0) + dt; if (this.ig > 1.5 + (this.i % 4)) { this.ig = 0; out.push({ a: 'ignite' }); } }
    if (now < this.next) return out;
    this.next = now + this.opt.think * 1000 * (0.6 + 0.8 * r());
    if (me.offer) out.push({ a: 'perk', i: Math.floor(r() * me.offer.length) });
    if (s.un.skill && now >= me.skillAt) out.push({ a: 'skill' });
    const v = s.vote;
    if (v && this.voted !== v.id) {
      this.voted = v.id; let i = 0;
      if (v.kind === 'card') i = v.opts.map((id, j) => [(CARD_RANK[id] || 1) + r() * 3, j]).sort((a, b) => b[0] - a[0])[0][1];
      else if (v.kind === 'keep') i = 0; else if (v.kind === 'recast') i = 0; else i = Math.floor(r() * v.opts.length);
      if (v.kind === 'night') i = this.opt.night ? Math.max(0, v.opts.indexOf(this.opt.night)) : 0;
      if (v.kind !== 'night' || !s.stars || !this.starBuy(s, out)) out.push({ a: 'vote', id: v.id, i }); else this.voted = 0;
    }
    // 役割: 人数で分担。1人なら足りない資源へ
    const open = RES.filter((k) => s.un[k]);
    const mates = Object.values(s.players).filter((p) => awake(p, now)).map((p) => p.id).sort();
    let want = open[mates.indexOf(me.id) % open.length];
    if (mates.length === 1) { const need = stepNeed(s, rt.pour); if (need) want = open.map((k) => [need[k].sub(s.poured[k]).sub(s.res[k]).max(0).div(rt.rate[k].add(rt.taps[k])).num(), k]).sort((a, b) => b[0] - a[0])[0][1]; }
    if (want !== me.role && now >= me.roleAt) out.push({ a: 'role', r: want });
    this.shop(s, rt, me, now, out);
    this.toys(s, rt, me, now, out);
    return out;
  }
  starBuy(s, out) {
    const o = STARS.filter((d) => (s.star[d.id] || 0) < d.max && d.cost(s.star[d.id] || 0) <= s.stars).map((d) => [d.cost(s.star[d.id] || 0) / ({ mem: 3, hand: 1.2, start: 2, omen: 1, volt: 1 }[d.id] || 0.7), d]).sort((a, b) => a[0] - b[0])[0];
    if (!o) return false; out.push({ a: 'star', id: o[1].id }); return true;
  }
  shop(s, rt, me, now, out) {
    const res = { ...s.res };
    // まず修復。残り時間が短い時は注ぐ
    const n0 = s.sec < 8 ? stepNeed(s, rt.pour) : null, need = n0 && n0.ore.e < 299 ? n0 : null;
    if (need) {
      const eta = Math.max(...RES.map((k) => { const l = need[k].sub(s.poured[k]).sub(res[k]); return l.m <= 0 ? 0 : l.div(rt.rate[k].add(rt.taps[k]).max(1e-9)).num(); }));
      const at = s.night.n * 100 + s.sec * 10 + s.step; if (this.at !== at) { this.at = at; this.since = now; }
      const wait = (now - this.since) / 1000; // 長引くほど、設備より修復を優先する
      if (wait > 60 && this.rng() < Math.min(0.6, wait / 600)) out.push({ a: 'pour' });
      if (eta < 30) { for (let j = 0; j < 10; j++) out.push({ a: 'pour' }); return; }
    }
    for (const u of UPGRADES.filter((x) => upVisible(s, x)).sort((a, b) => a.cost - b.cost)) {
      if (res[u.res].gte(u.cost)) { out.push({ a: 'up', id: u.id }); res[u.res] = res[u.res].sub(u.cost); }
    }
    // 設備: もとが取れるまでの時間が短い順。1回の判断で3種まで
    let n = 0;
    const list = EQUIP.filter((e) => eqVisible(s, e) === 'open').map((e) => {
      const have = s.eq[e.id] || 0, cost = eqCost(e.id, have, 1, rt.cost);
      return { e, have, cost, val: rt.each[e.id].m > 0 ? cost.div(rt.each[e.id]).num() : 1e9 };
    }).sort((a, b) => a.val - b.val);
    const seen = {};
    for (const { e, have, cost } of list) {
      if (n >= 3) break;
      if (seen[e.line]) continue;
      const k = Math.min(this.opt.bulk || 10, eqMax(e.id, have, res[e.res].mul(0.6), rt.cost));
      if (k > 0) { out.push({ a: 'buy', id: e.id, n: k }); res[e.res] = res[e.res].sub(eqCost(e.id, have, k, rt.cost)); n++; seen[e.line] = 1; } else if (res[e.res].gte(cost)) { out.push({ a: 'buy', id: e.id, n: 1 }); res[e.res] = res[e.res].sub(cost); n++; seen[e.line] = 1; }
    }
  }
  toys(s, rt, me, now, out) {
    const lead = Object.values(s.players).filter((p) => awake(p, now)).map((p) => p.id).sort()[0] === me.id;
    if (!lead) return;
    if (s.un.exp && s.exp.active.length < (s.sec >= 5 ? 2 : 1)) out.push({ a: 'exp', i: Math.floor(this.rng() * s.exp.offers.length) });
    if (s.un.power) { const used = POWER_KEYS.reduce((a, k) => a + s.power[k], 0); if (used < powerMax(s)) out.push({ a: 'power', k: ['ore', 'parts', 'know'].sort((a, b) => s.power[a] - s.power[b])[0], d: 1 }); }
    if (s.un.beast && !s.beast.fight && !s.event && now >= s.beast.readyAt) out.push({ a: 'beast', i: this.rng() < 0.5 ? 0 : 1 });
    if (s.un.gears) {
      const c = s.gears.cells;
      let done = false;
      for (let i = 0; i < 9 && !done; i++) for (let j = i + 1; j < 9; j++) if (c[i] && c[j] && c[i].k === c[j].k && c[i].l === c[j].l) { out.push({ a: 'gearMove', from: i, to: j }); done = true; break; }
      if (!done) { if (c.includes(null)) { if (s.res.know.gte(gearCost(s))) out.push({ a: 'gearBuy' }); } else { let m = 0; c.forEach((g, i) => { if (g.l < c[m].l) m = i; }); out.push({ a: 'gearDrop', i: m }); } }
    }
    if (s.un.drones) ['parts', 'upg', s.un.heat ? 'cool' : 'ore'].forEach((j, i) => { if (s.drones[i] !== j) out.push({ a: 'drone', i, job: j }); });
    if (s.un.heat && s.heat.down < now) { const lv = s.heat.temp > 70 ? 1 : s.heat.temp < 35 ? 3 : s.heat.lv; if (lv !== s.heat.lv) out.push({ a: 'heat', lv }); }
    if (s.un.recast && !s.dawn) { const t = Object.values(s.eq).reduce((a, b) => a + b, 0); if (recastMult(s.recast.melted + t) / recastMult(s.recast.melted) > 1.9 && t > 150 && now - (this.rc || 0) > 60000) { this.rc = now; out.push({ a: 'recast' }); } }
  }
}
