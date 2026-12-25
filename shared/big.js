// 巨大な数。仮数 m (1以上10未満) と指数 e で m×10^e を表す。負の数は資源に使わないが計算途中のため許す。
export class Big {
  constructor(m = 0, e = 0) {
    if (!Number.isFinite(m) || !Number.isFinite(e)) { m = 0; e = 0; }
    if (m === 0) { this.m = 0; this.e = 0; return; }
    const shift = Math.floor(Math.log10(Math.abs(m)));
    if (shift !== 0) { m = shift > 300 || shift < -300 ? m / Math.pow(10, shift) : (shift > 0 ? m / Math.pow(10, shift) : m * Math.pow(10, -shift)); e += shift; }
    if (Math.abs(m) >= 10) { m /= 10; e += 1; } else if (Math.abs(m) < 1) { m *= 10; e -= 1; }
    this.m = m; this.e = e;
  }
  static of(v) {
    if (v instanceof Big) return v;
    if (typeof v === 'number') return new Big(v, 0);
    if (typeof v === 'string') {
      const t = /^(-?\d+(?:\.\d+)?)(?:e([+-]?\d+))?$/i.exec(v.trim());
      if (!t) return new Big(0);
      return new Big(Number(t[1]), Number(t[2] || 0));
    }
    return new Big(0);
  }
  static pow10(x) { const e = Math.floor(x); return new Big(Math.pow(10, x - e), e); }
  // 底(正の数)の n 乗。n は小数でもよい
  static pow(base, n) {
    if (n === 0) return new Big(1);
    const b = Big.of(base);
    if (b.m <= 0) return new Big(0);
    return Big.pow10((Math.log10(b.m) + b.e) * n);
  }
  add(o) {
    o = Big.of(o);
    if (this.m === 0) return o;
    if (o.m === 0) return this;
    const d = this.e - o.e;
    if (d > 17) return this;
    if (d < -17) return o;
    return d >= 0 ? new Big(this.m + o.m * Math.pow(10, -d), this.e) : new Big(this.m * Math.pow(10, d) + o.m, o.e);
  }
  neg() { return new Big(-this.m, this.e); }
  sub(o) { return this.add(Big.of(o).neg()); }
  mul(o) { o = Big.of(o); return new Big(this.m * o.m, this.e + o.e); }
  div(o) { o = Big.of(o); return o.m === 0 ? new Big(0) : new Big(this.m / o.m, this.e - o.e); }
  cmp(o) {
    o = Big.of(o);
    const s = Math.sign(this.m), t = Math.sign(o.m);
    if (s !== t) return s < t ? -1 : 1;
    if (s === 0) return 0;
    if (this.e !== o.e) return (this.e < o.e ? -1 : 1) * s;
    return this.m === o.m ? 0 : this.m < o.m ? -1 : 1;
  }
  gte(o) { return this.cmp(o) >= 0; }
  gt(o) { return this.cmp(o) > 0; }
  lt(o) { return this.cmp(o) < 0; }
  min(o) { o = Big.of(o); return this.cmp(o) <= 0 ? this : o; }
  max(o) { o = Big.of(o); return this.cmp(o) >= 0 ? this : o; }
  isZero() { return this.m === 0; }
  log10() { return this.m <= 0 ? -Infinity : Math.log10(this.m) + this.e; }
  // 通常の数にする。大きすぎる時は上限で止める
  num() { if (this.m === 0) return 0; if (this.e > 307) return this.m > 0 ? Number.MAX_VALUE : -Number.MAX_VALUE; return this.e < -300 ? 0 : Number(this.m + 'e' + this.e); }
  ceil() { return this.e >= 15 ? this : new Big(Math.ceil(this.num() - 1e-9)); }
  toString() { return this.e >= -6 && this.e < 15 ? String(this.num()) : this.m + 'e' + this.e; }
  toJSON() { return this.toString(); }
}
export const B = (v) => Big.of(v);

const UNITS = ['', '万', '億', '兆', '京', '垓', '𥝱', '穣', '溝', '澗', '正', '載', '極', '恒河沙', '阿僧祇', '那由他', '不可思議', '無量大数'];
UNITS[6] = '秭'; // 「𥝱」は表示できない端末があるため、同じ位を表す「秭」を使う

function digits(x) { // 有効3〜4けた
  if (x >= 1000) return String(Math.floor(x));
  if (x >= 100) return String(Math.floor(x));
  if (x >= 10) return (Math.floor(x * 10 + 1e-7) / 10).toString();
  return (Math.floor(x * 100 + 1e-7) / 100).toString();
}
export function fmt(v) {
  const b = Big.of(v);
  if (b.m === 0) return '0';
  if (b.m < 0) return '-' + fmt(b.neg());
  if (b.e < 4) { const n = b.num(); return n >= 100 ? String(Math.floor(n + 1e-7)) : digits(n); }
  const u = Math.floor(b.e / 4);
  if (u < UNITS.length) return digits(b.m * Math.pow(10, b.e - u * 4)) + UNITS[u];
  return (Math.floor(b.m * 100) / 100).toFixed(2) + 'e' + (b.e >= 1e6 ? fmt(b.e) : b.e);
}
export function fmtTime(sec) {
  if (!Number.isFinite(sec) || sec > 360000) return '100時間以上';
  sec = Math.max(0, Math.ceil(sec));
  if (sec < 60) return sec + '秒';
  if (sec < 3600) return Math.floor(sec / 60) + '分' + (sec % 60 ? (sec % 60) + '秒' : '');
  return Math.floor(sec / 3600) + '時間' + (Math.floor(sec / 60) % 60) + '分';
}
