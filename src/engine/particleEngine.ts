import { FxParameters, OpacityCurve, ParticleShape } from '../types/fx';

export interface BakedSequence {
  frames: HTMLCanvasElement[];
  frameSize: number;
  durationSec: number;
  cols: number;
  rows: number;
}

interface ParticleSeed {
  id: number;
  angleRad: number;
  speed: number;
  spawnDist: number;
  spawnAngle: number;
  birthFraction: number;
  lifeFraction: number;
  sizeJitter: number;
  rotOffset: number;
  rotDir: number;
  turbulencePhase: number;
  turbulenceFreq: number;
  lobeSeed: number;
  isErosionCarve: boolean;
}

interface SparkSeed {
  id: number;
  angleRad: number;
  speed: number;
  birthFraction: number;
  lifeFraction: number;
  size: number;
}

interface ArcSeed {
  id: number;
  startAngle: number;
  sweepAngle: number;
  radiusScale: number;
  rotSpeed: number;
  birthFraction: number;
}

interface SimState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  u: number;
  alive: boolean;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return [isNaN(r) ? 255 : r, isNaN(g) ? 255 : g, isNaN(b) ? 255 : b];
  }
  const num = parseInt(clean.slice(0, 6), 16);
  if (isNaN(num)) return [255, 255, 255];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function mixRgb(
  a: [number, number, number],
  b: [number, number, number],
  t: number
): [number, number, number] {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

function sampleColorRamp(
  u: number,
  c1: [number, number, number],
  c2: [number, number, number],
  c3: [number, number, number]
): string {
  const t = clamp(u, 0, 1);
  const rgb = t < 0.45 ? mixRgb(c1, c2, t / 0.45) : mixRgb(c2, c3, (t - 0.45) / 0.55);
  return `rgb(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])})`;
}

function evalOpacityCurve(u: number, curve: OpacityCurve): number {
  const t = clamp(u, 0, 1);
  switch (curve) {
    case 'fade-out':
      return t < 0.08 ? t / 0.08 : Math.pow(1 - (t - 0.08) / 0.92, 1.25);
    case 'bell':
      return Math.sin(Math.PI * t);
    case 'sharp-pop':
      if (t < 0.06) return t / 0.06;
      if (t < 0.72) return 1 - (t - 0.06) * 0.14;
      return Math.max(0, (1 - t) / 0.28);
    case 'steady':
      return t < 0.05 ? t / 0.05 : t > 0.88 ? (1 - t) / 0.12 : 1;
  }
}

function drawStylizedParticleDensity(
  ctx: CanvasRenderingContext2D,
  shape: ParticleShape,
  radius: number,
  alpha: number,
  cohesion: number,
  vx: number,
  vy: number,
  stretch: number,
  rot: number,
  lobeSeed: number,
  tNorm: number
) {
  if (radius <= 0.4 || alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);

  const speed = Math.hypot(vx, vy);
  const velAngle = speed > 0.001 ? Math.atan2(vy, vx) : rot;
  const stretchFactor = 1 + clamp((speed / 110) * stretch, 0, 3.2);
  const skirt = lerp(1.06, 1.55, cohesion);

  if (shape === 'flame-tongue') {
    // Organic S-curve licking flame silhouette pointing upward/along velocity
    const dir = speed > 6 ? velAngle + Math.PI * 0.5 : rot * 0.25;
    ctx.rotate(dir);
    const h = radius * (1.85 + stretch * 0.55);
    const w = radius * 0.95;
    const sway = Math.sin(tNorm * Math.PI * 2 + lobeSeed * 6.28) * w * 0.48;
    const tipSway = Math.cos(tNorm * Math.PI * 2 + lobeSeed * 9.4) * w * 0.42;

    ctx.beginPath();
    ctx.moveTo(0, w * 0.55);
    ctx.bezierCurveTo(
      -w * 1.15,
      w * 0.45,
      -w * 1.05 + sway * 0.5,
      -h * 0.35,
      tipSway,
      -h
    );
    ctx.bezierCurveTo(
      w * 0.95 + sway * 0.7,
      -h * 0.3,
      w * 1.15,
      w * 0.45,
      0,
      w * 0.55
    );
    ctx.closePath();

    const grad = ctx.createRadialGradient(0, -h * 0.15, radius * 0.08, 0, -h * 0.25, h * skirt * 0.72);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.86)');
    grad.addColorStop(0.78, 'rgba(255,255,255,0.42)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
    return;
  }

  if (shape === 'liquid-tendril') {
    ctx.rotate(velAngle);
    const len = radius * (1.1 + stretchFactor * 0.9);
    const wid = radius * 0.78;
    ctx.beginPath();
    ctx.moveTo(len * 1.05, 0);
    ctx.bezierCurveTo(len * 0.3, wid * 1.1, -len * 0.45, wid * 0.75, -len * 0.85, 0);
    ctx.bezierCurveTo(-len * 0.45, -wid * 0.75, len * 0.3, -wid * 1.1, len * 1.05, 0);
    ctx.closePath();

    const grad = ctx.createRadialGradient(len * 0.15, 0, radius * 0.05, 0, 0, len * skirt);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.82)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
    return;
  }

  if (shape === 'wind-ribbon') {
    ctx.rotate(velAngle);
    const len = radius * (1.8 + stretchFactor * 1.35);
    const wid = radius * 0.42;
    const arch = Math.sin(lobeSeed * 6.28) * wid * 1.1;
    ctx.beginPath();
    ctx.moveTo(len, -wid * 0.15);
    ctx.quadraticCurveTo(0, -wid * 1.3 + arch, -len * 0.9, wid * 0.25);
    ctx.quadraticCurveTo(0, wid * 0.45 + arch * 0.5, len, -wid * 0.15);
    ctx.closePath();

    const grad = ctx.createRadialGradient(0, arch * 0.3, radius * 0.05, 0, 0, len * 1.1);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.6, 'rgba(255,255,255,0.75)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
    return;
  }

  if (shape === 'starburst') {
    ctx.rotate(rot);
    const spikes = 4;
    const outer = radius * 1.45;
    const inner = radius * 0.3;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outer : inner;
      const a = (i * Math.PI) / spikes;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, outer);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.65, 'rgba(255,255,255,0.78)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
    return;
  }

  if (shape === 'spark-streak') {
    ctx.rotate(velAngle);
    const len = radius * (1.2 + stretchFactor * 1.15);
    const wid = Math.max(1.5, radius * 0.55);
    ctx.beginPath();
    ctx.moveTo(len, 0);
    ctx.quadraticCurveTo(0, wid, -len * 0.8, 0);
    ctx.quadraticCurveTo(0, -wid, len, 0);
    ctx.closePath();
    const grad = ctx.createRadialGradient(len * 0.2, 0, 0, 0, 0, len);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.6, 'rgba(255,255,255,0.72)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
    return;
  }

  // Default cauliflower toon-blob / orb density stamp for cohesive merging
  if (stretch > 0.06 && speed > 8) {
    ctx.rotate(velAngle);
    ctx.scale(1 + clamp((speed / 150) * stretch * 0.6, 0, 1.1), 1);
  } else {
    ctx.rotate(rot);
  }

  const lobes = 5;
  const rOuter = radius * skirt;
  ctx.beginPath();
  const steps = 26;
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const wobble =
      shape === 'toon-blob'
        ? 1 +
          0.18 * Math.sin(a * lobes + lobeSeed * 6.28) +
          0.09 * Math.cos(a * 3 - lobeSeed * 4.1)
        : 1;
    const r = rOuter * wobble;
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();

  const grad = ctx.createRadialGradient(0, 0, radius * 0.08, 0, 0, rOuter * 1.15);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.82)');
  grad.addColorStop(0.76, 'rgba(255,255,255,0.36)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.restore();
}

