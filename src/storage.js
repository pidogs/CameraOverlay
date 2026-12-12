import { MIN_MINUTES, QUALITIES, FORMATS, BLINK_MODES, DEFAULT_STATE } from './constants.js';
import { FONTS } from './fonts.js';
import { state, setPersistHook } from './state.js';

const STORAGE_KEY = 'camera-hud-settings-v1';
const PERSISTED_SET = new Set([
  'recording',
  'fps',
  'blinkModeIdx',
  'formatIdx',
  'qualityIdx',
  'fontIdx',
  'guideMode',
  'telemetryVisible',
  'bgColor',
  'walkTimeMinutes',
  'maxChargeMinutes',
  'redTimeMinutes',
  'chargeRate',
  'batteryMinutes',
  'isCharging',
]);

export const PERSISTED_KEYS = [
  'recording',
  'fps',
  'blinkModeIdx',
  'formatIdx',
  'qualityIdx',
  'fontIdx',
  'guideMode',
  'telemetryVisible',
  'bgColor',
  'walkTimeMinutes',
  'maxChargeMinutes',
  'redTimeMinutes',
  'chargeRate',
  'batteryMinutes',
  'isCharging',
];

function clampInt(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function clampNum(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function parseBool(val, fallback) {
  if (typeof val === 'boolean') return val;
  if (val === '1' || val === 'true') return true;
  if (val === '0' || val === 'false') return false;
  return fallback;
}

export function loadCachedSettings() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function parseParamsToSettings(searchOrParams) {
  const params =
    searchOrParams instanceof URLSearchParams
      ? searchOrParams
      : new URLSearchParams(searchOrParams);

  const out = {};

  if (params.has('rec')) out.recording = parseBool(params.get('rec'), DEFAULT_STATE.recording);
  if (params.has('fps')) {
    const fps = Number(params.get('fps'));
    if ([24, 30, 60].includes(fps)) out.fps = fps;
  }
  if (params.has('blink')) {
    out.blinkModeIdx = clampInt(
      params.get('blink'),
      0,
      BLINK_MODES.length - 1,
      DEFAULT_STATE.blinkModeIdx
    );
  }
  if (params.has('fmt')) {
    const raw = params.get('fmt');
    const byName = FORMATS.indexOf(raw.toUpperCase());
    if (byName !== -1) {
      out.formatIdx = byName;
    } else {
      out.formatIdx = clampInt(raw, 0, FORMATS.length - 1, DEFAULT_STATE.formatIdx);
    }
  }
  if (params.has('q')) {
    const raw = params.get('q');
    const byLabel = QUALITIES.findIndex((q) => q.label.toUpperCase() === raw.toUpperCase());
    if (byLabel !== -1) {
      out.qualityIdx = byLabel;
    } else {
      out.qualityIdx = clampInt(raw, 0, QUALITIES.length - 1, DEFAULT_STATE.qualityIdx);
    }
  }
  if (params.has('font')) {
    const raw = params.get('font');
    const byId = FONTS.findIndex((f) => f.id.toLowerCase() === raw.toLowerCase());
    if (byId !== -1) {
      out.fontIdx = byId;
    } else {
      out.fontIdx = clampInt(raw, 0, FONTS.length - 1, DEFAULT_STATE.fontIdx);
    }
  }
  if (params.has('guide')) {
    out.guideMode = clampInt(params.get('guide'), 0, 3, DEFAULT_STATE.guideMode);
  }
  if (params.has('tel')) {
    out.telemetryVisible = parseBool(params.get('tel'), DEFAULT_STATE.telemetryVisible);
  }
  if (params.has('bg')) {
    out.bgColor = params.get('bg') || DEFAULT_STATE.bgColor;
  }
  if (params.has('walkMin')) {
    out.walkTimeMinutes = clampInt(params.get('walkMin'), 1, 20, DEFAULT_STATE.walkTimeMinutes);
  }
  if (params.has('maxCharge')) {
    out.maxChargeMinutes = clampNum(
      params.get('maxCharge'),
      20,
      999,
      DEFAULT_STATE.maxChargeMinutes
    );
  }
  if (params.has('redTime')) {
    out.redTimeMinutes = clampNum(params.get('redTime'), 1, 999, DEFAULT_STATE.redTimeMinutes);
  }
  if (params.has('chargeRate')) {
    out.chargeRate = clampNum(params.get('chargeRate'), 0.5, 50, DEFAULT_STATE.chargeRate);
  }
  if (params.has('minutes')) {
    out.batteryMinutes = clampNum(
      params.get('minutes'),
      MIN_MINUTES,
      999,
      DEFAULT_STATE.batteryMinutes
    );
  }
  if (params.has('chg')) {
    out.isCharging = parseBool(params.get('chg'), DEFAULT_STATE.isCharging);
  }

  return out;
}

export function buildSettingsUrl(state) {
  const url = new URL(window.location.href);
  const p = new URLSearchParams();
  if (state.recording !== DEFAULT_STATE.recording) {
    p.set('rec', state.recording ? '1' : '0');
  }
  if (state.fps !== DEFAULT_STATE.fps) {
    p.set('fps', String(state.fps));
  }
  if (state.blinkModeIdx !== DEFAULT_STATE.blinkModeIdx) {
    p.set('blink', String(state.blinkModeIdx));
  }
  if (state.formatIdx !== DEFAULT_STATE.formatIdx) {
    p.set('fmt', FORMATS[state.formatIdx]);
  }
  if (state.qualityIdx !== DEFAULT_STATE.qualityIdx) {
    p.set('q', QUALITIES[state.qualityIdx].label);
  }
  if (state.fontIdx !== DEFAULT_STATE.fontIdx) {
    p.set('font', String(state.fontIdx));
  }
  if (state.guideMode !== DEFAULT_STATE.guideMode) {
    p.set('guide', String(state.guideMode));
  }
  if (state.telemetryVisible !== DEFAULT_STATE.telemetryVisible) {
    p.set('tel', state.telemetryVisible ? '1' : '0');
  }
  if (state.bgColor.toLowerCase() !== DEFAULT_STATE.bgColor.toLowerCase()) {
    p.set('bg', state.bgColor);
  }
  if (state.walkTimeMinutes !== DEFAULT_STATE.walkTimeMinutes) {
    p.set('walkMin', String(state.walkTimeMinutes));
  }
  if (state.maxChargeMinutes !== DEFAULT_STATE.maxChargeMinutes) {
    p.set('maxCharge', String(state.maxChargeMinutes));
  }
  if (state.redTimeMinutes !== DEFAULT_STATE.redTimeMinutes) {
    p.set('redTime', String(state.redTimeMinutes));
  }
  if (state.chargeRate !== DEFAULT_STATE.chargeRate) {
    p.set('chargeRate', String(state.chargeRate));
  }
  const roundedMin = Math.round(state.batteryMinutes);
  if (roundedMin !== Math.round(DEFAULT_STATE.batteryMinutes)) {
    p.set('minutes', String(roundedMin));
  }
  if (state.isCharging !== DEFAULT_STATE.isCharging) {
    p.set('chg', state.isCharging ? '1' : '0');
  }
  url.search = p.toString();
  return url.toString();
}

export function parsePastedSettings(text) {
  const trimmed = (text || '').trim();
  if (!trimmed) return null;

  // 1. JSON object
  if (trimmed.startsWith('{')) {
    try {
      const obj = JSON.parse(trimmed);
      if (obj && typeof obj === 'object') return obj;
    } catch {
      return null;
    }
  }

  // 2. Full URL (omitted params represent DEFAULT_STATE) or partial query string
  let isFullUrl = false;
  let query = trimmed;
  if (/^https?:\/\//i.test(trimmed)) {
    try {
      query = new URL(trimmed).search;
      isFullUrl = true;
    } catch {
      return null;
    }
  } else if (trimmed.includes('?')) {
    query = trimmed.slice(trimmed.indexOf('?'));
  }

  const parsed = parseParamsToSettings(query);
  if (isFullUrl) {
    return { ...DEFAULT_STATE, ...parsed };
  }
  return Object.keys(parsed).length > 0 ? parsed : null;
}

export function applySettingsToState(state, patch) {
  if (!patch || typeof patch !== 'object') return false;

  if (typeof patch.recording === 'boolean') state.recording = patch.recording;
  if ([24, 30, 60].includes(Number(patch.fps))) state.fps = Number(patch.fps);
  if (patch.blinkModeIdx !== undefined) {
    state.blinkModeIdx = clampInt(patch.blinkModeIdx, 0, BLINK_MODES.length - 1, state.blinkModeIdx);
  }
  if (patch.formatIdx !== undefined) {
    state.formatIdx = clampInt(patch.formatIdx, 0, FORMATS.length - 1, state.formatIdx);
  }
  if (patch.qualityIdx !== undefined) {
    state.qualityIdx = clampInt(patch.qualityIdx, 0, QUALITIES.length - 1, state.qualityIdx);
  }
  if (patch.fontIdx !== undefined) {
    state.fontIdx = clampInt(patch.fontIdx, 0, FONTS.length - 1, state.fontIdx);
  }
  if (patch.guideMode !== undefined) {
    state.guideMode = clampInt(patch.guideMode, 0, 3, state.guideMode);
  }
  if (typeof patch.telemetryVisible === 'boolean') {
    state.telemetryVisible = patch.telemetryVisible;
  }
  if (typeof patch.bgColor === 'string' && patch.bgColor.length > 0) {
    state.bgColor = patch.bgColor;
  }
  if (patch.walkTimeMinutes !== undefined) {
    state.walkTimeMinutes = clampInt(patch.walkTimeMinutes, 1, 120, state.walkTimeMinutes);
  }
  if (patch.maxChargeMinutes !== undefined) {
    state.maxChargeMinutes = clampNum(patch.maxChargeMinutes, 20, 999, state.maxChargeMinutes);
  }
  if (patch.redTimeMinutes !== undefined) {
    state.redTimeMinutes = clampNum(patch.redTimeMinutes, 1, 999, state.redTimeMinutes);
  }
  if (patch.chargeRate !== undefined) {
    state.chargeRate = clampNum(patch.chargeRate, 0.5, 50, state.chargeRate);
  }
  if (patch.batteryMinutes !== undefined) {
    state.batteryMinutes = clampNum(
      patch.batteryMinutes,
      MIN_MINUTES,
      state.maxChargeMinutes,
      state.batteryMinutes
    );
  } else {
    state.batteryMinutes = Math.max(
      MIN_MINUTES,
      Math.min(state.maxChargeMinutes, state.batteryMinutes)
    );
  }
  if (typeof patch.isCharging === 'boolean') {
    state.isCharging = patch.isCharging;
  }

  return true;
}

let saveTimer = null;

export function saveSettingsNow(state) {
  try {
    const snapshot = {};
    for (const k of PERSISTED_KEYS) {
      snapshot[k] = state[k];
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore storage quota / private-mode errors
  }
}

export function scheduleSaveSettings(targetState) {
  if (saveTimer !== null) return;
  saveTimer = window.setTimeout(() => {
    saveTimer = null;
    saveSettingsNow(targetState);
  }, 100);
}

export function initSettings() {
  // 1. Load cached settings from localStorage
  const cached = loadCachedSettings();
  applySettingsToState(state, cached);

  // 2. URL query params override cached settings (ideal for OBS Browser Source)
  const urlSettings = parseParamsToSettings(window.location.search);
  applySettingsToState(state, urlSettings);

  // 3. Persist any future changes automatically
  setPersistHook((prop, target) => {
    if (PERSISTED_SET.has(prop)) {
      scheduleSaveSettings(target);
    }
  });

  // Save initial resolved state and flush on unload
  saveSettingsNow(state);
  window.addEventListener('pagehide', () => saveSettingsNow(state));
}
