// サーバーとブラウザの両方で使う計算式。結果を決めるのは常にサーバー
import { Big, B } from './big.js';
import { lenOf, ACH_BONUS, RES, SECTIONS, EQUIP, EQ, UP, UPGRADES, NEXT_TIER_NEED, TIER_SEC, MILESTONES, POWER_EACH, POWER_KEYS, gearValue, HEAT, recastMult, STEP_BONUS, STEPS, SKILL_CD, NIGHT_COST, gearCostBase, crewCost, stepTarget, TAIL_HALF, HOT_MUL, PACE, PACE_MIN, PACE_MAX, schedule } from './data.js';
import { DEX_BONUS } from './fish.js';
import { STEP_COST, STEP_COST_SHORT } from './steps.js';

export const milestoneCount = (n) => {
  let c = 0;
  for (const m of MILESTONES) if (n >= m) c++;
  return n >= 150 ? c + Math.floor((n - 100) / 50) : c;
};
export const nextMilestone = (n) => MILESTONES.find((m) => m > n) ?? (Math.floor(n / 50) + 1) * 50;
export const prevMilestone = (n) => (n >= 100 ? Math.floor(n / 50) * 50 : [...MILESTONES].reverse().find((m) => m <= n) ?? 0);

export function eqCost(id, owned, n, costMult) {
  const e = EQ[id];
  return Big.pow(e.growth, owned).mul(e.cost * costMult * (Math.pow(e.growth, n) - 1) / (e.growth - 1)).ceil();
}
export function eqMax(id, owned, have, costMult) {
  const e = EQ[id];
  const first = Big.pow(e.growth, owned).mul(e.cost * costMult);
  const q = B(have).mul(e.growth - 1).div(first).add(1).log10() / Math.log10(e.growth);
  let n = Math.max(0, Math.min(1000, Math.floor(q + 1e-9)));
  while (n > 0 && eqCost(id, owned, n, costMult).gt(have)) n--;
  return n;
}
export const unlocked = (s, key) => !!s.un[key];
export const unlockOf = (s, sec) => SECTIONS[s.order?.[sec] ?? sec]; // その区画を直すと開く仕掛け。第2夜からは順番が変わる
export function eqVisible(s, e) { // 'open' 買える / 'next' 次に開く / null 見えない
  if (!s.un[e.line]) return null;
  if (e.tier === 1) return 'open';
  const prev = s.eq[e.line[0] + (e.tier - 1)] || 0;
  if (s.eq[e.id] || (prev >= NEXT_TIER_NEED && s.sec >= TIER_SEC[e.tier])) return 'open';
  return prev > 0 || (e.tier > 1 && s.sec >= TIER_SEC[e.tier - 1]) ? 'next' : null;
}
export function upVisible(s, u) {
  if (s.upg[u.id]) return false;
  if (!s.un[u.res]) return false;
  if (u.kind === 'eq') return (s.eq[u.eq] || 0) >= u.need && (u.id.endsWith('u1') || !!s.upg[u.id.slice(0, -1) + (Number(u.id.slice(-1)) - 1)]);
  if (u.kind === 'robot' || u.kind === 'skill') { if (!s.un.skill) return false; }
  return u.seq === 0 || !!s.upg[u.id.replace(/\d+$/, '') + u.seq];
}
export const visibleUpgrades = (s) => UPGRADES.filter((u) => upVisible(s, u));

const cnt = (s, id) => s.cards.reduce((n, c) => n + (c.id === id ? 1 : 0), 0);

export function gearBonus(cells) {
  const r = { ore: 0, parts: 0, know: 0 };
  cells.forEach((g, i) => {
    if (!g || g.k === 'amp') return;
    let v = gearValue(g.l), amp = 1;
    for (const j of neighbors(i)) { const h = cells[j]; if (!h) continue; if (h.k === 'amp') amp += 0.4 * h.l; else if (h.k !== g.k) amp += 0.1; }
    r[g.k] += v * amp;
  });
  return r;
}
export function neighbors(i) {
  const x = i % 3, y = (i / 3) | 0, o = [];
  if (x > 0) o.push(i - 1); if (x < 2) o.push(i + 1); if (y > 0) o.push(i - 3); if (y < 2) o.push(i + 3);
  return o;
}
export const gearCost = (s) => B(gearCostBase).mul(Big.pow(1.55, s.gears.bought)).ceil();
export function powerMax(s) { return s.power.max + 3 * cnt(s, 'volt') + 2 * (s.star.volt || 0); }
export const skillCd = (s, p) => {
  let c = SKILL_CD - (s.upg.s1 ? 8 : 0) - (s.upg.s2 ? 8 : 0) - 4 * (s.star.breath || 0);
  if (p) c *= Math.pow(0.88, (p.perks || []).filter((x) => x === 'quick').length);
  return Math.max(12, c);
};

