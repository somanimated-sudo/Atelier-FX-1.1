import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Bookmark,
  BookmarkPlus,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  FileArchive,
  FileJson,
  Film,
  FlipHorizontal2,
  FlipVertical2,
  FolderOpen,
  Grid2x2,
  GripVertical,
  ImageDown,
  ImagePlus,
  Layers,
  Link2,
  Move,
  Palette,
  Pause,
  Play,
  Plus,
  PlusSquare,
  Redo2,
  RotateCcw,
  Scissors,
  Sparkles,
  Trash2,
  Undo2,
  Unlink2,
  Upload,
} from 'lucide-react';
import {
  bakeCustomSpriteSheet,
  DEFAULT_SPRITE_ADJUSTMENTS,
  drawCustomFrameIntoCell,
  normalizeAdjustments,
  resolveCustomSheetLayout,
  SplitExportSizeMode,
} from '../engine/customSheetEngine';
import {
  BackdropMode,
  CustomSheetSettings,
  CustomSpriteFrame,
  CustomSpritePreset,
  FxCategory,
  SpriteAdjustments,
  SpriteAlignY,
  SpriteFitMode,
} from '../types/fx';
import { SpriteSheetSlicerModal } from './SpriteSheetSlicerModal';

interface SpriteInputWorkspaceProps {
  frames: CustomSpriteFrame[];
  settings: CustomSheetSettings;
  savedPresets: CustomSpritePreset[];
  activePresetName: string;
  activeFxFrameCount: number;
  canUndo: boolean;
  canRedo: boolean;
  undoCount: number;
  redoCount: number;
  onUndo: () => void;
  onRedo: () => void;
  onAddFiles: (files: FileList | File[]) => void;
  onImportSlicedFrames: (
    slicedFrames: CustomSpriteFrame[],
    sourceName: string,
    mode: 'replace' | 'append'
  ) => void;
  onImportCurrentFx: () => void;
  onReorderFrames: (fromIndex: number, toIndex: number) => void;
  onReverseFrames: () => void;
  onToggleFlipFrame: (id: string) => void;
  onFlipAllFramesX: () => void;
  onUpdateFrameAdjustments: (id: string, patch: Partial<SpriteAdjustments>) => void;
  onDuplicateFrame: (id: string) => void;
  onRemoveFrame: (id: string) => void;
  onClearFrames: () => void;
  onSaveSpritePreset: (name: string, category: FxCategory) => Promise<void>;
  onLoadSpritePreset: (preset: CustomSpritePreset, mode: 'replace' | 'append') => Promise<void>;
  onDeleteSpritePreset: (id: string) => Promise<void>;
  onUpdateSettings: <K extends keyof CustomSheetSettings>(
    key: K,
    value: CustomSheetSettings[K]
  ) => void;
  onBatchSettings: (patch: Partial<CustomSheetSettings>) => void;
  onExportSheetPng: () => void;
  onExportStripPng: () => void;
  onExportSplitZip: (sizeMode: SplitExportSizeMode, includeAlphaMasks: boolean) => Promise<void>;
  onExportSingleFramePng: (index: number, sizeMode: SplitExportSizeMode) => void;
  onExportAtlasJson: () => void;
  onCopyAtlasJson: () => Promise<boolean>;
}

type PreviewSubView = 'sheet' | 'animate';
type LeftSidebarTab = 'frames' | 'presets';
type RightInspectorTab = 'color' | 'transform' | 'pack';
type EditScope = 'all' | 'frame';

const TINT_SWATCHES: { label: string; color: string }[] = [
  { label: 'Amber Fire', color: '#ff9e2c' },
  { label: 'Ember Red', color: '#ef4444' },
  { label: 'Plasma Cyan', color: '#38bdf8' },
  { label: 'Arcane Violet', color: '#a855f7' },
  { label: 'Toxic Green', color: '#84cc16' },
  { label: 'Frost Blue', color: '#60a5fa' },
  { label: 'Dust Sand', color: '#d6c3a5' },
  { label: 'Smoke Ash', color: '#cbd5e1' },
];

const QUICK_SCALES = [0.5, 0.75, 1, 1.25, 1.5, 2];
const QUICK_ANGLES = [-90, -45, 0, 45, 90, 180];

const BACKDROP_OPTIONS: { id: BackdropMode; label: string }[] = [
  { id: 'checker-dark', label: 'Dark Grid' },
  { id: 'checker-light', label: 'Light Grid' },
  { id: 'charcoal', label: 'Charcoal' },
  { id: 'slate', label: 'Slate' },
  { id: 'ivory', label: 'Ivory' },
];

const CATEGORY_OPTIONS: { id: FxCategory; label: string }[] = [
  { id: 'dust', label: 'Dust' },
  { id: 'explosion', label: 'Explosion' },
  { id: 'fire', label: 'Fire' },
  { id: 'splash', label: 'Splash' },
  { id: 'smoke', label: 'Smoke' },
];

const TILE_PRESETS = [64, 96, 128, 256, 512];

function backdropClass(mode: BackdropMode): string {
  switch (mode) {
    case 'checker-dark':
      return 'checkerboard-dark';
    case 'checker-light':
      return 'checkerboard-light';
    case 'charcoal':
      return 'bg-[#0b0d11]';
    case 'slate':
      return 'bg-[#1f2633]';
    case 'ivory':
      return 'bg-[#f4f2ec]';
  }
}

