import { LOGICAL_W, LOGICAL_H } from './constants.js';
import { state, interaction, markDirty } from './state.js';
import { displayCanvas, colorInput, setBgColor } from './canvas.js';
import { jpsh } from './jpsh.js';
import { hitTest } from './hit.js';
import { closeMenuDropdown } from './draw/menu.js';

// --- POINTER & KEYBOARD INPUT ---
function getLogicalPoint(e, target) {
  const rect = target.getBoundingClientRect();
  return {
    x: ((e.clientX - rect.left) / rect.width) * LOGICAL_W,
    y: ((e.clientY - rect.top) / rect.height) * LOGICAL_H,
  };
}

function releaseSpeedUp() {
  if (interaction.holdingSpeedUp) {
    interaction.holdingSpeedUp = false;
    state.simSpeed = 1;
    markDirty();
  }
}

function attachSurfaceInput(canvas) {
  canvas.addEventListener('pointermove', (e) => {
    const pt = getLogicalPoint(e, canvas);
    const hit = hitTest(pt.x, pt.y);
    const nextHover = hit ? hit.id : null;
    if (interaction.hoveredId !== nextHover) {
      interaction.hoveredId = nextHover;
      canvas.style.cursor = hit ? 'pointer' : 'default';
      markDirty();
    }
  });

  canvas.addEventListener('pointerleave', () => {
    if (interaction.hoveredId !== null) {
      interaction.hoveredId = null;
      markDirty();
    }
    canvas.style.cursor = 'default';
  });

  canvas.addEventListener('pointerdown', (e) => {
    const pt = getLogicalPoint(e, canvas);
    const hit = hitTest(pt.x, pt.y);
    if (!hit) return;

    if (hit.isHold) {
      interaction.holdingSpeedUp = true;
      state.simSpeed = 2000;
      canvas.setPointerCapture?.(e.pointerId);
      markDirty();
    } else if (hit.onClick) {
      hit.onClick();
    }
  });

  canvas.addEventListener('pointerup', releaseSpeedUp);
  canvas.addEventListener('pointercancel', releaseSpeedUp);
}

export function setupInput() {
  colorInput.addEventListener('input', (e) => setBgColor(e.target.value));

  attachSurfaceInput(displayCanvas);
  if (jpsh.canvas && jpsh.canvas !== displayCanvas) {
    attachSurfaceInput(jpsh.canvas);
  }

  window.addEventListener('blur', releaseSpeedUp);

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.menuOpen) {
      if (closeMenuDropdown()) return;
      if (state.menuView === 'battery') {
        state.menuView = 'main';
      } else {
        state.menuOpen = false;
      }
    }
  });
}