// 倍率をまとめて計算する。crew = {humans, robots, roles}
export function compute(s, now, crew) {
  let all = B(1), tap = B(1), cost = 1, pour = 1, crit = 0.03, skill = 1, tapPct = 0.02;
  const line = { ore: 1, parts: 1, know: 1 };
  all = all.mul(Big.pow(STEP_BONUS, s.sec * STEPS + s.step));
  all = all.mul(Big.pow(1.6, s.star.mem || 0)); tap = tap.mul(Big.pow(1.8, s.star.hand || 0));
  for (const c of s.cards) {
    switch (c.id) {
      case 'deepvein': line.ore *= 1.9; break;
      case 'assembly': line.parts *= 1.9; break;
      case 'library': line.know *= 1.9; break;
      case 'trinity': all = all.mul(1.35); break;
      case 'gamble': all = all.mul(1.7); tap = tap.mul(0.5); break;
      case 'hand': tap = tap.mul(3); break;
      case 'crowd': all = all.mul(1 + 0.12 * (crew.humans + crew.robots)); break;
      case 'cheap': cost *= 0.75; break;
      case 'chain': skill *= 1.8; break;
      case 'crit': crit += 0.07; break;
      case 'pour': pour *= 0.82; break;
      case 'late': all = all.mul(1 + Math.min(1.2, 0.04 * Math.max(0, (s.time - c.t) / 60))); break;
      case 'hunter': all = all.mul(1 + 0.12 * s.beast.lv); break;
      case 'pilgrim': all = all.mul(1 + 0.15 * s.relics); break;
      case 'gearheart': all = all.mul(1 + 0.09 * s.gears.cells.filter(Boolean).length); break;
      case 'fever': all = all.mul(1 + 0.4 * Object.values(s.players || {}).filter((p) => p.online && p.hot >= 0.99).length); break;
      case 'fan': all = all.mul(1 + 0.08 * s.cards.length); break;
      case 'early': if (s.time - c.t < 480) all = all.mul(3); break;
    }
  }
  for (const k of RES) line[k] *= 1 + s.relic[k];
  all = all.mul(1 + s.relic.all); tap = tap.mul(1 + s.relic.tap);
  if (s.un.power) {
    const p = s.power;
    for (const k of RES) line[k] *= (1 + POWER_EACH * p[k]) * (p[k] >= 6 ? 1.4 : 1);
    tap = tap.mul((1 + POWER_EACH * p.tap) * (p.tap >= 6 ? 1.4 : 1));
    if (p.ore === p.parts && p.parts === p.know && p.ore >= 2) all = all.mul(1.25);
  }
  if (s.un.gears) { const g = gearBonus(s.gears.cells); for (const k of RES) line[k] *= 1 + g[k]; }
  if (s.beast.lv) { all = all.mul(s.beast.all); tap = tap.mul(s.beast.tap); }
  if (s.un.heat) all = all.mul(s.heat.down > now ? 0.4 : HEAT[s.heat.lv].mult);
  if (s.recast.melted) all = all.mul(recastMult(s.recast.melted));
  if (crew.roles >= 3) all = all.mul(1.2);
  all = all.mul(1 + 0.04 * Math.max(0, crew.humans - 1));
  if (s.night.type === 'fog') { tap = tap.mul(4 / 0.7); all = all.mul(0.7); }
  if (s.night.type === 'star') pour *= 1.25;
  if (s.night.type === 'cold') { cost *= 1.6; skill *= 2.5; }
  if (s.night.type === 'twin') pour *= 3;
  if (s.night.type === 'deep') pour *= 5;
  for (const b of s.buffs) {
    if (b.until <= now) continue;
    if (b.all) all = all.mul(b.all);
    if (b.tap) tap = tap.mul(b.tap);
    if (b.cost) cost *= b.cost;
    if (b.line) line[b.line] *= b.mul;
    if (b.crit) crit += b.crit;
  }
  all = all.mul(1 + ACH_BONUS * Object.keys(s.ach || {}).length).mul(1 + DEX_BONUS * Object.keys(s.dex || {}).length);
  let tapFlat = 1, robot = 1;
  for (const id in s.upg) {
    const u = UP[id]; if (!u) continue;
    if (u.kind === 'tap') { tapFlat *= u.mult; tapPct += u.pct; } else if (u.kind === 'all') all = all.mul(u.mult); else if (u.kind === 'robot') robot *= u.mult;
  }
  robot *= Math.pow(8, cnt(s, 'robots'));
  // 設備ごとの生産
  const old = Math.pow(6, cnt(s, 'oldpal')), neu = Math.pow(2.2, cnt(s, 'newtech'));
  const top = {};
  for (const e of EQUIP) if (s.eq[e.id]) top[e.line] = e.tier;
  const each = {}, raw = { ore: B(0), parts: B(0), know: B(0) };
  for (const e of EQUIP) {
    const n = s.eq[e.id] || 0;
    let m = Big.pow(2, milestoneCount(n)).mul(e.prod);
    for (let j = 1; j <= 8; j++) if (s.upg[`${e.id}u${j}`]) m = m.mul(2);
    if (e.tier <= 2) m = m.mul(old);
    if (top[e.line] === e.tier) m = m.mul(neu);
    each[e.id] = m.mul(line[e.line]).mul(all);
    raw[e.line] = raw[e.line].add(each[e.id].mul(n));
  }
  const nWeak = cnt(s, 'weak');
  if (nWeak) {
    const ks = RES.filter((k) => s.un[k]);
    const w = ks.reduce((a, k) => (raw[k].lt(raw[a]) ? k : a), ks[0]);
    const f = Math.pow(2.2, nWeak);
    raw[w] = raw[w].mul(f); line[w] *= f;
    for (const e of EQUIP) if (e.line === w) each[e.id] = each[e.id].mul(f);
  }
  const taps = {};
  for (const k of RES) taps[k] = B(tapFlat).mul(line[k]).add(raw[k].mul(tapPct)).mul(tap);
  return { rate: raw, taps, each, cost, pour, crit, skill, robot };
}
export function canBuy(s, cost) { // 設備・強化・歯車のうち、いま買える物があるか
  for (const e of EQUIP) if (eqVisible(s, e) === 'open' && s.res[e.res].gte(eqCost(e.id, s.eq[e.id] || 0, 1, cost))) return true;
  if (UPGRADES.some((u) => s.res[u.res].gte(u.cost) && upVisible(s, u))) return true;
  return !!(s.un.gears && s.res.know.gte(gearCost(s)));
}
export const STAR_FROM_SHARDS = 3;
export function tailwind(s) { // 追い風の倍率。1なら無風
  const over = s.time - s.stepAt - 1.2 * stepTarget(s.sec, s.step, lenOf(s).len);
  return over > 0 ? Math.pow(0.5, over / (TAIL_HALF * lenOf(s).len)) : 1;
}
export function stepNeed(s, pourMult, sec = s.sec, step = s.step) {
  const c = (s.len === 'short' ? STEP_COST_SHORT : STEP_COST)[sec]?.[step];
  if (!c) return null;
  const m = Big.pow(NIGHT_COST, s.night.n - 1).mul(pourMult * crewCost(s.crewN) * tailwind(s)).mul(Big.pow10(s.load || 0));
  return { ore: m.mul(c[0]).ceil(), parts: m.mul(c[1]).ceil(), know: m.mul(c[2]).ceil() };
}
export function paceOf(s) { // 予定との差による必要量の倍率(log10)
  if (s.sec === 0 && s.step < 2) return 0;
  return Math.max(PACE_MIN, Math.min(PACE_MAX, ((PACE / lenOf(s).len) * (schedule(s.sec, s.step, lenOf(s).len) - s.time)) / 60));
}
export function tapOf(p, base) { // 個人の腕前を足したタップ量
  return B(base).mul((1 + 0.05 * (p.lv - 1)) * (1 + HOT_MUL * (p.hot || 0)) * (1 + 0.35 * (p.perks || []).filter((x) => x === 'arm').length));
}