export function SpriteInputWorkspace({
  frames,
  settings,
  savedPresets,
  activePresetName,
  activeFxFrameCount,
  canUndo,
  canRedo,
  undoCount,
  redoCount,
  onUndo,
  onRedo,
  onAddFiles,
  onImportSlicedFrames,
  onImportCurrentFx,
  onReorderFrames,
  onReverseFrames,
  onToggleFlipFrame,
  onFlipAllFramesX,
  onUpdateFrameAdjustments,
  onDuplicateFrame,
  onRemoveFrame,
  onClearFrames,
  onSaveSpritePreset,
  onLoadSpritePreset,
  onDeleteSpritePreset,
  onUpdateSettings,
  onBatchSettings,
  onExportSheetPng,
  onExportStripPng,
  onExportSplitZip,
  onExportSingleFramePng,
  onExportAtlasJson,
  onCopyAtlasJson,
}: SpriteInputWorkspaceProps) {
  const [sidebarTab, setSidebarTab] = useState<LeftSidebarTab>('frames');
  const [rightTab, setRightTab] = useState<RightInspectorTab>('pack');
  const [editScope, setEditScope] = useState<EditScope>('all');
  const [presetCategoryFilter, setPresetCategoryFilter] = useState<FxCategory | 'all'>('all');
  const [showSaveForm, setShowSaveForm] = useState<boolean>(false);
  const [saveName, setSaveName] = useState<string>('');
  const [saveCategory, setSaveCategory] = useState<FxCategory>('explosion');
  const [isSavingPreset, setIsSavingPreset] = useState<boolean>(false);
  const [isSlicerOpen, setIsSlicerOpen] = useState<boolean>(false);
  const [splitSizeMode, setSplitSizeMode] = useState<SplitExportSizeMode>('packed');
  const [includeAlphaMasks, setIncludeAlphaMasks] = useState<boolean>(false);
  const [isExportingZip, setIsExportingZip] = useState<boolean>(false);

  const [subView, setSubView] = useState<PreviewSubView>('sheet');
  const [backdrop, setBackdrop] = useState<BackdropMode>('checker-dark');
  const [showGuides, setShowGuides] = useState<boolean>(true);
  const [onionSkin, setOnionSkin] = useState<boolean>(false);
  const [selectedIndex, setSelectedIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [isDragOverUpload, setIsDragOverUpload] = useState<boolean>(false);
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);
  const [hoverTile, setHoverTile] = useState<{ index: number; col: number; row: number } | null>(
    null
  );
  const [copiedJson, setCopiedJson] = useState<boolean>(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sheetCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const animCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const animStageRef = useRef<HTMLDivElement | null>(null);
  const [stageBounds, setStageBounds] = useState({ width: 520, height: 420 });

  const layout = useMemo(() => resolveCustomSheetLayout(frames, settings), [frames, settings]);

  const filteredPresets = useMemo(() => {
    if (presetCategoryFilter === 'all') return savedPresets;
    return savedPresets.filter((p) => p.category === presetCategoryFilter);
  }, [savedPresets, presetCategoryFilter]);

  // Keep selectedIndex in range
  useEffect(() => {
    if (frames.length === 0) {
      setSelectedIndex(0);
    } else if (selectedIndex >= frames.length) {
      setSelectedIndex(frames.length - 1);
    }
  }, [frames.length, selectedIndex]);

  // Measure center stage bounds for animation preview sizing
  useEffect(() => {
    const el = animStageRef.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      setStageBounds({
        width: Math.max(220, Math.floor(rect.width)),
        height: Math.max(220, Math.floor(rect.height)),
      });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [subView, frames.length]);

  // Animation playback loop in Animation Preview mode
  useEffect(() => {
    if (subView !== 'animate' || !isPlaying || frames.length <= 1) return;
    let rafId = 0;
    const interval = 1000 / Math.max(2, settings.fps);
    let last = performance.now();
    let acc = 0;

    const tick = (now: number) => {
      const dt = Math.min(100, now - last);
      last = now;
      acc += dt;
      if (acc >= interval) {
        const steps = Math.floor(acc / interval);
        acc -= steps * interval;
        setSelectedIndex((prev) => (prev + steps) % frames.length);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [subView, isPlaying, settings.fps, frames.length]);

  // Render live packed sprite sheet canvas
  useEffect(() => {
    if (subView !== 'sheet' || frames.length === 0) return;
    const canvas = sheetCanvasRef.current;
    if (!canvas) return;
    const { canvas: baked } = bakeCustomSpriteSheet(frames, settings);
    canvas.width = baked.width;
    canvas.height = baked.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(baked, 0, 0);

    if (showGuides) {
      ctx.save();
      const lineW = Math.max(1, Math.round(Math.max(layout.sheetW, layout.sheetH) / 550));
      ctx.lineWidth = lineW;
      const fontSize = Math.max(
        10,
        Math.min(18, Math.round(Math.min(layout.tileW, layout.tileH) * 0.14))
      );
      ctx.font = `600 ${fontSize}px "JetBrains Mono", monospace`;

      frames.forEach((_, idx) => {
        const col = idx % layout.cols;
        const row = Math.floor(idx / layout.cols);
        const x = layout.margin + col * (layout.tileW + layout.padding);
        const y = layout.margin + row * (layout.tileH + layout.padding);
        const isSel = idx === selectedIndex;

        ctx.strokeStyle = isSel ? 'rgba(251, 191, 36, 0.95)' : 'rgba(148, 163, 184, 0.35)';
        ctx.strokeRect(
          x + lineW * 0.5,
          y + lineW * 0.5,
          layout.tileW - lineW,
          layout.tileH - lineW
        );

        const label = String(idx + 1).padStart(2, '0');
        const pad = Math.max(3, Math.round(fontSize * 0.3));
        const textW = ctx.measureText(label).width;
        ctx.fillStyle = isSel ? 'rgba(245, 158, 11, 0.92)' : 'rgba(14, 16, 20, 0.72)';
        ctx.fillRect(x + 2, y + 2, textW + pad * 2, fontSize + pad);
        ctx.fillStyle = isSel ? '#111318' : '#d4d9e3';
        ctx.textBaseline = 'top';
        ctx.fillText(label, x + 2 + pad, y + 2 + pad * 0.45);
      });
      ctx.restore();
    }
  }, [subView, frames, settings, layout, showGuides, selectedIndex]);

  // Render single-frame animation preview canvas
  useEffect(() => {
    if (subView !== 'animate' || frames.length === 0) return;
    const canvas = animCanvasRef.current;
    if (!canvas) return;
    canvas.width = layout.tileW;
    canvas.height = layout.tileH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const safeIdx = Math.min(selectedIndex, frames.length - 1);

    if (onionSkin && frames.length > 1) {
      const prevIdx = (safeIdx - 1 + frames.length) % frames.length;
      ctx.save();
      ctx.globalAlpha = 0.28;
      drawCustomFrameIntoCell(ctx, frames[prevIdx], 0, 0, layout.tileW, layout.tileH, settings);
      ctx.restore();
    }

    drawCustomFrameIntoCell(ctx, frames[safeIdx], 0, 0, layout.tileW, layout.tileH, settings);

    if (showGuides) {
      ctx.save();
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.35)';
      ctx.lineWidth = Math.max(1, Math.round(Math.max(layout.tileW, layout.tileH) / 256));
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(layout.tileW * 0.5, 0);
      ctx.lineTo(layout.tileW * 0.5, layout.tileH);
      ctx.moveTo(0, layout.tileH * 0.5);
      ctx.lineTo(layout.tileW, layout.tileH * 0.5);
      ctx.stroke();
      ctx.restore();
    }
  }, [subView, frames, selectedIndex, layout.tileW, layout.tileH, settings, onionSkin, showGuides]);

  const animDisplayDims = useMemo(() => {
    const maxW = Math.max(160, stageBounds.width - 72);
    const maxH = Math.max(160, stageBounds.height - 72);
    const scale = Math.min(maxW / layout.tileW, maxH / layout.tileH, 4);
    return {
      width: Math.max(64, Math.round(layout.tileW * scale)),
      height: Math.max(64, Math.round(layout.tileH * scale)),
    };
  }, [stageBounds.width, stageBounds.height, layout.tileW, layout.tileH]);

  const handleFileDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOverUpload(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onAddFiles(e.dataTransfer.files);
    }
  };

  const handleSheetCanvasMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = sheetCanvasRef.current;
    if (!canvas || frames.length === 0) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const px = ((e.clientX - rect.left) / rect.width) * layout.sheetW;
    const py = ((e.clientY - rect.top) / rect.height) * layout.sheetH;
    const strideX = layout.tileW + layout.padding;
    const strideY = layout.tileH + layout.padding;
    const col = Math.floor((px - layout.margin) / strideX);
    const row = Math.floor((py - layout.margin) / strideY);
    if (col >= 0 && col < layout.cols && row >= 0 && row < layout.rows) {
      const idx = row * layout.cols + col;
      if (idx >= 0 && idx < frames.length) {
        setHoverTile({ index: idx, col, row });
        return;
      }
    }
    setHoverTile(null);
  };

  const handleSheetCanvasClick = () => {
    if (hoverTile && hoverTile.index < frames.length) {
      setSelectedIndex(hoverTile.index);
    }
  };

  const handleCopyJsonClick = async () => {
    const ok = await onCopyAtlasJson();
    if (ok) {
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1800);
    }
  };

  const handleOpenSaveForm = () => {
    if (!saveName.trim()) {
      const cleaned = settings.sheetName
        .replace(/_sheet$/i, '')
        .replace(/[_-]+/g, ' ')
        .trim();
      setSaveName(cleaned ? cleaned.replace(/\b\w/g, (ch) => ch.toUpperCase()) : 'Custom Sprite Set');
    }
    setShowSaveForm((prev) => !prev);
  };

  const handleSubmitSavePreset = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = saveName.trim();
    if (!trimmed || frames.length === 0 || isSavingPreset) return;
    setIsSavingPreset(true);
    try {
      await onSaveSpritePreset(trimmed, saveCategory);
      setShowSaveForm(false);
      setSaveName('');
    } finally {
      setIsSavingPreset(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:flex-row lg:overflow-hidden">
      {/* Hidden multi-file picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/webp,image/jpeg,image/gif,image/svg+xml"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onAddFiles(e.target.files);
            e.target.value = '';
          }
        }}
      />

      {/* LEFT SIDEBAR: Sprite Frames & Saved Sprite Presets */}
      <aside className="relative z-10 w-full lg:w-[288px] xl:w-[312px] shrink-0 border-b lg:border-b-0 lg:border-r border-[#222630] bg-[#12151b] flex flex-col min-h-0">
        {/* Sidebar Mode Tabs */}
        <div className="grid grid-cols-2 border-b border-[#222630] shrink-0">
          <button
            type="button"
            onClick={() => setSidebarTab('frames')}
            className={`py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
              sidebarTab === 'frames'
                ? 'border-amber-400 text-[#f8fafc] bg-[#161a22]'
                : 'border-transparent text-[#8e96a6] hover:text-[#d4d9e3]'
            }`}
          >
            <span>Frames</span>
            <span className="font-mono text-[11px] tabular-nums text-[#7c8497]">
              ({frames.length})
            </span>
          </button>
          <button
            type="button"
            onClick={() => setSidebarTab('presets')}
            className={`py-2.5 text-xs font-semibold flex items-center justify-center gap-1.5 border-b-2 transition-colors cursor-pointer ${
              sidebarTab === 'presets'
                ? 'border-amber-400 text-[#f8fafc] bg-[#161a22]'
                : 'border-transparent text-[#8e96a6] hover:text-[#d4d9e3]'
            }`}
          >
            <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Presets</span>
            <span className="font-mono text-[11px] tabular-nums text-[#7c8497]">
              ({savedPresets.length})
            </span>
          </button>
        </div>

        {/* Save Current Sprites as Preset Form */}
        {showSaveForm && frames.length > 0 && (
          <form
            onSubmit={handleSubmitSavePreset}
            className="p-3 border-b border-[#222630] bg-[#151923] space-y-2 shrink-0"
          >
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-300">
                Save {frames.length} {frames.length === 1 ? 'Sprite' : 'Sprites'} to Presets
              </span>
              <button
                type="button"
                onClick={() => setShowSaveForm(false)}
                className="text-[11px] text-[#8e96a6] hover:text-[#f1f3f7] cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <input
              type="text"
              value={saveName}
              onChange={(e) => setSaveName(e.target.value)}
              placeholder="Preset name (e.g. Ink Slash)"
              required
              className="w-full px-2.5 py-1.5 text-xs rounded bg-[#101319] border border-[#2a3140] text-[#f1f3f7] focus:outline-none focus:border-amber-400"
            />
            <div className="flex items-center gap-2">
              <select
                aria-label="Preset category"
                value={saveCategory}
                onChange={(e) => setSaveCategory(e.target.value as FxCategory)}
                className="flex-1 px-2 py-1.5 text-xs rounded bg-[#101319] border border-[#2a3140] text-[#d4d9e3] focus:outline-none focus:border-amber-400 cursor-pointer"
              >
                {CATEGORY_OPTIONS.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={!saveName.trim() || isSavingPreset}
                className="px-3 py-1.5 rounded text-xs font-semibold bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-[#111318] transition-colors cursor-pointer"
              >
                {isSavingPreset ? 'Saving…' : 'Save'}
              </button>
            </div>
          </form>
        )}

        {sidebarTab === 'frames' ? (
          <>
            {/* Upload Dropzone, Split Sheet, Import Current FX */}
            <div className="p-3 border-b border-[#222630] space-y-2 shrink-0">
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragOverUpload(true);
                }}
                onDragLeave={() => setIsDragOverUpload(false)}
                onDrop={handleFileDrop}
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={`px-3 py-3 rounded-md border border-dashed text-center transition-colors cursor-pointer ${
                  isDragOverUpload
                    ? 'border-amber-400 bg-amber-500/10 text-[#f8fafc]'
                    : 'border-[#2f3544] bg-[#161a22] hover:border-amber-400/60 hover:bg-[#1a1f29] text-[#c5ccd9]'
                }`}
              >
                <Upload className="w-4 h-4 mx-auto mb-1 text-amber-400" aria-hidden="true" />
                <p className="text-xs font-medium text-[#e8eaef]">Add Individual Sprites</p>
                <p className="text-[11px] text-[#7c8497] mt-0.5">
                  Drop or browse PNG, WebP, SVG, JPG
                </p>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setIsSlicerOpen(true)}
                  className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-medium bg-[#1b202b] hover:bg-[#242b3a] text-[#f1f3f7] border border-amber-400/30 transition-colors cursor-pointer"
                >
                  <Scissors className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                  <span className="truncate">Split Sheet</span>
                </button>
                <button
                  type="button"
                  onClick={onImportCurrentFx}
                  className="flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-medium bg-[#1a1f2a] hover:bg-[#232937] text-[#dce2ee] border border-[#282e3b] transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                  <span className="truncate">From FX ({activeFxFrameCount}f)</span>
                </button>
              </div>

              {frames.length > 0 && (
                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={handleOpenSaveForm}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-xs font-medium bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-400/40 transition-colors cursor-pointer"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    Save Preset
                  </button>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={onReverseFrames}
                      title="Reverse frame order"
                      className="p-1.5 rounded bg-[#181c24] hover:bg-[#222836] text-[#9ba3b4] hover:text-[#f1f3f7] transition-colors cursor-pointer"
                    >
                      <ArrowUpDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={onClearFrames}
                      title="Clear all frames"
                      className="p-1.5 rounded bg-[#181c24] hover:bg-red-950/50 text-[#9ba3b4] hover:text-red-300 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Scrollable Frame Stack */}
            <div className="flex-1 min-h-0 overflow-y-auto studio-scroll p-2.5 space-y-1.5">
              {frames.length === 0 ? (
                <div className="py-10 px-4 text-center">
                  <p className="text-xs text-[#7c8497] leading-relaxed">
                    Add individual images, split an existing sprite sheet, or load a saved sprite preset.
                  </p>
                </div>
              ) : (
                frames.map((frame, index) => {
                  const isSelected = index === selectedIndex;
                  const isDropTarget = dragOverIndex === index && draggedIndex !== index;
                  return (
                    <div
                      key={frame.id}
                      draggable
                      onDragStart={() => setDraggedIndex(index)}
                      onDragOver={(e) => {
                        e.preventDefault();
                        if (dragOverIndex !== index) setDragOverIndex(index);
                      }}
                      onDragLeave={() => {
                        if (dragOverIndex === index) setDragOverIndex(null);
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        if (draggedIndex !== null && draggedIndex !== index) {
                          onReorderFrames(draggedIndex, index);
                          setSelectedIndex(index);
                        }
                        setDraggedIndex(null);
                        setDragOverIndex(null);
                      }}
                      onDragEnd={() => {
                        setDraggedIndex(null);
                        setDragOverIndex(null);
                      }}
                      onClick={() => setSelectedIndex(index)}
                      className={`group flex items-center gap-2 p-1.5 rounded-md border transition-colors cursor-pointer ${
                        isDropTarget
                          ? 'border-amber-400 bg-amber-500/15'
                          : isSelected
                            ? 'border-amber-400/60 bg-[#1c212c]'
                            : 'border-[#20242e] bg-[#151820] hover:border-[#2e3444] hover:bg-[#191d27]'
                      }`}
                    >
                      <GripVertical
                        className="w-3.5 h-3.5 text-[#586074] shrink-0 cursor-grab"
                        aria-hidden="true"
                      />

                      <span className="font-mono text-[10px] tabular-nums text-[#7c8497] w-5 shrink-0">
                        {String(index + 1).padStart(2, '0')}
                      </span>

                      <div className="w-10 h-10 rounded checkerboard-dark border border-[#262b36] shrink-0 overflow-hidden flex items-center justify-center">
                        <img
                          src={frame.src}
                          alt={frame.name}
                          className="max-w-full max-h-full object-contain pointer-events-none"
                          style={{ transform: frame.flipX ? 'scaleX(-1)' : undefined }}
                        />
                      </div>

                      <div className="min-w-0 flex-1">
                        <p
                          className="text-xs font-medium text-[#e8eaef] truncate"
                          title={frame.name}
                        >
                          {frame.name}
                        </p>
                        <p className="text-[10px] font-mono tabular-nums text-[#7c8497]">
                          {frame.width}×{frame.height}
                          {frame.flipX ? ' · FlipX' : ''}
                        </p>
                      </div>

                      <div
                        className="flex items-center gap-0.5 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          disabled={index === 0}
                          onClick={() => {
                            onReorderFrames(index, index - 1);
                            setSelectedIndex(index - 1);
                          }}
                          title="Move up"
                          className="p-1 rounded text-[#7c8497] hover:text-[#f1f3f7] hover:bg-[#252b38] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={index === frames.length - 1}
                          onClick={() => {
                            onReorderFrames(index, index + 1);
                            setSelectedIndex(index + 1);
                          }}
                          title="Move down"
                          className="p-1 rounded text-[#7c8497] hover:text-[#f1f3f7] hover:bg-[#252b38] disabled:opacity-30 cursor-pointer"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleFlipFrame(frame.id)}
                          title="Flip horizontal"
                          className={`p-1 rounded hover:bg-[#252b38] cursor-pointer ${
                            frame.flipX ? 'text-amber-400' : 'text-[#7c8497] hover:text-[#f1f3f7]'
                          }`}
                        >
                          <FlipHorizontal2 className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateFrame(frame.id)}
                          title="Duplicate frame"
                          className="p-1 rounded text-[#7c8497] hover:text-[#f1f3f7] hover:bg-[#252b38] cursor-pointer"
                        >
                          <PlusSquare className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveFrame(frame.id)}
                          title="Remove frame"
                          className="p-1 rounded text-[#7c8497] hover:text-red-300 hover:bg-red-950/50 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        ) : (
          /* SAVED SPRITE PRESETS TAB */
          <>
            <div className="p-3 border-b border-[#222630] space-y-2.5 shrink-0">
              {frames.length > 0 && (
                <button
                  type="button"
                  onClick={handleOpenSaveForm}
                  className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-[#111318] transition-colors cursor-pointer"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" />
                  Save Current ({frames.length}f) as Preset
                </button>
              )}

              {/* Category filter strip */}
              <div className="flex flex-wrap gap-1">
                <button
                  type="button"
                  onClick={() => setPresetCategoryFilter('all')}
                  className={`px-2 py-1 text-[11px] font-medium rounded-sm border transition-colors cursor-pointer ${
                    presetCategoryFilter === 'all'
                      ? 'border-amber-400/70 bg-amber-500/15 text-amber-300'
                      : 'border-[#242936] bg-[#161a22] text-[#8e96a6] hover:text-[#d4d9e3]'
                  }`}
                >
                  All
                </button>
                {CATEGORY_OPTIONS.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setPresetCategoryFilter(cat.id)}
                    className={`px-2 py-1 text-[11px] font-medium rounded-sm border transition-colors cursor-pointer ${
                      presetCategoryFilter === cat.id
                        ? 'border-amber-400/70 bg-amber-500/15 text-amber-300'
                        : 'border-[#242936] bg-[#161a22] text-[#8e96a6] hover:text-[#d4d9e3]'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto studio-scroll p-2.5 space-y-2">
              {filteredPresets.length === 0 ? (
                <div className="py-10 px-4 text-center space-y-2">
                  <FolderOpen
                    className="w-6 h-6 mx-auto text-[#555e72]"
                    aria-hidden="true"
                  />
                  <p className="text-xs text-[#8e96a6] leading-relaxed">
                    {savedPresets.length === 0
                      ? 'No saved sprite presets yet. Upload sprites or split a sheet, then click Save Preset to store them here.'
                      : 'No saved presets in this category.'}
                  </p>
                </div>
              ) : (
                filteredPresets.map((preset) => (
                  <div
                    key={preset.id}
                    className="rounded-md border border-[#222733] bg-[#151820] hover:border-[#323a4c] transition-colors p-2.5 space-y-2"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-12 h-12 rounded checkerboard-dark border border-[#262b36] shrink-0 overflow-hidden flex items-center justify-center">
                        {preset.thumbnailDataUrl ? (
                          <img
                            src={preset.thumbnailDataUrl}
                            alt={preset.name}
                            className="max-w-full max-h-full object-contain"
                          />
                        ) : (
                          <ImagePlus className="w-4 h-4 text-[#586074]" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p
                          className="text-xs font-semibold text-[#f1f3f7] truncate"
                          title={preset.name}
                        >
                          {preset.name}
                        </p>
                        <p className="text-[11px] text-[#8e96a6] capitalize mt-0.5">
                          {preset.category}
                        </p>
                        <p className="text-[10px] font-mono tabular-nums text-[#6d7588]">
                          {preset.frameCount} {preset.frameCount === 1 ? 'frame' : 'frames'} ·{' '}
                          {preset.tileWidth}×{preset.tileHeight}px
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onLoadSpritePreset(preset, 'replace');
                          setSidebarTab('frames');
                        }}
                        className="flex-1 py-1.5 px-2 rounded text-[11px] font-semibold bg-[#202634] hover:bg-[#2a3244] text-[#f1f3f7] border border-[#2d3547] transition-colors cursor-pointer"
                      >
                        Load Preset
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onLoadSpritePreset(preset, 'append');
                          setSidebarTab('frames');
                        }}
                        title="Append these sprites to current frame list"
                        className="inline-flex items-center gap-1 py-1.5 px-2 rounded text-[11px] font-medium bg-[#181c25] hover:bg-[#222836] text-[#c5ccd9] border border-[#262c3a] transition-colors cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                        Append
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteSpritePreset(preset.id)}
                        title="Delete preset"
                        className="p-1.5 rounded bg-[#181c25] hover:bg-red-950/50 text-[#7c8497] hover:text-red-300 border border-[#262c3a] transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </aside>

      {/* CENTER STAGE: Live Custom Sheet & Animation Preview */}
      <main className="relative z-0 flex-1 min-w-0 min-h-0 flex flex-col bg-[#0e1014] overflow-hidden">
        {/* Stage Toolbar */}
        <div className="shrink-0 border-b border-[#222630] bg-[#12151b]/90 px-4 py-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-md border border-[#262b36] bg-[#161a22] p-0.5">
              <button
                type="button"
                onClick={() => setSubView('sheet')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                  subView === 'sheet'
                    ? 'bg-[#252b38] text-[#f8fafc]'
                    : 'text-[#8e96a6] hover:text-[#d4d9e3]'
                }`}
              >
                <Grid2x2 className="w-3.5 h-3.5" />
                Sheet Preview
              </button>
              <button
                type="button"
                onClick={() => setSubView('animate')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
                  subView === 'animate'
                    ? 'bg-[#252b38] text-[#f8fafc]'
                    : 'text-[#8e96a6] hover:text-[#d4d9e3]'
                }`}
              >
                <Film className="w-3.5 h-3.5" />
                Animation Preview
              </button>
            </div>

            {subView === 'animate' && frames.length > 0 && (
              <div className="flex items-center gap-1 ml-1">
                <button
                  type="button"
                  onClick={() => setIsPlaying((p) => !p)}
                  className="p-1.5 rounded bg-[#1b202b] hover:bg-[#252b38] text-[#e8eaef] cursor-pointer"
                  title={isPlaying ? 'Pause' : 'Play'}
                >
                  {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setSelectedIndex((prev) => (prev - 1 + frames.length) % frames.length);
                  }}
                  className="p-1.5 rounded bg-[#1b202b] hover:bg-[#252b38] text-[#b4bccb] cursor-pointer"
                  title="Previous frame"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setIsPlaying(false);
                    setSelectedIndex((prev) => (prev + 1) % frames.length);
                  }}
                  className="p-1.5 rounded bg-[#1b202b] hover:bg-[#252b38] text-[#b4bccb] cursor-pointer"
                  title="Next frame"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedIndex(0);
                    setIsPlaying(true);
                  }}
                  className="p-1.5 rounded bg-[#1b202b] hover:bg-[#252b38] text-[#b4bccb] cursor-pointer"
                  title="Restart"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                <span className="ml-1.5 font-mono text-xs tabular-nums text-[#9ba3b4]">
                  {String(selectedIndex + 1).padStart(2, '0')} /{' '}
                  {String(frames.length).padStart(2, '0')}
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            {subView === 'animate' && (
              <button
                type="button"
                onClick={() => setOnionSkin((o) => !o)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border transition-colors cursor-pointer ${
                  onionSkin
                    ? 'border-amber-400/60 bg-amber-500/15 text-amber-300'
                    : 'border-[#262b36] bg-[#161a22] text-[#8e96a6] hover:text-[#d4d9e3]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                Onion Skin
              </button>
            )}

            <button
              type="button"
              onClick={() => setShowGuides((g) => !g)}
              className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors cursor-pointer ${
                showGuides
                  ? 'border-amber-400/60 bg-amber-500/15 text-amber-300'
                  : 'border-[#262b36] bg-[#161a22] text-[#8e96a6] hover:text-[#d4d9e3]'
              }`}
            >
              Guides
            </button>

            <select
              aria-label="Preview backdrop"
              value={backdrop}
              onChange={(e) => setBackdrop(e.target.value as BackdropMode)}
              className="px-2.5 py-1 text-xs font-medium rounded bg-[#161a22] border border-[#262b36] text-[#c9d0dd] focus:outline-none focus:border-amber-400 cursor-pointer"
            >
              {BACKDROP_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Center Canvas Area */}
        <div
          ref={animStageRef}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragOverUpload(true);
          }}
          onDragLeave={() => setIsDragOverUpload(false)}
          onDrop={handleFileDrop}
          className="flex-1 min-h-0 overflow-auto studio-scroll flex items-center justify-center p-6"
        >
          {frames.length === 0 ? (
            <div className="max-w-lg w-full rounded-lg border border-[#242936] bg-[#12151b] p-8 text-center">
              <div className="w-11 h-11 rounded-md bg-amber-500/10 border border-amber-400/30 flex items-center justify-center mx-auto mb-4">
                <ImagePlus className="w-5 h-5 text-amber-400" aria-hidden="true" />
              </div>
              <h3 className="font-display text-base font-semibold text-[#f1f3f7]">
                Build or Split Custom Sprite Sheets
              </h3>
              <p className="text-xs text-[#8e96a6] mt-2 leading-relaxed">
                Upload individual sprite frames, split an existing sprite sheet into separate images, or save your custom sprites as reusable presets.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-[#111318] transition-colors cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload Sprites
                </button>
                <button
                  type="button"
                  onClick={() => setIsSlicerOpen(true)}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-semibold bg-[#1d2330] hover:bg-[#273042] text-[#f1f3f7] border border-amber-400/35 transition-colors cursor-pointer"
                >
                  <Scissors className="w-3.5 h-3.5 text-amber-400" />
                  Split Sprite Sheet
                </button>
                <button
                  type="button"
                  onClick={onImportCurrentFx}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md text-xs font-medium bg-[#1a1f2a] hover:bg-[#232937] text-[#e8eaef] border border-[#2a3140] transition-colors cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  Import &ldquo;{activePresetName}&rdquo;
                </button>
              </div>
              {savedPresets.length > 0 && (
                <button
                  type="button"
                  onClick={() => setSidebarTab('presets')}
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-medium text-amber-400 hover:text-amber-300 cursor-pointer"
                >
                  <Bookmark className="w-3.5 h-3.5" />
                  Browse {savedPresets.length} saved sprite{' '}
                  {savedPresets.length === 1 ? 'preset' : 'presets'}
                </button>
              )}
            </div>
          ) : subView === 'sheet' ? (
            <div className="flex flex-col items-center gap-3 max-w-full">
              <div
                className={`rounded-md border border-[#262b36] p-3 shadow-2xl ${backdropClass(backdrop)}`}
              >
                <canvas
                  ref={sheetCanvasRef}
                  onMouseMove={handleSheetCanvasMove}
                  onMouseLeave={() => setHoverTile(null)}
                  onClick={handleSheetCanvasClick}
                  style={{
                    maxWidth: 'min(100%, 720px)',
                    maxHeight: 'calc(100vh - 280px)',
                    width: 'auto',
                    height: 'auto',
                    aspectRatio: `${layout.sheetW} / ${layout.sheetH}`,
                    imageRendering: settings.crispPixels ? 'pixelated' : 'auto',
                  }}
                  className="block cursor-pointer"
                />
              </div>
              <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] font-mono tabular-nums text-[#8e96a6]">
                <span>
                  Sheet: {layout.sheetW}×{layout.sheetH} px
                </span>
                <span>
                  Tile: {layout.tileW}×{layout.tileH} px
                </span>
                <span>
                  Grid: {layout.cols}×{layout.rows}
                </span>
                {hoverTile ? (
                  <span className="text-amber-300">
                    Cell [{hoverTile.col}, {hoverTile.row}] · Frame{' '}
                    {String(hoverTile.index + 1).padStart(2, '0')} ({frames[hoverTile.index]?.name})
                  </span>
                ) : (
                  <span>Click any cell to select frame</span>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col items-center gap-3">
              <div
                className={`rounded-md border border-[#262b36] p-4 shadow-2xl ${backdropClass(backdrop)}`}
              >
                <canvas
                  ref={animCanvasRef}
                  style={{
                    width: `${animDisplayDims.width}px`,
                    height: `${animDisplayDims.height}px`,
                    imageRendering: settings.crispPixels ? 'pixelated' : 'auto',
                  }}
                  className="block"
                />
              </div>
              <div className="flex items-center gap-4 text-[11px] font-mono tabular-nums text-[#8e96a6]">
                <span>
                  Frame {String(selectedIndex + 1).padStart(2, '0')} /{' '}
                  {String(frames.length).padStart(2, '0')}
                </span>
                <span>{frames[selectedIndex]?.name}</span>
                <span>{settings.fps} FPS</span>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Compact Frame Strip Scrubber */}
        {frames.length > 0 && (
          <div className="shrink-0 border-t border-[#222630] bg-[#12151b] px-4 py-2.5">
            <div className="flex items-center gap-2 overflow-x-auto studio-scroll pb-0.5">
              {frames.map((frame, idx) => {
                const isSel = idx === selectedIndex;
                return (
                  <button
                    key={frame.id}
                    type="button"
                    onClick={() => {
                      setIsPlaying(false);
                      setSelectedIndex(idx);
                    }}
                    className={`relative shrink-0 w-12 h-12 rounded checkerboard-dark border transition-all overflow-hidden flex items-center justify-center cursor-pointer ${
                      isSel
                        ? 'border-amber-400 ring-1 ring-amber-400/50'
                        : 'border-[#252a36] hover:border-[#3e4659]'
                    }`}
                    title={`Frame ${idx + 1}: ${frame.name}`}
                  >
                    <img
                      src={frame.src}
                      alt={frame.name}
                      className="max-w-full max-h-full object-contain pointer-events-none"
                      style={{ transform: frame.flipX ? 'scaleX(-1)' : undefined }}
                    />
                    <span className="absolute bottom-0.5 right-0.5 px-1 text-[9px] font-mono tabular-nums bg-[#0e1014]/85 text-[#dce2ee] rounded-sm">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* RIGHT INSPECTOR: Color, Transform & Pack/Export */}
      <aside className="relative z-10 w-full lg:w-[304px] xl:w-[332px] shrink-0 border-t lg:border-t-0 lg:border-l border-[#222630] bg-[#12151b] flex flex-col min-h-0">
        {/* Inspector Header + 3-Tab Switcher */}
        <div className="px-3.5 pt-3 pb-2.5 border-b border-[#222630] space-y-2.5 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-xs font-semibold uppercase tracking-wider text-[#9ba3b4]">
              Sprite Inspector
            </h2>
            <div className="inline-flex items-center rounded border border-[#262b36] bg-[#0e1014] p-0.5">
              <button
                type="button"
                disabled={!canUndo}
                onClick={onUndo}
                title={canUndo ? `Undo (Ctrl+Z) · ${undoCount}` : 'Nothing to undo'}
                aria-label="Undo sprite parameter change"
                className="p-1 text-[#c6cddb] hover:text-[#f8fafc] hover:bg-[#1e2430] disabled:opacity-30 disabled:hover:bg-transparent disabled:cursor-not-allowed rounded-sm transition-colors cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={!canRedo}
                onClick={onRedo}
                title={canRedo ? `Redo (Ctrl+Shift+Z) · ${redoCount}` : 'Nothing to redo'}
                aria-label="Redo sprite parameter change"
                className="p-1 text-[#c6cddb] hover:text-[#f8fafc] hover:bg-[#1e2430] disabled:opacity-30 disabled:hover:bg-transparent disabled:cursor-not-allowed rounded-sm transition-colors cursor-pointer"
              >
                <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-1 p-1 bg-[#0e1014] border border-[#222630] rounded-md">
            {(
              [
                { id: 'color', label: 'Color', Icon: Palette },
                { id: 'transform', label: 'Transform', Icon: Move },
                { id: 'pack', label: 'Pack & Export', Icon: Grid2x2 },
              ] as { id: RightInspectorTab; label: string; Icon: typeof Palette }[]
            ).map(({ id, label, Icon }) => {
              const active = rightTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => setRightTab(id)}
                  className={`inline-flex items-center justify-center gap-1 py-1.5 px-1.5 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[#222733] text-[#f8fafc]'
                      : 'text-[#8e96a6] hover:text-[#d4d9e3]'
                  }`}
                >
                  <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto studio-scroll p-4 space-y-5">
          {(rightTab === 'color' || rightTab === 'transform') && (() => {
            const safeSelectedIdx = Math.min(selectedIndex, Math.max(0, frames.length - 1));
            const selectedFrame = frames[safeSelectedIdx];
            const activeScope: EditScope = editScope === 'frame' && selectedFrame ? 'frame' : 'all';
            const globalAdj = normalizeAdjustments(settings.adjustments);
            const activeAdj =
              activeScope === 'frame' && selectedFrame
                ? normalizeAdjustments(selectedFrame.adjustments)
                : globalAdj;

            const patchAdj = (patch: Partial<SpriteAdjustments>) => {
              if (activeScope === 'frame' && selectedFrame) {
                onUpdateFrameAdjustments(selectedFrame.id, patch);
              } else {
                onUpdateSettings('adjustments', { ...globalAdj, ...patch });
              }
            };

            const resetColor = () =>
              patchAdj({
                tintColor: DEFAULT_SPRITE_ADJUSTMENTS.tintColor,
                tintStrength: DEFAULT_SPRITE_ADJUSTMENTS.tintStrength,
                brightness: DEFAULT_SPRITE_ADJUSTMENTS.brightness,
                contrast: DEFAULT_SPRITE_ADJUSTMENTS.contrast,
                hue: DEFAULT_SPRITE_ADJUSTMENTS.hue,
                saturation: DEFAULT_SPRITE_ADJUSTMENTS.saturation,
                opacity: DEFAULT_SPRITE_ADJUSTMENTS.opacity,
              });

            const resetTransform = () =>
              patchAdj({
                scaleX: DEFAULT_SPRITE_ADJUSTMENTS.scaleX,
                scaleY: DEFAULT_SPRITE_ADJUSTMENTS.scaleY,
                lockScale: DEFAULT_SPRITE_ADJUSTMENTS.lockScale,
                rotation: DEFAULT_SPRITE_ADJUSTMENTS.rotation,
                offsetX: DEFAULT_SPRITE_ADJUSTMENTS.offsetX,
                offsetY: DEFAULT_SPRITE_ADJUSTMENTS.offsetY,
                flipY: DEFAULT_SPRITE_ADJUSTMENTS.flipY,
              });

            return (
              <>
                {/* Scope Switcher (All Frames vs Selected Frame) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-[#8e96a6]">Apply To</span>
                    <button
                      type="button"
                      onClick={rightTab === 'color' ? resetColor : resetTransform}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-400 hover:text-amber-300 transition-colors cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      Reset {rightTab === 'color' ? 'Color' : 'Transform'}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setEditScope('all')}
                      className={`py-1.5 px-2 text-xs font-medium rounded border transition-colors cursor-pointer ${
                        activeScope === 'all'
                          ? 'border-amber-400/70 bg-amber-500/15 text-amber-300'
                          : 'border-[#252a36] bg-[#161a22] text-[#9ba3b4] hover:text-[#e8eaef]'
                      }`}
                    >
                      All Frames ({frames.length})
                    </button>
                    <button
                      type="button"
                      disabled={!selectedFrame}
                      onClick={() => setEditScope('frame')}
                      className={`py-1.5 px-2 text-xs font-medium rounded border transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                        activeScope === 'frame'
                          ? 'border-amber-400/70 bg-amber-500/15 text-amber-300'
                          : 'border-[#252a36] bg-[#161a22] text-[#9ba3b4] hover:text-[#e8eaef]'
                      }`}
                    >
                      Frame #{String(safeSelectedIdx + 1).padStart(2, '0')}
                    </button>
                  </div>
                </div>

                {rightTab === 'color' ? (
                  <>
                    {/* Color Tint */}
                    <div className="space-y-3 pt-3 border-t border-[#1e222c]">
                      <span className="block text-xs font-semibold text-[#d4d9e3]">
                        Color Tint
                      </span>

                      <div className="flex items-center gap-2">
                        <input
                          type="color"
                          aria-label="Sprite tint color"
                          value={activeAdj.tintColor}
                          onChange={(e) => {
                            const nextColor = e.target.value;
                            patchAdj({
                              tintColor: nextColor,
                              ...(activeAdj.tintStrength === 0 ? { tintStrength: 65 } : {}),
                            });
                          }}
                          className="w-9 h-8 rounded bg-[#161a22] border border-[#2c3342] p-0.5 cursor-pointer shrink-0"
                        />
                        <input
                          type="text"
                          aria-label="Sprite tint hex"
                          value={activeAdj.tintColor}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (/^#[0-9a-fA-F]{0,6}$/.test(val)) {
                              patchAdj({ tintColor: val });
                            }
                          }}
                          className="flex-1 px-2.5 py-1.5 text-xs font-mono rounded bg-[#161a22] border border-[#282e3c] text-[#f1f3f7] focus:outline-none focus:border-amber-400"
                        />
                      </div>

                      {/* Quick FX Swatches */}
                      <div className="grid grid-cols-8 gap-1.5">
                        {TINT_SWATCHES.map((sw) => {
                          const isCurrent =
                            activeAdj.tintStrength > 0 &&
                            activeAdj.tintColor.toLowerCase() === sw.color.toLowerCase();
                          return (
                            <button
                              key={sw.color}
                              type="button"
                              title={sw.label}
                              onClick={() =>
                                patchAdj({
                                  tintColor: sw.color,
                                  tintStrength: activeAdj.tintStrength > 0 ? activeAdj.tintStrength : 70,
                                })
                              }
                              className={`h-6 rounded-sm border transition-transform hover:scale-105 cursor-pointer ${
                                isCurrent ? 'border-white ring-1 ring-amber-400' : 'border-[#2c3342]'
                              }`}
                              style={{ backgroundColor: sw.color }}
                            />
                          );
                        })}
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#9ba3b4]">Tint Strength</span>
                          <span className="font-mono tabular-nums text-[#e8eaef]">
                            {Math.round(activeAdj.tintStrength)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={activeAdj.tintStrength}
                          onChange={(e) => patchAdj({ tintStrength: Number(e.target.value) })}
                          className="studio-slider"
                        />
                      </div>
                    </div>

                    {/* Brightness, Contrast, Hue, Saturation, Opacity */}
                    <div className="space-y-3.5 pt-3 border-t border-[#1e222c]">
                      <span className="block text-xs font-semibold text-[#d4d9e3]">
                        Tone &amp; Color Adjustments
                      </span>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#9ba3b4]">Brightness</span>
                          <span className="font-mono tabular-nums text-[#e8eaef]">
                            {Math.round(activeAdj.brightness)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={200}
                          step={1}
                          value={activeAdj.brightness}
                          onChange={(e) => patchAdj({ brightness: Number(e.target.value) })}
                          className="studio-slider"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#9ba3b4]">Contrast</span>
                          <span className="font-mono tabular-nums text-[#e8eaef]">
                            {Math.round(activeAdj.contrast)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={200}
                          step={1}
                          value={activeAdj.contrast}
                          onChange={(e) => patchAdj({ contrast: Number(e.target.value) })}
                          className="studio-slider"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#9ba3b4]">Hue Shift</span>
                          <span className="font-mono tabular-nums text-[#e8eaef]">
                            {activeAdj.hue > 0 ? `+${Math.round(activeAdj.hue)}` : Math.round(activeAdj.hue)}°
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-180}
                          max={180}
                          step={1}
                          value={activeAdj.hue}
                          onChange={(e) => patchAdj({ hue: Number(e.target.value) })}
                          className="studio-slider"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#9ba3b4]">Saturation</span>
                          <span className="font-mono tabular-nums text-[#e8eaef]">
                            {Math.round(activeAdj.saturation)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={250}
                          step={1}
                          value={activeAdj.saturation}
                          onChange={(e) => patchAdj({ saturation: Number(e.target.value) })}
                          className="studio-slider"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#9ba3b4]">Opacity (Alpha)</span>
                          <span className="font-mono tabular-nums text-[#e8eaef]">
                            {Math.round(activeAdj.opacity)}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          step={1}
                          value={activeAdj.opacity}
                          onChange={(e) => patchAdj({ opacity: Number(e.target.value) })}
                          className="studio-slider"
                        />
                      </div>
                    </div>
                  </>
                ) : (
                  /* TRANSFORM TAB */
                  <>
                    {/* Scaling */}
                    <div className="space-y-3 pt-3 border-t border-[#1e222c]">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-[#d4d9e3]">Scaling</span>
                        <button
                          type="button"
                          onClick={() => {
                            const nextLock = !activeAdj.lockScale;
                            patchAdj(
                              nextLock
                                ? { lockScale: true, scaleY: activeAdj.scaleX }
                                : { lockScale: false }
                            );
                          }}
                          className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded border transition-colors cursor-pointer ${
                            activeAdj.lockScale
                              ? 'border-amber-400/50 bg-amber-500/15 text-amber-300'
                              : 'border-[#252a36] bg-[#161a22] text-[#8e96a6] hover:text-[#d4d9e3]'
                          }`}
                        >
                          {activeAdj.lockScale ? (
                            <Link2 className="w-3 h-3" />
                          ) : (
                            <Unlink2 className="w-3 h-3" />
                          )}
                          {activeAdj.lockScale ? 'Uniform' : 'Free XY'}
                        </button>
                      </div>

                      {activeAdj.lockScale ? (
                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-[#9ba3b4]">Scale</span>
                            <span className="font-mono tabular-nums text-[#e8eaef]">
                              {Math.round(activeAdj.scaleX * 100)}% ({activeAdj.scaleX.toFixed(2)}×)
                            </span>
                          </div>
                          <input
                            type="range"
                            min={0.1}
                            max={3}
                            step={0.02}
                            value={activeAdj.scaleX}
                            onChange={(e) => {
                              const v = Number(e.target.value);
                              patchAdj({ scaleX: v, scaleY: v });
                            }}
                            className="studio-slider"
                          />
                        </div>
                      ) : (
                        <>
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-[#9ba3b4]">Scale X</span>
                              <span className="font-mono tabular-nums text-[#e8eaef]">
                                {Math.round(activeAdj.scaleX * 100)}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0.1}
                              max={3}
                              step={0.02}
                              value={activeAdj.scaleX}
                              onChange={(e) => patchAdj({ scaleX: Number(e.target.value) })}
                              className="studio-slider"
                            />
                          </div>
                          <div className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="text-[#9ba3b4]">Scale Y</span>
                              <span className="font-mono tabular-nums text-[#e8eaef]">
                                {Math.round(activeAdj.scaleY * 100)}%
                              </span>
                            </div>
                            <input
                              type="range"
                              min={0.1}
                              max={3}
                              step={0.02}
                              value={activeAdj.scaleY}
                              onChange={(e) => patchAdj({ scaleY: Number(e.target.value) })}
                              className="studio-slider"
                            />
                          </div>
                        </>
                      )}

                      <div className="grid grid-cols-6 gap-1">
                        {QUICK_SCALES.map((sc) => {
                          const isCur =
                            Math.abs(activeAdj.scaleX - sc) < 0.01 &&
                            Math.abs(activeAdj.scaleY - sc) < 0.01;
                          return (
                            <button
                              key={sc}
                              type="button"
                              onClick={() => patchAdj({ scaleX: sc, scaleY: sc })}
                              className={`py-1 text-[10px] font-mono tabular-nums rounded border transition-colors cursor-pointer ${
                                isCur
                                  ? 'border-amber-400/70 bg-amber-500/15 text-amber-300'
                                  : 'border-[#252a36] bg-[#161a22] text-[#9ba3b4] hover:text-[#e8eaef]'
                              }`}
                            >
                              {sc}×
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Rotation */}
                    <div className="space-y-3 pt-3 border-t border-[#1e222c]">
                      <span className="block text-xs font-semibold text-[#d4d9e3]">Rotation</span>
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#9ba3b4]">Angle</span>
                          <span className="font-mono tabular-nums text-[#e8eaef]">
                            {activeAdj.rotation > 0
                              ? `+${Math.round(activeAdj.rotation)}`
                              : Math.round(activeAdj.rotation)}
                            °
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-180}
                          max={180}
                          step={1}
                          value={activeAdj.rotation}
                          onChange={(e) => patchAdj({ rotation: Number(e.target.value) })}
                          className="studio-slider"
                        />
                      </div>

                      <div className="grid grid-cols-6 gap-1">
                        {QUICK_ANGLES.map((deg) => (
                          <button
                            key={deg}
                            type="button"
                            onClick={() => patchAdj({ rotation: deg })}
                            className={`py-1 text-[10px] font-mono tabular-nums rounded border transition-colors cursor-pointer ${
                              Math.round(activeAdj.rotation) === deg
                                ? 'border-amber-400/70 bg-amber-500/15 text-amber-300'
                                : 'border-[#252a36] bg-[#161a22] text-[#9ba3b4] hover:text-[#e8eaef]'
                            }`}
                          >
                            {deg > 0 ? `+${deg}` : deg}°
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Position Offset */}
                    <div className="space-y-3 pt-3 border-t border-[#1e222c]">
                      <span className="block text-xs font-semibold text-[#d4d9e3]">
                        Position Offset
                      </span>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#9ba3b4]">Offset X</span>
                          <span className="font-mono tabular-nums text-[#e8eaef]">
                            {activeAdj.offsetX > 0 ? `+${activeAdj.offsetX}` : activeAdj.offsetX}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-100}
                          max={100}
                          step={1}
                          value={activeAdj.offsetX}
                          onChange={(e) => patchAdj({ offsetX: Number(e.target.value) })}
                          className="studio-slider"
                        />
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-[#9ba3b4]">Offset Y</span>
                          <span className="font-mono tabular-nums text-[#e8eaef]">
                            {activeAdj.offsetY > 0 ? `+${activeAdj.offsetY}` : activeAdj.offsetY}%
                          </span>
                        </div>
                        <input
                          type="range"
                          min={-100}
                          max={100}
                          step={1}
                          value={activeAdj.offsetY}
                          onChange={(e) => patchAdj({ offsetY: Number(e.target.value) })}
                          className="studio-slider"
                        />
                      </div>
                    </div>

                    {/* Mirror / Flip */}
                    <div className="space-y-2 pt-3 border-t border-[#1e222c]">
                      <span className="block text-xs font-semibold text-[#d4d9e3]">
                        Mirror / Flip
                      </span>
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          disabled={frames.length === 0}
                          onClick={() => {
                            if (activeScope === 'frame' && selectedFrame) {
                              onToggleFlipFrame(selectedFrame.id);
                            } else {
                              onFlipAllFramesX();
                            }
                          }}
                          className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 text-xs font-medium rounded border transition-colors cursor-pointer disabled:opacity-40 ${
                            activeScope === 'frame' && selectedFrame?.flipX
                              ? 'border-amber-400/70 bg-amber-500/15 text-amber-300'
                              : 'border-[#252a36] bg-[#161a22] text-[#9ba3b4] hover:text-[#e8eaef]'
                          }`}
                        >
                          <FlipHorizontal2 className="w-3.5 h-3.5" />
                          Flip X
                        </button>
                        <button
                          type="button"
                          onClick={() => patchAdj({ flipY: !activeAdj.flipY })}
                          className={`inline-flex items-center justify-center gap-1.5 py-1.5 px-2 text-xs font-medium rounded border transition-colors cursor-pointer ${
                            activeAdj.flipY
                              ? 'border-amber-400/70 bg-amber-500/15 text-amber-300'
                              : 'border-[#252a36] bg-[#161a22] text-[#9ba3b4] hover:text-[#e8eaef]'
                          }`}
                        >
                          <FlipVertical2 className="w-3.5 h-3.5" />
                          Flip Y
                        </button>
                      </div>
                    </div>
                  </>
                )}
              </>
            );
          })()}

          {rightTab === 'pack' && (
            <>
              {/* Sheet Name */}
              <div className="space-y-1.5">
            <label
              htmlFor="custom-sheet-name"
              className="block text-xs font-medium text-[#b8c0cf]"
            >
              Sheet Name
            </label>
            <input
              id="custom-sheet-name"
              type="text"
              value={settings.sheetName}
              onChange={(e) => onUpdateSettings('sheetName', e.target.value)}
              placeholder="custom_fx_sheet"
              className="w-full px-2.5 py-1.5 text-xs font-mono rounded bg-[#161a22] border border-[#282e3c] text-[#f1f3f7] focus:outline-none focus:border-amber-400"
            />
          </div>

          {/* Tile Size */}
          <div className="space-y-2.5 pt-3 border-t border-[#1e222c]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#d4d9e3]">Tile Dimensions</span>
              <label className="inline-flex items-center gap-1.5 text-[11px] text-[#9ba3b4] cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.autoSize}
                  onChange={(e) => onUpdateSettings('autoSize', e.target.checked)}
                  className="accent-amber-400 cursor-pointer"
                />
                Auto (Max Frame)
              </label>
            </div>

            {!settings.autoSize && (
              <>
                <div className="grid grid-cols-5 gap-1">
                  {TILE_PRESETS.map((sz) => {
                    const active = settings.tileWidth === sz && settings.tileHeight === sz;
                    return (
                      <button
                        key={sz}
                        type="button"
                        onClick={() => onBatchSettings({ tileWidth: sz, tileHeight: sz })}
                        className={`py-1 text-[11px] font-mono tabular-nums rounded border transition-colors cursor-pointer ${
                          active
                            ? 'border-amber-400/70 bg-amber-500/15 text-amber-300'
                            : 'border-[#252a36] bg-[#161a22] text-[#9ba3b4] hover:text-[#e8eaef]'
                        }`}
                      >
                        {sz}
                      </button>
                    );
                  })}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="custom-tile-w"
                      className="block text-[11px] text-[#8e96a6] mb-1"
                    >
                      Width (px)
                    </label>
                    <input
                      id="custom-tile-w"
                      type="number"
                      min={8}
                      max={2048}
                      value={settings.tileWidth}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isFinite(v) && v >= 8)
                          onUpdateSettings('tileWidth', Math.min(2048, v));
                      }}
                      className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded bg-[#161a22] border border-[#282e3c] text-[#f1f3f7] focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="custom-tile-h"
                      className="block text-[11px] text-[#8e96a6] mb-1"
                    >
                      Height (px)
                    </label>
                    <input
                      id="custom-tile-h"
                      type="number"
                      min={8}
                      max={2048}
                      value={settings.tileHeight}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isFinite(v) && v >= 8)
                          onUpdateSettings('tileHeight', Math.min(2048, v));
                      }}
                      className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded bg-[#161a22] border border-[#282e3c] text-[#f1f3f7] focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>
              </>
            )}
          </div>

          {/* Fit & Alignment */}
          <div className="space-y-2.5 pt-3 border-t border-[#1e222c]">
            <span className="block text-xs font-semibold text-[#d4d9e3]">Frame Placement</span>
            <div>
              <span className="block text-[11px] text-[#8e96a6] mb-1.5">Fit Mode</span>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'contain', label: 'Contain' },
                    { id: 'cover', label: 'Cover' },
                    { id: 'center', label: '1:1 Center' },
                    { id: 'stretch', label: 'Stretch' },
                  ] as { id: SpriteFitMode; label: string }[]
                ).map((mode) => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => onUpdateSettings('fitMode', mode.id)}
                    className={`py-1.5 px-2 text-xs font-medium rounded border transition-colors cursor-pointer ${
                      settings.fitMode === mode.id
                        ? 'border-amber-400/70 bg-amber-500/15 text-amber-300'
                        : 'border-[#252a36] bg-[#161a22] text-[#9ba3b4] hover:text-[#e8eaef]'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <span className="block text-[11px] text-[#8e96a6] mb-1.5">Vertical Anchor</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'top', label: 'Top' },
                    { id: 'center', label: 'Center' },
                    { id: 'bottom', label: 'Bottom' },
                  ] as { id: SpriteAlignY; label: string }[]
                ).map((align) => (
                  <button
                    key={align.id}
                    type="button"
                    onClick={() => onUpdateSettings('alignY', align.id)}
                    className={`py-1 text-xs font-medium rounded border transition-colors cursor-pointer ${
                      settings.alignY === align.id
                        ? 'border-amber-400/70 bg-amber-500/15 text-amber-300'
                        : 'border-[#252a36] bg-[#161a22] text-[#9ba3b4] hover:text-[#e8eaef]'
                    }`}
                  >
                    {align.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Grid & Playback Sliders */}
          <div className="space-y-3 pt-3 border-t border-[#1e222c]">
            <span className="block text-xs font-semibold text-[#d4d9e3]">Grid & Playback</span>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#9ba3b4]">Grid Columns</span>
                <span className="font-mono tabular-nums text-[#e8eaef]">
                  {settings.columns === 0 ? `Auto (${layout.cols})` : settings.columns}
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={Math.max(12, frames.length)}
                step={1}
                value={settings.columns}
                onChange={(e) => onUpdateSettings('columns', Number(e.target.value))}
                className="studio-slider"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#9ba3b4]">Cell Padding</span>
                <span className="font-mono tabular-nums text-[#e8eaef]">{settings.padding} px</span>
              </div>
              <input
                type="range"
                min={0}
                max={24}
                step={1}
                value={settings.padding}
                onChange={(e) => onUpdateSettings('padding', Number(e.target.value))}
                className="studio-slider"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#9ba3b4]">Outer Margin</span>
                <span className="font-mono tabular-nums text-[#e8eaef]">{settings.margin} px</span>
              </div>
              <input
                type="range"
                min={0}
                max={24}
                step={1}
                value={settings.margin}
                onChange={(e) => onUpdateSettings('margin', Number(e.target.value))}
                className="studio-slider"
              />
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#9ba3b4]">Animation FPS</span>
                <span className="font-mono tabular-nums text-[#e8eaef]">{settings.fps} fps</span>
              </div>
              <input
                type="range"
                min={4}
                max={60}
                step={1}
                value={settings.fps}
                onChange={(e) => onUpdateSettings('fps', Number(e.target.value))}
                className="studio-slider"
              />
            </div>

            <label className="flex items-center justify-between pt-1 cursor-pointer">
              <span className="text-xs text-[#b8c0cf]">Crisp Pixel-Art Scaling</span>
              <input
                type="checkbox"
                checked={settings.crispPixels}
                onChange={(e) => onUpdateSettings('crispPixels', e.target.checked)}
                className="accent-amber-400 cursor-pointer"
              />
            </label>
          </div>

          {/* Output Summary */}
          <div className="pt-3 border-t border-[#1e222c] space-y-2">
            <span className="block text-xs font-semibold text-[#d4d9e3]">Output Summary</span>
            <dl className="grid grid-cols-2 gap-y-1.5 text-xs">
              <dt className="text-[#8e96a6]">Output Texture</dt>
              <dd className="text-right font-mono tabular-nums text-[#f1f3f7]">
                {layout.sheetW}×{layout.sheetH} px
              </dd>
              <dt className="text-[#8e96a6]">Tile Size</dt>
              <dd className="text-right font-mono tabular-nums text-[#f1f3f7]">
                {layout.tileW}×{layout.tileH} px
              </dd>
              <dt className="text-[#8e96a6]">Grid Layout</dt>
              <dd className="text-right font-mono tabular-nums text-[#f1f3f7]">
                {layout.cols}×{layout.rows} ({frames.length}f)
              </dd>
              <dt className="text-[#8e96a6]">Strip Size</dt>
              <dd className="text-right font-mono tabular-nums text-[#f1f3f7]">
                {layout.stripW}×{layout.stripH} px
              </dd>
            </dl>
          </div>

          {/* Export Actions */}
          <div className="pt-3 border-t border-[#1e222c] space-y-2">
            <button
              type="button"
              disabled={frames.length === 0}
              onClick={onExportSheetPng}
              className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-semibold bg-amber-400 hover:bg-amber-300 disabled:opacity-40 disabled:cursor-not-allowed text-[#111318] transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download Sprite Sheet (.PNG)
            </button>

            <button
              type="button"
              disabled={frames.length === 0}
              onClick={onExportStripPng}
              className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-medium bg-[#1a1f2a] hover:bg-[#242b3a] disabled:opacity-40 disabled:cursor-not-allowed text-[#e8eaef] border border-[#2a3140] transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              Download 1-Row Strip (.PNG)
            </button>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={frames.length === 0}
                onClick={onExportAtlasJson}
                className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md text-xs font-medium bg-[#161a22] hover:bg-[#1f2532] disabled:opacity-40 disabled:cursor-not-allowed text-[#c5ccd9] border border-[#262b36] transition-colors cursor-pointer"
              >
                <FileJson className="w-3.5 h-3.5" />
                Atlas .JSON
              </button>
              <button
                type="button"
                disabled={frames.length === 0}
                onClick={handleCopyJsonClick}
                className="inline-flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md text-xs font-medium bg-[#161a22] hover:bg-[#1f2532] disabled:opacity-40 disabled:cursor-not-allowed text-[#c5ccd9] border border-[#262b36] transition-colors cursor-pointer"
              >
                {copiedJson ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy JSON
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Split Individual Sprites (RGBA Alpha for DCC Software) */}
          <div className="pt-3 border-t border-[#1e222c] space-y-2.5">
            <div>
              <span className="block text-xs font-semibold text-[#d4d9e3]">
                Split Sprites (RGBA · DCC)
              </span>
              <p className="text-[11px] text-[#7c8497] mt-0.5 leading-snug">
                32-bit PNG sequence with straight alpha for Blender, Maya, AE, Unreal &amp; Unity.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setSplitSizeMode('packed')}
                className={`py-1.5 px-2 text-[11px] font-medium rounded border transition-colors cursor-pointer ${
                  splitSizeMode === 'packed'
                    ? 'border-amber-400/70 bg-amber-500/15 text-amber-300'
                    : 'border-[#252a36] bg-[#161a22] text-[#9ba3b4] hover:text-[#e8eaef]'
                }`}
              >
                Uniform Tile
              </button>
              <button
                type="button"
                onClick={() => setSplitSizeMode('native')}
                className={`py-1.5 px-2 text-[11px] font-medium rounded border transition-colors cursor-pointer ${
                  splitSizeMode === 'native'
                    ? 'border-amber-400/70 bg-amber-500/15 text-amber-300'
                    : 'border-[#252a36] bg-[#161a22] text-[#9ba3b4] hover:text-[#e8eaef]'
                }`}
              >
                Native Size
              </button>
            </div>

            <label className="flex items-center justify-between gap-2 cursor-pointer">
              <span className="text-[11px] text-[#b8c0cf]">Include separate alpha masks</span>
              <input
                type="checkbox"
                checked={includeAlphaMasks}
                onChange={(e) => setIncludeAlphaMasks(e.target.checked)}
                className="accent-amber-400 cursor-pointer"
              />
            </label>

            <button
              type="button"
              disabled={frames.length === 0 || isExportingZip}
              onClick={async () => {
                if (frames.length === 0 || isExportingZip) return;
                setIsExportingZip(true);
                try {
                  await onExportSplitZip(splitSizeMode, includeAlphaMasks);
                } finally {
                  setIsExportingZip(false);
                }
              }}
              className="w-full inline-flex items-center justify-center gap-2 py-2 px-3 rounded-md text-xs font-semibold bg-[#1d2433] hover:bg-[#273145] disabled:opacity-40 disabled:cursor-not-allowed text-[#f8fafc] border border-amber-400/40 transition-colors cursor-pointer"
            >
              <FileArchive className="w-3.5 h-3.5 text-amber-400" />
              {isExportingZip
                ? 'Packaging RGBA ZIP…'
                : `Download Split Sprites (.ZIP · ${frames.length}f)`}
            </button>

            <button
              type="button"
              disabled={frames.length === 0}
              onClick={() =>
                onExportSingleFramePng(Math.min(selectedIndex, frames.length - 1), splitSizeMode)
              }
              className="w-full inline-flex items-center justify-center gap-2 py-1.5 px-3 rounded-md text-xs font-medium bg-[#161a22] hover:bg-[#1f2532] disabled:opacity-40 disabled:cursor-not-allowed text-[#c5ccd9] border border-[#262b36] transition-colors cursor-pointer"
            >
              <ImageDown className="w-3.5 h-3.5" />
              Download Frame #{String(Math.min(selectedIndex, Math.max(0, frames.length - 1)) + 1).padStart(2, '0')} (.PNG)
            </button>
          </div>
            </>
          )}
        </div>
      </aside>

      {/* Sprite Sheet Slicer Modal */}
      <SpriteSheetSlicerModal
        isOpen={isSlicerOpen}
        existingFrameCount={frames.length}
        onClose={() => setIsSlicerOpen(false)}
        onImportSlicedFrames={(sliced, sourceName, mode) => {
          onImportSlicedFrames(sliced, sourceName, mode);
          setSidebarTab('frames');
          setSelectedIndex(0);
        }}
      />
    </div>
  );
}
