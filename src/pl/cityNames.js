// Nazwy polskich miast na globusie, kazda raz, zaleznie od wysokosci kamery.
// Widoczne razem z warstwa granic PRG z biblioteki danych. Kodu oryginalu nie
// zmienia: korzysta z window.__godsEyeView i window.__gevDataLibrary.
import * as Cesium from 'cesium';
import cities from './cities.json';
import { declutter, maxTierForHeight } from './cityNamesLogic.js';

const LAYER_ID = 'pl-prg-granice';
/** Wysokosc napisu nad elipsoida (m): ponad terenem nizinnej Polski. */
const LABEL_HEIGHT_M = 400;

const points = cities.map(([name, lon, lat, tier]) => ({
  name,
  tier,
  position: Cesium.Cartesian3.fromDegrees(lon, lat, LABEL_HEIGHT_M),
}));

function layerIsOn() {
  const rows = window.__gevDataLibrary?.library.list() ?? [];
  return rows.some((row) => row.entry.id === LAYER_ID && row.on);
}

function start({ viewer, requestRender }) {
  const { scene, camera } = viewer;
  const labels = scene.primitives.add(new Cesium.LabelCollection({ scene }));
  const shown = new Map();
  const toCamera = new Cesium.Cartesian3();
  const screen = new Cesium.Cartesian2();

  function visibleNow() {
    const maxTier = layerIsOn()
      ? maxTierForHeight(camera.positionCartographic.height)
      : -1;
    const { clientWidth, clientHeight } = scene.canvas;
    const found = [];
    for (const point of points) {
      if (point.tier > maxTier) break;
      // Za horyzontem?
      Cesium.Cartesian3.subtract(camera.positionWC, point.position, toCamera);
      if (Cesium.Cartesian3.dot(point.position, toCamera) <= 0) continue;
      const at = Cesium.SceneTransforms.worldToWindowCoordinates(
        scene,
        point.position,
        screen,
      );
      if (!at || at.x < 0 || at.y < 0) continue;
      if (at.x > clientWidth || at.y > clientHeight) continue;
      const size = point.tier === 0 ? 24 : 21;
      found.push({
        point,
        size,
        x: at.x,
        y: at.y,
        width: point.name.length * size * 0.6,
        height: size * 1.2,
      });
    }
    return declutter(found).map((index) => found[index]);
  }

  function update() {
    const next = new Map(visibleNow().map((item) => [item.point, item.size]));
    let changed = false;
    for (const [point, label] of shown) {
      if (next.has(point)) continue;
      labels.remove(label);
      shown.delete(point);
      changed = true;
    }
    for (const [point, size] of next) {
      if (shown.has(point)) continue;
      shown.set(
        point,
        labels.add({
          position: point.position,
          text: point.name,
          // Rysowane w podwojnej rozdzielczosci, zeby litery byly ostre.
          font: `600 ${size * 2}px "Segoe UI", Arial, sans-serif`,
          scale: 0.5,
          style: Cesium.LabelStyle.FILL_AND_OUTLINE,
          fillColor: Cesium.Color.WHITE,
          outlineColor: Cesium.Color.BLACK,
          outlineWidth: 8,
          horizontalOrigin: Cesium.HorizontalOrigin.CENTER,
          verticalOrigin: Cesium.VerticalOrigin.CENTER,
          disableDepthTestDistance: Number.POSITIVE_INFINITY,
        }),
      );
      changed = true;
    }
    if (changed) requestRender?.();
  }

  // Staly, rzadki takt: lapie ruch kamery i wlaczenie warstwy.
  const timer = setInterval(() => {
    if (viewer.isDestroyed()) return clearInterval(timer);
    if (!document.hidden) update();
  }, 300);
}

const waiting = setInterval(() => {
  if (!window.__godsEyeView?.viewer) return;
  clearInterval(waiting);
  start(window.__godsEyeView);
}, 500);
