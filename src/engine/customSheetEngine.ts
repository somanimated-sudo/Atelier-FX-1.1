import {
  CustomSheetSettings,
  CustomSpriteFrame,
  SavedSpriteFrameData,
  SpriteAdjustments,
  SpriteSheetSliceOptions,
} from '../types/fx';

export interface CustomSheetLayout {
  tileW: number;
  tileH: number;
  cols: number;
  rows: number;
  sheetW: number;
  sheetH: number;
  stripW: number;
  stripH: number;
  padding: number;
  margin: number;
}

export interface SliceCellRect {
  x: number;
  y: number;
  w: number;
  h: number;
  col: number;
  row: number;
}

export const DEFAULT_SPRITE_ADJUSTMENTS: SpriteAdjustments = {
  tintColor: '#ff9e2c',
  tintStrength: 0,
  brightness: 100,
  contrast: 100,
  hue: 0,
  saturation: 100,
  opacity: 100,
  scaleX: 1,
  scaleY: 1,
  lockScale: true,
  rotation: 0,
  offsetX: 0,
  offsetY: 0,
  flipY: false,
};

export const DEFAULT_CUSTOM_SHEET_SETTINGS: CustomSheetSettings = {
  sheetName: 'custom_fx_sheet',
  autoSize: true,
  tileWidth: 128,
  tileHeight: 128,
  fitMode: 'contain',
  alignY: 'center',
  columns: 0,
  padding: 2,
  margin: 0,
  fps: 16,
  crispPixels: false,
  adjustments: { ...DEFAULT_SPRITE_ADJUSTMENTS },
};

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

function clampNum(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, value));
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    return [
      parseInt(clean[0] + clean[0], 16) || 0,
      parseInt(clean[1] + clean[1], 16) || 0,
      parseInt(clean[2] + clean[2], 16) || 0,
    ];
  }
  if (clean.length >= 6) {
    return [
      parseInt(clean.slice(0, 2), 16) || 0,
      parseInt(clean.slice(2, 4), 16) || 0,
      parseInt(clean.slice(4, 6), 16) || 0,
    ];
  }
  return [255, 255, 255];
}

export function normalizeAdjustments(
  partial?: Partial<SpriteAdjustments>
): SpriteAdjustments {
  return {
    ...DEFAULT_SPRITE_ADJUSTMENTS,
    ...(partial ?? {}),
  };
}

export function composeSpriteAdjustments(
  globalAdj?: Partial<SpriteAdjustments>,
  frameAdj?: Partial<SpriteAdjustments>
): {
  tintColor: string;
  tintStrength: number;
  frameTintColor: string;
  frameTintStrength: number;
  brightness: number;
  contrast: number;
  hue: number;
  saturation: number;
  opacity: number;
  scaleX: number;
  scaleY: number;
  rotation: number;
  offsetX: number;
  offsetY: number;
  flipY: boolean;
} {
  const g = normalizeAdjustments(globalAdj);
  const f = normalizeAdjustments(frameAdj);

  return {
    tintColor: g.tintColor,
    tintStrength: clampNum(g.tintStrength, 0, 100),
    frameTintColor: f.tintColor,
    frameTintStrength: clampNum(f.tintStrength, 0, 100),
    brightness: clampNum((g.brightness / 100) * (f.brightness / 100) * 100, 0, 400),
    contrast: clampNum((g.contrast / 100) * (f.contrast / 100) * 100, 0, 400),
    hue: g.hue + f.hue,
    saturation: clampNum((g.saturation / 100) * (f.saturation / 100) * 100, 0, 400),
    opacity: clampNum((g.opacity / 100) * (f.opacity / 100) * 100, 0, 100),
    scaleX: clampNum(g.scaleX * f.scaleX, 0.05, 6),
    scaleY: clampNum(g.scaleY * f.scaleY, 0.05, 6),
    rotation: g.rotation + f.rotation,
    offsetX: clampNum(g.offsetX + f.offsetX, -200, 200),
    offsetY: clampNum(g.offsetY + f.offsetY, -200, 200),
    flipY: g.flipY !== f.flipY,
  };
}

