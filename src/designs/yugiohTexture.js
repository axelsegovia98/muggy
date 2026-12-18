import * as THREE from 'three';

/**
 * Generates a subtle ceramic relief bump map matching the classic Yu-Gi-Oh! card back
 * layout (slightly raised border frame + recessed central vortex oval with raised rim).
 */
export function createYugiohCardBackBumpMap() {
  const w = 512;
  const h = 746;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bctx = bumpCanvas.getContext('2d');

  // Raised outer border frame
  bctx.fillStyle = '#E0E0E0';
  bctx.fillRect(0, 0, w, h);

  // Subtle recessed inner card field
  const padX = Math.round(w * 0.068);
  const padY = Math.round(h * 0.048);
  bctx.fillStyle = '#A0A0A0';
  bctx.fillRect(padX, padY, w - padX * 2, h - padY * 2);

  // Recessed central abyssal vortex oval with soft raised rim
  bctx.save();
  bctx.translate(w * 0.5, h * 0.5);
  bctx.scale(1, 1.56);
  const bCore = bctx.createRadialGradient(0, 0, 14, 0, 0, 165);
  bCore.addColorStop(0, '#282828');
  bCore.addColorStop(0.56, '#3F3F3F');
  bCore.addColorStop(0.82, '#E8E8E8');
  bCore.addColorStop(1, '#A0A0A0');
  bctx.fillStyle = bCore;
  bctx.beginPath();
  bctx.arc(0, 0, 165, 0, Math.PI * 2);
  bctx.fill();
  bctx.restore();

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 4;
  return bumpMap;
}

/**
 * Procedurally renders an unmistakable classic face-down Yu-Gi-Oh! card back
 * (toasted border, marbled dark sienna/umber field, central dark abyssal oval vortex,
 * glowing ochre spiral rim, and classic corner emblems) plus a matching ceramic bump map.
 */
export function createYugiohCardBackTextures() {
  const w = 768;
  const h = 1120;

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const ctx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bctx = bumpCanvas.getContext('2d');

  // Outer card border (toasted tan / ochre parchment)
  ctx.fillStyle = '#9D6E3B';
  ctx.fillRect(0, 0, w, h);

  bctx.fillStyle = '#D8D8D8';
  bctx.fillRect(0, 0, w, h);

  // Subtle dark outer hairline & highlight bevel
  ctx.strokeStyle = '#3E210F';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, w - 20, h - 20);

  ctx.strokeStyle = '#C8965A';
  ctx.lineWidth = 6;
  ctx.strokeRect(40, 40, w - 80, h - 80);

  ctx.strokeStyle = '#2B1408';
  ctx.lineWidth = 8;
  ctx.strokeRect(50, 50, w - 100, h - 100);

  // Inner marbled umber/sienna field
  const innerX = 54;
  const innerY = 54;
  const innerW = w - 108;
  const innerH = h - 108;

  const fieldGrad = ctx.createRadialGradient(
    w * 0.5,
    h * 0.5,
    40,
    w * 0.5,
    h * 0.5,
    h * 0.62
  );
  fieldGrad.addColorStop(0, '#7B4622');
  fieldGrad.addColorStop(0.55, '#593016');
  fieldGrad.addColorStop(1, '#32180A');
  ctx.fillStyle = fieldGrad;
  ctx.fillRect(innerX, innerY, innerW, innerH);

  // Organic mottled brush texture across the card field
  ctx.save();
  ctx.beginPath();
  ctx.rect(innerX, innerY, innerW, innerH);
  ctx.clip();
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 240; i++) {
    const cx = innerX + rand() * innerW;
    const cy = innerY + rand() * innerH;
    const rx = 25 + rand() * 95;
    const ry = 18 + rand() * 70;
    const ang = rand() * Math.PI;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(138, 82, 40, 0.12)' : 'rgba(24, 10, 4, 0.16)';
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();

  // Recessed inner field in bump map
  bctx.fillStyle = '#9E9E9E';
  bctx.fillRect(innerX, innerY, innerW, innerH);

  // Central abyssal oval vortex (iconic Yu-Gi-Oh! card back centerpiece)
  const cx = w * 0.5;
  const cy = h * 0.5;

  // Outer warm golden-copper aura halo
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, 1.56);
  const haloGrad = ctx.createRadialGradient(0, 0, 120, 0, 0, 265);
  haloGrad.addColorStop(0, 'rgba(10, 4, 3, 0.96)');
  haloGrad.addColorStop(0.58, 'rgba(20, 9, 6, 0.95)');
  haloGrad.addColorStop(0.78, 'rgba(176, 108, 48, 0.78)');
  haloGrad.addColorStop(0.89, 'rgba(122, 68, 28, 0.45)');
  haloGrad.addColorStop(1, 'rgba(58, 28, 12, 0)');
  ctx.fillStyle = haloGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 268, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Swirling copper/ochre vortex tendrils around the dark oval core
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(1, 1.56);
  for (let arm = 0; arm < 14; arm++) {
    const baseAngle = (arm / 14) * Math.PI * 2;
    ctx.beginPath();
    for (let step = 0; step <= 26; step++) {
      const t = step / 26;
      const r = 82 + t * 155;
      const a = baseAngle + t * 1.45;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (step === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = arm % 2 === 0 ? 'rgba(196, 124, 56, 0.42)' : 'rgba(116, 62, 24, 0.5)';
    ctx.lineWidth = arm % 2 === 0 ? 10 : 15;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  // Deep pitch-dark inner abyss
  const coreGrad = ctx.createRadialGradient(0, 0, 14, 0, 0, 152);
  coreGrad.addColorStop(0, '#040202');
  coreGrad.addColorStop(0.72, '#0B0504');
  coreGrad.addColorStop(0.92, '#2B140B');
  coreGrad.addColorStop(1, 'rgba(92, 46, 20, 0)');
  ctx.fillStyle = coreGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 155, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Bump map sunken oval portal + raised rim
  bctx.save();
  bctx.translate(cx, cy);
  bctx.scale(1, 1.56);
  const bCore = bctx.createRadialGradient(0, 0, 20, 0, 0, 240);
  bCore.addColorStop(0, '#222222');
  bCore.addColorStop(0.58, '#383838');
  bCore.addColorStop(0.82, '#E4E4E4');
  bCore.addColorStop(1, '#9E9E9E');
  bctx.fillStyle = bCore;
  bctx.beginPath();
  bctx.arc(0, 0, 240, 0, Math.PI * 2);
  bctx.fill();
  bctx.restore();

  // Top-left stylized dark crimson-bronze emblem oval & bottom-right classic dark bar
  const drawCrest = (x, y, rw, rh) => {
    ctx.save();
    ctx.fillStyle = '#381B0E';
    ctx.strokeStyle = '#B88449';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(x - rw, y - rh, rw * 2, rh * 2, rh);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#8F291A';
    ctx.beginPath();
    ctx.ellipse(x - rw * 0.45, y, rh * 0.56, rh * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#D4A56A';
    ctx.fillRect(x - rw * 0.12, y - 5, rw * 0.85, 10);
    ctx.restore();
  };

  drawCrest(164, 114, 78, 22);
  drawCrest(w - 168, h - 114, 82, 22);

  const colorMap = new THREE.CanvasTexture(colorCanvas);
  colorMap.colorSpace = THREE.SRGBColorSpace;
  colorMap.anisotropy = 8;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.anisotropy = 4;

  return { colorMap, bumpMap };
}
