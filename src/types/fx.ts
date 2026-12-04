export type FxCategory = 'dust' | 'explosion' | 'fire' | 'splash' | 'smoke';

export type EmissionMode = 'burst' | 'continuous' | 'radial' | 'cone';

export type ParticleShape =
  | 'toon-blob'
  | 'flame-tongue'
  | 'liquid-tendril'
  | 'wind-ribbon'
  | 'spark-streak'
  | 'soft-orb'
  | 'hard-circle'
  | 'pixel-square'
  | 'ring-wave'
  | 'starburst';

export type ShadingStyle = 'stylized' | 'smooth' | 'additive';

export type OpacityCurve = 'fade-out' | 'bell' | 'sharp-pop' | 'steady';

export type OutlineMode = 'none' | 'dark-ink' | 'bright-rim';

export type BackdropMode = 'checker-dark' | 'checker-light' | 'slate' | 'charcoal' | 'ivory';

export type WorkspaceView = 'emitter' | 'sheet' | 'strip' | 'input';

export interface SpriteAdjustments {
  // Color Grading
  tintColor: string;
  tintStrength: number; // 0 to 100 (%)
  brightness: number; // 0 to 200 (%, default 100)
  contrast: number; // 0 to 200 (%, default 100)
  hue: number; // -180 to 180 (deg, default 0)
  saturation: number; // 0 to 250 (%, default 100)
  opacity: number; // 0 to 100 (%, default 100)

  // Transform
  scaleX: number; // 0.1 to 3.0 (default 1)
  scaleY: number; // 0.1 to 3.0 (default 1)
  lockScale: boolean; // true = uniform scaling
  rotation: number; // -180 to 180 (deg, default 0)
  offsetX: number; // -100 to 100 (% of cell width, default 0)
  offsetY: number; // -100 to 100 (% of cell height, default 0)
  flipY: boolean; // default false
}

export interface CustomSpriteFrame {
  id: string;
  name: string;
  src: string;
  width: number;
  height: number;
  flipX: boolean;
  img: HTMLImageElement;
  adjustments?: Partial<SpriteAdjustments>;
}

export type SpriteFitMode = 'contain' | 'cover' | 'center' | 'stretch';
export type SpriteAlignY = 'center' | 'bottom' | 'top';

export interface CustomSheetSettings {
  sheetName: string;
  autoSize: boolean;
  tileWidth: number;
  tileHeight: number;
  fitMode: SpriteFitMode;
  alignY: SpriteAlignY;
  columns: number; // 0 = auto square
  padding: number;
  margin: number;
  fps: number;
  crispPixels: boolean;
  adjustments: SpriteAdjustments;
}

export interface SavedSpriteFrameData {
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  flipX: boolean;
  adjustments?: Partial<SpriteAdjustments>;
}

export interface CustomSpritePreset {
  id: string;
  name: string;
  category: FxCategory;
  createdAt: number;
  thumbnailDataUrl: string;
  frameCount: number;
  tileWidth: number;
  tileHeight: number;
  settings: CustomSheetSettings;
  frames: SavedSpriteFrameData[];
}

export type SliceMode = 'grid' | 'size';
export type SliceOrder = 'row-major' | 'col-major';

export interface SpriteSheetSliceOptions {
  mode: SliceMode;
  cols: number;
  rows: number;
  tileWidth: number;
  tileHeight: number;
  marginX: number;
  marginY: number;
  paddingX: number;
  paddingY: number;
  order: SliceOrder;
  skipEmpty: boolean;
}

export interface FxParameters {
  // Emitter
  emissionMode: EmissionMode;
  particleCount: number;
  spawnRadius: number;
  originY: number; // 0.15 to 0.90 (normalized height inside frame)
  spawnWindow: number; // 0 to 0.6
  seed: number;

  // Physics
  speedMin: number;
  speedMax: number;
  directionAngle: number; // degrees (-180 to 180, -90 is up)
  spreadAngle: number; // degrees (0 to 360)
  gravity: number; // px/s^2 (-400 to 600)
  drag: number; // 0 to 0.25
  turbulence: number; // 0 to 160
  sizeStart: number; // px
  sizeEnd: number; // px
  stretch: number; // 0 to 2.5
  rotationSpeed: number; // deg/s
  erosion: number; // 0 to 1 (carves stylized wisps/holes as particles age)

  // Look & Hand-Drawn Cel Shading
  shape: ParticleShape;
  shading: ShadingStyle;
  celBands: number; // 2, 3, or 4 tonal bands in stylized mode
  cohesion: number; // 0 to 1 (how smoothly overlapping particles fuse into unified silhouettes)
  lightAngle: number; // -180 to 180 degrees for cel directional shading
  handDrawn: number; // 0 to 1 organic contour wobble & variable-weight brush feel
  lineBoil: number; // 0 to 1 frame-by-frame traditional animation boil
  innerInk: number; // 0 to 1 internal hand-inked fold lines on cel transitions
  sketchGrain: number; // 0 to 1 dry-brush paper tooth & subtle shadow hatching
  glowIntensity: number; // 0 to 1 outer bloom
  smokeAfterburn: number; // 0 to 1 transitions late explosion frames into fire-lit dark smoke

  // Colors & Opacity
  colorStart: string; // Core / Highlight
  colorMid: string; // Body / Mid
  colorEnd: string; // Outer / Shadow
  opacity: number; // 0.1 to 1.0
  opacityCurve: OpacityCurve;
  outlineMode: OutlineMode;
  outlineWidth: number; // 1 to 4
  outlineColor: string;
  pixelSize: number; // 1 = smooth, 2..6 = pixel art quantization

  // Secondary Accents
  flashEnabled: boolean;
  flashSize: number;
  flashColor: string;
  ringEnabled: boolean;
  ringCount: number; // 1 to 3 concentric ripples
  ringMaxRadius: number;
  ringWidth: number;
  ringColor: string;
  arcsEnabled: boolean; // Curved sakuga slash / shockwave crescents
  arcCount: number; // 1 to 6
  arcRadius: number;
  arcColor: string;
  sparksEnabled: boolean;
  sparkCount: number;
  sparkColor: string;

  // Sheet & Timing
  frameCount: number; // 4..36
  frameSize: number; // 64, 96, 128, 256
  fps: number; // 6..60
  columns: number; // 0 = auto square
  padding: number; // 0..8 px
}

export interface FxPreset {
  id: string;
  name: string;
  category: FxCategory;
  description: string;
  isCustom?: boolean;
  params: FxParameters;
}