function hasColorGrading(eff: ReturnType<typeof composeSpriteAdjustments>): boolean {
  return (
    eff.tintStrength > 0.01 ||
    eff.frameTintStrength > 0.01 ||
    Math.abs(eff.brightness - 100) > 0.01 ||
    Math.abs(eff.contrast - 100) > 0.01 ||
    Math.abs(eff.hue) > 0.01 ||
    Math.abs(eff.saturation - 100) > 0.01 ||
    Math.abs(eff.opacity - 100) > 0.01
  );
}

function getColorGradedSource(
  frame: CustomSpriteFrame,
  eff: ReturnType<typeof composeSpriteAdjustments>
): HTMLImageElement | HTMLCanvasElement {
  if (!hasColorGrading(eff)) return frame.img;

  const w = Math.max(1, frame.width);
  const h = Math.max(1, frame.height);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { alpha: true, willReadFrequently: true });
  if (!ctx) return frame.img;

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(frame.img, 0, 0, w, h);

  let imageData: ImageData;
  try {
    imageData = ctx.getImageData(0, 0, w, h);
  } catch {
    return frame.img;
  }

  const data = imageData.data;
  const bMul = eff.brightness / 100;
  const cMul = eff.contrast / 100;
  const sMul = eff.saturation / 100;
  const opMul = eff.opacity / 100;

  const useHue = Math.abs(eff.hue) > 0.01;
  const hueRad = (eff.hue * Math.PI) / 180;
  const cosA = Math.cos(hueRad);
  const sinA = Math.sin(hueRad);
  const m00 = 0.213 + cosA * 0.787 - sinA * 0.213;
  const m01 = 0.715 - cosA * 0.715 - sinA * 0.715;
  const m02 = 0.072 - cosA * 0.072 + sinA * 0.928;
  const m10 = 0.213 - cosA * 0.213 + sinA * 0.143;
  const m11 = 0.715 + cosA * 0.285 + sinA * 0.14;
  const m12 = 0.072 - cosA * 0.072 - sinA * 0.283;
  const m20 = 0.213 - cosA * 0.213 - sinA * 0.787;
  const m21 = 0.715 - cosA * 0.715 + sinA * 0.715;
  const m22 = 0.072 + cosA * 0.928 + sinA * 0.072;

  const gTintAmt = eff.tintStrength / 100;
  const [gTr, gTg, gTb] = gTintAmt > 0 ? parseHexRgb(eff.tintColor) : [255, 255, 255];

  const fTintAmt = eff.frameTintStrength / 100;
  const [fTr, fTg, fTb] = fTintAmt > 0 ? parseHexRgb(eff.frameTintColor) : [255, 255, 255];

  const useSat = Math.abs(eff.saturation - 100) > 0.01;
  const useBright = Math.abs(eff.brightness - 100) > 0.01;
  const useContrast = Math.abs(eff.contrast - 100) > 0.01;

  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3];
    if (a === 0) continue;

    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];

    // 1. Hue Rotation (W3C luminance-preserving hue matrix)
    if (useHue) {
      const nr = r * m00 + g * m01 + b * m02;
      const ng = r * m10 + g * m11 + b * m12;
      const nb = r * m20 + g * m21 + b * m22;
      r = nr;
      g = ng;
      b = nb;
    }

    // 2. Saturation
    if (useSat) {
      const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      r = lum + (r - lum) * sMul;
      g = lum + (g - lum) * sMul;
      b = lum + (b - lum) * sMul;
    }

    // 3. Brightness
    if (useBright) {
      r *= bMul;
      g *= bMul;
      b *= bMul;
    }

    // 4. Contrast
    if (useContrast) {
      r = (r - 127.5) * cMul + 127.5;
      g = (g - 127.5) * cMul + 127.5;
      b = (b - 127.5) * cMul + 127.5;
    }

    r = r < 0 ? 0 : r > 255 ? 255 : r;
    g = g < 0 ? 0 : g > 255 ? 255 : g;
    b = b < 0 ? 0 : b > 255 ? 255 : b;

    // 5. Global Color Tint (luminance-preserving colorize so outlines stay crisp and highlights stay luminous)
    if (gTintAmt > 0.001) {
      const lumN = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      let tr: number;
      let tg: number;
      let tb: number;
      if (lumN <= 0.65) {
        const k = lumN / 0.65;
        tr = gTr * k;
        tg = gTg * k;
        tb = gTb * k;
      } else {
        const k = (lumN - 0.65) / 0.35;
        tr = gTr + (255 - gTr) * k;
        tg = gTg + (255 - gTg) * k;
        tb = gTb + (255 - gTb) * k;
      }
      r = r * (1 - gTintAmt) + tr * gTintAmt;
      g = g * (1 - gTintAmt) + tg * gTintAmt;
      b = b * (1 - gTintAmt) + tb * gTintAmt;
    }

    // 6. Per-Frame Color Tint override
    if (fTintAmt > 0.001) {
      const lumN = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
      let tr: number;
      let tg: number;
      let tb: number;
      if (lumN <= 0.65) {
        const k = lumN / 0.65;
        tr = fTr * k;
        tg = fTg * k;
        tb = fTb * k;
      } else {
        const k = (lumN - 0.65) / 0.35;
        tr = fTr + (255 - fTr) * k;
        tg = fTg + (255 - fTg) * k;
        tb = fTb + (255 - fTb) * k;
      }
      r = r * (1 - fTintAmt) + tr * fTintAmt;
      g = g * (1 - fTintAmt) + tg * fTintAmt;
      b = b * (1 - fTintAmt) + tb * fTintAmt;
    }

    data[i] = r < 0 ? 0 : r > 255 ? 255 : Math.round(r);
    data[i + 1] = g < 0 ? 0 : g > 255 ? 255 : Math.round(g);
    data[i + 2] = b < 0 ? 0 : b > 255 ? 255 : Math.round(b);
    data[i + 3] = Math.max(0, Math.min(255, Math.round(a * opMul)));
  }

  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

