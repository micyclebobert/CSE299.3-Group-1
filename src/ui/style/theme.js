import { STORAGE_KEYS } from '../shell/storageKeys.js';

const DARK = {
  background: '#181818',
  panel: '#252526',
  panelRaised: '#2d2d2d',
  foreground: '#d4d4d4',
  textMuted: '#a6a6a6',
  border: '#3c3c3c',
  borderStrong: '#555555',
  accent: '#4daafc',
  accentHover: '#75beff',
  accentContrast: '#101010',
  focus: '#75beff',
  selection: '#264f78',
  control: '#3a3d41',
  controlHover: '#45494e',
  gateFill: '#3a3d41',
  gateStroke: '#555555',
  rowSeparator: '#2d2d2d',
  entanglementGlow: '#00e6a4',
  phaseAccent: '#c586c0',
  entropyAccent: '#d7ba7d',
  success: '#89d185',
  warning: '#cca700',
  danger: '#f48771',
  gateSingle: '#569cd6',
  gatePhase: '#c586c0',
  gateRotation: '#d7ba7d',
  gateMulti: '#4ec9b0',
  gateSubcircuit: '#ce9178',
};

const LIGHT = {
  background: '#ffffff',
  panel: '#f3f3f3',
  panelRaised: '#ececec',
  foreground: '#333333',
  textMuted: '#616161',
  border: '#d4d4d4',
  borderStrong: '#b0b0b0',
  accent: '#0066b8',
  accentHover: '#005a9e',
  accentContrast: '#ffffff',
  focus: '#0090f1',
  selection: '#add6ff',
  control: '#e4e6e8',
  controlHover: '#d6d8db',
  gateFill: '#e8eaed',
  gateStroke: '#9a9a9a',
  rowSeparator: '#e5e5e5',
  entanglementGlow: '#007a5a',
  phaseAccent: '#a63fa0',
  entropyAccent: '#7a5f10',
  success: '#2e7d32',
  warning: '#7a6200',
  danger: '#c62828',
  gateSingle: '#0b5cad',
  gatePhase: '#a63fa0',
  gateRotation: '#7a5f10',
  gateMulti: '#12705a',
  gateSubcircuit: '#a1472b',
};

export const darkTheme = Object.freeze(DARK);
export const lightTheme = Object.freeze(LIGHT);
export const themes = Object.freeze({ dark: darkTheme, light: lightTheme });
export const THEME_STORAGE_KEY = STORAGE_KEYS.theme;

// Back-compat: existing callers import the dark palette as `theme`.
export const theme = darkTheme;

function toKebabCase(name) {
  return name.replace(/[A-Z]/g, (character) => `-${character.toLowerCase()}`);
}

export function themeToCssVariables(palette) {
  return Object.freeze(
    Object.fromEntries(Object.entries(palette).map(([name, value]) => [`--simqc-${toKebabCase(name)}`, value])),
  );
}

export const themeCssVariables = themeToCssVariables(darkTheme);

// Palette for a theme name; unknown names fall back to dark.
export function getTheme(name) {
  return name === 'light' ? lightTheme : darkTheme;
}

// Active palette for canvas drawing: reads data-theme off the document element
// when a DOM exists, otherwise dark (bare Node).
export function getActiveTheme(root) {
  const el = root ?? (typeof document !== 'undefined' ? document.documentElement : null);
  return getTheme(el && el.dataset ? el.dataset.theme : undefined);
}
