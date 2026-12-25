// 画面のファイルを dist/ にまとめ、書き間違いがないかを確かめる。Node.jsだけで動く
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { EQUIP, UPGRADES, CARDS, SECTIONS, STEPS, STARS, NIGHTS, TRADES, PERKS } from '../shared/data.js';
import { STEP_COST, STEP_COST_SHORT } from '../shared/steps.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..'), dist = path.join(ROOT, 'dist');
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
const errors = [];
// 1. 文法
for (const f of ['public', 'shared', 'server', 'tools', 'test'].flatMap((d) => walk(path.join(ROOT, d))).filter((f) => f.endsWith('.js'))) { const r = spawnSync(process.execPath, ['--check', f], { encoding: 'utf8' }); if (r.status) errors.push(`${path.relative(ROOT, f)}: ${r.stderr}`); }
// 2. ゲームデータ
for (const [n, a] of Object.entries({ 設備: EQUIP, 強化: UPGRADES, 導き: CARDS, 星図: STARS, 夜: NIGHTS, 取引: TRADES, 得意: PERKS })) { if (new Set(a.map((x) => x.id)).size !== a.length) errors.push(`${n}のidが重なっています`); for (const x of a) if (!x.name || !x.desc) errors.push(`${n} ${x.id} に名前か説明がありません`); }
for (const T of [STEP_COST, STEP_COST_SHORT]) if (T.length !== SECTIONS.length || T.some((s) => s.length !== STEPS || s.some((c) => c.length !== 3 || c.some((v) => !Number.isFinite(v) || v < 0)))) errors.push('修復に必要な量の表が正しくありません');
// 3. 画面のファイルどうしのつながり
fs.rmSync(dist, { recursive: true, force: true });
fs.cpSync(path.join(ROOT, 'public'), dist, { recursive: true }); fs.cpSync(path.join(ROOT, 'shared'), path.join(dist, 'shared'), { recursive: true });
for (const f of walk(dist)) {
  const t = /\.(js|html|css)$/.test(f) ? fs.readFileSync(f, 'utf8') : '';
  for (const m of t.matchAll(/(?:from |src=|href=|url\()["'](\.?\/[^"'#)]+)["']/g)) { const p = m[1].startsWith('/') ? path.join(dist, m[1]) : path.join(path.dirname(f), m[1]); if (!fs.existsSync(p)) errors.push(`${path.relative(dist, f)} が使う ${m[1]} がありません`); }
}
if (errors.length) { console.error('ビルド失敗\n' + errors.join('\n')); process.exit(1); }
const files = walk(dist); console.log(`ビルド完了: ${files.length}ファイル、${Math.round(files.reduce((a, f) => a + fs.statSync(f).size, 0) / 1024)}KB → dist/`);