export function resolveCustomSheetLayout(
  frames: CustomSpriteFrame[],
  settings: CustomSheetSettings
): CustomSheetLayout {
  let tileW = clampInt(settings.tileWidth, 8, 2048);
  let tileH = clampInt(settings.tileHeight, 8, 2048);

  if (settings.autoSize && frames.length > 0) {
    let maxW = 8;
    let maxH = 8;
    for (const f of frames) {
      if (f.width > maxW) maxW = f.width;
      if (f.height > maxH) maxH = f.height;
    }
    tileW = clampInt(maxW, 8, 2048);
    tileH = clampInt(maxH, 8, 2048);
  }

  const count = Math.max(1, frames.length);
  const cols =
    settings.columns > 0
      ? Math.min(count, Math.max(1, Math.round(settings.columns)))
      : Math.ceil(Math.sqrt(count));
  const rows = Math.ceil(count / cols);
  const padding = clampInt(settings.padding, 0, 64);
  const margin = clampInt(settings.margin, 0, 64);

  const sheetW = margin * 2 + cols * tileW + Math.max(0, cols - 1) * padding;
  const sheetH = margin * 2 + rows * tileH + Math.max(0, rows - 1) * padding;
  const stripW = margin * 2 + count * tileW + Math.max(0, count - 1) * padding;
  const stripH = margin * 2 + tileH;

  return {
    tileW,
    tileH,
    cols,
    rows,
    sheetW,
    sheetH,
    stripW,
    stripH,
    padding,
    margin,
  };
}

