/**
 * Warstwa tłumaczeń nakładana na gotowy interfejs.
 *
 * Zasada: kodu oryginału nie zmieniamy. Ten moduł czyta słownik kluczowany
 * angielskim napisem i podmienia teksty już obecne w stronie, a potem pilnuje
 * tych, które aplikacja dokłada w trakcie działania.
 *
 * Dzięki temu aktualizacje od autora nigdy nie kolidują z tłumaczeniem —
 * zmieniony napis po prostu przestaje mieć wpis w słowniku i zostaje po
 * angielsku, aż go dopiszemy (`npm run i18n` go wskaże).
 */
import './i18n.css';
import plDict from './pl.json';
import plPatterns from './pl.patterns.json';
import { createDictionary, translate } from './dictionary.js';

const DICTS = { pl: createDictionary(plDict, plPatterns), en: null };
export const LANGS = ['pl', 'en'];
const STORAGE_KEY = 'gev.lang';

/**
 * Elementy, których treści nie wolno ruszać:
 * - `material-*` — treść to nazwa glifu w czcionce ikon, nie tekst;
 * - `gev-flap-host` — tablica „klapkowa" ze `splitFlap.js` składa napis litera
 *   po literze. Podmiana w trakcie animacji gubi znaki, a wynik miga. Do
 *   przetłumaczenia trzeba wejść w źródło animacji, nie w jej efekt — to
 *   robota na etap 2.
 */
const SKIP_SELECTOR =
  'script,style,code,pre,textarea,' +
  '.material-symbols-outlined,.material-icons-round,.material-icons,' +
  '.gev-flap-host';
const ATTRS = ['title', 'aria-label', 'placeholder', 'alt', 'aria-description'];

const originalText = new WeakMap();
const originalAttrs = new WeakMap();
const listeners = new Set();

let current = 'en';
let applying = false;
let observer = null;

function readStoredLang() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (LANGS.includes(stored)) return stored;
  } catch {
    // Prywatne okno albo zablokowane dane strony — trudno, lecimy domyślnym.
  }
  return null;
}

function storeLang(lang) {
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    // Zapis jest wygodą, nie warunkiem działania.
  }
}

/** Publiczne: przetłumacz napis tworzony w kodzie (HUD, komunikaty, głos). */
export function t(text) {
  return translate(DICTS[current], text) ?? text;
}

function isSkipped(el) {
  return Boolean(el && el.closest && el.closest(SKIP_SELECTOR));
}

function applyText(node, dict) {
  if (!originalText.has(node)) originalText.set(node, node.nodeValue);
  const en = originalText.get(node);
  const out = translate(dict, en) ?? en;
  if (node.nodeValue !== out) node.nodeValue = out;
}

function applyAttrs(el, dict) {
  let stored = originalAttrs.get(el);
  for (const name of ATTRS) {
    if (!el.hasAttribute(name)) continue;
    if (!stored) {
      stored = {};
      originalAttrs.set(el, stored);
    }
    if (!(name in stored)) stored[name] = el.getAttribute(name);
    const out = translate(dict, stored[name]) ?? stored[name];
    if (el.getAttribute(name) !== out) el.setAttribute(name, out);
  }
}

function translateTree(root, dict) {
  if (root.nodeType === Node.TEXT_NODE) {
    if (!isSkipped(root.parentElement)) applyText(root, dict);
    return;
  }
  if (root.nodeType !== Node.ELEMENT_NODE) return;

  // Atrybuty tłumaczymy nawet w pomijanych elementach — czytnik ekranu
  // odczytuje aria-label, a glif i tak zostaje glifem.
  applyAttrs(root, dict);
  if (isSkipped(root)) return;

  for (const child of root.childNodes) translateTree(child, dict);
}

/**
 * Wykonuje nasze zmiany w DOM tak, żeby obserwator ich nie zobaczył.
 *
 * Sama flaga nie wystarcza: MutationObserver dostaje zapisy dopiero po
 * zakończeniu bieżącego zadania, więc zdążylibyśmy ją zdjąć, zanim przyjdą.
 * Obserwator wziąłby wtedy nasze tłumaczenie za nowy oryginał i powrót do
 * angielskiego nie miałby do czego wracać. Dlatego przed zdjęciem flagi
 * opróżniamy kolejkę przez takeRecords().
 */
function withApplying(fn) {
  applying = true;
  try {
    fn();
  } finally {
    observer?.takeRecords();
    applying = false;
  }
}

function applyLanguage(lang) {
  const dict = DICTS[lang] ?? null;
  withApplying(() => {
    translateTree(document.body, dict);
    if (document.documentElement) document.documentElement.lang = lang;
    const title = document.querySelector('title');
    if (title?.firstChild) applyText(title.firstChild, dict);
  });
}

function startObserver() {
  if (observer) return;
  observer = new MutationObserver((records) => {
    if (applying) return;
    const dict = DICTS[current] ?? null;
    withApplying(() => {
      for (const r of records) {
        if (r.type === 'characterData') {
          // Aplikacja nadpisała tekst — to jest nowy oryginał, nie nasz wynik.
          originalText.set(r.target, r.target.nodeValue);
          if (!isSkipped(r.target.parentElement)) applyText(r.target, dict);
        } else if (r.type === 'attributes') {
          const stored = originalAttrs.get(r.target);
          if (stored) delete stored[r.attributeName];
          applyAttrs(r.target, dict);
        } else {
          for (const node of r.addedNodes) translateTree(node, dict);
        }
      }
    });
  });
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    characterData: true,
    attributes: true,
    attributeFilter: ATTRS,
  });
}

export function getLang() {
  return current;
}

export function setLang(lang) {
  if (!LANGS.includes(lang) || lang === current) return;
  current = lang;
  storeLang(lang);
  applyLanguage(lang);
  for (const fn of listeners) fn(lang);
}

/** Późniejsze etapy (głos, źródła danych) podpinają się tutaj. */
export function onLangChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function mountToggle() {
  if (document.getElementById('gev-lang-toggle')) return;
  const btn = document.createElement('button');
  btn.id = 'gev-lang-toggle';
  btn.type = 'button';
  btn.className = 'gev-lang-toggle';
  const render = () => {
    btn.textContent = current === 'pl' ? 'PL' : 'EN';
    const label =
      current === 'pl'
        ? 'Switch interface to English'
        : 'Przełącz interfejs na polski';
    btn.title = label;
    btn.setAttribute('aria-label', label);
  };
  btn.addEventListener('click', () => setLang(current === 'pl' ? 'en' : 'pl'));
  // Przez onLangChange, żeby napis nadążał też za zmianą z window.gevI18n.
  onLangChange(render);
  render();
  document.body.appendChild(btn);
  // Sam przycisk nie podlega tłumaczeniu — jego napis to kod języka.
  originalText.set(btn.firstChild, btn.textContent);
  return btn;
}

export function initI18n() {
  const lang = readStoredLang() ?? 'pl';
  current = 'en';
  startObserver();
  mountToggle();
  if (lang !== 'en') setLang(lang);
  window.gevI18n = { t, getLang, setLang, onLangChange, LANGS };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initI18n, { once: true });
} else {
  initI18n();
}