function drawDirectShape(
  ctx: CanvasRenderingContext2D,
  shape: ParticleShape,
  radius: number,
  color: string,
  shading: FxParameters['shading'],
  alpha: number,
  vx: number,
  vy: number,
  stretch: number,
  rot: number,
  lobeSeed: number,
  tNorm: number
) {
  if (radius <= 0.25 || alpha <= 0.01) return;

  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);

  const speed = Math.hypot(vx, vy);
  const velAngle = speed > 0.001 ? Math.atan2(vy, vx) : rot;
  const stretchFactor = 1 + clamp((speed / 120) * stretch, 0, 3.2);

  if (shape === 'spark-streak' || shape === 'liquid-tendril') {
    ctx.rotate(velAngle);
    const len = radius * (1.2 + stretchFactor * 1.1);
    const wid = Math.max(1.2, radius * (shape === 'liquid-tendril' ? 0.68 : 0.5));
    ctx.beginPath();
    ctx.moveTo(len, 0);
    ctx.quadraticCurveTo(0, wid, -len * 0.75, 0);
    ctx.quadraticCurveTo(0, -wid, len, 0);
    ctx.closePath();
    const grad = ctx.createLinearGradient(-len * 0.75, 0, len, 0);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.55, color);
    grad.addColorStop(1, '#ffffff');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
    return;
  }

  if (shape === 'flame-tongue') {
    const dir = speed > 6 ? velAngle + Math.PI * 0.5 : rot * 0.25;
    ctx.rotate(dir);
    const h = radius * (1.8 + stretch * 0.5);
    const w = radius * 0.9;
    const sway = Math.sin(tNorm * Math.PI * 2 + lobeSeed * 6.28) * w * 0.45;
    ctx.beginPath();
    ctx.moveTo(0, w * 0.5);
    ctx.bezierCurveTo(-w, w * 0.4, -w + sway * 0.5, -h * 0.35, 0, -h);
    ctx.bezierCurveTo(w + sway * 0.6, -h * 0.35, w, w * 0.4, 0, w * 0.5);
    ctx.closePath();
    const grad = ctx.createRadialGradient(0, -h * 0.2, radius * 0.05, 0, -h * 0.3, h);
    grad.addColorStop(0, color);
    grad.addColorStop(0.65, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
    return;
  }

  if (shape === 'wind-ribbon') {
    ctx.rotate(velAngle);
    const len = radius * (1.8 + stretchFactor * 1.2);
    const wid = radius * 0.4;
    ctx.beginPath();
    ctx.moveTo(len, 0);
    ctx.quadraticCurveTo(0, -wid * 1.4, -len * 0.9, wid * 0.3);
    ctx.quadraticCurveTo(0, wid * 0.4, len, 0);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
    return;
  }

  if (shape === 'soft-orb' || shape === 'hard-circle') {
    if (stretch > 0.05 && speed > 4) {
      ctx.rotate(velAngle);
      ctx.scale(stretchFactor, 1 / Math.sqrt(stretchFactor));
    }
    if (shape === 'soft-orb' || shading === 'smooth') {
      const grad = ctx.createRadialGradient(0, 0, radius * 0.08, 0, 0, radius);
      grad.addColorStop(0, color);
      grad.addColorStop(0.55, color);
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = color;
    }
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (shape === 'pixel-square') {
    const side = Math.max(2, Math.round(radius * 1.7));
    ctx.rotate(rot);
    ctx.fillStyle = color;
    ctx.fillRect(-side / 2, -side / 2, side, side);
    ctx.restore();
    return;
  }

  if (shape === 'toon-blob') {
    ctx.rotate(rot);
    const lobes = 5;
    ctx.beginPath();
    const steps = 26;
    for (let i = 0; i <= steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const wobble =
        1 +
        0.16 * Math.sin(a * lobes + lobeSeed * 6.28) +
        0.09 * Math.cos(a * 3 - lobeSeed * 4.1);
      const r = radius * wobble;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const grad = ctx.createRadialGradient(0, 0, radius * 0.1, 0, 0, radius * 1.2);
    grad.addColorStop(0, color);
    grad.addColorStop(0.68, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.restore();
    return;
  }

  if (shape === 'ring-wave') {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1.5, radius * 0.26);
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  if (shape === 'starburst') {
    ctx.rotate(rot);
    const spikes = 4;
    const outer = radius * 1.35;
    const inner = radius * 0.34;
    ctx.beginPath();
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outer : inner;
      const a = (i * Math.PI) / spikes;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
    ctx.restore();
  }
}

function sampleAlphaBilinear(
  sData: Uint8ClampedArray,
  w: number,
  h: number,
  fx: number,
  fy: number
): number {
  const x0 = clamp(Math.floor(fx), 0, w - 1);
  const y0 = clamp(Math.floor(fy), 0, h - 1);
  const x1 = clamp(x0 + 1, 0, w - 1);
  const y1 = clamp(y0 + 1, 0, h - 1);
  const tx = clamp(fx - x0, 0, 1);
  const ty = clamp(fy - y0, 0, 1);

  const a00 = sData[(y0 * w + x0) * 4 + 3];
  const a10 = sData[(y0 * w + x1) * 4 + 3];
  const a01 = sData[(y1 * w + x0) * 4 + 3];
  const a11 = sData[(y1 * w + x1) * 4 + 3];

  const top = a00 + (a10 - a00) * tx;
  const bot = a01 + (a11 - a01) * tx;
  return (top + (bot - top) * ty) / 255;
}

function fastHash2D(x: number, y: number, seed: number): number {
  let n = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1442695041)) | 0;
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177) | 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function stylizeDensityBuffer(
  densityCanvas: HTMLCanvasElement,
  params: FxParameters,
  tNorm: number,
  frameIndex: number,
  originX: number,
  originY: number,
  scale: number
): HTMLCanvasElement {
  const w = densityCanvas.width;
  const h = densityCanvas.height;
  const dCtx = densityCanvas.getContext('2d')!;
  const src = dCtx.getImageData(0, 0, w, h);
  const sData = src.data;

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d')!;
  const dst = oCtx.createImageData(w, h);
  const dData = dst.data;

  const cCore = hexToRgb(params.colorStart);
  const cMid = hexToRgb(params.colorMid);
  const cOuter = hexToRgb(params.colorEnd);
  const cInk =
    params.outlineMode === 'dark-ink'
      ? hexToRgb(params.outlineColor)
      : mixRgb(cOuter, [18, 14, 22], 0.68);

  // Smoke afterburn target palette (charcoal billow lit by ember base)
  const smokeCore: [number, number, number] = [110, 106, 114];
  const smokeMid: [number, number, number] = [71, 67, 75];
  const smokeOuter: [number, number, number] = [40, 37, 43];
  const emberGlow: [number, number, number] = [255, 130, 32];

  const lightRad = (params.lightAngle * Math.PI) / 180;
  const offsetDist = Math.max(1, 2.5 * scale);
  const lx = Math.cos(lightRad) * offsetDist;
  const ly = Math.sin(lightRad) * offsetDist;

  const bands = clamp(Math.round(params.celBands), 2, 4);
  const smokeBlend =
    params.smokeAfterburn > 0
      ? smoothstep(0.28, 0.62, tNorm) * params.smokeAfterburn
      : 0;
  const emberFade = params.smokeAfterburn > 0 ? 1 - smoothstep(0.55, 0.9, tNorm) : 0;

  // Hand-drawn organic wobble + frame-by-frame line boil
  const hd = clamp(params.handDrawn ?? 0, 0, 1);
  const boil = clamp(params.lineBoil ?? 0, 0, 1);
  const innerInk = clamp(params.innerInk ?? 0, 0, 1);
  const sketchGrain = clamp(params.sketchGrain ?? 0, 0, 1);

  const seedPhaseA = (params.seed % 997) * 0.13;
  const seedPhaseB = (params.seed % 541) * 0.29;
  // Periodic boil for continuous loops so frame N-1 connects seamlessly to frame 0
  const boilStep =
    params.emissionMode === 'continuous'
      ? Math.sin(tNorm * Math.PI * 2 * 2) * boil * 2.4
      : Math.floor(frameIndex / 1) * boil * 1.45;
  const boilStepB =
    params.emissionMode === 'continuous'
      ? Math.cos(tNorm * Math.PI * 2 * 2) * boil * 2.4
      : Math.floor(frameIndex / 1) * boil * 1.93;

  const wobbleAmp = hd * 2.15 * scale;
  const invScale = 1 / Math.max(0.5, scale);
  const grainSeed = params.seed + (params.emissionMode === 'continuous' ? Math.round(Math.sin(tNorm * Math.PI * 2) * 10) : frameIndex * 17);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      let wx = x;
      let wy = y;
      let strokeMod = 0;

      if (hd > 0.01) {
        const nx = x * 0.095 * invScale;
        const ny = y * 0.095 * invScale;
        // 2-octave smooth hand-sketched displacement field
        const w1x = Math.sin(nx * 1.3 + ny * 0.7 + seedPhaseA + boilStep) * 0.65;
        const w1y = Math.cos(ny * 1.25 - nx * 0.8 + seedPhaseB + boilStepB) * 0.65;
        const w2x = Math.sin(nx * 3.1 - ny * 2.4 + seedPhaseB - boilStepB * 0.8) * 0.35;
        const w2y = Math.cos(ny * 2.9 + nx * 2.6 + seedPhaseA + boilStep * 0.7) * 0.35;
        wx = x + (w1x + w2x) * wobbleAmp;
        wy = y + (w1y + w2y) * wobbleAmp;
        strokeMod = (w1x + w2y) * 0.5;
      }

      const d = hd > 0.01 ? sampleAlphaBilinear(sData, w, h, wx, wy) : sData[(y * w + x) * 4 + 3] / 255;
      if (d < 0.13) continue;

      // Subtle paper-tooth edge modulation when sketchGrain is active
      const paperTooth = sketchGrain > 0.02 ? (fastHash2D(x, y, grainSeed) - 0.5) * sketchGrain * 0.12 : 0;
      const dEff = d + paperTooth;

      // Crisp hand-drawn edge threshold
      const edgeMask = smoothstep(0.17, 0.24, dEff);
      if (edgeMask <= 0.01) continue;

      // Sample density shifted toward light source for directional cel relief
      const dLight =
        hd > 0.01
          ? sampleAlphaBilinear(sData, w, h, wx + lx, wy + ly)
          : sData[(clamp(Math.round(y + ly), 0, h - 1) * w + clamp(Math.round(x + lx), 0, w - 1)) * 4 + 3] / 255;

      const relief = clamp((d - dLight) * 1.5, -0.34, 0.38);
      const toneVal = clamp(d * 0.9 + relief + strokeMod * hd * 0.08 + paperTooth * 0.6, 0, 1);

      // Quantize into crisp cel bands with hand-inked snap
      let rgb: [number, number, number];
      if (bands === 2) {
        const k = smoothstep(0.45, 0.485, toneVal);
        rgb = mixRgb(cOuter, cCore, k);
      } else if (bands === 3) {
        if (toneVal < 0.45) {
          const k = smoothstep(0.415, 0.45, toneVal);
          rgb = mixRgb(cOuter, cMid, k);
        } else {
          const k = smoothstep(0.685, 0.72, toneVal);
          rgb = mixRgb(cMid, cCore, k);
        }
      } else {
        const cShadow = mixRgb(cOuter, [18, 16, 22], 0.28);
        if (toneVal < 0.34) {
          rgb = mixRgb(cShadow, cOuter, smoothstep(0.305, 0.34, toneVal));
        } else if (toneVal < 0.56) {
          rgb = mixRgb(cOuter, cMid, smoothstep(0.525, 0.56, toneVal));
        } else {
          rgb = mixRgb(cMid, cCore, smoothstep(0.755, 0.79, toneVal));
        }
      }

      // Optional Explosion Fire-to-Smoke Afterburn transformation
      if (smokeBlend > 0.01) {
        let smokeRgb: [number, number, number];
        if (toneVal < 0.45) {
          smokeRgb = mixRgb(smokeOuter, smokeMid, smoothstep(0.415, 0.45, toneVal));
        } else {
          smokeRgb = mixRgb(smokeMid, smokeCore, smoothstep(0.685, 0.72, toneVal));
        }
        const distNorm = Math.hypot(x - originX, y - originY) / (34 * scale);
        const emberMask = clamp((1 - distNorm) * emberFade * 1.35, 0, 1);
        smokeRgb = mixRgb(smokeRgb, emberGlow, emberMask * 0.75);
        rgb = mixRgb(rgb, smokeRgb, smokeBlend);
      }

      // Dry-brush diagonal pencil hatching in shadow band when sketchGrain > 0
      if (sketchGrain > 0.05 && toneVal < 0.43) {
        const diag = Math.sin((x + y * 0.85) * 1.15 * invScale + seedPhaseA);
        const cross = fastHash2D(Math.floor(x * 0.5), Math.floor(y * 0.5), grainSeed + 31);
        if (diag > 0.55 && cross > 0.35) {
          rgb = mixRgb(rgb, cInk, sketchGrain * 0.28);
        }
      }

      // Hand-drawn internal contour fold lines along shadow-side cel creases
      if (innerInk > 0.04 && d > 0.28) {
        // Broken organic pen-pressure mask so fold lines taper & break naturally like hand-inked curls
        const breakWave = Math.sin(x * 0.14 * invScale - y * 0.11 * invScale + seedPhaseB + boilStep * 0.6);
        const creaseZone = Math.abs(toneVal - 0.435);
        const creaseBand = 0.018 + innerInk * 0.018;
        if (creaseZone < creaseBand && relief < 0.05 && breakWave > -0.15) {
          const lineStrength =
            (1 - creaseZone / creaseBand) *
            clamp((breakWave + 0.15) * 1.4, 0, 1) *
            innerInk *
            0.88;
          rgb = mixRgb(rgb, cInk, clamp(lineStrength, 0, 0.92));
        }
      }

      const idx = (y * w + x) * 4;
      dData[idx] = Math.round(rgb[0]);
      dData[idx + 1] = Math.round(rgb[1]);
      dData[idx + 2] = Math.round(rgb[2]);
      dData[idx + 3] = Math.round(edgeMask * 255 * params.opacity);
    }
  }

  oCtx.putImageData(dst, 0, 0);
  return out;
}