export function drawCustomFrameIntoCell(
  ctx: CanvasRenderingContext2D,
  frame: CustomSpriteFrame,
  cellX: number,
  cellY: number,
  cellW: number,
  cellH: number,
  settings: CustomSheetSettings
): void {
  const srcW = Math.max(1, frame.width);
  const srcH = Math.max(1, frame.height);
  const eff = composeSpriteAdjustments(settings.adjustments, frame.adjustments);
  const source = getColorGradedSource(frame, eff);

  let drawW = srcW;
  let drawH = srcH;

  if (settings.fitMode === 'contain') {
    const scale = Math.min(cellW / srcW, cellH / srcH);
    drawW = srcW * scale;
    drawH = srcH * scale;
  } else if (settings.fitMode === 'cover') {
    const scale = Math.max(cellW / srcW, cellH / srcH);
    drawW = srcW * scale;
    drawH = srcH * scale;
  } else if (settings.fitMode === 'stretch') {
    drawW = cellW;
    drawH = cellH;
  } else {
    // 'center' (1:1 native pixel scale)
    drawW = srcW;
    drawH = srcH;
  }

  const dx = cellX + (cellW - drawW) * 0.5;
  let dy = cellY + (cellH - drawH) * 0.5;
  if (settings.alignY === 'top') {
    dy = cellY;
  } else if (settings.alignY === 'bottom') {
    dy = cellY + (cellH - drawH);
  }

  const cx = dx + drawW * 0.5 + (eff.offsetX / 100) * cellW;
  const cy = dy + drawH * 0.5 + (eff.offsetY / 100) * cellH;
  const rad = (eff.rotation * Math.PI) / 180;
  const sx = (frame.flipX ? -1 : 1) * eff.scaleX;
  const sy = (eff.flipY ? -1 : 1) * eff.scaleY;

  ctx.save();
  ctx.beginPath();
  ctx.rect(cellX, cellY, cellW, cellH);
  ctx.clip();
  ctx.imageSmoothingEnabled = !settings.crispPixels;
  if (!settings.crispPixels) {
    ctx.imageSmoothingQuality = 'high';
  }

  ctx.translate(settings.crispPixels ? Math.round(cx) : cx, settings.crispPixels ? Math.round(cy) : cy);
  if (Math.abs(rad) > 0.0001) {
    ctx.rotate(rad);
  }
  if (Math.abs(sx - 1) > 0.0001 || Math.abs(sy - 1) > 0.0001) {
    ctx.scale(sx, sy);
  }
  const pw = settings.crispPixels ? Math.round(drawW) : drawW;
  const ph = settings.crispPixels ? Math.round(drawH) : drawH;
  ctx.drawImage(source, -pw * 0.5, -ph * 0.5, pw, ph);
  ctx.restore();
}

export function bakeCustomSpriteSheet(
  frames: CustomSpriteFrame[],
  settings: CustomSheetSettings
): { canvas: HTMLCanvasElement; layout: CustomSheetLayout } {
  const layout = resolveCustomSheetLayout(frames, settings);
  const canvas = document.createElement('canvas');
  canvas.width = layout.sheetW;
  canvas.height = layout.sheetH;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return { canvas, layout };

  frames.forEach((frame, idx) => {
    const col = idx % layout.cols;
    const row = Math.floor(idx / layout.cols);
    const x = layout.margin + col * (layout.tileW + layout.padding);
    const y = layout.margin + row * (layout.tileH + layout.padding);
    drawCustomFrameIntoCell(ctx, frame, x, y, layout.tileW, layout.tileH, settings);
  });

  return { canvas, layout };
}

export function bakeCustomHorizontalStrip(
  frames: CustomSpriteFrame[],
  settings: CustomSheetSettings
): { canvas: HTMLCanvasElement; layout: CustomSheetLayout } {
  const layout = resolveCustomSheetLayout(frames, settings);
  const canvas = document.createElement('canvas');
  canvas.width = layout.stripW;
  canvas.height = layout.stripH;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return { canvas, layout };

  frames.forEach((frame, idx) => {
    const x = layout.margin + idx * (layout.tileW + layout.padding);
    const y = layout.margin;
    drawCustomFrameIntoCell(ctx, frame, x, y, layout.tileW, layout.tileH, settings);
  });

  return { canvas, layout };
}

export type SplitExportSizeMode = 'packed' | 'native';

