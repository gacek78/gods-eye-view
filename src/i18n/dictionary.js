/**
 * Czysta logika słownika — bez DOM i bez przeglądarki, żeby dało się ją
 * sprawdzić testem. Warstwa podmieniająca teksty siedzi w translate.js.
 */

/** Napis pisany w całości wersalikami (cyfry i znaki nie przeszkadzają). */
export function isAllCaps(text) {
  return /[A-Z]/.test(text) && text === text.toUpperCase();
}

/**
 * Wzorce z gwiazdką łapią napisy, których stałą częścią jest tylko etykieta,
 * a resztę kod dopisuje w locie ("Landmark: Warszawa").
 */
function compilePatterns(map) {
  const out = [];
  for (const [key, value] of Object.entries(map ?? {})) {
    if (!value || !key.includes('*')) continue;
    const parts = key.split('*');
    const source =
      '^' +
      parts.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.+?)') +
      '$';
    out.push({ re: new RegExp(source), template: value });
  }
  return out;
}

/**
 * Indeks „bez wielkości liter" — autor oryginału bywa niekonsekwentny
 * ("Collapse Contact panel" i "Collapse contact panel" na jednym przycisku).
 */
function foldedIndex(exact) {
  const index = new Map();
  for (const [key, value] of Object.entries(exact)) {
    if (!value) continue;
    const folded = key.toLowerCase();
    if (!index.has(folded)) index.set(folded, value);
  }
  return index;
}

export function createDictionary(exact, patterns) {
  return {
    exact: exact ?? {},
    folded: foldedIndex(exact ?? {}),
    patterns: compilePatterns(patterns),
  };
}

/** Tłumaczy przycięty napis. Zwraca null, gdy słownik nic nie ma. */
export function translatePhrase(dict, trimmed) {
  if (!dict || !trimmed) return null;

  const exact = dict.exact[trimmed];
  if (exact) return exact;

  const folded = dict.folded.get(trimmed.toLowerCase());
  if (folded) {
    // Słownik trzyma wariant pisany zwykle; gdy w interfejsie stoi
    // "LIVE SIGNALS", tłumaczenie też ma być wersalikami.
    return isAllCaps(trimmed) && !isAllCaps(folded)
      ? folded.toUpperCase()
      : folded;
  }

  for (const { re, template } of dict.patterns) {
    const m = trimmed.match(re);
    if (!m) continue;
    let i = 1;
    // Złapany fragment też przechodzi przez słownik, żeby "SOURCE · UNKNOWN"
    // dało "ŹRÓDŁO · NIEZNANE", a nie "ŹRÓDŁO · UNKNOWN".
    return template.replace(/\*/g, () => {
      const captured = m[i++] ?? '';
      return translatePhrase(dict, captured.trim()) ?? captured;
    });
  }
  return null;
}

/** Tłumaczy napis, zachowując otaczające spacje i wcięcia z szablonu. */
export function translate(dict, raw) {
  if (!dict || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const hit = translatePhrase(dict, trimmed);
  if (!hit) return null;
  const start = raw.indexOf(trimmed);
  return raw.slice(0, start) + hit + raw.slice(start + trimmed.length);
}