function drawStarFlash(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: string,
  alpha: number,
  handDrawn = 0,
  inkOutlineColor?: string,
  seed = 1
) {
  if (size <= 0.5 || alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.translate(cx, cy);

  const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, size * 1.15);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.35, color);
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, size * 1.15, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  const spikes = 4;
  ctx.beginPath();
  for (let i = 0; i < spikes * 2; i++) {
    const jitter = handDrawn > 0.05 ? 1 + Math.sin(i * 2.7 + seed) * 0.14 * handDrawn : 1;
    const r = (i % 2 === 0 ? size * 0.96 : size * 0.17) * jitter;
    const a = (i * Math.PI) / spikes + (handDrawn > 0.05 ? Math.cos(i * 3.1 + seed) * 0.06 * handDrawn : 0);
    const px = Math.cos(a) * r;
    const py = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  if (inkOutlineColor && handDrawn > 0.15) {
    ctx.strokeStyle = inkOutlineColor;
    ctx.lineWidth = Math.max(1, size * 0.045);
    ctx.lineJoin = 'round';
    ctx.stroke();
  }
  ctx.restore();
}

function drawHandDrawnRing(
  ctx: CanvasRenderingContext2D,
  originX: number,
  originY: number,
  rx: number,
  ry: number,
  lineWidth: number,
  color: string,
  alpha: number,
  handDrawn: number,
  seed: number,
  frameIndex: number
) {
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';

  if (handDrawn <= 0.05) {
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.ellipse(originX, originY, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Draw hand-sketched broken/tapered calligraphic ripple segments
  const segments = 32;
  const boil = frameIndex * 0.7;
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2;
    const a1 = ((i + 1.08) / segments) * Math.PI * 2;
    const gapTest = Math.sin(a0 * 3 + seed * 0.4 + boil * 0.3);
    // Natural small ink breaks like hand-drawn water ripples
    if (handDrawn > 0.4 && gapTest < -0.78) continue;

    const wob0 = 1 + Math.sin(a0 * 5 + seed + boil) * 0.055 * handDrawn;
    const wob1 = 1 + Math.sin(a1 * 5 + seed + boil) * 0.055 * handDrawn;
    const x0 = originX + Math.cos(a0) * rx * wob0;
    const y0 = originY + Math.sin(a0) * ry * wob0;
    const x1 = originX + Math.cos(a1) * rx * wob1;
    const y1 = originY + Math.sin(a1) * ry * wob1;

    const pressure = 0.55 + 0.75 * (0.5 + 0.5 * Math.sin(a0 * 2 - 0.8 + seed));
    ctx.lineWidth = Math.max(0.8, lineWidth * lerp(1, pressure, handDrawn));
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCrescentArcs(
  ctx: CanvasRenderingContext2D,
  arcs: ArcSeed[],
  originX: number,
  originY: number,
  scale: number,
  tNorm: number,
  frameIndex: number,
  params: FxParameters
) {
  const hd = clamp(params.handDrawn ?? 0, 0, 1);
  for (const arc of arcs) {
    const localT =
      params.emissionMode === 'continuous'
        ? ((tNorm - arc.birthFraction) % 1 + 1) % 1
        : clamp((tNorm - arc.birthFraction) / 0.55, 0, 1);

    if (localT <= 0.02 || localT >= 0.98) continue;

    const r = params.arcRadius * scale * arc.radiusScale * (0.45 + 0.65 * smoothstep(0, 0.8, localT));
    const alpha = Math.sin(localT * Math.PI) * params.opacity * 0.95;
    const rot = arc.startAngle + arc.rotSpeed * localT;
    const thickness = Math.max(1.5, 4.2 * scale * (1 - localT * 0.55));

    ctx.save();
    ctx.translate(originX, originY);
    ctx.rotate(rot);
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.fillStyle = params.arcColor;

    // Tapered crescent arc polygon with optional organic hand-sketched wobble
    const steps = 20;
    const halfSweep = arc.sweepAngle * 0.5;
    const boil = frameIndex * (params.lineBoil ?? 0) * 0.9;
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const a = lerp(-halfSweep, halfSweep, f);
      const taper = Math.sin(f * Math.PI);
      const wobble = hd > 0.05 ? Math.sin(f * 11 + arc.id * 2.1 + boil) * 1.1 * scale * hd : 0;
      const rr = r + thickness * taper * 0.62 + wobble;
      const px = Math.cos(a) * rr;
      const py = Math.sin(a) * rr;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    for (let i = steps; i >= 0; i--) {
      const f = i / steps;
      const a = lerp(-halfSweep, halfSweep, f);
      const taper = Math.sin(f * Math.PI);
      const wobble = hd > 0.05 ? Math.cos(f * 9 + arc.id * 1.7 + boil) * 0.8 * scale * hd : 0;
      const rr = Math.max(2, r - thickness * taper * 0.58 + wobble);
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.closePath();
    ctx.fill();

    if (params.outlineMode === 'dark-ink' && hd > 0.15) {
      ctx.strokeStyle = params.outlineColor;
      ctx.lineWidth = Math.max(0.9, params.outlineWidth * scale * 0.55);
      ctx.lineJoin = 'round';
      ctx.stroke();
    }
    ctx.restore();
  }
}

function applyDarkInkOutline(
  sourceCanvas: HTMLCanvasElement,
  outlineColor: string,
  thickness: number,
  handDrawn = 0,
  lightAngle = -130,
  seed = 1,
  frameIndex = 0,
  lineBoil = 0
): HTMLCanvasElement {
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;

  const sCtx = sourceCanvas.getContext('2d')!;
  const srcImg = sCtx.getImageData(0, 0, w, h);
  const sData = srcImg.data;

  // For clean non-hand-drawn mode, use fast uniform silhouette stamp
  if (handDrawn <= 0.05) {
    const sil = document.createElement('canvas');
    sil.width = w;
    sil.height = h;
    const silCtx = sil.getContext('2d')!;
    const img = silCtx.createImageData(w, h);
    const data = img.data;
    const [or, og, ob] = hexToRgb(outlineColor);
    for (let i = 0; i < sData.length; i += 4) {
      if (sData[i + 3] >= 85) {
        data[i] = or;
        data[i + 1] = og;
        data[i + 2] = ob;
        data[i + 3] = 255;
      }
    }
    silCtx.putImageData(img, 0, 0);

    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const oCtx = out.getContext('2d')!;
    const t = Math.max(1, Math.round(thickness));
    const offsets: [number, number][] = [
      [-t, 0],
      [t, 0],
      [0, -t],
      [0, t],
      [-t, -t],
      [t, -t],
      [-t, t],
      [t, t],
    ];
    for (const [ox, oy] of offsets) {
      oCtx.drawImage(sil, ox, oy);
    }
    oCtx.drawImage(sourceCanvas, 0, 0);
    return out;
  }

  // Calligraphic hand-drawn variable-weight brush outline:
  // Thicker on shadow-facing edges (opposite lightAngle), tapered on lit edges, with organic pen-pressure variation
  const [or, og, ob] = hexToRgb(outlineColor);
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    mask[i] = sData[i * 4 + 3] >= 90 ? 1 : 0;
  }

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d')!;
  const dstImg = oCtx.createImageData(w, h);
  const dData = dstImg.data;

  // Light direction unit vector
  const lRad = (lightAngle * Math.PI) / 180;
  const ldx = Math.cos(lRad);
  const ldy = Math.sin(lRad);
  const maxR = clamp(Math.ceil(thickness * (1.25 + 0.45 * handDrawn)), 1, 5);
  const boilShift = frameIndex * lineBoil * 0.85 + (seed % 311) * 0.17;

  // Precompute neighbor offsets inside maxR disc
  const neighbors: { dx: number; dy: number; dist: number; shadowBias: number }[] = [];
  for (let dy = -maxR; dy <= maxR; dy++) {
    for (let dx = -maxR; dx <= maxR; dx++) {
      if (dx === 0 && dy === 0) continue;
      const dist = Math.hypot(dx, dy);
      if (dist <= maxR + 0.35) {
        // If neighbor inside shape is in direction (dx, dy), outward normal from shape points (-dx, -dy)
        const nx = -dx / dist;
        const ny = -dy / dist;
        // dot with light: -1 = pure shadow edge (thick ink), +1 = lit edge (thin tapered ink)
        const dotLight = nx * ldx + ny * ldy;
        const shadowBias = 1 - dotLight * 0.42 * handDrawn;
        neighbors.push({ dx, dy, dist, shadowBias });
      }
    }
  }

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const pIdx = y * w + x;
      const rgbaIdx = pIdx * 4;
      const srcA = sData[rgbaIdx + 3];

      if (mask[pIdx] === 1 && srcA >= 235) {
        dData[rgbaIdx] = sData[rgbaIdx];
        dData[rgbaIdx + 1] = sData[rgbaIdx + 1];
        dData[rgbaIdx + 2] = sData[rgbaIdx + 2];
        dData[rgbaIdx + 3] = srcA;
        continue;
      }

      // Smooth organic brush pressure along perimeter
      const pressure =
        1 +
        0.28 * handDrawn * Math.sin(x * 0.19 + y * 0.13 + boilShift) +
        0.16 * handDrawn * Math.cos(x * 0.37 - y * 0.29 - boilShift * 0.7);
      const localBaseWidth = Math.max(0.65, thickness * pressure);

      let inkCoverage = 0;
      for (let k = 0; k < neighbors.length; k++) {
        const nb = neighbors[k];
        const nx = x + nb.dx;
        const ny = y + nb.dy;
        if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
        if (mask[ny * w + nx] === 1) {
          const allowed = localBaseWidth * nb.shadowBias;
          if (nb.dist <= allowed + 0.45) {
            const cov = clamp(allowed + 0.45 - nb.dist, 0, 1);
            if (cov > inkCoverage) inkCoverage = cov;
            if (inkCoverage >= 0.99) break;
          }
        }
      }

      if (inkCoverage > 0.02) {
        if (srcA > 0) {
          // Composite source pixel over ink edge cleanly
          const sa = srcA / 255;
          const ia = inkCoverage * (1 - sa);
          const outA = sa + ia;
          dData[rgbaIdx] = Math.round((sData[rgbaIdx] * sa + or * ia) / outA);
          dData[rgbaIdx + 1] = Math.round((sData[rgbaIdx + 1] * sa + og * ia) / outA);
          dData[rgbaIdx + 2] = Math.round((sData[rgbaIdx + 2] * sa + ob * ia) / outA);
          dData[rgbaIdx + 3] = Math.round(outA * 255);
        } else {
          dData[rgbaIdx] = or;
          dData[rgbaIdx + 1] = og;
          dData[rgbaIdx + 2] = ob;
          dData[rgbaIdx + 3] = Math.round(inkCoverage * 255);
        }
      } else if (srcA > 0) {
        dData[rgbaIdx] = sData[rgbaIdx];
        dData[rgbaIdx + 1] = sData[rgbaIdx + 1];
        dData[rgbaIdx + 2] = sData[rgbaIdx + 2];
        dData[rgbaIdx + 3] = srcA;
      }
    }
  }

  oCtx.putImageData(dstImg, 0, 0);
  return out;
}

function applyPixelQuantization(sourceCanvas: HTMLCanvasElement, pixelSize: number): HTMLCanvasElement {
  if (pixelSize <= 1) return sourceCanvas;
  const w = sourceCanvas.width;
  const h = sourceCanvas.height;
  const smallW = Math.max(8, Math.round(w / pixelSize));
  const smallH = Math.max(8, Math.round(h / pixelSize));

  const small = document.createElement('canvas');
  small.width = smallW;
  small.height = smallH;
  const sCtx = small.getContext('2d')!;
  sCtx.imageSmoothingEnabled = false;
  sCtx.drawImage(sourceCanvas, 0, 0, smallW, smallH);

  const img = sCtx.getImageData(0, 0, smallW, smallH);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i + 3] = d[i + 3] > 88 ? 255 : 0;
  }
  sCtx.putImageData(img, 0, 0);

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const oCtx = out.getContext('2d')!;
  oCtx.imageSmoothingEnabled = false;
  oCtx.drawImage(small, 0, 0, w, h);
  return out;
}

