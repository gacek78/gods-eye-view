import { createApplicationControls } from '../app/controls.js';
import { applicationServices } from '../services/application.js';
import { getStandaloneCatalog } from './catalog.js';

/** Polska wersja: start w Libiążu, ok. 700 m nad ziemią; tu wraca też logo. */
export const LIBIAZ_VIEW = Object.freeze({
  lon: 19.3065,
  lat: 50.0992,
  height: 1020, // od elipsoidy; teren ma tu ok. 320 m
  heading: 0,
  pitch: -90,
});

export function createStandaloneControls(options) {
  const controls = createApplicationControls({
    catalog: options?.catalog ?? getStandaloneCatalog(),
    startView: LIBIAZ_VIEW,
    spotWeatherService: applicationServices.weather,
    ...options,
  });
  // Polska wersja: widok przez lunetę domyślnie wyłączony (Visual → Celownik).
  // Link z zapisanym widokiem zachowuje własne ustawienie.
  const { styleManager } = controls;
  if (!styleManager.hasShareState) {
    styleManager._visualSettings._setScope({ enabled: false });
    styleManager._syncShareState();
  }
  return controls;
}
