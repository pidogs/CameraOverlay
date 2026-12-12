import { MIN_MINUTES } from './constants.js';
import { state, clock } from './state.js';

// --- EXCITING ZERO-DRIFT BATTERY RANDOM WALK ---
// Balances charging vs discharging against chargeRate so it explores the full 1..maxCharge range
// with dramatic multi-walk dives into red and clutch green recoveries!
function stepWalkDirection() {
  const frac = state.batteryMinutes / state.maxChargeMinutes;
  const R = state.chargeRate;

  // Base switch probability out of discharging (gives ~20-25 min dramatic streaks on 5m walks)
  // Scale with walkTime so shorter walk times still produce lively swings
  const walkScale = Math.min(1.4, Math.max(0.45, state.walkTimeMinutes / 5));
  let pDischargeToCharge = 0.22 * walkScale;
  // Zero-drift balance: p(C->D) / p(D->C) = R
  let pChargeToDischarge = Math.min(0.88, pDischargeToCharge * R);

  // Soft edge nudges so it doesn't camp at 85-100% and makes clutch saves near 0%
  if (state.isCharging) {
    if (frac >= 0.96) {
      pChargeToDischarge = 0.92;
    } else if (frac > 0.8) {
      pChargeToDischarge = Math.min(0.9, pChargeToDischarge + 0.22);
    } else if (frac < 0.16) {
      pChargeToDischarge *= 0.45; // Let clutch saves climb a little
    }

    if (Math.random() < pChargeToDischarge) {
      state.isCharging = false;
    }
  } else {
    if (frac <= 0.05) {
      pDischargeToCharge = 0.78;
    } else if (frac < 0.15) {
      pDischargeToCharge = Math.min(0.85, pDischargeToCharge + 0.16);
    } else if (frac > 0.82) {
      pDischargeToCharge *= 0.4; // Encourage draining down from high battery
    }

    if (Math.random() < pDischargeToCharge) {
      state.isCharging = true;
    }
  }
}

export function advanceBattery(simDt) {
  // 1. Live 1-minute steps (never reset by walk flips, so 1-min walks work cleanly)
  const rateFactor = state.isCharging ? state.chargeRate : 1;
  clock.batteryProgress += (simDt * rateFactor) / 60_000;

  while (clock.batteryProgress >= 1) {
    clock.batteryProgress -= 1;
    if (state.isCharging) {
      state.batteryMinutes += 1;
      if (state.batteryMinutes >= state.maxChargeMinutes) {
        state.batteryMinutes = state.maxChargeMinutes;
        state.isCharging = false; // Hit full -> begin discharging
        clock.batteryProgress = 0;
        break;
      }
    } else {
      state.batteryMinutes -= 1;
      if (state.batteryMinutes <= MIN_MINUTES) {
        state.batteryMinutes = MIN_MINUTES;
        state.isCharging = true; // Hit 1 min -> clutch charge!
        clock.batteryProgress = 0;
        break;
      }
    }
  }

  // 2. Random walk momentum decision every walkTimeMinutes
  const walkIntervalMs = state.walkTimeMinutes * 60_000;
  clock.walkElapsedMs += simDt;
  while (clock.walkElapsedMs >= walkIntervalMs) {
    clock.walkElapsedMs -= walkIntervalMs;
    stepWalkDirection();
  }
}
