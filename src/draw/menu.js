import {
  LOGICAL_W,
  LOGICAL_H,
  QUALITIES,
  FORMATS,
  BLINK_MODES,
  COLOR_PRESETS,
  DEFAULT_STATE,
} from '../constants.js';
import { state, stateVersion, clock, interaction, markDirty } from '../state.js';
import { ctx as mainCtx, drawCanvas, colorInput, setBgColor, applyResolution } from '../canvas.js';
import { FONTS, getDynamicFont, formatDynamicText } from '../fonts.js';
import { registerHit as registerGlobalHit, isHovered } from '../hit.js';
import { pad, roundRectPath } from './helpers.js';
import {
  buildSettingsUrl,
  parsePastedSettings,
  applySettingsToState,
  saveSettingsNow,
} from '../storage.js';

// Offscreen menu cache (capped at 2x logical scale, shadowBlur-free) so timecode ticks at 8K
// don't re-rasterize & blur a 4800x2696 menu every frame.
const MENU_PAD = 6;
const menuCanvas = document.createElement('canvas');
const ctx = menuCanvas.getContext('2d');
const cachedMenuHits = [];
let lastMenuKey = '';
let menuCacheGen = 0;

function registerHit(region) {
  cachedMenuHits.push(region);
}

export function invalidateMenuCache() {
  menuCacheGen++;
  lastMenuKey = '';
}

let copyFeedbackUntil = 0;
let pasteFeedbackText = '';
let pasteFeedbackUntil = 0;
let resetFeedbackUntil = 0;
let openDropdown = null; // null | 'resolution' | 'filter'

export function closeMenuDropdown() {
  if (openDropdown !== null) {
    openDropdown = null;
    markDirty();
    return true;
  }
  return false;
}

export function getMenuFeedbackState(now) {
  return (
    (now < copyFeedbackUntil ? 1 : 0) |
    (now < pasteFeedbackUntil ? 2 : 0) |
    (now < resetFeedbackUntil ? 4 : 0)
  );
}

function handleResetDefaults() {
  openDropdown = null;
  Object.assign(state, DEFAULT_STATE);
  clock.timecodeMs = 0;
  clock.blinkMs = 0;
  clock.walkElapsedMs = 0;
  clock.batteryProgress = 0;
  setBgColor(state.bgColor);
  applyResolution();
  saveSettingsNow(state);
  resetFeedbackUntil = performance.now() + 1600;
  markDirty();
}

function handleCopySettings() {
  const url = buildSettingsUrl(state);
  const done = () => {
    copyFeedbackUntil = performance.now() + 1600;
    markDirty();
  };
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(url).then(done).catch(() => {
      window.prompt('Copy settings URL for OBS:', url);
      done();
    });
  } else {
    window.prompt('Copy settings URL for OBS:', url);
    done();
  }
}

function applyPastedText(text) {
  const parsed = parsePastedSettings(text);
  if (parsed && applySettingsToState(state, parsed)) {
    setBgColor(state.bgColor);
    applyResolution();
    saveSettingsNow(state);
    pasteFeedbackText = 'Applied!';
  } else {
    pasteFeedbackText = 'Invalid';
  }
  pasteFeedbackUntil = performance.now() + 1600;
  markDirty();
}

function handlePasteSettings() {
  if (navigator.clipboard?.readText) {
    navigator.clipboard
      .readText()
      .then((text) => {
        if (text && text.trim()) {
          applyPastedText(text);
        } else {
          const manual = window.prompt('Paste settings URL:');
          if (manual !== null) applyPastedText(manual);
        }
      })
      .catch(() => {
        const manual = window.prompt('Paste settings URL:');
        if (manual !== null) applyPastedText(manual);
      });
  } else {
    const manual = window.prompt('Paste settings URL:');
    if (manual !== null) applyPastedText(manual);
  }
}