export function renderCustomFrameRgbaCanvas(
  frame: CustomSpriteFrame,
  settings: CustomSheetSettings,
  layout: CustomSheetLayout,
  sizeMode: SplitExportSizeMode
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  if (sizeMode === 'native') {
    const w = Math.max(1, frame.width);
    const h = Math.max(1, frame.height);
    const eff = composeSpriteAdjustments(settings.adjustments, frame.adjustments);
    const source = getColorGradedSource(frame, eff);

    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return canvas;
    ctx.clearRect(0, 0, w, h);
    ctx.imageSmoothingEnabled = !settings.crispPixels;

    const cx = w * 0.5 + (eff.offsetX / 100) * w;
    const cy = h * 0.5 + (eff.offsetY / 100) * h;
    const rad = (eff.rotation * Math.PI) / 180;
    const sx = (frame.flipX ? -1 : 1) * eff.scaleX;
    const sy = (eff.flipY ? -1 : 1) * eff.scaleY;

    ctx.save();
    ctx.translate(cx, cy);
    if (Math.abs(rad) > 0.0001) ctx.rotate(rad);
    if (Math.abs(sx - 1) > 0.0001 || Math.abs(sy - 1) > 0.0001) ctx.scale(sx, sy);
    ctx.drawImage(source, -w * 0.5, -h * 0.5, w, h);
    ctx.restore();
    return canvas;
  }

  canvas.width = layout.tileW;
  canvas.height = layout.tileH;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) return canvas;
  ctx.clearRect(0, 0, layout.tileW, layout.tileH);
  drawCustomFrameIntoCell(ctx, frame, 0, 0, layout.tileW, layout.tileH, settings);
  return canvas;
}

function slugifySheetName(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'custom_sprite_sheet'
  );
}

export function buildCustomAtlasJson(
  frames: CustomSpriteFrame[],
  settings: CustomSheetSettings
): string {
  const layout = resolveCustomSheetLayout(frames, settings);
  const slug = slugifySheetName(settings.sheetName);
  const durationMs = Math.round(1000 / Math.max(1, settings.fps));

  const frameEntries: Record<
    string,
    {
      frame: { x: number; y: number; w: number; h: number };
      rotated: boolean;
      trimmed: boolean;
      spriteSourceSize: { x: number; y: number; w: number; h: number };
      sourceSize: { w: number; h: number };
      duration: number;
      sourceFile: string;
    }
  > = {};

  frames.forEach((frame, i) => {
    const col = i % layout.cols;
    const row = Math.floor(i / layout.cols);
    const x = layout.margin + col * (layout.tileW + layout.padding);
    const y = layout.margin + row * (layout.tileH + layout.padding);
    const key = `${slug}_${String(i).padStart(3, '0')}.png`;
    frameEntries[key] = {
      frame: { x, y, w: layout.tileW, h: layout.tileH },
      rotated: false,
      trimmed: false,
      spriteSourceSize: { x: 0, y: 0, w: layout.tileW, h: layout.tileH },
      sourceSize: { w: layout.tileW, h: layout.tileH },
      duration: durationMs,
      sourceFile: frame.name,
    };
  });

  const payload = {
    frames: frameEntries,
    meta: {
      app: 'Atelier FX',
      version: '1.1',
      creator: 'SomFx',
      image: `${slug}_${layout.tileW}x${layout.tileH}_${layout.cols}x${layout.rows}.png`,
      format: 'RGBA8888',
      size: { w: layout.sheetW, h: layout.sheetH },
      scale: '1',
      fps: settings.fps,
      frameCount: frames.length,
      tileSize: { w: layout.tileW, h: layout.tileH },
      grid: { cols: layout.cols, rows: layout.rows, padding: layout.padding, margin: layout.margin },
    },
  };

  return JSON.stringify(payload, null, 2);
}