function buildParticleSeeds(params: FxParameters): {
  particles: ParticleSeed[];
  sparks: SparkSeed[];
  arcs: ArcSeed[];
} {
  const rng = mulberry32(params.seed);
  const particles: ParticleSeed[] = [];
  const count = clamp(Math.round(params.particleCount), 1, 200);

  const baseAngle = (params.directionAngle * Math.PI) / 180;
  const spreadRad = (params.spreadAngle * Math.PI) / 180;

  for (let i = 0; i < count; i++) {
    let angleRad: number;
    if (params.emissionMode === 'radial') {
      const span = Math.max(0.15, spreadRad);
      const frac = count > 1 ? i / (span >= Math.PI * 1.98 ? count : count - 1) - 0.5 : 0;
      angleRad = baseAngle + frac * span + (rng() - 0.5) * (span / count) * 0.35;
    } else {
      angleRad = baseAngle + (rng() - 0.5) * spreadRad;
    }

    const speed = lerp(params.speedMin, params.speedMax, rng());
    const spawnDist = params.spawnRadius * Math.sqrt(rng());
    const spawnAngle = rng() * Math.PI * 2;
    const birthFraction =
      params.emissionMode === 'continuous'
        ? i / count + (rng() - 0.5) * (0.35 / count)
        : rng() * params.spawnWindow;
    const lifeFraction =
      params.emissionMode === 'continuous' ? 1 : lerp(0.72, 1.0, rng());

    particles.push({
      id: i,
      angleRad,
      speed,
      spawnDist,
      spawnAngle,
      birthFraction: ((birthFraction % 1) + 1) % 1,
      lifeFraction,
      sizeJitter: lerp(0.74, 1.26, rng()),
      rotOffset: rng() * Math.PI * 2,
      rotDir: rng() > 0.5 ? 1 : -1,
      turbulencePhase: rng() * Math.PI * 2,
      turbulenceFreq: lerp(1.2, 2.8, rng()),
      lobeSeed: rng(),
      isErosionCarve: false,
    });
  }

  // Deterministic erosion holes for stylized cutout tearing
  if (params.erosion > 0.05) {
    const carveCount = Math.max(3, Math.round(count * 0.45 * params.erosion));
    for (let i = 0; i < carveCount; i++) {
      const angleRad = baseAngle + (rng() - 0.5) * Math.max(spreadRad, 1.2);
      particles.push({
        id: 1000 + i,
        angleRad,
        speed: lerp(params.speedMin * 0.7, params.speedMax * 1.1, rng()),
        spawnDist: params.spawnRadius * rng(),
        spawnAngle: rng() * Math.PI * 2,
        birthFraction:
          params.emissionMode === 'continuous'
            ? rng()
            : lerp(0.18, Math.max(0.25, params.spawnWindow + 0.25), rng()),
        lifeFraction: lerp(0.65, 0.95, rng()),
        sizeJitter: lerp(0.45, 0.95, rng()),
        rotOffset: rng() * Math.PI * 2,
        rotDir: rng() > 0.5 ? 1 : -1,
        turbulencePhase: rng() * Math.PI * 2,
        turbulenceFreq: lerp(1.5, 3.2, rng()),
        lobeSeed: rng(),
        isErosionCarve: true,
      });
    }
  }

  const sparks: SparkSeed[] = [];
  if (params.sparksEnabled) {
    const sCount = clamp(Math.round(params.sparkCount), 0, 80);
    for (let i = 0; i < sCount; i++) {
      const angleRad =
        params.emissionMode === 'radial'
          ? (i / Math.max(1, sCount)) * Math.PI * 2 + (rng() - 0.5) * 0.45
          : baseAngle + (rng() - 0.5) * Math.max(spreadRad, 0.6);
      sparks.push({
        id: i,
        angleRad,
        speed: lerp(params.speedMin * 1.15, params.speedMax * 1.5, rng()),
        birthFraction:
          params.emissionMode === 'continuous'
            ? rng()
            : rng() * Math.min(0.2, params.spawnWindow + 0.08),
        lifeFraction: lerp(0.45, 0.92, rng()),
        size: lerp(1.5, 3.6, rng()),
      });
    }
  }

  const arcs: ArcSeed[] = [];
  if (params.arcsEnabled) {
    const aCount = clamp(Math.round(params.arcCount), 1, 6);
    for (let i = 0; i < aCount; i++) {
      arcs.push({
        id: i,
        startAngle: (i / aCount) * Math.PI * 2 + (rng() - 0.5) * 0.5,
        sweepAngle: lerp(0.95, 1.95, rng()),
        radiusScale: lerp(0.82, 1.15, rng()),
        rotSpeed: (rng() > 0.5 ? 1 : -1) * lerp(0.4, 1.1, rng()),
        birthFraction:
          params.emissionMode === 'continuous' ? i / aCount : lerp(0.05, 0.25, rng()),
      });
    }
  }

  return { particles, sparks, arcs };
}