// --- HUD-STYLED CENTERED CAMERA MENU ---
export function drawHudMenu(hudColor, hudDim) {
  // Centered & generous (1200 x 674), safely inside x:360..1560 and y:206..880
  // Never overlaps RAW (1564), Focus button (1604, y<=202), Battery (y>=916), or MENU (y>=928)
  const mx = 360;
  const my = 206;
  const mw = 1200;
  const mh = 674;
  const headerH = 64;

  // Cap menu backing resolution at 2x logical (4K density) so 8K stays 120+ FPS
  const scaleX = Math.min(2, drawCanvas.width / LOGICAL_W);
  const scaleY = Math.min(2, drawCanvas.height / LOGICAL_H);
  const pixelW = Math.max(1, Math.ceil((mw + MENU_PAD * 2) * scaleX));
  const pixelH = Math.max(1, Math.ceil((mh + MENU_PAD * 2) * scaleY));

  const now = performance.now();
  const fb = getMenuFeedbackState(now);
  const walkSec =
    state.menuView === 'battery'
      ? Math.max(0, Math.ceil((state.walkTimeMinutes * 60_000 - clock.walkElapsedMs) / 1000))
      : -1;
  const menuKey = `${stateVersion}|${hudColor}|${fb}|${walkSec}|${openDropdown || ''}|${pixelW}x${pixelH}|${menuCacheGen}`;

  if (menuKey !== lastMenuKey) {
    lastMenuKey = menuKey;
    if (menuCanvas.width !== pixelW || menuCanvas.height !== pixelH) {
      menuCanvas.width = pixelW;
      menuCanvas.height = pixelH;
    }

    cachedMenuHits.length = 0;

    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, pixelW, pixelH);
    ctx.setTransform(scaleX, 0, 0, scaleY, -(mx - MENU_PAD) * scaleX, -(my - MENU_PAD) * scaleY);

    // Translucent rounded HUD frame matching the exact stroke & radius of the viewfinder
    ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
    ctx.strokeStyle = hudColor;
    ctx.lineWidth = 3.5;
    roundRectPath(ctx, mx, my, mw, mh, 14);
    ctx.fill();
    ctx.stroke();

    // Thin hairline header divider
    ctx.strokeStyle = 'rgba(230, 247, 230, 0.32)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(mx + 26, my + headerH);
    ctx.lineTo(mx + mw - 26, my + headerH);
    ctx.stroke();

    // Header Title / Back
    ctx.fillStyle = hudColor;
    ctx.font = getDynamicFont(38, false);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    if (state.menuView === 'main') {
      ctx.fillText(formatDynamicText('Camera Menu'), mx + 34, my + headerH / 2 + 1);
    } else {
      const backHit = {
        id: 'menu-back',
        x: mx + 22,
        y: my + 12,
        w: 380,
        h: headerH - 24,
        onClick: () => {
          state.menuView = 'main';
        },
      };
      registerHit(backHit);
      if (isHovered('menu-back')) {
        ctx.fillStyle = 'rgba(230, 247, 230, 0.14)';
        roundRectPath(ctx, backHit.x, backHit.y, backHit.w, backHit.h, 8);
        ctx.fill();
      }
      ctx.fillStyle = hudColor;
      ctx.fillText(formatDynamicText('◂ Battery Setup'), mx + 34, my + headerH / 2 + 1);
    }

    // Close [ ✕ ] rounded pill matching HUD icons
    const closeHit = {
      id: 'menu-close',
      x: mx + mw - 74,
      y: my + 10,
      w: 44,
      h: 44,
      onClick: () => {
        openDropdown = null;
        state.menuOpen = false;
      },
    };
    registerHit(closeHit);
    ctx.fillStyle = isHovered('menu-close') ? 'rgba(230, 247, 230, 0.2)' : 'transparent';
    ctx.strokeStyle = hudColor;
    ctx.lineWidth = 2.5;
    roundRectPath(ctx, closeHit.x, closeHit.y, closeHit.w, closeHit.h, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = hudColor;
    ctx.font = getDynamicFont(28, false);
    ctx.textAlign = 'center';
    ctx.fillText('✕', closeHit.x + closeHit.w / 2, closeHit.y + closeHit.h / 2 + 1);

    if (state.menuView === 'main') {
      drawMainMenuRows(mx, my + headerH + 12, mw, hudColor, hudDim);
    } else {
      openDropdown = null;
      drawBatterySubMenu(mx, my + headerH + 14, mw, hudColor, hudDim);
    }

    ctx.restore();
  }

  for (let i = 0; i < cachedMenuHits.length; i++) {
    registerGlobalHit(cachedMenuHits[i]);
  }

  mainCtx.drawImage(
    menuCanvas,
    0,
    0,
    menuCanvas.width,
    menuCanvas.height,
    mx - MENU_PAD,
    my - MENU_PAD,
    menuCanvas.width / scaleX,
    menuCanvas.height / scaleY
  );
}

