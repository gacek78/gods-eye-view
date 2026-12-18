import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createDictionary, translate } from './dictionary.js';
import { extractFromHtml, decodeEntities } from '../../scripts/i18n-extract.mjs';

const exact = JSON.parse(readFileSync(new URL('./pl.json', import.meta.url)));
const patterns = JSON.parse(
  readFileSync(new URL('./pl.patterns.json', import.meta.url)),
);
const pl = createDictionary(exact, patterns);

test('tłumaczy napis obecny w słowniku', () => {
  assert.equal(translate(pl, 'Collapse panel'), 'Zwiń panel');
});

test('zostawia oryginał, gdy słownika brak wpisu', () => {
  assert.equal(translate(pl, 'Totally unknown label'), null);
});

test('zachowuje spacje i wcięcia z szablonu', () => {
  assert.equal(translate(pl, '\n  Collapse panel\n  '), '\n  Zwiń panel\n  ');
});

test('podnosi tłumaczenie do wersalików, gdy oryginał jest wersalikami', () => {
  assert.equal(translate(pl, 'Live signals'), 'Sygnały na żywo');
  assert.equal(translate(pl, 'LIVE SIGNALS'), 'SYGNAŁY NA ŻYWO');
});

test('dopasowuje mimo innej wielkości liter w oryginale', () => {
  assert.equal(
    translate(pl, 'Collapse Contact panel'),
    translate(pl, 'Collapse contact panel'),
  );
});

test('wzorzec z gwiazdką wstawia zmienną część z powrotem', () => {
  assert.equal(translate(pl, 'Landmark: Pałac Kultury'), 'Punkt: Pałac Kultury');
});

test('zmienna część wzorca też przechodzi przez słownik', () => {
  assert.equal(translate(pl, 'SOURCE · UNKNOWN'), 'ŹRÓDŁO · NIEZNANE');
});

test('pusta wartość w słowniku znaczy "zostaw po angielsku"', () => {
  assert.equal(exact['OpenSky'], '');
  assert.equal(translate(pl, 'OpenSky'), null);
});

test('słownik nie ma kluczy różniących się tylko wielkością liter', () => {
  const seen = new Map();
  for (const key of Object.keys(exact)) {
    const folded = key.toLowerCase();
    assert.equal(
      seen.has(folded),
      false,
      `dublet klucza: ${key} vs ${seen.get(folded)}`,
    );
    seen.set(folded, key);
  }
});

test('nazwy glifów z czcionki ikon nie trafiają do słownika', () => {
  for (const glyph of ['arrow_right', 'chevron_left', 'rocket_launch']) {
    assert.equal(glyph in exact, false, `glif w słowniku: ${glyph}`);
  }
});

test('lista pomijanych elementów obejmuje tablicę klapkową', async () => {
  const source = readFileSync(new URL('./translate.js', import.meta.url), 'utf8');
  for (const marker of ['gev-flap-host', 'material-symbols-outlined']) {
    assert.match(source, new RegExp(marker), `brak ${marker} w SKIP_SELECTOR`);
  }
});

test('encje HTML są odkodowane, bo w DOM stoi już znak', () => {
  assert.equal(decodeEntities('launches &amp; assets'), 'launches & assets');
  assert.equal(decodeEntities('&#x25CE;'), '◎');
});

test('ekstraktor pomija treść elementów z czcionką ikon', () => {
  const { texts } = extractFromHtml(
    '<div><span class="material-symbols-outlined">arrow_right</span>' +
      '<span class="btn-label">Normal</span></div>',
  );
  assert.deepEqual([...texts], ['Normal']);
});

test('słownik pokrywa napisy z szablonów', () => {
  const found = new Set();
  const dir = new URL('../ui/templates/', import.meta.url);
  for (const name of [
    'cockpit',
    'command-dock',
    'context',
    'display-controls',
    'hud-loading',
    'layer-panels',
    'provider-settings',
    'scene-chrome',
    'welcome',
  ]) {
    const html = readFileSync(new URL(`${name}.html`, dir), 'utf8');
    const { texts, attrs } = extractFromHtml(html);
    for (const value of [...texts, ...attrs]) found.add(value);
  }
  const missing = [...found].filter(
    (key) => !(key in exact) && !(key.toLowerCase() in exact),
  );
  assert.deepEqual(
    missing.filter((k) => !Object.keys(exact).some((e) => e.toLowerCase() === k.toLowerCase())),
    [],
    'napisy bez wpisu w słowniku — uruchom `npm run i18n`',
  );
});
