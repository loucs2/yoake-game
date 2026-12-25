import test from 'node:test';
import assert from 'node:assert/strict';
import { simulate } from '../tools/sim.js';
for (const n of [1, 4, 9]) test(`進行: ${n}人で1周が120分±25%、最初の30分に空白60秒未満`, () => {
  const r = simulate({ players: n, seed: 42, maxMin: 260 }); assert.equal(r.errors, 0); assert.ok(r.firstUp <= 30, `最初の強化 ${r.firstUp}秒`); assert.ok(r.gapMax < 60, `空白 ${r.gapMax}秒`); const m = r.nights[0]?.min; assert.ok(m >= 90 && m <= 150, `1周 ${m}分`);
});
test('進行: 4人のうち2人が放置でも、のんびりした1人でも止まらない', () => { const a = simulate({ players: 4, idle: 2, seed: 7, maxMin: 260 }).nights[0]?.min, b = simulate({ players: 1, seed: 7, bot: { tap: 2, duty: 0.4, think: 8, bulk: 3 }, maxMin: 260 }).nights[0]?.min; assert.ok(a <= 150, `2人放置 ${a}分`); assert.ok(b <= 180, `のんびり ${b}分`); });
