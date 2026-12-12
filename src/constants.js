// --- CONSTANTS ---
export const LOGICAL_W = 1920;
export const LOGICAL_H = 1080;
export const MIN_MINUTES = 1;
export const BLINK_PERIOD_MS = 1400;

export const QUALITIES = [
  // { label: '8K', w: 7680, h: 4320, pixelated: false },
  { label: '4K', w: 3840, h: 2160, pixelated: false },
  { label: 'HQ', w: 1920, h: 1080, pixelated: false },
  { label: 'HD', w: 1280, h: 720, pixelated: true },
  { label: 'SD', w: 854, h: 480, pixelated: true },
  { label: 'LD', w: 640, h: 360, pixelated: true },
  { label: 'VL', w: 426, h: 240, pixelated: true },
  { label: 'XL', w: 256, h: 144, pixelated: true },
];

// Note: legacy 'JPG' canvas.toDataURL encoding code is kept in canvas.js / present.js
export const FORMATS = ['RAW', 'JPSH', 'LOG'];

export const BLINK_MODES = [
  { id: 'OFF', label: 'Blink Off', offOpacity: 0.0 },
  { id: 'DIM', label: 'Blink Dim', offOpacity: 0.22 },
  { id: 'SOLID', label: 'Solid', offOpacity: 1.0 },
];

export const COLOR_PRESETS = [
  { label: 'RED', color: '#540005' },
  { label: 'GRN', color: '#006023' },
  { label: 'BLU', color: '#0047bb' },
  { label: 'NONE', color: 'transparent' },
];

// DEFAULT SETTINGS 
export const DEFAULT_STATE = Object.freeze({
  recording: true,
  fps: 30,
  // 0: Blink Off, 1: Blink Dim, 2: Solid
  blinkModeIdx: 0, 

  // 0: RAW, 1: JPSH, 2: LOG
  formatIdx: 0,

  // index into QUALITIES (1: HQ)
  qualityIdx: 1,

  // index into FONTS
  fontIdx: 0,

  // 0: focus box, 1: focus + crosshair, 2: rule of thirds, 3: off
  guideMode: 0,
  
  telemetryVisible: false,

  bgColor: 'transparent',

  // Battery configuration (walkTime minimum = 1 min, integer steps of 1 min)
  walkTimeMinutes: 4,
  maxChargeMinutes: 70,
  redTimeMinutes: 20,
  chargeRate: 1.2,

  batteryMinutes: 49,
  isCharging: false,
});
