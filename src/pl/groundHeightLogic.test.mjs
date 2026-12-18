import test from 'node:test';
import assert from 'node:assert/strict';
import { formatHeight } from './groundHeightLogic.js';

const plain = (text) => text.replace(/\s/g, ' ');

test('metry z bliska, kilometry z wysoka', () => {
  assert.equal(plain(formatHeight(540.4)), '540 m');
  assert.equal(plain(formatHeight(15_240)), '15,2 km');
  assert.equal(plain(formatHeight(1_100_000, 'en')), '1,100 km');
});

test('pod terenem pokazuje zero, bez danych nic', () => {
  assert.equal(plain(formatHeight(-3)), '0 m');
  assert.equal(formatHeight(Number.NaN), null);
});
