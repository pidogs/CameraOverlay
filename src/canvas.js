import { LOGICAL_W, QUALITIES, FORMATS } from './constants.js';
import { state, markDirty } from './state.js';
import { jpsh } from './jpsh.js';
import { invalidateBadgeCache } from './draw/helpers.js';

// --- CANVASES & DOM ---
export const displayCanvas = document.getElementById('hud-canvas');
export const displayCtx = displayCanvas.getContext('2d');
export const colorInput = document.getElementById('color-input');

// Offscreen render canvas (used for JPG / JPSH shader input; bypassed in RAW / LOG)
export const renderCanvas = document.createElement('canvas');
export const renderCtx = renderCanvas.getContext('2d');

// Active 2D draw target (live ES module bindings updated by applyResolution)
export let drawCanvas = displayCanvas;
export let ctx = displayCtx;

// Offscreen JPEG encoder canvas
export const jpegCanvas = document.createElement('canvas');
export const jpegCtx = jpegCanvas.getContext('2d');

// Offscreen mini-canvas for transparent-text knockout RAW badge
export const badgeCanvas = document.createElement('canvas');
export const badgeCtx = badgeCanvas.getContext('2d');

// --- BACKGROUND COLOR ---
export function setBgColor(color) {
  state.bgColor = color;
  // Apply to both <html> and <body> so the stylesheet's default on <html> never peeks through
  const css = color === 'transparent' ? 'transparent' : color;
  document.documentElement.style.backgroundColor = css;
  document.body.style.backgroundColor = css;
  if (color !== 'transparent') {
    colorInput.value = color;
  }
  markDirty();
}

// --- RESOLUTION MANAGEMENT ---
export function applyResolution() {
  const q = QUALITIES[state.qualityIdx];
  const format = FORMATS[state.formatIdx];
  const useJpsh = format === 'JPSH' && jpsh.supported;
  const useJpg = format === 'JPG' || (format === 'JPSH' && !jpsh.supported);

  if (useJpsh) {
    // Keep JPEG work canvas <= 960px wide so 8x8 DCT artifacts are clearly visible & fast
    const jpegScale = Math.min(1, 960 / q.w);
    const workW = Math.max(320, Math.round(q.w * jpegScale));
    const workH = Math.max(180, Math.round(q.h * jpegScale));
    jpsh.resize(workW, workH);

    // Draw HUD directly at JPSH resolution (avoids 16x wasted 4K rasterization + 33MB texture upload)
    renderCanvas.width = jpsh.width;
    renderCanvas.height = jpsh.height;
    drawCanvas = renderCanvas;
    ctx = renderCtx;

    // Present WebGL2 canvas directly in DOM (avoids WebGL -> 4K Canvas2D readback/blit)
    displayCanvas.hidden = true;
    displayCanvas.width = 1;
    displayCanvas.height = 1;
    jpegCanvas.width = 1;
    jpegCanvas.height = 1;
    jpsh.canvas.hidden = false;
  } else if (useJpg) {
    const jpegScale = Math.min(1, 960 / q.w);
    const workW = Math.max(320, Math.round(q.w * jpegScale));
    const workH = Math.max(180, Math.round(q.h * jpegScale));

    jpegCanvas.width = workW;
    jpegCanvas.height = workH;
    renderCanvas.width = workW;
    renderCanvas.height = workH;
    displayCanvas.width = workW;
    displayCanvas.height = workH;
    drawCanvas = renderCanvas;
    ctx = renderCtx;

    jpsh.canvas.hidden = true;
    displayCanvas.hidden = false;
    displayCanvas.classList.add('pixelated');
  } else {
    // RAW / LOG: draw directly to displayCanvas (avoids redundant 33MB offscreen copy at 4K)
    displayCanvas.width = q.w;
    displayCanvas.height = q.h;
    renderCanvas.width = 1;
    renderCanvas.height = 1;
    jpegCanvas.width = 1;
    jpegCanvas.height = 1;
    drawCanvas = displayCanvas;
    ctx = displayCtx;

    jpsh.canvas.hidden = true;
    displayCanvas.hidden = false;
    displayCanvas.classList.toggle('pixelated', q.pixelated);
  }

  // Scale knockout badge canvas to match active draw resolution (only resize when changed so it isn't cleared)
  const scale = drawCanvas.width / LOGICAL_W;
  const nextBadgeW = Math.max(64, Math.ceil(110 * scale));
  const nextBadgeH = Math.max(32, Math.ceil(60 * scale));
  if (badgeCanvas.width !== nextBadgeW || badgeCanvas.height !== nextBadgeH) {
    badgeCanvas.width = nextBadgeW;
    badgeCanvas.height = nextBadgeH;
  }
  invalidateBadgeCache();

  markDirty();
}
