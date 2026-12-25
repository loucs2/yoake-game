// QRコードを自前で作る(誤り訂正L・バージョン1〜5・バイト形式。106文字まで)
const CAP = [0, 19, 34, 55, 80, 108], ECC = [0, 7, 10, 15, 20, 26];
const EXP = [], LOG = [];
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
const gmul = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);
function rs(data, n) {
  let g = [1];
  for (let i = 0; i < n; i++) { const r = Array(g.length + 1).fill(0); g.forEach((c, j) => { r[j] ^= c; r[j + 1] ^= gmul(c, EXP[i]); }); g = r; }
  const m = [...data, ...Array(n).fill(0)];
  for (let i = 0; i < data.length; i++) { const f = m[i]; if (f) for (let j = 0; j < g.length; j++) m[i + j] ^= gmul(g[j], f); }
  return m.slice(data.length);
}
export function qrMatrix(text) {
  const bytes = [...new TextEncoder().encode(text)];
  const v = [1, 2, 3, 4, 5].find((k) => bytes.length + 2 <= CAP[k]); if (!v) return null;
  const bits = []; const put = (x, n) => { for (let i = n - 1; i >= 0; i--) bits.push((x >> i) & 1); };
  put(4, 4); put(bytes.length, 8); bytes.forEach((b) => put(b, 8)); put(0, Math.min(4, CAP[v] * 8 - bits.length));
  while (bits.length % 8) bits.push(0);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));
  for (let i = 0; data.length < CAP[v]; i++) data.push(i % 2 ? 17 : 236);
  const all = [...data, ...rs(data, ECC[v])], stream = all.flatMap((b) => [7, 6, 5, 4, 3, 2, 1, 0].map((i) => (b >> i) & 1));
  const n = 17 + 4 * v, m = Array.from({ length: n }, () => Array(n).fill(null));
  const finder = (r, c) => { for (let i = -1; i < 8; i++) for (let j = -1; j < 8; j++) if (m[r + i]?.[c + j] !== undefined) m[r + i][c + j] = i >= 0 && i < 7 && j >= 0 && j < 7 && (i % 6 === 0 || j % 6 === 0 || (i > 1 && i < 5 && j > 1 && j < 5)) ? 1 : 0; };
  finder(0, 0); finder(0, n - 7); finder(n - 7, 0);
  if (v > 1) { const p = n - 7; for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) m[p + i][p + j] = Math.max(Math.abs(i), Math.abs(j)) !== 1 ? 1 : 0; }
  for (let i = 8; i < n - 8; i++) m[6][i] = m[i][6] = (i + 1) % 2;
  const fmtAt = []; // 形式情報の場所
  for (let i = 0; i < 15; i++) fmtAt.push([i < 6 ? [8, i] : i === 6 ? [8, 7] : i === 7 ? [8, 8] : i === 8 ? [7, 8] : [14 - i, 8], i < 7 ? [n - 1 - i, 8] : [8, n - 15 + i]]);
  fmtAt.flat().forEach(([r, c]) => { m[r][c] = 0; }); m[n - 8][8] = 1;
  const free = m.map((r) => r.map((x) => x === null));
  let k = 0, up = true;
  for (let c = n - 1; c > 0; c -= 2) { if (c === 6) c--; for (let i = 0; i < n; i++) { const r = up ? n - 1 - i : i; for (const d of [c, c - 1]) if (free[r][d]) m[r][d] = stream[k++] ?? 0; } up = !up; }
  const M = [(r, c) => (r + c) % 2, (r) => r % 2, (r, c) => c % 3, (r, c) => (r + c) % 3, (r, c) => ((r >> 1) + ((c / 3) | 0)) % 2, (r, c) => ((r * c) % 2) + ((r * c) % 3), (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2, (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2];
  let best = null, low = Infinity;
  M.forEach((f, id) => {
    const q = m.map((r, i) => r.map((x, j) => (free[i][j] && f(i, j) === 0 ? x ^ 1 : x)));
    let d = (1 << 3) | id, e = d << 10; for (let i = 14; i >= 10; i--) if ((e >> i) & 1) e ^= 0x537 << (i - 10);
    const w = ((d << 10) | e) ^ 0x5412;
    fmtAt.forEach((ps, i) => ps.forEach(([r, c]) => { q[r][c] = (w >> (14 - i)) & 1; })); q[n - 8][8] = 1;
    let s = 0; // 読みにくい模様ほど点が高い
    for (const g of [q, q[0].map((_, j) => q.map((r) => r[j]))]) for (const r of g) { let run = 1; for (let j = 1; j <= n; j++) { if (r[j] === r[j - 1]) run++; else { if (run >= 5) s += run - 2; run = 1; } } s += (r.join('').match(/(?=10111010000|00001011101)/g) || []).length * 40; }
    for (let i = 1; i < n; i++) for (let j = 1; j < n; j++) if (q[i][j] === q[i - 1][j] && q[i][j] === q[i][j - 1] && q[i][j] === q[i - 1][j - 1]) s += 3;
    if (s < low) { low = s; best = q; }
  });
  return best;
}
export function qrSvg(text) {
  const m = qrMatrix(text); if (!m) return null;
  const n = m.length + 8, ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${n} ${n}`); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', '参加用のQRコード');
  const bg = document.createElementNS(ns, 'rect'); bg.setAttribute('width', n); bg.setAttribute('height', n); bg.setAttribute('fill', '#fff');
  const p = document.createElementNS(ns, 'path'); p.setAttribute('d', m.map((r, i) => r.map((x, j) => (x ? `M${j + 4} ${i + 4}h1v1h-1z` : '')).join('')).join('')); p.setAttribute('fill', '#12142b');
  svg.append(bg, p); return svg;
}