function drawHudRow({ id, x, y, w, h, label, valueText, trailingIcon, hudColor, onClick }) {
  registerHit({ id, x, y, w, h, onClick });
  const hov = isHovered(id);
  const compact = h <= 60;

  ctx.save();
  if (hov) {
    ctx.fillStyle = 'rgba(230, 247, 230, 0.14)';
    ctx.strokeStyle = 'rgba(230, 247, 230, 0.45)';
    ctx.lineWidth = 2;
    roundRectPath(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = hudColor;
  ctx.font = getDynamicFont(compact ? 28 : 34, false);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(formatDynamicText(label), x + 22, y + h / 2 + 1);

  if (valueText) {
    // Clean rounded value pill on the right
    ctx.font = getDynamicFont(compact ? 24 : 30, true);
    const displayVal = formatDynamicText(valueText);
    const pillW = Math.max(230, ctx.measureText(displayVal).width + 44);
    const pillH = compact ? 42 : 52;
    const pillX = x + w - 18 - pillW;
    const pillY = y + (h - pillH) / 2;

    ctx.fillStyle = hov ? 'rgba(230, 247, 230, 0.16)' : 'rgba(230, 247, 230, 0.04)';
    ctx.strokeStyle = hudColor;
    ctx.lineWidth = 2.5;
    roundRectPath(ctx, pillX, pillY, pillW, pillH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = hudColor;
    ctx.textAlign = 'center';
    ctx.fillText(displayVal, pillX + pillW / 2, pillY + pillH / 2 + 1);
  } else if (trailingIcon) {
    ctx.fillStyle = hudColor;
    ctx.font = getDynamicFont(compact ? 28 : 32, false);
    ctx.textAlign = 'right';
    ctx.fillText(trailingIcon, x + w - 24, y + h / 2 + 1);
  }
  ctx.restore();
}

function drawDropdownRow({ id, x, y, w, h, label, valueText, pillW, hudColor }) {
  const isOpen = openDropdown === id;
  const triggerId = `dd-trigger-${id}`;
  const pillH = 42;
  const pillX = x + w - 18 - pillW;
  const pillY = y + (h - pillH) / 2;

  registerHit({
    id: triggerId,
    x,
    y,
    w,
    h,
    onClick: () => {
      openDropdown = isOpen ? null : id;
      markDirty();
    },
  });
  const hov = isHovered(triggerId);

  ctx.save();
  if (hov || isOpen) {
    ctx.fillStyle = 'rgba(230, 247, 230, 0.14)';
    ctx.strokeStyle = 'rgba(230, 247, 230, 0.45)';
    ctx.lineWidth = 2;
    roundRectPath(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.stroke();
  }

  ctx.fillStyle = hudColor;
  ctx.font = getDynamicFont(28, false);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(formatDynamicText(label), x + 22, y + h / 2 + 1);

  ctx.fillStyle = isOpen
    ? 'rgba(230, 247, 230, 0.22)'
    : hov
      ? 'rgba(230, 247, 230, 0.16)'
      : 'rgba(230, 247, 230, 0.04)';
  ctx.strokeStyle = hudColor;
  ctx.lineWidth = 2.5;
  roundRectPath(ctx, pillX, pillY, pillW, pillH, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = hudColor;
  ctx.font = getDynamicFont(24, true);
  ctx.textAlign = 'left';
  ctx.fillText(formatDynamicText(valueText), pillX + 16, pillY + pillH / 2 + 1);

  ctx.textAlign = 'right';
  ctx.fillText(isOpen ? '▴' : '▾', pillX + pillW - 14, pillY + pillH / 2 + 1);
  ctx.restore();

  return { pillX, pillY, pillW, pillH };
}

function drawDropdownPopover({ id, rect, options, selectedIdx, hudColor, onSelect }) {
  // Full-screen dismiss layer registered before popover options so outside clicks close cleanly
  registerHit({
    id: `dd-backdrop-${id}`,
    x: 0,
    y: 0,
    w: LOGICAL_W,
    h: LOGICAL_H,
    onClick: () => {
      openDropdown = null;
      markDirty();
    },
  });

  const itemH = 44;
  const padY = 6;
  const popX = rect.pillX;
  const popW = rect.pillW;
  const popH = options.length * itemH + padY * 2;
  const popY = rect.pillY + rect.pillH + 6;

  ctx.save();
  ctx.fillStyle = 'rgba(8, 12, 10, 0.94)';
  ctx.strokeStyle = hudColor;
  ctx.lineWidth = 2.5;
  roundRectPath(ctx, popX, popY, popW, popH, 10);
  ctx.fill();
  ctx.stroke();

  options.forEach((optLabel, idx) => {
    const oy = popY + padY + idx * itemH;
    const optId = `dd-opt-${id}-${idx}`;
    registerHit({
      id: optId,
      x: popX + 4,
      y: oy,
      w: popW - 8,
      h: itemH,
      onClick: () => {
        onSelect(idx);
        openDropdown = null;
        markDirty();
      },
    });

    const selected = idx === selectedIdx;
    const hov = isHovered(optId);
    if (hov || selected) {
      ctx.fillStyle = hov
        ? 'rgba(230, 247, 230, 0.24)'
        : 'rgba(230, 247, 230, 0.13)';
      roundRectPath(ctx, popX + 6, oy + 2, popW - 12, itemH - 4, 6);
      ctx.fill();
    }

    ctx.fillStyle = hudColor;
    ctx.font = getDynamicFont(24, true);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatDynamicText(optLabel), popX + 18, oy + itemH / 2 + 1);

    if (selected) {
      ctx.textAlign = 'right';
      ctx.fillText('✓', popX + popW - 16, oy + itemH / 2 + 1);
    }
  });
  ctx.restore();
}

function drawMainMenuRows(mx, startY, mw, hudColor, hudDim) {
  const rx = mx + 28;
  const rw = mw - 56;
  const rowH = 56;
  const gap = 5;

  // 1. Battery Sub-menu (clean label only, no minutes/state)
  drawHudRow({
    id: 'row-battery',
    x: rx,
    y: startY,
    w: rw,
    h: rowH,
    label: 'Battery Setup',
    trailingIcon: '▸',
    hudColor,
    onClick: () => {
      openDropdown = null;
      state.menuView = 'battery';
    },
  });

  // 2. Resolution Dropdown
  const curQ = QUALITIES[state.qualityIdx];
  const resRect = drawDropdownRow({
    id: 'resolution',
    x: rx,
    y: startY + (rowH + gap) * 1,
    w: rw,
    h: rowH,
    label: 'Resolution',
    valueText: `${curQ.label} · ${curQ.w}×${curQ.h}`,
    pillW: 320,
    hudColor,
  });

  // 3. Filter Type Dropdown
  const curFmt = FORMATS[state.formatIdx] || FORMATS[0];
  const fmtRect = drawDropdownRow({
    id: 'filter',
    x: rx,
    y: startY + (rowH + gap) * 2,
    w: rw,
    h: rowH,
    label: 'Filter Type',
    valueText: curFmt,
    pillW: 230,
    hudColor,
  });

  // 4. Font Style
  const curFont = FONTS[state.fontIdx];
  drawStepperRow({
    idPrefix: 'font',
    x: rx,
    y: startY + (rowH + gap) * 3,
    w: rw,
    h: rowH,
    label: `Font (${state.fontIdx + 1}/${FONTS.length})`,
    value: curFont.id,
    hudColor,
    onDec: () => {
      state.fontIdx = (state.fontIdx - 1 + FONTS.length) % FONTS.length;
    },
    onInc: () => {
      state.fontIdx = (state.fontIdx + 1) % FONTS.length;
    },
  });

  // 5. REC Circle Blink Mode
  const curBlink = BLINK_MODES[state.blinkModeIdx];
  drawHudRow({
    id: 'row-blink',
    x: rx,
    y: startY + (rowH + gap) * 4,
    w: rw,
    h: rowH,
    label: 'Rec Circle',
    valueText: `◂ ${curBlink.label} ▸`,
    hudColor,
    onClick: () => {
      state.blinkModeIdx = (state.blinkModeIdx + 1) % BLINK_MODES.length;
    },
  });

  // 6. Frame Rate
  drawHudRow({
    id: 'row-fps',
    x: rx,
    y: startY + (rowH + gap) * 5,
    w: rw,
    h: rowH,
    label: 'Frame Rate',
    valueText: `◂ ${state.fps} fps ▸`,
    hudColor,
    onClick: () => {
      const opts = [24, 30, 60];
      state.fps = opts[(opts.indexOf(state.fps) + 1) % opts.length];
    },
  });

  // 7. Key Background Color Row (Picker + Presets)
  const bgY = startY + (rowH + gap) * 6;
  ctx.save();
  ctx.fillStyle = hudColor;
  ctx.font = getDynamicFont(28, false);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(formatDynamicText('Key Color'), rx + 22, bgY + rowH / 2 + 1);

  const btnH = 42;
  const by = bgY + (rowH - btnH) / 2;
  const presetW = 86;
  const presetGap = 10;
  const presetsTotalW = COLOR_PRESETS.length * presetW + (COLOR_PRESETS.length - 1) * presetGap;
  const pickW = 200;
  const pickX = rx + rw - 18 - presetsTotalW - 14 - pickW;

  // Color Picker Pill
  registerHit({
    id: 'btn-pick-color',
    x: pickX,
    y: by,
    w: pickW,
    h: btnH,
    onClick: () => colorInput.click(),
  });
  ctx.fillStyle = isHovered('btn-pick-color')
    ? 'rgba(230, 247, 230, 0.2)'
    : 'rgba(230, 247, 230, 0.05)';
  ctx.strokeStyle = hudColor;
  ctx.lineWidth = 2.5;
  roundRectPath(ctx, pickX, by, pickW, btnH, 8);
  ctx.fill();
  ctx.stroke();

  if (state.bgColor !== 'transparent') {
    ctx.fillStyle = state.bgColor;
    roundRectPath(ctx, pickX + 9, by + 8, 26, 26, 4);
    ctx.fill();
  }
  ctx.strokeStyle = hudColor;
  ctx.lineWidth = 2;
  roundRectPath(ctx, pickX + 9, by + 8, 26, 26, 4);
  ctx.stroke();

  ctx.fillStyle = hudColor;
  ctx.font = getDynamicFont(23, true);
  ctx.textAlign = 'left';
  ctx.fillText(
    state.bgColor === 'transparent' ? 'NONE' : state.bgColor.toUpperCase(),
    pickX + 45,
    by + btnH / 2 + 1
  );

  // Preset Pills
  COLOR_PRESETS.forEach((p, idx) => {
    const px = rx + rw - 18 - presetsTotalW + idx * (presetW + presetGap);
    const pid = `preset-${p.label}`;
    registerHit({
      id: pid,
      x: px,
      y: by,
      w: presetW,
      h: btnH,
      onClick: () => setBgColor(p.color),
    });

    const active = state.bgColor.toLowerCase() === p.color.toLowerCase();
    const hov = isHovered(pid);
    ctx.fillStyle = active
      ? 'rgba(230, 247, 230, 0.26)'
      : hov
        ? 'rgba(230, 247, 230, 0.14)'
        : 'transparent';
    ctx.strokeStyle = hudColor;
    ctx.lineWidth = active ? 3 : 2;
    roundRectPath(ctx, px, by, presetW, btnH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = hudColor;
    ctx.font = getDynamicFont(20, true);
    ctx.textAlign = 'center';
    ctx.fillText(formatDynamicText(p.label), px + presetW / 2, by + btnH / 2 + 1);
  });
  ctx.restore();

  // 8. Reset Timecode
  drawHudRow({
    id: 'row-reset-tc',
    x: rx,
    y: startY + (rowH + gap) * 7,
    w: rw,
    h: rowH,
    label: 'Timecode',
    valueText: 'Reset 00:00:00:00',
    hudColor,
    onClick: () => {
      clock.timecodeMs = 0;
      markDirty();
    },
  });

  // --- DEDICATED SETTINGS TRANSFER & RESET SECTION ---
  const divY = startY + (rowH + gap) * 8 + 6;
  ctx.save();
  ctx.strokeStyle = 'rgba(230, 247, 230, 0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(mx + 26, divY);
  ctx.lineTo(mx + mw - 26, divY);
  ctx.stroke();

  ctx.fillStyle = hudDim;
  ctx.font = getDynamicFont(20, true);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    formatDynamicText('Settings Transfer  •  Copy / Paste OBS URL'),
    rx + 22,
    divY + 20
  );

  const now = performance.now();
  const actionY = divY + 38;
  const actionH = 46;
  const actionGap = 14;
  const actionInnerW = rw - 36;
  const actionBtnW = (actionInnerW - actionGap * 2) / 3;
  const actionStartX = rx + 18;

  const actions = [
    {
      id: 'menu-copy',
      label: now < copyFeedbackUntil ? 'Copied Settings URL!' : 'Copy Settings URL',
      onClick: handleCopySettings,
      accent: null,
    },
    {
      id: 'menu-paste',
      label: now < pasteFeedbackUntil ? pasteFeedbackText : 'Paste Settings',
      onClick: handlePasteSettings,
      accent: null,
    },
    {
      id: 'menu-reset-defaults',
      label: now < resetFeedbackUntil ? 'Defaults Restored!' : 'Reset to Defaults',
      onClick: handleResetDefaults,
      accent: '#ff6b63',
    },
  ];

  actions.forEach((act, idx) => {
    const bx = actionStartX + idx * (actionBtnW + actionGap);
    registerHit({
      id: act.id,
      x: bx,
      y: actionY,
      w: actionBtnW,
      h: actionH,
      onClick: act.onClick,
    });
    const hov = isHovered(act.id);
    const strokeCol = act.accent || hudColor;
    ctx.fillStyle = act.accent
      ? hov
        ? 'rgba(255, 90, 82, 0.24)'
        : 'rgba(255, 90, 82, 0.08)'
      : hov
        ? 'rgba(230, 247, 230, 0.2)'
        : 'rgba(230, 247, 230, 0.05)';
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = 2.5;
    roundRectPath(ctx, bx, actionY, actionBtnW, actionH, 8);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = strokeCol;
    ctx.font = getDynamicFont(22, true);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(formatDynamicText(act.label), bx + actionBtnW / 2, actionY + actionH / 2 + 1);
  });
  ctx.restore();

  // Floating dropdown popover drawn LAST so it renders and hit-tests on top of all rows
  if (openDropdown === 'resolution') {
    drawDropdownPopover({
      id: 'resolution',
      rect: resRect,
      options: QUALITIES.map((q) => `${q.label} · ${q.w}×${q.h}`),
      selectedIdx: state.qualityIdx,
      hudColor,
      onSelect: (idx) => {
        state.qualityIdx = idx;
        applyResolution();
      },
    });
  } else if (openDropdown === 'filter') {
    drawDropdownPopover({
      id: 'filter',
      rect: fmtRect,
      options: FORMATS,
      selectedIdx: state.formatIdx,
      hudColor,
      onSelect: (idx) => {
        state.formatIdx = idx;
        applyResolution();
      },
    });
  }
}

function drawBatterySubMenu(mx, startY, mw, hudColor, hudDim) {
  const rx = mx + 28;
  const rw = mw - 56;

  // Live Status Strip
  const intervalMs = state.walkTimeMinutes * 60_000;
  const remSec = Math.max(0, Math.ceil((intervalMs - clock.walkElapsedMs) / 1000));
  const statusStr = state.isCharging
    ? `Charging  •  +1 min every ${(60 / state.chargeRate).toFixed(0)}s`
    : state.batteryMinutes < state.redTimeMinutes
      ? 'Low Battery'
      : 'Discharging';

  ctx.save();
  ctx.fillStyle = hudDim;
  ctx.font = getDynamicFont(24, true);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(formatDynamicText(statusStr), rx + 20, startY + 18);
  ctx.textAlign = 'right';
  ctx.fillText(
    formatDynamicText(`Next Walk  ${pad(Math.floor(remSec / 60))}:${pad(remSec % 60)}`),
    rx + rw - 20,
    startY + 18
  );
  ctx.restore();

  const rowStart = startY + 46;
  const rowH = 72;
  const gap = 8;

  // 1. Walk Time (min = 1 min, integer 1 min steps)
  drawStepperRow({
    idPrefix: 'walk',
    x: rx,
    y: rowStart,
    w: rw,
    h: rowH,
    label: 'Walk Time',
    value: `${state.walkTimeMinutes} min`,
    hudColor,
    onDec: () => {
      state.walkTimeMinutes = Math.max(1, state.walkTimeMinutes - 1);
      clock.walkElapsedMs = Math.min(clock.walkElapsedMs, state.walkTimeMinutes * 60_000);
    },
    onInc: () => {
      state.walkTimeMinutes = Math.min(60, state.walkTimeMinutes + 1);
    },
  });

  // 2. Max Charge
  drawStepperRow({
    idPrefix: 'max',
    x: rx,
    y: rowStart + (rowH + gap) * 1,
    w: rw,
    h: rowH,
    label: 'Max Charge',
    value: `${state.maxChargeMinutes} min`,
    hudColor,
    onDec: () => {
      state.maxChargeMinutes = Math.max(20, state.maxChargeMinutes - 10);
      state.batteryMinutes = Math.min(state.batteryMinutes, state.maxChargeMinutes);
      state.redTimeMinutes = Math.min(state.redTimeMinutes, state.maxChargeMinutes - 1);
    },
    onInc: () => {
      state.maxChargeMinutes = Math.min(300, state.maxChargeMinutes + 10);
    },
  });

  // 3. Red Time Threshold
  drawStepperRow({
    idPrefix: 'red',
    x: rx,
    y: rowStart + (rowH + gap) * 2,
    w: rw,
    h: rowH,
    label: 'Red Time',
    value: `${state.redTimeMinutes} min`,
    hudColor,
    onDec: () => {
      const step = state.redTimeMinutes <= 10 ? 1 : 5;
      state.redTimeMinutes = Math.max(1, state.redTimeMinutes - step);
    },
    onInc: () => {
      const step = state.redTimeMinutes < 10 ? 1 : 5;
      state.redTimeMinutes = Math.min(state.maxChargeMinutes - 1, state.redTimeMinutes + step);
    },
  });

  // 4. Charge Rate (multiplier relative to discharge)
  drawStepperRow({
    idPrefix: 'rate',
    x: rx,
    y: rowStart + (rowH + gap) * 3,
    w: rw,
    h: rowH,
    label: 'Charge Rate',
    value: `${state.chargeRate.toFixed(1)}x`,
    hudColor,
    onDec: () => {
      state.chargeRate = Math.max(0.5, Number((state.chargeRate - 0.1).toFixed(1)));
    },
    onInc: () => {
      state.chargeRate = Math.min(5.0, Number((state.chargeRate + 0.1).toFixed(1)));
    },
  });

  // 5. Manual Charge / Discharge Toggle
  drawHudRow({
    id: 'row-toggle-chg',
    x: rx,
    y: rowStart + (rowH + gap) * 4,
    w: rw,
    h: rowH,
    label: 'Force State',
    valueText: state.isCharging ? '◂ Charging ▸' : '◂ Discharging ▸',
    hudColor,
    onClick: () => {
      state.isCharging = !state.isCharging;
    },
  });

  // 6. Hold-for-2000x Speed Up Pill
  const holdY = rowStart + (rowH + gap) * 5 + 10;
  const holdH = 74;
  registerHit({
    id: 'btn-speedup',
    x: rx + 18,
    y: holdY,
    w: rw - 36,
    h: holdH,
    isHold: true,
  });

  const hov = isHovered('btn-speedup');
  const holding = interaction.holdingSpeedUp;
  ctx.save();
  ctx.fillStyle = holding
    ? 'rgba(230, 247, 230, 0.34)'
    : hov
      ? 'rgba(230, 247, 230, 0.18)'
      : 'rgba(230, 247, 230, 0.06)';
  ctx.strokeStyle = hudColor;
  ctx.lineWidth = holding ? 3.5 : 2.5;
  roundRectPath(ctx, rx + 18, holdY, rw - 36, holdH, 10);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = hudColor;
  ctx.font = getDynamicFont(34, true);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    formatDynamicText(holding ? '▸▸ Simulating at 2000x Speed ▸▸' : 'Hold for 2000x Speed ▸▸'),
    rx + rw / 2,
    holdY + holdH / 2 + 1
  );
  ctx.restore();
}

function drawStepperRow({ idPrefix, x, y, w, h, label, value, hudColor, onDec, onInc }) {
  const compact = h <= 60;
  ctx.save();
  ctx.fillStyle = hudColor;
  ctx.font = getDynamicFont(compact ? 28 : 34, false);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(formatDynamicText(label), x + 22, y + h / 2 + 1);

  const btnW = 62;
  const btnH = compact ? 42 : 50;
  const valW = idPrefix === 'font' ? 300 : 200;
  const rightEdge = x + w - 18;
  const incX = rightEdge - btnW;
  const valX = incX - valW;
  const decX = valX - btnW;
  const by = y + (h - btnH) / 2;

  const decId = `${idPrefix}-dec`;
  const incId = `${idPrefix}-inc`;
  registerHit({ id: decId, x: decX, y: by, w: btnW, h: btnH, onClick: onDec });
  registerHit({ id: incId, x: incX, y: by, w: btnW, h: btnH, onClick: onInc });

  // Rounded stepper pill matching HUD style
  ctx.fillStyle = 'rgba(230, 247, 230, 0.04)';
  ctx.strokeStyle = hudColor;
  ctx.lineWidth = 2.5;
  roundRectPath(ctx, decX, by, btnW * 2 + valW, btnH, 8);
  ctx.fill();
  ctx.stroke();

  if (isHovered(decId)) {
    ctx.fillStyle = 'rgba(230, 247, 230, 0.2)';
    roundRectPath(ctx, decX, by, btnW, btnH, [8, 0, 0, 8]);
    ctx.fill();
  }
  if (isHovered(incId)) {
    ctx.fillStyle = 'rgba(230, 247, 230, 0.2)';
    roundRectPath(ctx, incX, by, btnW, btnH, [0, 8, 8, 0]);
    ctx.fill();
  }

  // Thin vertical dividers
  ctx.strokeStyle = 'rgba(230, 247, 230, 0.45)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(valX, by + 4);
  ctx.lineTo(valX, by + btnH - 4);
  ctx.moveTo(incX, by + 4);
  ctx.lineTo(incX, by + btnH - 4);
  ctx.stroke();

  ctx.fillStyle = hudColor;
  ctx.textAlign = 'center';
  ctx.font = getDynamicFont(compact ? 28 : 34, true);
  ctx.fillText('−', decX + btnW / 2, by + btnH / 2 + 1);
  ctx.fillText('+', incX + btnW / 2, by + btnH / 2 + 1);

  ctx.font = getDynamicFont(compact ? 24 : 30, true);
  ctx.fillText(formatDynamicText(value), valX + valW / 2, by + btnH / 2 + 1);
  ctx.restore();
}
