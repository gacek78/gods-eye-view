// Napis z wysokoscia nad ziemia: czysta logika.

/** Metry ponizej 10 km, dalej kilometry; null, gdy brak danych. */
export function formatHeight(metres, lang = 'pl') {
  if (!Number.isFinite(metres)) return null;
  const locale = lang === 'pl' ? 'pl-PL' : 'en-US';
  const value = Math.max(0, metres);
  if (value < 10_000) return `${Math.round(value).toLocaleString(locale)} m`;
  const digits = value < 100_000 ? 1 : 0;
  return `${(value / 1000).toLocaleString(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  })} km`;
}
