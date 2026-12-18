// Ktore nazwy miast pokazac: czysta logika, bez DOM i Cesium.
// Wiersz z cities.json: [nazwa, dlugosc, szerokosc, ranga], gdzie
// 0 = stolice wojewodztw, 1-3 = coraz mniejsze miasta (skala PRNG).

/** Najnizsza ranga widoczna z danej wysokosci kamery (m); -1 = zadna. */
export function maxTierForHeight(height) {
  if (!(height >= 3_000) || height > 4_000_000) return -1;
  if (height > 400_000) return 0;
  if (height > 150_000) return 1;
  if (height > 60_000) return 2;
  return 3;
}

/**
 * Pierwszy zajmuje miejsce: z listy {x, y, width, height} (srodki napisow,
 * od najwazniejszego) zwraca indeksy tych, ktore nie nachodza na wczesniejsze.
 */
export function declutter(boxes, gap = 6) {
  const kept = [];
  boxes.forEach((box, index) => {
    const free = kept.every((other) => {
      const o = boxes[other];
      return (
        Math.abs(box.x - o.x) >= (box.width + o.width) / 2 + gap ||
        Math.abs(box.y - o.y) >= (box.height + o.height) / 2 + gap
      );
    });
    if (free) kept.push(index);
  });
  return kept;
}
