#!/usr/bin/env node
/**
 * Wyciąga teksty interfejsu z szablonów HTML do słownika tłumaczeń.
 *
 * Słownik jest kluczowany angielskim oryginałem, więc zmiany w kodzie autora
 * nigdy nie kolidują z naszymi tłumaczeniami — najwyżej pojawia się nowy,
 * pusty klucz do uzupełnienia.
 *
 *   node scripts/i18n-extract.mjs            # raport + dopisanie nowych kluczy
 *   node scripts/i18n-extract.mjs --check    # tylko raport, nic nie zapisuje
 */
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const TEMPLATES = join(ROOT, 'src/ui/templates');
const DICT = join(ROOT, 'src/i18n/pl.json');

/** Elementy, których treść to nie tekst, tylko nazwa glifu w czcionce ikon. */
const SKIP_CLASS =
  /\b(material-symbols-outlined|material-icons-round|material-icons)\b/;
const SKIP_TAGS = new Set(['script', 'style', 'code', 'pre']);
const ATTRS = ['title', 'aria-label', 'placeholder', 'alt', 'aria-description'];
const VOID_TAGS = ['br', 'img', 'input', 'hr', 'meta', 'link', 'source'];

const NAMED = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  middot: '·',
  deg: '°',
  hellip: '…',
  mdash: '—',
  ndash: '–',
};

/**
 * Zamienia encje HTML na znaki. Klucz słownika musi wyglądać tak, jak tekst
 * w gotowej stronie — przeglądarka odkodowuje encje zanim zobaczy go nasz
 * moduł, więc `&amp;` w szablonie to `&` w DOM.
 */
export function decodeEntities(text) {
  return text.replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z]+);/g, (full, body) => {
    if (body[0] === '#') {
      const code =
        body[1] === 'x' || body[1] === 'X'
          ? parseInt(body.slice(2), 16)
          : parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : full;
    }
    return NAMED[body.toLowerCase()] ?? full;
  });
}

/** Tekst wart tłumaczenia: ma literę i nie jest samym znacznikiem ani liczbą. */
export function isTranslatable(text) {
  const t = text.trim();
  if (t.length < 2) return false;
  if (!/[A-Za-z]{2}/.test(t)) return false;
  if (/^[{}$\d\s.,:;·°%|/\\-]+$/.test(t)) return false;
  if (/^\{\{.*\}\}$/.test(t)) return false;
  return true;
}

/** Napis pisany w całości wersalikami (cyfry i znaki nie przeszkadzają). */
export function isAllCaps(text) {
  return /[A-Z]/.test(text) && text === text.toUpperCase();
}

const TOKEN =
  /<!--[\s\S]*?-->|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>|([^<]+)/g;

/** Dzieli HTML na znaczniki i tekst, pilnując, w którym elemencie jesteśmy. */
export function extractFromHtml(html) {
  const texts = new Set();
  const attrs = new Set();
  const stack = [];

  for (const m of html.matchAll(TOKEN)) {
    const [full, closeTag, openTag, attrText = '', selfClose, text] = m;
    if (full.startsWith('<!--')) continue;

    if (closeTag) {
      const i = stack.findLastIndex((e) => e.tag === closeTag.toLowerCase());
      if (i >= 0) stack.length = i;
      continue;
    }

    if (openTag) {
      const tag = openTag.toLowerCase();
      const classMatch = attrText.match(/\bclass\s*=\s*"([^"]*)"/);
      const skip = SKIP_TAGS.has(tag) || SKIP_CLASS.test(classMatch?.[1] ?? '');

      for (const name of ATTRS) {
        const a = attrText.match(new RegExp(name + '\\s*=\\s*"([^"]*)"'));
        if (!a) continue;
        const value = decodeEntities(a[1]);
        if (isTranslatable(value)) attrs.add(value.trim());
      }

      if (!selfClose && !VOID_TAGS.includes(tag)) stack.push({ tag, skip });
      continue;
    }

    if (text && !stack.some((e) => e.skip)) {
      const value = decodeEntities(text);
      if (isTranslatable(value)) texts.add(value.trim());
    }
  }
  return { texts, attrs };
}

function main() {
  const check = process.argv.includes('--check');
  const found = new Set();

  const files = readdirSync(TEMPLATES).filter((f) => f.endsWith('.html'));
  for (const f of files) {
    const { texts, attrs } = extractFromHtml(
      readFileSync(join(TEMPLATES, f), 'utf8'),
    );
    for (const t of texts) found.add(t);
    for (const a of attrs) found.add(a);
  }

  const existing = existsSync(DICT)
    ? JSON.parse(readFileSync(DICT, 'utf8'))
    : {};
  const merged = {};
  const added = [];
  // Warianty różniące się tylko wielkością liter ("NORMAL" obok "Normal")
  // scalamy do jednego wpisu — kanoniczny jest ten pisany zwykle, bo runtime
  // umie podnieść tłumaczenie do wersalików, ale nie odwrotnie.
  const canonical = new Map();
  for (const key of found) {
    const folded = key.toLowerCase();
    const kept = canonical.get(folded);
    if (!kept || (isAllCaps(kept) && !isAllCaps(key))) canonical.set(folded, key);
  }
  const keys = [...canonical.values()].sort((a, b) => a.localeCompare(b, 'en'));
  for (const key of keys) {
    merged[key] = existing[key] ?? '';
    if (!(key in existing)) added.push(key);
  }
  // Napisy tworzone w kodzie JS, nie w szablonach — ekstraktor ich nie widzi,
  // więc zachowujemy je ręcznie zamiast kasować przy każdym przebiegu.
  const orphans = Object.keys(existing).filter(
    (k) => !found.has(k) && existing[k],
  );
  for (const k of orphans) merged[k] = existing[k];

  const done = Object.values(merged).filter(Boolean).length;
  console.log('Szablony:          ' + files.length);
  console.log('Napisy w szablonach: ' + found.size);
  console.log(
    'Przetłumaczone:    ' + done + ' / ' + Object.keys(merged).length,
  );
  if (added.length) {
    console.log('\nNowe do uzupełnienia (' + added.length + '):');
    for (const a of added.slice(0, 40)) console.log('  ' + JSON.stringify(a));
    if (added.length > 40) console.log('  ... i ' + (added.length - 40) + ' więcej');
  }
  if (orphans.length) {
    console.log(
      '\nSpoza szablonów, zachowane (' + orphans.length + ') — napisy z kodu JS.',
    );
  }

  if (check) process.exit(added.length ? 1 : 0);

  writeFileSync(DICT, JSON.stringify(merged, null, 2) + '\n', 'utf8');
  console.log('\nZapisano ' + DICT);
}

// Uruchamiamy tylko z wiersza poleceń — testy importują same funkcje.
if (process.argv[1] && process.argv[1].endsWith('i18n-extract.mjs')) main();
