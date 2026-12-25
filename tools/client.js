// テストとボットで使う、画面なしの接続役
import WebSocket from 'ws';
import { B } from '../shared/big.js';
const R3 = ['ore', 'parts', 'know'];
export class Client {
  constructor(port) { this.port = port; this.s = null; this.q = 0; this.gaps = 0; this.errs = []; this.nos = []; this.fx = []; this.onState = null; this.wait = []; }
  open() { return new Promise((ok, ng) => { const w = (this.ws = new WebSocket(`ws://127.0.0.1:${this.port}/ws`)); w.on('open', ok); w.on('error', ng); w.on('message', (d) => this.recv(JSON.parse(d))); w.on('close', () => { this.closed = true; }); }); }
  recv(m) {
    if (m.t === 'full') { this.s = this.revive(m.d); this.q = m.q; this.pid = m.pid; this.token = m.token; this.now = m.now; this.offset = m.now - Date.now(); } else if (m.t === 's') { if (m.q !== this.q + 1) this.gaps++; this.q = m.q; this.now = m.now; this.offset = m.now - Date.now(); Object.assign(this.s, this.revive(m.d)); } else if (m.t === 'err') this.errs.push(m); else if (m.t === 'no') this.nos.push(m);
    if (m.fx) this.fx.push(...m.fx); if (m.t === 'full' || m.t === 's') this.onState?.(this);
    this.wait = this.wait.filter(([f, ok]) => { if (f(m)) { ok(m); return false; } return true; });
  }
  revive(d) { for (const k of ['res', 'poured']) if (d[k]) for (const r of R3) d[k][r] = B(d[k][r]); if (d.rt) for (const k of ['rate', 'taps', 'each']) for (const r in d.rt[k]) d.rt[k][r] = B(d.rt[k][r]); return d; }
  until(f, ms = 5000, what = '') { return new Promise((ok, ng) => { const t = setTimeout(() => ng(new Error('時間切れ: ' + what)), ms); this.wait.push([f, (m) => { clearTimeout(t); ok(m); }]); }); }
  send(o) { if (this.ws.readyState === 1) this.ws.send(typeof o === 'string' ? o : JSON.stringify(o)); }
  async ask(o) { const p = this.until((m) => m.t === 'full' || m.t === 'err' || m.t === 'left', 5000, o.t); this.send(o); return p; }
  act(a, d = {}) { this.send({ t: 'a', a, ...d }); }
  settle(n = 2) { return new Promise((ok) => { let k = 0; const f = (m) => m.t === 's' && ++k >= n; this.wait.push([f, ok]); }); }
  close() { return new Promise((ok) => { if (this.ws.readyState === 3) return ok(); this.ws.once('close', ok); this.ws.close(); }); }
  kill() { this.ws.terminate(); }
}
export async function join(port, m) { const c = new Client(port); await c.open(); const r = await c.ask(m); return Object.assign(c, { reply: r }); }
