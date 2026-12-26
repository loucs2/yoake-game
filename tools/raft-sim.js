// いかだの1周にかかる時間を早送りで計算する。 node tools/raft-sim.js [人数] [play|chat|idle] [乱数]
import { fileURLToPath } from 'node:url';
import { Raft } from '../server/raft.js';
import { COST, SAIL, wants } from '../shared/raft.js';
export function runRaft(n, style = 'play', seed = 1, maxMin = 240) {
  let now = 1.7e12; const t0 = now, R = Raft.create('x', 'x', now, seed), ids = [...Array(n).keys()].map((i) => 'p' + i); for (const i of ids) { R.addPlayer(i, i, i, now); R.setOnline(i, true, now); }
  const seas = [], buys = [], ev = {}; let quiet = 0, lastEv = 0;
  while (!R.s.dawn && now - t0 < maxMin * 60000) {
    now += 200; R.tick(now); const s = R.s, sec = (now - t0) / 1000;
    if (style !== 'idle') ids.forEach((id, k) => { const p = s.players[id]; if (style === 'chat' && (sec + k * 13) % 60 > 15) return; // だべりながら: 1分に15秒だけ触る
      if (R.rnd() < 0.55) return; if (s.boss || p.line?.max) { R.act(id, { a: 'pull' }, now); return; }
      if (s.box && R.rnd() < 0.05) R.act(id, { a: 'box' }, now); if (R.rnd() < 0.1) { const w = wants(s), g = w.find((x) => COST[x.id] <= s.shell); if (g) R.act(id, { a: 'buy', id: g.id }, now); else if (!w.length && s.shell >= SAIL[s.sea]) R.act(id, { a: 'sail' }, now); }
      if ((!p.line || !p.line.i) && !s.boss && R.rnd() < 0.25) { const h = s.shadows.filter((x) => !x.by).sort((a, b) => b.z - a.z)[0]; if (h) R.act(id, { a: 'cast', x: 0.5, y: 0.5, i: h.i }, now); } });
    for (const f of R.fx) { ev[f.k] = (ev[f.k] || 0) + 1; if (f.k === 'sail') seas.push(Math.round(sec / 6) / 10); if (f.k === 'buy') buys.push(sec); if (['land', 'buy', 'boss', 'box', 'sky', 'dish', 'sail'].includes(f.k)) { quiet = Math.max(quiet, sec - lastEv); lastEv = sec; } } R.fx.length = 0;
  }
  return { min: Math.round((now - t0) / 6000) / 10, done: !!R.s.dawn, seas, firstBuy: Math.round(buys[0]), gap: Math.round(Math.max(...buys.slice(1).map((b, i) => b - buys[i]))), quiet: Math.round(quiet), dex: Object.keys(R.s.dex).length, per: Math.round((ev.land / n / (now - t0)) * 600000) / 10, ev };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const [n, st, sd] = process.argv.slice(2), L = n ? [[+n, st || 'play', +sd || 1]] : [[1, 'play'], [4, 'play'], [9, 'play'], [1, 'chat'], [4, 'chat'], [9, 'chat'], [1, 'idle'], [4, 'idle']]; for (const [a, b, c] of L) { const { ev, ...r } = runRaft(a, b, c || 1); console.log(a + '人', b, JSON.stringify(r), JSON.stringify(ev)); } }
