import { parseGIF, decompressFrames } from 'gifuct-js';

const canvas = document.getElementById('canvas');
const ctx = canvas.getContext('2d');
const loading = document.getElementById('loading');

let frameImageDatas = [];
let usableFrameCount = 0;
let isReady = false;

async function loadGIF() {
  const response = await fetch(import.meta.env.BASE_URL + 'pushup.gif');
  const buffer = await response.arrayBuffer();
  const gif = parseGIF(buffer);
  const frames = decompressFrames(gif, true);

  const gifWidth = frames[0].dims.width;
  const gifHeight = frames[0].dims.height;

  const offscreen = document.createElement('canvas');
  offscreen.width = gifWidth;
  offscreen.height = gifHeight;
  const offCtx = offscreen.getContext('2d');

  let prevDisposal = 0;
  let savedImageData = null;

  for (const frame of frames) {
    if (prevDisposal === 2) {
      offCtx.clearRect(0, 0, gifWidth, gifHeight);
    } else if (prevDisposal === 3 && savedImageData) {
      offCtx.putImageData(savedImageData, 0, 0);
    }
    if (frame.disposalType === 3) {
      savedImageData = offCtx.getImageData(0, 0, gifWidth, gifHeight);
    }

    const patch = new ImageData(new Uint8ClampedArray(frame.patch), frame.dims.width, frame.dims.height);
    const patchCanvas = document.createElement('canvas');
    patchCanvas.width = frame.dims.width;
    patchCanvas.height = frame.dims.height;
    patchCanvas.getContext('2d').putImageData(patch, 0, 0);
    offCtx.drawImage(patchCanvas, frame.dims.left, frame.dims.top);

    frameImageDatas.push(offCtx.getImageData(0, 0, gifWidth, gifHeight));
    prevDisposal = frame.disposalType;
  }

  // GIF는 "내려가다 올라오는" 한 사이클 — 전반부(내려가는 구간)만 사용
  usableFrameCount = Math.ceil(frameImageDatas.length / 2);

  canvas.width = gifWidth;
  canvas.height = gifHeight;

  loading.style.display = 'none';
  canvas.style.display = 'block';
  isReady = true;
  drawFrame(0);
}

function drawFrame(ratio) {
  // ratio: 0(위) ~ 1(아래) → 프레임 인덱스로 변환
  const i = Math.max(0, Math.min(usableFrameCount - 1, Math.floor(ratio * usableFrameCount)));
  ctx.putImageData(frameImageDatas[i], 0, 0);
}

// PC: 마우스 Y 절대 위치 → 1:1 매핑
document.addEventListener('mousemove', (e) => {
  if (!isReady) return;
  drawFrame(e.clientY / window.innerHeight);
});

// 모바일: 드래그 델타로 프레임 제어 (어디서 시작해도 동작)
let lastTouchY = null;
let touchFrameRatio = 0;
const TOUCH_SENSITIVITY = 3; // 픽셀당 프레임 변화량

document.addEventListener('touchstart', (e) => {
  if (!isReady) return;
  lastTouchY = e.touches[0].clientY;
  const hint = document.getElementById('hint');
  hint.style.opacity = '0';
  setTimeout(() => hint.style.display = 'none', 500);
  e.preventDefault();
}, { passive: false });

document.addEventListener('touchmove', (e) => {
  if (!isReady || lastTouchY === null) return;
  const deltaY = e.touches[0].clientY - lastTouchY;
  lastTouchY = e.touches[0].clientY;
  touchFrameRatio = Math.max(0, Math.min(1, touchFrameRatio + deltaY / (window.innerHeight / TOUCH_SENSITIVITY)));
  drawFrame(touchFrameRatio);
  e.preventDefault();
}, { passive: false });

loadGIF();
