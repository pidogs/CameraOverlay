import './style.css';
import { BLINK_PERIOD_MS, BLINK_MODES } from './constants.js';
import { state, clock, stateVersion, markDirty } from './state.js';
import { initSettings } from './storage.js';
import { setBgColor, applyResolution } from './canvas.js';
import { advanceBattery } from './battery.js';
import { drawScene } from './draw/scene.js';
import { invalidateBadgeCache } from './draw/helpers.js';
import { getMenuFeedbackState, invalidateMenuCache } from './draw/menu.js';
import { presentFrame } from './present.js';
import { setupInput } from './input.js';

// --- INIT ---
initSettings();
setBgColor(state.bgColor);
applyResolution();
setupInput();

// --- DIRTY-CHECKED MAIN LOOP ---
let lastFrameNow = performance.now();
let lastRenderedVersion = -1;
let lastTimecodeKey = -1;
let lastBlinkKey = -1;
let lastWalkSec = -1;
let lastMenuFeedback = -1;
let pendingPresent = false;

function needsRedraw(now) {
  // Continuous pulse animation when charging or in low-battery red state
  if (state.isCharging || state.batteryMinutes < state.redTimeMinutes) {
    return true;
  }

  let dirty = false;

  if (stateVersion !== lastRenderedVersion) {
    dirty = true;
  }

  const totalSec = Math.floor(clock.timecodeMs / 1000);
  const ff = Math.floor(((clock.timecodeMs % 1000) / 1000) * state.fps);
  const tcKey = totalSec * 100 + ff;
  if (tcKey !== lastTimecodeKey) {
    lastTimecodeKey = tcKey;
    dirty = true;
  }

  const blinkMode = BLINK_MODES[state.blinkModeIdx];
  const blinkKey =
    !state.recording || blinkMode.id === 'SOLID'
      ? 1
      : (clock.blinkMs % BLINK_PERIOD_MS) / BLINK_PERIOD_MS < 0.55
        ? 1
        : 0;
  if (blinkKey !== lastBlinkKey) {
    lastBlinkKey = blinkKey;
    dirty = true;
  }

  if (state.menuOpen) {
    const fb = getMenuFeedbackState(now);
    if (fb !== lastMenuFeedback) {
      lastMenuFeedback = fb;
      dirty = true;
    }
    if (state.menuView === 'battery') {
      const intervalMs = state.walkTimeMinutes * 60_000;
      const remSec = Math.max(0, Math.ceil((intervalMs - clock.walkElapsedMs) / 1000));
      if (remSec !== lastWalkSec) {
        lastWalkSec = remSec;
        dirty = true;
      }
    }
  }

  return dirty;
}

function loop(now) {
  const dt = Math.min(100, Math.max(0, now - lastFrameNow));
  lastFrameNow = now;

  const simDt = dt * state.simSpeed;

  if (state.recording) {
    clock.timecodeMs += simDt;
    clock.blinkMs += simDt;
  }

  clock.pulseMs += dt;
  advanceBattery(simDt);

  const dirty = needsRedraw(now);
  if (dirty) {
    lastRenderedVersion = stateVersion;
    drawScene();
    pendingPresent = !presentFrame(now);
  } else if (pendingPresent) {
    pendingPresent = !presentFrame(now);
  }

  requestAnimationFrame(loop);
}

document.fonts?.ready?.then(() => {
  invalidateBadgeCache();
  invalidateMenuCache();
  markDirty();
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    markDirty();
  }
});

requestAnimationFrame(loop);
