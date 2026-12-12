import {
  LOGICAL_W,
  LOGICAL_H,
  BLINK_PERIOD_MS,
  QUALITIES,
  FORMATS,
  BLINK_MODES,
} from '../constants.js';
import { state, clock } from '../state.js';
import { ctx, drawCanvas, applyResolution } from '../canvas.js';
import { getDynamicFont, formatDynamicText } from '../fonts.js';
import { clearHits, registerHit, isHovered } from '../hit.js';
import { pad, roundRectPath, drawKnockoutPill, drawIconBox } from './helpers.js';
import { drawHudMenu } from './menu.js';

// --- MAIN SCENE DRAW (LOGICAL 1920 x 1080) ---
export function drawScene() {
  clearHits();

  const q = QUALITIES[state.qualityIdx];
  const format = FORMATS[state.formatIdx];
  const hudColor = format === 'LOG' ? '#d4ded4' : '#e6f7e6';
  const hudDim = 'rgba(230, 247, 230, 0.62)';

  ctx.save();
  ctx.setTransform(drawCanvas.width / LOGICAL_W, 0, 0, drawCanvas.height / LOGICAL_H, 0, 0);

  // Background is painted by CSS behind a transparent canvas. Filling it here would
  // render slightly differently from the page background in browsers (e.g. Firefox)
  // that colour-manage CSS colours and canvas pixels differently.
  ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);

  ctx.shadowColor = 'rgba(0, 0, 0, 0.45)';
  ctx.shadowBlur = 2.5;
  ctx.shadowOffsetY = 1;

  // --- 1. OUTER CORNER FRAME BRACKETS ---
  // Drawn as 8 thin non-overlapping rects instead of one 1770x968 path so Canvas2D
  // shadowBlur doesn't allocate & blur a 3540x1936 offscreen buffer at 4K.
  ctx.fillStyle = hudColor;
  // Top-left
  ctx.fillRect(73, 54, 504, 4);
  ctx.fillRect(73, 58, 4, 286);
  // Top-right
  ctx.fillRect(1343, 54, 504, 4);
  ctx.fillRect(1843, 58, 4, 286);
  // Bottom-left
  ctx.fillRect(73, 1022, 504, 4);
  ctx.fillRect(73, 736, 4, 286);
  // Bottom-right
  ctx.fillRect(1343, 1022, 504, 4);
  ctx.fillRect(1843, 736, 4, 286);

  // --- 2. CENTER FOCUS RETICLE / GUIDES (Hidden when MENU is open) ---
  if (!state.menuOpen) {
    if (state.guideMode === 2) {
      ctx.save();
      ctx.fillStyle = hudColor;
      ctx.globalAlpha = 0.28;
      // 4 separate thin rects avoid a giant 1770x968 shadowBlur bounding box
      ctx.fillRect(639.1, 56, 1.8, 968);
      ctx.fillRect(1279.1, 56, 1.8, 968);
      ctx.fillRect(75, 359.1, 1770, 1.8);
      ctx.fillRect(75, 719.1, 1770, 1.8);
      ctx.restore();
    }

    if (state.guideMode === 0 || state.guideMode === 1) {
      ctx.strokeStyle = hudColor;
      ctx.lineWidth = 3.5;
      ctx.lineCap = 'square';
      // 4 separate small corner paths keep shadowBlur bounding boxes tiny
      ctx.beginPath();
      ctx.moveTo(846, 508);
      ctx.lineTo(846, 458);
      ctx.lineTo(896, 458);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(1024, 458);
      ctx.lineTo(1074, 458);
      ctx.lineTo(1074, 508);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(846, 572);
      ctx.lineTo(846, 622);
      ctx.lineTo(896, 622);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(1024, 622);
      ctx.lineTo(1074, 622);
      ctx.lineTo(1074, 572);
      ctx.stroke();
    }

    if (state.guideMode === 1) {
      ctx.save();
      ctx.strokeStyle = hudColor;
      ctx.globalAlpha = 0.72;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(940, 540);
      ctx.lineTo(980, 540);
      ctx.moveTo(960, 520);
      ctx.lineTo(960, 560);
      ctx.stroke();
      ctx.restore();
    }
  }

  // --- 3. TOP-LEFT: REC / STBY (Original Inter font, Blinking synced to 2000x) ---
  const recRegion = {
    id: 'btn-rec',
    x: 186,
    y: 88,
    w: 245,
    h: 78,
    onClick: () => {
      state.recording = !state.recording;
    },
  };
  registerHit(recRegion);

  if (isHovered('btn-rec')) {
    ctx.fillStyle = 'rgba(230, 247, 230, 0.14)';
    roundRectPath(ctx, recRegion.x, recRegion.y, recRegion.w, recRegion.h, 10);
    ctx.fill();
  }

  const blinkMode = BLINK_MODES[state.blinkModeIdx];
  const blinkPhase = (clock.blinkMs % BLINK_PERIOD_MS) / BLINK_PERIOD_MS;
  let dotOpacity = 1;
  let dotColor = '#f01e1e';

  if (!state.recording) {
    dotColor = '#9ca3af';
    dotOpacity = 0.6;
  } else if (blinkMode.id !== 'SOLID') {
    dotOpacity = blinkPhase < 0.55 ? 1 : blinkMode.offOpacity;
  }

  if (dotOpacity > 0.01) {
    ctx.save();
    ctx.globalAlpha = dotOpacity;
    ctx.fillStyle = dotColor;
    ctx.beginPath();
    ctx.arc(222, 127, 26, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = '#ffffff';
  ctx.font = '800 62px Inter, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(state.recording ? 'REC' : 'STBY', 262, 130);

  // 2000x Speed Badge next to REC while holding speed button
  if (state.simSpeed > 1) {
    ctx.save();
    ctx.fillStyle = 'rgba(230, 247, 230, 0.18)';
    ctx.strokeStyle = hudColor;
    ctx.lineWidth = 2.5;
    roundRectPath(ctx, 455, 104, 150, 46, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = hudColor;
    ctx.font = getDynamicFont(27, true);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('2000x ▸▸', 530, 128);
    ctx.restore();
  }

  // --- 4. TOP-RIGHT: RAW (White Knockout Pill!), 4K/HQ/HD/SD, FRAME, VIDEO ---
  // RAW / JPG / LOG button: White background with transparent text pushing through!
  const rawBtn = {
    id: 'btn-raw',
    x: 1564,
    y: 96,
    w: 96,
    h: 46,
    onClick: () => {
      state.formatIdx = (state.formatIdx + 1) % FORMATS.length;
      applyResolution();
    },
  };
  registerHit(rawBtn);
  const rawAlpha = isHovered('btn-raw') ? 1 : 0.88;
  drawKnockoutPill(rawBtn.x, rawBtn.y, rawBtn.w, rawBtn.h, 7, format, 30, '#ffffff', rawAlpha);

  // HQ / 4K / HD / SD button (Original Inter font!)
  const hqBtn = {
    id: 'btn-hq',
    x: 1674,
    y: 96,
    w: 56,
    h: 46,
    onClick: () => {
      state.qualityIdx = (state.qualityIdx + 1) % QUALITIES.length;
      applyResolution();
    },
  };
  registerHit(hqBtn);
  ctx.save();
  ctx.globalAlpha = isHovered('btn-hq') || q.label === 'SD' || q.label === '4K' ? 1 : 0.78;
  ctx.fillStyle = isHovered('btn-hq') ? 'rgba(230, 247, 230, 0.22)' : 'transparent';
  ctx.strokeStyle = hudColor;
  ctx.lineWidth = 3;
  roundRectPath(ctx, hqBtn.x, hqBtn.y, hqBtn.w, hqBtn.h, 7);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = hudColor;
  ctx.font = '500 28px Inter, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(q.label, hqBtn.x + hqBtn.w / 2, hqBtn.y + hqBtn.h / 2 + 1);
  ctx.restore();

  // Frame / Guide icon button
  const frameBtn = {
    id: 'btn-frame',
    x: 1604,
    y: 156,
    w: 56,
    h: 46,
    onClick: () => {
      state.guideMode = (state.guideMode + 1) % 4;
    },
  };
  registerHit(frameBtn);
  drawIconBox(frameBtn, hudColor, state.guideMode !== 3, () => {
    ctx.strokeStyle = hudColor;
    ctx.lineWidth = 2.5;
    roundRectPath(ctx, 1616, 167, 32, 24, 2);
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(1617, 186);
    ctx.lineTo(1647, 186);
    ctx.stroke();
  });

  // Video Camera icon button
  const videoBtn = {
    id: 'btn-video',
    x: 1674,
    y: 156,
    w: 56,
    h: 46,
    onClick: () => {
      state.recording = !state.recording;
    },
  };
  registerHit(videoBtn);
  drawIconBox(videoBtn, hudColor, state.recording, () => {
    ctx.fillStyle = hudColor;
    roundRectPath(ctx, 1697, 170, 22, 18, 3);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(1697, 179);
    ctx.lineTo(1685, 171);
    ctx.lineTo(1685, 187);
    ctx.closePath();
    ctx.fill();
  });

  // --- 5. BOTTOM-LEFT: BATTERY (NO PLUG ICON; GREEN CHARGING, RED < redTime) ---
  const batHit = {
    id: 'btn-battery',
    x: 174,
    y: 916,
    w: 350,
    h: 78,
    onClick: () => {
      const alreadyBat = state.menuOpen && state.menuView === 'battery';
      state.menuOpen = !alreadyBat;
      state.menuView = 'battery';
    },
  };
  registerHit(batHit);

  if (isHovered('btn-battery')) {
    ctx.fillStyle = 'rgba(230, 247, 230, 0.12)';
    roundRectPath(ctx, batHit.x, batHit.y, batHit.w, batHit.h, 10);
    ctx.fill();
  }

  const isLow = !state.isCharging && state.batteryMinutes < state.redTimeMinutes;
  const batStrokeColor = state.isCharging ? '#2ee66b' : isLow ? '#ff3b30' : hudColor;
  const batFillColor = state.isCharging ? '#2ee66b' : isLow ? '#ff3b30' : '#ffffff';

  const breathe = 0.78 + 0.22 * Math.sin(clock.pulseMs * 0.003);
  const lowPulse = 0.7 + 0.3 * Math.sin(clock.pulseMs * 0.0045);

  ctx.save();
  ctx.fillStyle = batStrokeColor;
  roundRectPath(ctx, 183, 947, 8, 18, 2);
  ctx.fill();

  ctx.strokeStyle = batStrokeColor;
  ctx.lineWidth = 3.5;
  roundRectPath(ctx, 192, 928, 156, 56, 9);
  ctx.stroke();

  const pct = Math.max(0.04, Math.min(1, state.batteryMinutes / state.maxChargeMinutes));
  const fillW = 140 * pct;
  ctx.save();
  if (state.isCharging) {
    ctx.globalAlpha = breathe;
    ctx.shadowColor = 'rgba(46, 230, 107, 0.75)';
    ctx.shadowBlur = 10;
  } else if (isLow) {
    ctx.globalAlpha = lowPulse;
  }
  ctx.fillStyle = batFillColor;
  roundRectPath(ctx, 200, 936, fillW, 40, 5);
  ctx.fill();
  ctx.restore();

  // Battery minutes (Thin MuseoModerno default!)
  ctx.fillStyle = batStrokeColor;
  ctx.font = getDynamicFont(39, true);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${Math.round(state.batteryMinutes)} min`, 366, 958);
  ctx.restore();

  // --- 6. OPTIONAL TELEMETRY STRIP ---
  if (state.telemetryVisible && !state.menuOpen) {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.strokeStyle = hudColor;
    ctx.lineWidth = 2;
    roundRectPath(ctx, 645, 882, 630, 44, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = hudColor;
    ctx.font = getDynamicFont(23, true);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`ISO 800  •  1/${state.fps * 2}  •  F2.8  •  ${q.w}×${q.h}`, 960, 905);
    ctx.restore();
  }

  // --- 7. BOTTOM-CENTER: LIVE TIMECODE (Thin MuseoModerno default!) ---
  const totalSec = Math.floor(clock.timecodeMs / 1000);
  const hh = pad(Math.floor(totalSec / 3600) % 100);
  const mm = pad(Math.floor((totalSec % 3600) / 60));
  const ss = pad(totalSec % 60);
  const ff = pad(Math.floor(((clock.timecodeMs % 1000) / 1000) * state.fps));

  ctx.fillStyle = hudColor;
  ctx.font = getDynamicFont(60, true);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${hh}:${mm}:${ss}:${ff}`, 960, 982);

  // --- 8. BOTTOM-RIGHT: MENU & LIST BUTTONS ---
  const menuBtn = {
    id: 'btn-menu',
    x: 1528,
    y: 928,
    w: 136,
    h: 56,
    onClick: () => {
      state.menuOpen = !state.menuOpen;
      if (state.menuOpen) state.menuView = 'main';
    },
  };
  registerHit(menuBtn);
  ctx.save();
  ctx.fillStyle =
    state.menuOpen || isHovered('btn-menu') ? 'rgba(230, 247, 230, 0.2)' : 'transparent';
  ctx.strokeStyle = hudColor;
  ctx.lineWidth = 3.5;
  roundRectPath(ctx, menuBtn.x, menuBtn.y, menuBtn.w, menuBtn.h, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = hudColor;
  ctx.font = getDynamicFont(35, false);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(formatDynamicText('MENU'), menuBtn.x + menuBtn.w / 2, menuBtn.y + menuBtn.h / 2 + 1);
  ctx.restore();

  const listBtn = {
    id: 'btn-list',
    x: 1678,
    y: 928,
    w: 56,
    h: 56,
    onClick: () => {
      state.telemetryVisible = !state.telemetryVisible;
    },
  };
  registerHit(listBtn);
  ctx.save();
  ctx.fillStyle =
    state.telemetryVisible || isHovered('btn-list') ? 'rgba(230, 247, 230, 0.2)' : 'transparent';
  ctx.strokeStyle = hudColor;
  ctx.lineWidth = 3.5;
  roundRectPath(ctx, listBtn.x, listBtn.y, listBtn.w, listBtn.h, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = hudColor;
  [944, 956, 968].forEach((cy) => {
    ctx.beginPath();
    ctx.arc(1692, cy, 3, 0, Math.PI * 2);
    ctx.fill();
    roundRectPath(ctx, 1699, cy - 2.8, 24, 5.5, 2);
    ctx.fill();
  });
  ctx.restore();

  // --- 9. CENTERED HUD-MATCHED CAMERA MENU (Zero overlap with top/bottom buttons!) ---
  if (state.menuOpen) {
    drawHudMenu(hudColor, hudDim);
  }

  ctx.restore();
}
