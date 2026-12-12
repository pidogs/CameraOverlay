import { DEFAULT_STATE } from './constants.js';

let persistHook = null;
export function setPersistHook(fn) {
  persistHook = fn;
}

export let stateVersion = 1;
export function markDirty() {
  stateVersion++;
}

// --- STATE ---
const rawState = {
  ...DEFAULT_STATE,
  menuOpen: false,
  menuView: 'main', // 'main' | 'battery'

  // Virtual speed multiplier (1x normal, 2000x while holding speed button)
  simSpeed: 1,
};

export const state = new Proxy(rawState, {
  set(target, prop, value) {
    const prev = target[prop];
    target[prop] = value;
    if (prev !== value) {
      stateVersion++;
      if (persistHook) {
        persistHook(prop, target);
      }
    }
    return true;
  },
});

// --- VIRTUAL CLOCKS ---
export const clock = {
  timecodeMs: 0,
  blinkMs: 0,
  walkElapsedMs: 0,
  batteryProgress: 0, // Normalized [0, 1) progress toward next 1-minute tick
  pulseMs: 0,
};

// --- INTERACTION STATE ---
export const interaction = {
  hoveredId: null,
  holdingSpeedUp: false,
};
