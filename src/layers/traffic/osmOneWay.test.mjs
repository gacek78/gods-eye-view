import test from 'node:test';
import assert from 'node:assert/strict';
import { createOsmOneWay } from './osmOneWay.js';

// ok. 111 m na 0.001 stopnia szerokosci
const flow = (coordinates) => ({ coordinates, oneway: 0, paired: true });
const osm = (coordinates, oneway = 1) => ({ coordinates, oneway });
const south = [19, 50];
const north = [19, 50.001];

test('dwukierunkowa linia TomTom na jednokierunkowej jezdni OSM dostaje jej kierunek', () => {
  const [road] = createOsmOneWay()([flow([south, north])], [osm([north, south])]);
  assert.equal(road.oneway, 1);
  assert.equal(road.paired, false);
  assert.ok(road.coordinates[0][1] > road.coordinates.at(-1)[1], 'na poludnie');
});

test('droga dwukierunkowa i dwie jezdnie obok siebie zostaja bez zmian', () => {
  const input = [flow([south, north])];
  assert.deepEqual(createOsmOneWay()(input, [osm([south, north], 0)]), input);
  const carriageways = [osm([south, north]), osm([north, south])];
  assert.deepEqual(createOsmOneWay()(input, carriageways), input);
});

test('linia tylko czesciowo na jednokierunkowej jest dzielona', () => {
  const roads = createOsmOneWay()(
    [flow([south, [19, 50.002]])],
    [osm([south, north]), osm([north, [19, 50.002]], 0)],
  );
  assert.deepEqual(
    roads.map((road) => road.oneway),
    [1, 0],
  );
});
