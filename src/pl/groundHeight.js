// Staly odczyt wysokosci kamery nad ziemia. Kodu oryginalu nie zmienia:
// korzysta z window.__godsEyeView (kamera i usluga wysokosci terenu).
import { formatHeight } from './groundHeightLogic.js';

/** Siatka punktow terenu: 3 miejsca po przecinku to ok. 100 m. */
const round = (degrees) => Math.round(degrees * 1000) / 1000;

function createBadge() {
  const badge = document.createElement('div');
  badge.id = 'pl-ground-height';
  badge.hidden = true;
  badge.style.cssText =
    'position:fixed;left:50%;bottom:74px;transform:translateX(-50%);z-index:50;' +
    'pointer-events:none;padding:4px 12px;border-radius:6px;white-space:nowrap;' +
    'background:rgba(8,12,16,.82);border:1px solid rgba(0,212,255,.35);' +
    'color:#fff;font:600 14px "Segoe UI",Arial,sans-serif;';
  document.body.append(badge);
  return badge;
}

function start({ viewer, surfaceServices }) {
  const badge = createBadge();
  let ground = null; // {key, ellipsoid, source}
  let asking = false;

  async function askGround(key, lat, lon) {
    asking = true;
    try {
      const [answer] = await surfaceServices.terrain.resolveEllipsoidalGround([
        { lat, lon },
      ]);
      ground = { key, ...answer };
    } catch {
      // Przy nastepnym takcie sprobuje ponownie.
    } finally {
      asking = false;
    }
  }

  /** Tuz nad paskiem wyszukiwania, jakkolwiek wysoki jest na tym ekranie. */
  function place() {
    const search = document.getElementById('gev-omnibar-input');
    const rect = search?.getBoundingClientRect();
    const bottom = rect?.height ? window.innerHeight - rect.top + 22 : 74;
    badge.style.bottom = `${Math.round(bottom)}px`;
  }

  function update() {
    place();
    const at = viewer.camera.positionCartographic;
    const lat = round((at.latitude * 180) / Math.PI);
    const lon = round((at.longitude * 180) / Math.PI);
    const key = `${lat},${lon}`;
    // Zapasowy wynik (bez prawdziwego terenu) warto po czasie odpytac znowu.
    if (!asking && (ground?.key !== key || ground.source !== 'reearth'))
      askGround(key, lat, lon);
    if (!ground) return;
    const lang = window.gevI18n?.getLang() ?? 'pl';
    const value = formatHeight(at.height - ground.ellipsoid, lang);
    if (!value) return;
    // "~" = teren nieznany, liczone od poziomu morza.
    const mark = ground.source === 'reearth' ? '' : '~';
    const label = lang === 'pl' ? 'NAD ZIEMIĄ' : 'ABOVE GROUND';
    const text = `${label}: ${mark}${value}`;
    if (badge.textContent !== text) badge.textContent = text;
    badge.hidden = false;
  }

  const timer = setInterval(() => {
    if (viewer.isDestroyed()) {
      clearInterval(timer);
      badge.remove();
    } else if (!document.hidden) update();
  }, 400);
}

const waiting = setInterval(() => {
  const app = window.__godsEyeView;
  if (!app?.viewer || !app.surfaceServices?.terrain) return;
  clearInterval(waiting);
  start(app);
}, 500);
