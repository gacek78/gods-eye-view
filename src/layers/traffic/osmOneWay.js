// TomTom potrafi opisac jednokierunkowa jezdnie (np. rondo) jako dwukierunkowa
// ("full"), a wtedy polowa aut jedzie pod prad. Kierunek takich odcinkow bierze
// sie z OpenStreetMap: rekordy OSM z oneway=1 maja punkty w kierunku jazdy.

const M_PER_DEG = 111_200;
const CELL_DEG = 0.001;
/** Jak daleko od linii OSM moze lezec uproszczona linia TomTom (m). */
const NEAR_M = 7;
const STEP_M = 6;
/** Krotsze fragmenty to szum dopasowania na laczeniach (m). */
const MIN_RUN_M = 8;

const cellOf = (deg) => Math.floor(deg / CELL_DEG);

function indexEdges(roads) {
  const cells = new Map();
  for (const road of roads) {
    const points = road.coordinates || [];
    for (let i = 1; i < points.length; i++) {
      const edge = { a: points[i - 1], b: points[i], oneway: road.oneway };
      const [x0, x1] = [edge.a[0], edge.b[0]].map(cellOf).sort((p, q) => p - q);
      const [y0, y1] = [edge.a[1], edge.b[1]].map(cellOf).sort((p, q) => p - q);
      for (let x = x0 - 1; x <= x1 + 1; x++)
        for (let y = y0 - 1; y <= y1 + 1; y++) {
          const key = `${x}:${y}`;
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(edge);
        }
    }
  }
  return cells;
}

/** 1 = zgodnie z linia, -1 = przeciwnie, 0 = dwukierunkowo lub nie wiadomo. */
function directionAt(cells, from, to) {
  const mid = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  const kx = M_PER_DEG * Math.cos((mid[1] * Math.PI) / 180);
  const dx = (to[0] - from[0]) * kx;
  const dy = (to[1] - from[1]) * M_PER_DEG;
  const length = Math.hypot(dx, dy);
  if (!length) return 0;
  const near = { 1: Infinity, '-1': Infinity, 0: Infinity };
  for (const edge of cells.get(`${cellOf(mid[0])}:${cellOf(mid[1])}`) ?? []) {
    const ex = (edge.b[0] - edge.a[0]) * kx;
    const ey = (edge.b[1] - edge.a[1]) * M_PER_DEG;
    const square = ex * ex + ey * ey;
    if (!square) continue;
    const cos = (dx * ex + dy * ey) / (length * Math.sqrt(square));
    if (Math.abs(cos) < 0.8) continue; // droga w poprzek
    const px = (mid[0] - edge.a[0]) * kx;
    const py = (mid[1] - edge.a[1]) * M_PER_DEG;
    const t = Math.max(0, Math.min(1, (px * ex + py * ey) / square));
    const distance = Math.hypot(px - t * ex, py - t * ey);
    const way = edge.oneway ? Math.sign(cos) : 0;
    near[way] = Math.min(near[way], distance);
  }
  const forward = near[1] <= NEAR_M;
  const back = near[-1] <= NEAR_M;
  // Obie jezdnie w zasiegu albo blizej lezy droga dwukierunkowa: zostaw.
  if (forward === back) return 0;
  const way = forward ? 1 : -1;
  return near[way] <= near[0] ? way : 0;
}

/** Punkty linii zageszczone co najwyzej co STEP_M. */
function densify(points) {
  const out = [points[0]];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const length = Math.hypot(
      (b[0] - a[0]) * M_PER_DEG * Math.cos((a[1] * Math.PI) / 180),
      (b[1] - a[1]) * M_PER_DEG,
    );
    const steps = Math.max(1, Math.ceil(length / STEP_M));
    for (let s = 1; s <= steps; s++)
      out.push(
        s === steps
          ? b
          : [
              a[0] + ((b[0] - a[0]) * s) / steps,
              a[1] + ((b[1] - a[1]) * s) / steps,
            ],
      );
  }
  return out;
}

function splitByDirection(road, cells) {
  const points = densify(road.coordinates);
  const runs = [];
  for (let i = 1; i < points.length; i++) {
    const [a, b] = [points[i - 1], points[i]];
    const way = directionAt(cells, a, b);
    const metres = Math.hypot(
      (b[0] - a[0]) * M_PER_DEG * Math.cos((a[1] * Math.PI) / 180),
      (b[1] - a[1]) * M_PER_DEG,
    );
    const last = runs.at(-1);
    if (last && last.way === way) {
      last.points.push(b);
      last.metres += metres;
    } else runs.push({ way, points: [a, b], metres });
  }
  const merged = [];
  for (const run of runs) {
    const last = merged.at(-1);
    if (last && (run.metres < MIN_RUN_M || last.way === run.way)) {
      last.points.push(...run.points.slice(1));
      last.metres += run.metres;
    } else merged.push(run);
  }
  if (merged.every((run) => run.way === 0)) return [road];
  return merged.map(({ way, points: piece }) =>
    way === 0
      ? { ...road, coordinates: piece }
      : {
          ...road,
          coordinates: way === 1 ? piece : piece.slice().reverse(),
          oneway: 1,
          paired: false,
        },
  );
}

/**
 * Funkcja (flowRoads, osmRoads) z pamiecia: liczy od nowa tylko, gdy przybylo
 * drog, zeby te same rekordy zachowaly tozsamosc.
 */
export function createOsmOneWay() {
  let memo = null;
  return (flowRoads, osmRoads) => {
    if (!osmRoads.length || !flowRoads.length) return flowRoads;
    if (memo?.flow !== flowRoads || memo.count !== osmRoads.length) {
      const cells = indexEdges(osmRoads);
      memo = {
        flow: flowRoads,
        count: osmRoads.length,
        roads: flowRoads.flatMap((road) =>
          road.oneway ? [road] : splitByDirection(road, cells),
        ),
      };
    }
    return memo.roads;
  };
}
