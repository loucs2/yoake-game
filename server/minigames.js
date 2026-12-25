// 全員イベントのうち、連打ではない3種。時刻はすべて e.start からのミリ秒で持つ
//   mole: 影ねずみ(出てきたねずみだけを押す。猫を押すと減る)
//   code: 灯りの暗号(光った順を覚えて、同じ順に押す)
//   valve: 圧力弁(破裂する前に、できるだけ高い所で止める)
import { pressure } from '../shared/puzzle.js';
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
export const MINI = {
  mole: {
    make(e, n, R) {
      const k = Math.min(4, 1 + Math.floor(n / 2)); e.end = 20000; e.m = []; e.hit = {}; const busy = Array(9).fill(-1); // m: [出る時刻, 穴, 猫なら1]
      for (let t = 0; t < 18200; t += 1050) for (let j = 0; j < k; j++) { const free = busy.map((b, i) => [b, i]).filter(([b]) => b <= t); if (free.length < 3) break; const i = R.pick(free)[1]; busy[i] = t + 1900; e.m.push([t + Math.floor(R.rnd() * 300), i, R.rnd() < 0.22 ? 1 : 0]); }
      e.stay = 1500; e.goal = Math.max(4, Math.round(e.m.filter((x) => !x[2]).length * 0.7)); e.got = 0;
    },
    hit(e, p, m, t) {
      const x = Number.isInteger(m.j) && Object.hasOwn(e.m, m.j) ? e.m[m.j] : null; if (!x) return 'bad';
      if (Object.hasOwn(e.hit, m.j)) return 'gone'; if (t < x[0] - 100 || t > x[0] + e.stay + 400) return 'early'; // 通信の遅れのぶん、少し待つ
      e.hit[m.j] = p.id; e.got = Math.max(0, e.got + (x[2] ? -1 : 1)); e.hits[p.id] = (e.hits[p.id] || 0) + 1; if (!x[2]) p.run.hits++; return null;
    },
    done: (e, t) => (e.got >= e.goal ? 1 : t > e.len ? e.got / e.goal : null),
  },
  code: {
    make(e, n, R) {
      e.r = []; e.pos = {}; let t = 0; // r: {k:光る順, at:光り始め, go:押せる時刻, to:締め切り}
      for (const [len, sec] of [[3, 5], [4, 6], [5, 7]]) { const k = []; while (k.length < len) { const x = Math.floor(R.rnd() * 4); if (x !== k.at(-1)) k.push(x); } const go = t + len * 650 + 200; e.r.push({ k, at: t, go, to: go + sec * 1000 }); t = go + sec * 1000 + 900; }
      e.end = t; e.step = 650;
    },
    hit(e, p, m, t, R) {
      const i = e.r.findIndex((r) => t >= r.go - 100 && t <= r.to + 300); if (i < 0) return 'early'; if (!Number.isInteger(m.k) || m.k < 0 || m.k > 3) return 'bad';
      const q = (e.pos[p.id] ??= [0, 0, 0]), r = e.r[i]; if (q[i] < 0 || q[i] >= r.k.length) return 'limit'; // 間違えた回は、合っていた数を負の数で残す(-1=0個)
      e.hits[p.id] = 1; if (r.k[q[i]] === m.k) { q[i]++; if (q[i] === r.k.length) { p.run.hits += 3; R.emit('codeOk', { who: p.id, i }); if (q.every((v, j) => v === e.r[j].k.length)) R.count('perfect'); } } else { q[i] = -1 - q[i]; R.emit('codeNg', { who: p.id, i }); } return null;
    },
    done(e, t) { const a = Object.values(e.pos), last = e.r.length - 1; if (t <= e.len && !(a.length && t > e.r[last].go && Object.keys(e.hits).length >= e.n && a.every((q) => q[last] < 0 || q[last] >= e.r[last].k.length))) return null; const all = e.r.reduce((x, r) => x + r.k.length, 0); return Math.min(1, mean(a.map((q) => q.reduce((x, v) => x + (v < 0 ? -1 - v : v), 0) / all)) * 1.1); },
  },
  valve: {
    make(e, n, R) { e.end = 60000; e.i = 0; e.rs = 0; e.lock = {}; e.sum = {}; e.secret = R.rnd() * 65 + 35; e.pop = null; }, // secret(破裂する目盛り)は画面に送らない
    hit(e, p, m, t, R) {
      if (e.pop !== null || Object.hasOwn(e.lock, p.id)) return 'limit'; const lag = Number.isInteger(m.lag) && m.lag >= 0 && m.lag <= 200 ? m.lag : 0, x = pressure(t - lag - e.rs); if (x < 5) return 'early'; if (x >= e.secret) return 'late';
      e.lock[p.id] = Math.round(x); e.hits[p.id] = 1; if (x >= 50) p.run.hits += 2; R.emit('valve', { who: p.id, x: Math.round(x) }); return null;
    },
    done(e, t, R) {
      const here = R.hands(e.start + t).map((p) => p.id);
      if (e.pop === null) { const x = pressure(t - e.rs), all = here.length && here.every((id) => Object.hasOwn(e.lock, id)); if (x < e.secret && !all) return null; e.pop = Math.round(Math.min(x, e.secret)); e.burst = !all; e.next = t + 2300; for (const id of new Set([...here, ...Object.keys(e.lock)])) (e.sum[id] ??= []).push(Object.hasOwn(e.lock, id) ? Math.min(1.25, e.lock[id] / 60) : 0.15); R.emit('pop', { burst: e.burst, x: e.pop }); return null; }
      if (t < e.next) return null; if (e.i >= 2) return Math.min(1, mean(Object.entries(e.sum).filter(([id]) => e.hits[id]).map(([, a]) => mean(a))));
      e.i++; e.rs = t + 600; e.lock = {}; e.pop = null; e.secret = R.rnd() * 65 + 35; return null;
    },
    win: 0.6,
  },
};