function stepPhysics(
  p: ParticleSeed,
  elapsedSec: number,
  lifeDurationSec: number,
  originX: number,
  originY: number,
  scale: number,
  params: FxParameters
): SimState {
  if (elapsedSec < 0 || elapsedSec > lifeDurationSec) {
    return { x: originX, y: originY, vx: 0, vy: 0, rot: 0, u: 1, alive: false };
  }

  const substeps = 32;
  const dt = elapsedSec / substeps;

  let x = originX + Math.cos(p.spawnAngle) * p.spawnDist * scale;
  let y = originY + Math.sin(p.spawnAngle) * p.spawnDist * scale;
  let vx = Math.cos(p.angleRad) * p.speed * scale;
  let vy = Math.sin(p.angleRad) * p.speed * scale;

  const grav = params.gravity * scale;
  const turb = params.turbulence * scale;
  const dragPerSec = params.drag * 18;

  for (let s = 0; s < substeps; s++) {
    const t = s * dt;
    const damp = Math.exp(-dragPerSec * dt);
    vx *= damp;
    vy *= damp;
    vy += grav * dt;

    if (turb > 0.1) {
      const curl = Math.sin(t * p.turbulenceFreq * 5.2 + p.turbulencePhase);
      const curlY = Math.cos(t * p.turbulenceFreq * 4.1 + p.turbulencePhase * 1.3);
      vx += curl * turb * dt * 2.2;
      vy += curlY * turb * dt * 1.2;
    }

    x += vx * dt;
    y += vy * dt;
  }

  const u = clamp(elapsedSec / Math.max(0.001, lifeDurationSec), 0, 1);
  const rot = p.rotOffset + p.rotDir * ((params.rotationSpeed * Math.PI) / 180) * elapsedSec;

  return { x, y, vx, vy, rot, u, alive: true };
}

