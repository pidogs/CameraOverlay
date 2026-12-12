import { LOGICAL_W, LOGICAL_H } from '../constants.js';
import { ctx, drawCanvas, badgeCanvas, badgeCtx } from '../canvas.js';
import { isHovered } from '../hit.js';

// --- DRAWING HELPERS ---
export const pad = (n) => String(n).padStart(2, '0');

export function roundRectPath(c, x, y, w, h, r) {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
}

// Cached knockout badge state so we don't re-render destination-out text every frame
let lastBadgeKey = '';

export function invalidateBadgeCache() {
  lastBadgeKey = '';
}

// Draws a solid white rounded pill with true transparent knockout text pushing through
export function drawKnockoutPill(x, y, w, h, r, text, fontSize, fillColor, alpha) {
  const scaleX = drawCanvas.width / LOGICAL_W;
  const scaleY = drawCanvas.height / LOGICAL_H;
  const padPx = 4;

  const badgeKey = `${text}|${fillColor}|${fontSize}|${w}|${h}|${r}|${badgeCanvas.width}x${badgeCanvas.height}|${scaleX.toFixed(4)}x${scaleY.toFixed(4)}`;
  if (badgeKey !== lastBadgeKey) {
    lastBadgeKey = badgeKey;
    badgeCtx.save();
    badgeCtx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    badgeCtx.clearRect(0, 0, badgeCanvas.width / scaleX, badgeCanvas.height / scaleY);

    // 1. Solid white/mint pill
    badgeCtx.fillStyle = fillColor;
    roundRectPath(badgeCtx, padPx, padPx, w, h, r);
    badgeCtx.fill();

    // 2. Punch out text transparently
    badgeCtx.globalCompositeOperation = 'destination-out';
    badgeCtx.fillStyle = '#000000';
    badgeCtx.font = `700 ${fontSize}px Inter, sans-serif`;
    badgeCtx.textAlign = 'center';
    badgeCtx.textBaseline = 'middle';
    badgeCtx.fillText(text, padPx + w / 2, padPx + h / 2 + 1);
    badgeCtx.restore();
  }

  // 3. Blit onto main HUD canvas so background/video shines right through the letters
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.drawImage(
    badgeCanvas,
    0,
    0,
    badgeCanvas.width,
    badgeCanvas.height,
    x - padPx,
    y - padPx,
    badgeCanvas.width / scaleX,
    badgeCanvas.height / scaleY
  );
  ctx.restore();
}

export function drawIconBox(region, hudColor, active, drawGlyph) {
  ctx.save();
  ctx.globalAlpha = isHovered(region.id) || active ? 1 : 0.78;
  ctx.fillStyle = isHovered(region.id)
    ? 'rgba(230, 247, 230, 0.22)'
    : active
      ? 'rgba(230, 247, 230, 0.14)'
      : 'transparent';
  ctx.strokeStyle = hudColor;
  ctx.lineWidth = 3;
  roundRectPath(ctx, region.x, region.y, region.w, region.h, 7);
  ctx.fill();
  ctx.stroke();
  drawGlyph();
  ctx.restore();
}
