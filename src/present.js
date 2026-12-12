import { FORMATS } from './constants.js';
import { state } from './state.js';
import { displayCanvas, displayCtx, renderCanvas, jpegCanvas, jpegCtx } from './canvas.js';
import { jpsh } from './jpsh.js';

// --- PRESENT FRAME (RAW / LOG / JPSH / REAL JPEG COMPRESSION) ---
const jpegImg = new Image();
let jpegPending = false;
let lastJpegEncodeTime = 0;

jpegImg.onload = () => {
  jpegPending = false;
  const format = FORMATS[state.formatIdx];
  if (format === 'JPG' || (format === 'JPSH' && !jpsh.supported)) {
    displayCtx.imageSmoothingEnabled = false;
    displayCtx.clearRect(0, 0, displayCanvas.width, displayCanvas.height);
    displayCtx.drawImage(jpegImg, 0, 0, displayCanvas.width, displayCanvas.height);
  }
};

// Returns true when the frame was presented, or false if throttled (JPG encode waiting)
export function presentFrame(now) {
  const format = FORMATS[state.formatIdx];

  if (format === 'JPSH' && jpsh.supported) {
    // jpsh.canvas is displayed directly in the DOM — no 2D readback or blit needed
    jpsh.render(renderCanvas, state.bgColor, 6.0);
    return true;
  }

  if (format !== 'JPG' && format !== 'JPSH') {
    // RAW / LOG already drew directly onto displayCanvas
    return true;
  }

  if (!jpegPending && now - lastJpegEncodeTime >= 70) {
    lastJpegEncodeTime = now;
    jpegPending = true;

    jpegCtx.fillStyle = state.bgColor === 'transparent' ? '#000000' : state.bgColor;
    jpegCtx.fillRect(0, 0, jpegCanvas.width, jpegCanvas.height);
    jpegCtx.drawImage(renderCanvas, 0, 0, jpegCanvas.width, jpegCanvas.height);

    jpegImg.src = jpegCanvas.toDataURL('image/jpeg', 0.06);
    return true;
  }

  return false;
}