export function bakeFxSequence(params: FxParameters): BakedSequence {
  const frameCount = clamp(Math.round(params.frameCount), 4, 48);
  const frameSize = clamp(Math.round(params.frameSize), 32, 512);
  const fps = clamp(Math.round(params.fps), 6, 60);
  const durationSec = frameCount / fps;
  const scale = frameSize / 128;

  const originX = frameSize * 0.5;
  const originY = frameSize * clamp(params.originY, 0.1, 0.95);

  const c1 = hexToRgb(params.colorStart);
  const c2 = hexToRgb(params.colorMid);
  const c3 = hexToRgb(params.colorEnd);

  const { particles, sparks, arcs } = buildParticleSeeds(params);
  const frames: HTMLCanvasElement[] = [];

  for (let f = 0; f < frameCount; f++) {
    const tNorm = f / frameCount;
    const tSec = tNorm * durationSec;

    const frameCanvas = document.createElement('canvas');
    frameCanvas.width = frameSize;
    frameCanvas.height = frameSize;
    const ctx = frameCanvas.getContext('2d')!;

    // 1. Concentric Ripples / Shockwave Rings (behind main FX)
    if (params.ringEnabled) {
      const rCount = clamp(Math.round(params.ringCount), 1, 3);
      for (let ri = 0; ri < rCount; ri++) {
        const phaseOffset = ri / rCount;
        const ringProgress =
          params.emissionMode === 'continuous'
            ? (tNorm * 1.5 + phaseOffset) % 1
            : clamp((tNorm - ri * 0.14) * 1.2, 0, 1);

        if (ringProgress > 0.01 && ringProgress < 0.99) {
          const eased = 1 - Math.pow(1 - ringProgress, 2.2);
          const rad = Math.max(1, eased * params.ringMaxRadius * scale);
          const ringAlpha = (1 - ringProgress) * 0.85 * params.opacity;
          const lw = Math.max(1, params.ringWidth * scale * (1 - ringProgress * 0.6));
          drawHandDrawnRing(
            ctx,
            originX,
            originY,
            rad,
            params.originY > 0.62 ? rad * 0.34 : rad,
            lw,
            params.ringColor,
            ringAlpha,
            params.handDrawn ?? 0,
            params.seed + ri * 73,
            f
          );
        }
      }
    }

    // 2. Primary Particle Layer (Stylized Cel Metaball vs Direct Smooth/Additive)
    const particleLayer = document.createElement('canvas');
    particleLayer.width = frameSize;
    particleLayer.height = frameSize;
    const pCtx = particleLayer.getContext('2d')!;

    if (params.shading === 'stylized') {
      // Accumulate soft scalar density fields
      for (const p of particles) {
        let state: SimState;
        if (params.emissionMode === 'continuous') {
          const u = ((tNorm - p.birthFraction) % 1 + 1) % 1;
          state = stepPhysics(p, u * durationSec, durationSec, originX, originY, scale, params);
        } else {
          const birthSec = p.birthFraction * durationSec;
          const lifeSec = Math.max(0.08, (durationSec - birthSec) * p.lifeFraction);
          state = stepPhysics(p, tSec - birthSec, lifeSec, originX, originY, scale, params);
        }
        if (!state.alive) continue;

        const radius = lerp(params.sizeStart, params.sizeEnd, state.u) * p.sizeJitter * scale;
        const curveAlpha = evalOpacityCurve(state.u, params.opacityCurve);

        pCtx.save();
        pCtx.translate(state.x, state.y);
        if (p.isErosionCarve) {
          pCtx.globalCompositeOperation = 'destination-out';
          const carveAlpha = smoothstep(0.2, 0.7, state.u) * params.erosion * 0.85;
          drawStylizedParticleDensity(
            pCtx,
            'toon-blob',
            radius * 0.72,
            carveAlpha,
            0.35,
            state.vx,
            state.vy,
            params.stretch,
            state.rot,
            p.lobeSeed,
            tNorm
          );
        } else {
          pCtx.globalCompositeOperation = 'source-over';
          drawStylizedParticleDensity(
            pCtx,
            params.shape,
            radius,
            curveAlpha,
            params.cohesion,
            state.vx,
            state.vy,
            params.stretch,
            state.rot,
            p.lobeSeed,
            tNorm
          );
        }
        pCtx.restore();
      }

      const stylized = stylizeDensityBuffer(
        particleLayer,
        params,
        tNorm,
        f,
        originX,
        originY,
        scale
      );

      // Optional Luminous Bloom Glow behind stylized silhouette
      if (params.glowIntensity > 0.02) {
        ctx.save();
        ctx.globalAlpha = clamp(params.glowIntensity * 0.85, 0, 1);
        ctx.filter = `blur(${Math.max(2, Math.round(5 * scale * params.glowIntensity))}px)`;
        ctx.drawImage(stylized, 0, 0);
        ctx.restore();
      }

      // Optional Outline Pass on Stylized Silhouette
      let finishedStylized = stylized;
      if (params.outlineMode === 'dark-ink') {
        const thick = Math.max(0.9, params.outlineWidth * scale * 0.85);
        finishedStylized = applyDarkInkOutline(
          stylized,
          params.outlineColor,
          thick,
          params.handDrawn ?? 0,
          params.lightAngle,
          params.seed,
          f,
          params.lineBoil ?? 0
        );
      } else if (params.outlineMode === 'bright-rim') {
        const rimCanvas = document.createElement('canvas');
        rimCanvas.width = frameSize;
        rimCanvas.height = frameSize;
        const rCtx = rimCanvas.getContext('2d')!;
        rCtx.save();
        rCtx.shadowColor = params.outlineColor;
        rCtx.shadowBlur = Math.max(2, Math.round(params.outlineWidth * 2.5 * scale));
        rCtx.drawImage(stylized, 0, 0);
        rCtx.restore();
        rCtx.drawImage(stylized, 0, 0);
        finishedStylized = rimCanvas;
      }

      ctx.drawImage(finishedStylized, 0, 0);
    } else {
      // Smooth or Additive Direct Render
      if (params.shading === 'additive') {
        pCtx.globalCompositeOperation = 'lighter';
      }
      for (const p of particles) {
        if (p.isErosionCarve) continue;
        let state: SimState;
        if (params.emissionMode === 'continuous') {
          const u = ((tNorm - p.birthFraction) % 1 + 1) % 1;
          state = stepPhysics(p, u * durationSec, durationSec, originX, originY, scale, params);
        } else {
          const birthSec = p.birthFraction * durationSec;
          const lifeSec = Math.max(0.08, (durationSec - birthSec) * p.lifeFraction);
          state = stepPhysics(p, tSec - birthSec, lifeSec, originX, originY, scale, params);
        }
        if (!state.alive) continue;

        const radius = lerp(params.sizeStart, params.sizeEnd, state.u) * p.sizeJitter * scale;
        const color = sampleColorRamp(state.u, c1, c2, c3);
        const alpha = evalOpacityCurve(state.u, params.opacityCurve) * params.opacity;

        pCtx.save();
        pCtx.translate(state.x, state.y);
        drawDirectShape(
          pCtx,
          params.shape,
          radius,
          color,
          params.shading,
          alpha,
          state.vx,
          state.vy,
          params.stretch,
          state.rot,
          p.lobeSeed,
          tNorm
        );
        pCtx.restore();
      }

      let finishedLayer = particleLayer;
      if (params.outlineMode === 'dark-ink') {
        const thick = Math.max(0.9, params.outlineWidth * scale * 0.85);
        finishedLayer = applyDarkInkOutline(
          particleLayer,
          params.outlineColor,
          thick,
          params.handDrawn ?? 0,
          params.lightAngle,
          params.seed,
          f,
          params.lineBoil ?? 0
        );
      }
      if (params.glowIntensity > 0.02) {
        ctx.save();
        ctx.globalAlpha = clamp(params.glowIntensity * 0.75, 0, 1);
        ctx.filter = `blur(${Math.max(2, Math.round(5 * scale * params.glowIntensity))}px)`;
        ctx.drawImage(finishedLayer, 0, 0);
        ctx.restore();
      }
      ctx.drawImage(finishedLayer, 0, 0);
    }

    // 3. Sakuga Crescent Slash / Shockwave Arcs
    if (params.arcsEnabled && arcs.length > 0) {
      drawCrescentArcs(ctx, arcs, originX, originY, scale, tNorm, f, params);
    }

    // 4. Secondary Sparks / Embers / Droplets
    if (params.sparksEnabled && sparks.length > 0) {
      for (const sp of sparks) {
        let elapsed: number;
        let lifeSec: number;
        if (params.emissionMode === 'continuous') {
          const u = ((tNorm - sp.birthFraction) % 1 + 1) % 1;
          elapsed = u * durationSec;
          lifeSec = durationSec;
        } else {
          const birthSec = sp.birthFraction * durationSec;
          lifeSec = Math.max(0.08, (durationSec - birthSec) * sp.lifeFraction);
          elapsed = tSec - birthSec;
        }
        if (elapsed < 0 || elapsed > lifeSec) continue;

        const u = clamp(elapsed / lifeSec, 0, 1);
        const damp = Math.exp(-params.drag * 12 * elapsed);
        const vx = Math.cos(sp.angleRad) * sp.speed * scale * damp;
        const vy =
          Math.sin(sp.angleRad) * sp.speed * scale * damp +
          params.gravity * scale * 0.85 * elapsed;
        const sx =
          originX + Math.cos(sp.angleRad) * sp.speed * scale * elapsed * (0.45 + 0.55 * damp);
        const sy =
          originY +
          Math.sin(sp.angleRad) * sp.speed * scale * elapsed * (0.45 + 0.55 * damp) +
          0.5 * params.gravity * scale * 0.85 * elapsed * elapsed;

        const sRadius = sp.size * scale * (1 - u * 0.5);
        const sAlpha = (1 - u) * params.opacity;
        ctx.save();
        ctx.translate(sx, sy);
        drawDirectShape(
          ctx,
          'spark-streak',
          sRadius,
          params.sparkColor,
          'additive',
          sAlpha,
          vx,
          vy,
          1.45,
          0,
          0.5,
          tNorm
        );
        ctx.restore();
      }
    }

    // 5. Core Impact Star Flash
    if (params.flashEnabled) {
      const flashInk = params.outlineMode === 'dark-ink' ? params.outlineColor : undefined;
      if (params.emissionMode === 'continuous') {
        const pulse = 0.65 + 0.35 * Math.sin(tNorm * Math.PI * 2);
        const fSize = params.flashSize * scale * 0.68 * pulse;
        drawStarFlash(
          ctx,
          originX,
          originY,
          fSize,
          params.flashColor,
          0.7 * pulse * params.opacity,
          params.handDrawn ?? 0,
          flashInk,
          params.seed + f * 3
        );
      } else {
        const flashWindow = 0.22;
        if (tNorm <= flashWindow) {
          const fu = tNorm / flashWindow;
          const flashAlpha = (1 - fu) * 0.96 * params.opacity;
          const fSize = params.flashSize * scale * (1 - fu * 0.4);
          drawStarFlash(
            ctx,
            originX,
            originY,
            fSize,
            params.flashColor,
            flashAlpha,
            params.handDrawn ?? 0,
            flashInk,
            params.seed + f * 3
          );
        }
      }
    }

    let finalFrame = frameCanvas;
    if (params.pixelSize > 1) {
      finalFrame = applyPixelQuantization(frameCanvas, params.pixelSize);
    }
    frames.push(finalFrame);
  }

  const cols =
    params.columns > 0 ? clamp(params.columns, 1, frameCount) : Math.ceil(Math.sqrt(frameCount));
  const rows = Math.ceil(frameCount / cols);

  return {
    frames,
    frameSize,
    durationSec,
    cols,
    rows,
  };
}

