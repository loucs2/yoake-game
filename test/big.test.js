import test from 'node:test';
import assert from 'node:assert/strict';
import { Big, B, fmt, fmtTime } from '../shared/big.js';

test('四則と比較', () => {
  assert.equal(B(2).add(3).num(), 5); assert.equal(B(5).sub(5).num(), 0); assert.equal(B(1.5).mul(4).num(), 6); assert.equal(B(7).div(2).num(), 3.5);
  assert.ok(B(1e20).gt(9e19)); assert.ok(B(-1).lt(0)); assert.ok(B(0).lt(1)); assert.equal(B(0).cmp(0), 0);
});
test('通常の数の上限(1e308)を超えても壊れない', () => {
  const x = B(1e300).mul(1e300); assert.equal(x.e, 600);
  assert.ok(x.add(1).gte(x)); assert.equal(x.sub(x).num(), 0); assert.equal(x.num(), Number.MAX_VALUE);
  const y = Big.pow(1.13, 1e7); assert.ok(Number.isFinite(y.m) && y.e > 5e5); assert.match(fmt(y), /e/); assert.equal(B(JSON.parse(JSON.stringify(y))).cmp(y), 0);
});
test('不正な値は0になり、NaNや無限大が広がらない', () => { for (const v of [NaN, Infinity, 'abc', null, undefined, {}, '1e', '--1']) assert.equal(B(v).num(), 0); assert.equal(B(1).div(0).num(), 0); });
test('日本語の単位で表示', () => { assert.equal(fmt(0), '0'); assert.equal(fmt(9999), '9999'); assert.equal(fmt(12345), '1.23万'); assert.equal(fmt(1.5e12), '1.5兆'); assert.equal(fmt('1e68'), '1無量大数'); assert.equal(fmt('1.234e5000'), '1.23e5000'); assert.equal(fmtTime(75), '1分15秒'); });