export function loadImageFileAsSpriteFrame(file: File): Promise<CustomSpriteFrame> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      resolve({
        id: `usr-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name: file.name,
        src: objectUrl,
        width: img.naturalWidth || img.width || 128,
        height: img.naturalHeight || img.height || 128,
        flipX: false,
        img,
      });
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error(`Failed to decode image "${file.name}"`));
    };
    img.src = objectUrl;
  });
}

export function loadDataUrlAsSpriteFrame(
  dataUrl: string,
  name: string,
  flipX = false,
  adjustments?: Partial<SpriteAdjustments>
): Promise<CustomSpriteFrame> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      resolve({
        id: `fx-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        name,
        src: dataUrl,
        width: img.naturalWidth || img.width || 128,
        height: img.naturalHeight || img.height || 128,
        flipX,
        img,
        ...(adjustments ? { adjustments: { ...adjustments } } : {}),
      });
    };
    img.onerror = () => reject(new Error(`Failed to load frame "${name}"`));
    img.src = dataUrl;
  });
}

export function computeSliceGrid(
  sheetWidth: number,
  sheetHeight: number,
  options: SpriteSheetSliceOptions
): {
  cols: number;
  rows: number;
  cellW: number;
  cellH: number;
  rects: SliceCellRect[];
} {
  const marginX = Math.max(0, Math.round(options.marginX));
  const marginY = Math.max(0, Math.round(options.marginY));
  const paddingX = Math.max(0, Math.round(options.paddingX));
  const paddingY = Math.max(0, Math.round(options.paddingY));

  const usableW = Math.max(1, sheetWidth - marginX * 2);
  const usableH = Math.max(1, sheetHeight - marginY * 2);

  let cols = 1;
  let rows = 1;
  let cellW = usableW;
  let cellH = usableH;

  if (options.mode === 'grid') {
    cols = clampInt(options.cols, 1, 64);
    rows = clampInt(options.rows, 1, 64);
    cellW = Math.max(1, Math.floor((usableW - Math.max(0, cols - 1) * paddingX) / cols));
    cellH = Math.max(1, Math.floor((usableH - Math.max(0, rows - 1) * paddingY) / rows));
  } else {
    cellW = clampInt(options.tileWidth, 4, sheetWidth);
    cellH = clampInt(options.tileHeight, 4, sheetHeight);
    cols = Math.max(1, Math.min(64, Math.floor((usableW + paddingX) / (cellW + paddingX))));
    rows = Math.max(1, Math.min(64, Math.floor((usableH + paddingY) / (cellH + paddingY))));
  }

  const rects: SliceCellRect[] = [];
  if (options.order === 'row-major') {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = marginX + c * (cellW + paddingX);
        const y = marginY + r * (cellH + paddingY);
        if (x + cellW <= sheetWidth + 1 && y + cellH <= sheetHeight + 1) {
          rects.push({ x, y, w: cellW, h: cellH, col: c, row: r });
        }
      }
    }
  } else {
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const x = marginX + c * (cellW + paddingX);
        const y = marginY + r * (cellH + paddingY);
        if (x + cellW <= sheetWidth + 1 && y + cellH <= sheetHeight + 1) {
          rects.push({ x, y, w: cellW, h: cellH, col: c, row: r });
        }
      }
    }
  }

  return { cols, rows, cellW, cellH, rects };
}

export function detectCellEmptyMap(
  img: HTMLImageElement,
  rects: SliceCellRect[]
): boolean[] {
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (w <= 0 || h <= 0) return rects.map(() => false);

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return rects.map(() => false);
  ctx.drawImage(img, 0, 0);

  let data: Uint8ClampedArray;
  try {
    data = ctx.getImageData(0, 0, w, h).data;
  } catch {
    return rects.map(() => false);
  }

  return rects.map((rect) => {
    const startX = Math.max(0, Math.floor(rect.x));
    const startY = Math.max(0, Math.floor(rect.y));
    const endX = Math.min(w, Math.floor(rect.x + rect.w));
    const endY = Math.min(h, Math.floor(rect.y + rect.h));
    // Sample every pixel (or stride 2 for huge tiles) to check for any visible alpha
    const stride = rect.w * rect.h > 256 * 256 ? 2 : 1;
    for (let y = startY; y < endY; y += stride) {
      const rowOff = y * w * 4;
      for (let x = startX; x < endX; x += stride) {
        if (data[rowOff + x * 4 + 3] > 6) {
          return false;
        }
      }
    }
    return true;
  });
}