export function bakeSpriteSheet(
  frames: HTMLCanvasElement[],
  cols: number,
  rows: number,
  padding: number
): HTMLCanvasElement {
  const frameSize = frames[0]?.width ?? 128;
  const pad = Math.max(0, Math.round(padding));
  const width = cols * frameSize + Math.max(0, cols - 1) * pad;
  const height = rows * frameSize + Math.max(0, rows - 1) * pad;

  const sheet = document.createElement('canvas');
  sheet.width = width;
  sheet.height = height;
  const ctx = sheet.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;

  frames.forEach((frame, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const x = col * (frameSize + pad);
    const y = row * (frameSize + pad);
    ctx.drawImage(frame, x, y);
  });

  return sheet;
}

export function bakeHorizontalStrip(
  frames: HTMLCanvasElement[],
  padding: number
): HTMLCanvasElement {
  return bakeSpriteSheet(frames, frames.length, 1, padding);
}

export function buildAtlasJson(
  presetName: string,
  params: FxParameters,
  cols: number,
  rows: number
): string {
  const frameSize = params.frameSize;
  const pad = Math.max(0, Math.round(params.padding));
  const sheetW = cols * frameSize + Math.max(0, cols - 1) * pad;
  const sheetH = rows * frameSize + Math.max(0, rows - 1) * pad;
  const slug = presetName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  const frameDurationMs = Math.round(1000 / params.fps);

  const framesObj: Record<
    string,
    {
      frame: { x: number; y: number; w: number; h: number };
      rotated: boolean;
      trimmed: boolean;
      spriteSourceSize: { x: number; y: number; w: number; h: number };
      sourceSize: { w: number; h: number };
      duration: number;
    }
  > = {};

  for (let i = 0; i < params.frameCount; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const x = col * (frameSize + pad);
    const y = row * (frameSize + pad);
    const key = `${slug}_${String(i).padStart(2, '0')}.png`;
    framesObj[key] = {
      frame: { x, y, w: frameSize, h: frameSize },
      rotated: false,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: frameSize, h: frameSize },
      sourceSize: { w: frameSize, h: frameSize },
      duration: frameDurationMs,
    };
  }

  return JSON.stringify(
    {
      frames: framesObj,
      meta: {
        app: 'Atelier FX',
        version: '1.1',
        creator: 'SomFx',
        image: `${slug}_sheet.png`,
        format: 'RGBA8888',
        size: { w: sheetW, h: sheetH },
        frameSize: { w: frameSize, h: frameSize },
        grid: { cols, rows, padding: pad },
        fps: params.fps,
        loop: params.emissionMode === 'continuous',
        seed: params.seed,
      },
    },
    null,
    2
  );
}
