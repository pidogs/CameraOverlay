import { state } from './state.js';

// 21 Combinations: All timestamps are monospace.
// 1–18 have clean non-dotted zeros; 19–21 have dotted zeros (marked •0).
export const FONTS = [
  // --- Thin MuseoModerno + Clean Open-Zero Monos ---
  {
    id: 'OUTFIT / CHIVO',
    ui: '"Outfit", sans-serif',
    mono: '"Chivo Mono", monospace',
    labelWeight: 200,
    monoWeight: 200,
    scale: 0.96,
    monoScale: 0.92,
    lowercase: false,
  },
  {
    id: 'MUSEO / SPLINE',
    ui: '"MuseoModerno", sans-serif',
    mono: '"Spline Sans Mono", monospace',
    labelWeight: 200,
    monoWeight: 300,
    scale: 0.96,
    monoScale: 0.9,
    lowercase: false,
  },
  {
    id: 'MUSEO / SHARE',
    ui: '"MuseoModerno", sans-serif',
    mono: '"Share Tech Mono", monospace',
    labelWeight: 200,
    monoWeight: 400,
    scale: 0.96,
    monoScale: 1.0,
    lowercase: false,
  },
  {
    id: 'MUSEO / DM MONO',
    ui: '"MuseoModerno", sans-serif',
    mono: '"DM Mono", monospace',
    labelWeight: 200,
    monoWeight: 300,
    scale: 0.96,
    monoScale: 0.9,
    lowercase: false,
  },
  {
    id: 'MUSEO / AZERET',
    ui: '"MuseoModerno", sans-serif',
    mono: '"Azeret Mono", monospace',
    labelWeight: 200,
    monoWeight: 200,
    scale: 0.96,
    monoScale: 0.86,
    lowercase: false,
  },
  {
    id: 'MUSEO / RED HAT',
    ui: '"MuseoModerno", sans-serif',
    mono: '"Red Hat Mono", monospace',
    labelWeight: 200,
    monoWeight: 300,
    scale: 0.96,
    monoScale: 0.9,
    lowercase: false,
  },

  // --- Ultra-Modern Spurless (Symmetric u / n) + Clean Monos ---
  {
    id: 'COMFORTAA / SONO',
    ui: '"Comfortaa", sans-serif',
    mono: '"Sono", monospace',
    labelWeight: 300,
    monoWeight: 300,
    scale: 0.88,
    monoScale: 0.92,
    lowercase: true,
  },
  {
    id: 'COMFORTAA / M+',
    ui: '"Comfortaa", sans-serif',
    mono: '"M PLUS 1 Code", monospace',
    labelWeight: 300,
    monoWeight: 200,
    scale: 0.88,
    monoScale: 0.96,
    lowercase: true,
  },
  {
    id: 'QUICKSAND / FRAG',
    ui: '"Quicksand", sans-serif',
    mono: '"Fragment Mono", monospace',
    labelWeight: 300,
    monoWeight: 400,
    scale: 0.94,
    monoScale: 0.88,
    lowercase: true,
  },
  {
    id: 'POIRET / NOVA',
    ui: '"Poiret One", sans-serif',
    mono: '"Nova Mono", monospace',
    labelWeight: 400,
    monoWeight: 400,
    scale: 1.0,
    monoScale: 0.92,
    lowercase: false,
  },

  // --- Broadcast / Pro Camcorder / Tech HUD ---
  {
    id: 'JURA / KODE',
    ui: '"Jura", sans-serif',
    mono: '"Kode Mono", monospace',
    labelWeight: 300,
    monoWeight: 400,
    scale: 0.96,
    monoScale: 0.88,
    lowercase: false,
  },
  {
    id: 'RAJDHANI / SHARE',
    ui: '"Rajdhani", sans-serif',
    mono: '"Share Tech Mono", monospace',
    labelWeight: 300,
    monoWeight: 400,
    scale: 1.04,
    monoScale: 1.0,
    lowercase: false,
  },
  {
    id: 'CHAKRA / KODE',
    ui: '"Chakra Petch", sans-serif',
    mono: '"Kode Mono", monospace',
    labelWeight: 300,
    monoWeight: 400,
    scale: 0.94,
    monoScale: 0.88,
    lowercase: false,
  },
  {
    id: 'EXO / OXYGEN',
    ui: '"Exo 2", sans-serif',
    mono: '"Oxygen Mono", monospace',
    labelWeight: 200,
    monoWeight: 400,
    scale: 0.96,
    monoScale: 0.88,
    lowercase: false,
  },

  // --- Minimal Neutral ---
  {
    id: 'INTER / PT MONO',
    ui: 'Inter, sans-serif',
    mono: '"PT Mono", monospace',
    labelWeight: 300,
    monoWeight: 400,
    scale: 0.94,
    monoScale: 0.92,
    lowercase: false,
  },
  {
    id: 'DM SANS / COUSINE',
    ui: '"DM Sans", sans-serif',
    mono: '"Cousine", monospace',
    labelWeight: 200,
    monoWeight: 400,
    scale: 0.95,
    monoScale: 0.9,
    lowercase: false,
  },

  // --- Retro / Old-School Camcorder ---
  {
    id: 'SILKSCREEN',
    ui: '"Silkscreen", monospace',
    mono: '"Silkscreen", monospace',
    labelWeight: 400,
    monoWeight: 400,
    scale: 0.72,
    monoScale: 0.76,
    lowercase: false,
  },
  {
    id: 'VT323 CRT',
    ui: '"VT323", monospace',
    mono: '"VT323", monospace',
    labelWeight: 400,
    monoWeight: 400,
    scale: 1.18,
    monoScale: 1.24,
    lowercase: false,
  },

  // --- A Few With Dotted Zeros (•0) ---
  {
    id: 'SMOOTH / JB (•0)',
    ui: 'Inter, sans-serif',
    mono: '"JetBrains Mono", monospace',
    labelWeight: 300,
    monoWeight: 200,
    scale: 0.94,
    monoScale: 0.92,
    lowercase: false,
  },
  {
    id: 'SPACE / IBM (•0)',
    ui: '"Space Grotesk", sans-serif',
    mono: '"IBM Plex Mono", monospace',
    labelWeight: 300,
    monoWeight: 200,
    scale: 0.94,
    monoScale: 0.9,
    lowercase: false,
  },
  {
    id: 'MUSEO / SRC (•0)',
    ui: '"MuseoModerno", sans-serif',
    mono: '"Source Code Pro", monospace',
    labelWeight: 200,
    monoWeight: 200,
    scale: 0.96,
    monoScale: 0.94,
    lowercase: false,
  },
];

export function getDynamicFont(sizePx, isNumber = false) {
  const f = FONTS[state.fontIdx];
  const weight = isNumber ? f.monoWeight : f.labelWeight;
  const scale = isNumber ? f.monoScale : f.scale;
  const scaled = Math.round(sizePx * scale);
  return `${weight} ${scaled}px ${isNumber ? f.mono : f.ui}`;
}

export function formatDynamicText(str) {
  return FONTS[state.fontIdx].lowercase ? str.toLowerCase() : str;
}