export async function sliceSpriteSheetImage(
  img: HTMLImageElement,
  sourceName: string,
  options: SpriteSheetSliceOptions
): Promise<CustomSpriteFrame[]> {
  const sheetW = img.naturalWidth || img.width;
  const sheetH = img.naturalHeight || img.height;
  const { rects } = computeSliceGrid(sheetW, sheetH, options);
  const emptyMap = options.skipEmpty ? detectCellEmptyMap(img, rects) : rects.map(() => false);

  const baseName = slugifySheetName(sourceName.replace(/\.[^.]+$/, ''));
  const cellCanvas = document.createElement('canvas');
  const cellCtx = cellCanvas.getContext('2d');
  if (!cellCtx) return [];

  const promises: Promise<CustomSpriteFrame>[] = [];
  let frameIndex = 1;

  for (let i = 0; i < rects.length; i++) {
    if (options.skipEmpty && emptyMap[i]) continue;
    const rect = rects[i];
    cellCanvas.width = rect.w;
    cellCanvas.height = rect.h;
    cellCtx.clearRect(0, 0, rect.w, rect.h);
    cellCtx.drawImage(img, rect.x, rect.y, rect.w, rect.h, 0, 0, rect.w, rect.h);
    const dataUrl = cellCanvas.toDataURL('image/png');
    const frameName = `${baseName}_${String(frameIndex).padStart(3, '0')}.png`;
    frameIndex++;
    promises.push(loadDataUrlAsSpriteFrame(dataUrl, frameName));
  }

  return Promise.all(promises);
}

export function serializeFrameToSavedData(frame: CustomSpriteFrame): SavedSpriteFrameData {
  if (frame.src.startsWith('data:image/')) {
    return {
      name: frame.name,
      dataUrl: frame.src,
      width: frame.width,
      height: frame.height,
      flipX: frame.flipX,
      ...(frame.adjustments ? { adjustments: { ...frame.adjustments } } : {}),
    };
  }
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, frame.width);
  canvas.height = Math.max(1, frame.height);
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.drawImage(frame.img, 0, 0, canvas.width, canvas.height);
  }
  return {
    name: frame.name,
    dataUrl: canvas.toDataURL('image/png'),
    width: frame.width,
    height: frame.height,
    flipX: frame.flipX,
    ...(frame.adjustments ? { adjustments: { ...frame.adjustments } } : {}),
  };
}

export function createPresetThumbnail(
  frames: CustomSpriteFrame[],
  settings?: CustomSheetSettings
): string {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx || frames.length === 0) return '';

  // Pick a visually rich representative frame (roughly 25% into the sequence, or first frame)
  const sample = frames[Math.min(frames.length - 1, Math.floor(frames.length * 0.25))];
  if (settings) {
    drawCustomFrameIntoCell(ctx, sample, 4, 4, size - 8, size - 8, {
      ...settings,
      fitMode: 'contain',
      alignY: 'center',
    });
    return canvas.toDataURL('image/png');
  }

  const scale = Math.min(
    (size - 8) / Math.max(1, sample.width),
    (size - 8) / Math.max(1, sample.height)
  );
  const dw = sample.width * scale;
  const dh = sample.height * scale;
  const dx = (size - dw) * 0.5;
  const dy = (size - dh) * 0.5;

  ctx.save();
  if (sample.flipX) {
    ctx.translate(dx + dw * 0.5, dy + dh * 0.5);
    ctx.scale(-1, 1);
    ctx.drawImage(sample.img, -dw * 0.5, -dh * 0.5, dw, dh);
  } else {
    ctx.drawImage(sample.img, dx, dy, dw, dh);
  }
  ctx.restore();

  return canvas.toDataURL('image/png');
}
