import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { declutter, maxTierForHeight } from './cityNamesLogic.js';

const cities = JSON.parse(
  readFileSync(new URL('./cities.json', import.meta.url), 'utf8'),
);

test('z wysoka tylko stolice wojewodztw, nizej coraz wiecej', () => {
  assert.equal(maxTierForHeight(1_000_000), 0);
  assert.equal(maxTierForHeight(200_000), 1);
  assert.equal(maxTierForHeight(100_000), 2);
  assert.equal(maxTierForHeight(15_000), 3);
  assert.equal(maxTierForHeight(800), -1);
  assert.equal(maxTierForHeight(9_000_000), -1);
});

test('nachodzacy napis ustepuje wczesniejszemu', () => {
  const box = (x, y) => ({ x, y, width: 60, height: 18 });
  assert.deepEqual(declutter([box(0, 0), box(30, 5), box(200, 0)]), [0, 2]);
});

test('lista miast: 18 stolic, posortowana od najwazniejszych', () => {
  assert.equal(cities.filter((c) => c[3] === 0).length, 18);
  assert.ok(cities.every((c, i) => i === 0 || cities[i - 1][3] <= c[3]));
});
