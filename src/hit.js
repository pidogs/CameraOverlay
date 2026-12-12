import { interaction } from './state.js';

// --- HIT REGIONS (rebuilt every frame by the draw code) ---
const hitRegions = [];

export function clearHits() {
  hitRegions.length = 0;
}

export function registerHit(region) {
  hitRegions.push(region);
}

export function isHovered(id) {
  return interaction.hoveredId === id;
}

export function hitTest(x, y) {
  for (let i = hitRegions.length - 1; i >= 0; i--) {
    const r = hitRegions[i];
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) {
      return r;
    }
  }
  return null;
}
