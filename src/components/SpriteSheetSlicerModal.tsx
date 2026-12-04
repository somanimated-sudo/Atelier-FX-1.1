import { useEffect, useMemo, useRef, useState } from 'react';
import { Grid3x3, Scissors, Upload, X } from 'lucide-react';
import {
  computeSliceGrid,
  detectCellEmptyMap,
  sliceSpriteSheetImage,
} from '../engine/customSheetEngine';
import {
  CustomSpriteFrame,
  SliceMode,
  SliceOrder,
  SpriteSheetSliceOptions,
} from '../types/fx';

interface SpriteSheetSlicerModalProps {
  isOpen: boolean;
  existingFrameCount: number;
  onClose: () => void;
  onImportSlicedFrames: (
    frames: CustomSpriteFrame[],
    sourceName: string,
    mode: 'replace' | 'append'
  ) => void;
}

const QUICK_GRIDS = [
  { label: '4×4', cols: 4, rows: 4 },
  { label: '4×2', cols: 4, rows: 2 },
  { label: '5×4', cols: 5, rows: 4 },
  { label: '6×1', cols: 6, rows: 1 },
  { label: '8×1', cols: 8, rows: 1 },
  { label: '8×2', cols: 8, rows: 2 },
];

function guessInitialGrid(w: number, h: number): { cols: number; rows: number } {
  if (w <= 0 || h <= 0) return { cols: 4, rows: 4 };
  const ratio = w / h;
  // Horizontal strip (e.g. 8 frames in 1 row)
  if (ratio >= 2.2) {
    const estCols = Math.max(2, Math.min(32, Math.round(ratio)));
    return { cols: estCols, rows: 1 };
  }
  // Vertical strip
  if (ratio <= 0.45) {
    const estRows = Math.max(2, Math.min(32, Math.round(1 / ratio)));
    return { cols: 1, rows: estRows };
  }
  // Square-ish sheet
  if (Math.abs(ratio - 1) < 0.15) {
    return { cols: 4, rows: 4 };
  }
  // Rectangular grid (e.g. 4x3 or 4x2)
  const rows = ratio > 1.35 ? 2 : 3;
  const cols = Math.max(2, Math.round(rows * ratio));
  return { cols: Math.min(16, cols), rows };
}

export function SpriteSheetSlicerModal({
  isOpen,
  existingFrameCount,
  onClose,
  onImportSlicedFrames,
}: SpriteSheetSlicerModalProps) {
  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceName, setSourceName] = useState<string>('');
  const [isDraggingFile, setIsDraggingFile] = useState<boolean>(false);
  const [isSlicing, setIsSlicing] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [options, setOptions] = useState<SpriteSheetSliceOptions>({
    mode: 'grid',
    cols: 4,
    rows: 4,
    tileWidth: 128,
    tileHeight: 128,
    marginX: 0,
    marginY: 0,
    paddingX: 0,
    paddingY: 0,
    order: 'row-major',
    skipEmpty: true,
  });

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Revoke object URL on unmount or replacement
  useEffect(() => {
    return () => {
      if (sourceUrl) URL.revokeObjectURL(sourceUrl);
    };
  }, [sourceUrl]);

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const loadSheetFile = (file: File) => {
    if (!file.type.startsWith('image/') && !/\.(png|webp|jpe?g|gif|svg)$/i.test(file.name)) {
      setErrorMsg('Please select a PNG, WebP, SVG, or JPG sprite sheet.');
      return;
    }
    setErrorMsg(null);
    const nextUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      const guess = guessInitialGrid(w, h);
      setSourceUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return nextUrl;
      });
      setSourceImg(img);
      setSourceName(file.name);
      setOptions((prev) => ({
        ...prev,
        mode: 'grid',
        cols: guess.cols,
        rows: guess.rows,
        tileWidth: Math.max(8, Math.floor(w / guess.cols)),
        tileHeight: Math.max(8, Math.floor(h / guess.rows)),
        marginX: 0,
        marginY: 0,
        paddingX: 0,
        paddingY: 0,
      }));
    };
    img.onerror = () => {
      URL.revokeObjectURL(nextUrl);
      setErrorMsg('Could not decode the selected image file.');
    };
    img.src = nextUrl;
  };

  const sheetDims = useMemo(() => {
    if (!sourceImg) return { w: 0, h: 0 };
    return {
      w: sourceImg.naturalWidth || sourceImg.width,
      h: sourceImg.naturalHeight || sourceImg.height,
    };
  }, [sourceImg]);

  const slicePlan = useMemo(() => {
    if (!sourceImg || sheetDims.w <= 0 || sheetDims.h <= 0) {
      return { cols: 0, rows: 0, cellW: 0, cellH: 0, rects: [], emptyMap: [] as boolean[] };
    }
    const grid = computeSliceGrid(sheetDims.w, sheetDims.h, options);
    const emptyMap = options.skipEmpty
      ? detectCellEmptyMap(sourceImg, grid.rects)
      : grid.rects.map(() => false);
    return { ...grid, emptyMap };
  }, [sourceImg, sheetDims.w, sheetDims.h, options]);

  const validFrameCount = useMemo(() => {
    if (!options.skipEmpty) return slicePlan.rects.length;
    return slicePlan.emptyMap.filter((empty) => !empty).length;
  }, [slicePlan.rects.length, slicePlan.emptyMap, options.skipEmpty]);

  const skippedCount = slicePlan.rects.length - validFrameCount;

  // Render live slice overlay preview
  useEffect(() => {
    if (!isOpen || !sourceImg || sheetDims.w <= 0 || sheetDims.h <= 0) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    canvas.width = sheetDims.w;
    canvas.height = sheetDims.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, sheetDims.w, sheetDims.h);
    ctx.drawImage(sourceImg, 0, 0);

    const strokeW = Math.max(1, Math.round(Math.max(sheetDims.w, sheetDims.h) / 480));
    const fontSize = Math.max(
      10,
      Math.min(20, Math.round(Math.min(slicePlan.cellW, slicePlan.cellH) * 0.18))
    );
    ctx.font = `600 ${fontSize}px "JetBrains Mono", monospace`;
    ctx.textBaseline = 'top';

    let validIndex = 1;
    slicePlan.rects.forEach((rect, idx) => {
      const isSkipped = options.skipEmpty && slicePlan.emptyMap[idx];
      ctx.save();
      if (isSkipped) {
        ctx.fillStyle = 'rgba(14, 16, 20, 0.55)';
        ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = strokeW;
        ctx.strokeRect(
          rect.x + strokeW * 0.5,
          rect.y + strokeW * 0.5,
          Math.max(1, rect.w - strokeW),
          Math.max(1, rect.h - strokeW)
        );
      } else {
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.92)';
        ctx.lineWidth = strokeW;
        ctx.strokeRect(
          rect.x + strokeW * 0.5,
          rect.y + strokeW * 0.5,
          Math.max(1, rect.w - strokeW),
          Math.max(1, rect.h - strokeW)
        );

        const label = String(validIndex).padStart(2, '0');
        validIndex++;
        const pad = Math.max(2, Math.round(fontSize * 0.25));
        const tw = ctx.measureText(label).width;
        ctx.fillStyle = 'rgba(14, 16, 20, 0.82)';
        ctx.fillRect(rect.x + strokeW, rect.y + strokeW, tw + pad * 2, fontSize + pad);
        ctx.fillStyle = '#fbbf24';
        ctx.fillText(label, rect.x + strokeW + pad, rect.y + strokeW + pad * 0.45);
      }
      ctx.restore();
    });
  }, [isOpen, sourceImg, sheetDims.w, sheetDims.h, slicePlan, options.skipEmpty]);

  if (!isOpen) return null;

  const updateOpt = <K extends keyof SpriteSheetSliceOptions>(
    key: K,
    value: SpriteSheetSliceOptions[K]
  ) => {
    setOptions((prev) => ({ ...prev, [key]: value }));
  };

  const handleConfirmSlice = async (mode: 'replace' | 'append') => {
    if (!sourceImg || validFrameCount === 0 || isSlicing) return;
    setIsSlicing(true);
    try {
      const frames = await sliceSpriteSheetImage(sourceImg, sourceName, options);
      onImportSlicedFrames(frames, sourceName, mode);
      onClose();
    } catch {
      setErrorMsg('Failed to split the sprite sheet. Please check grid settings.');
    } finally {
      setIsSlicing(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="slicer-modal-title"
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-5xl max-h-[90vh] bg-[#12151b] border border-[#282e3c] rounded-lg shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/png,image/webp,image/jpeg,image/gif,image/svg+xml"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) {
              loadSheetFile(file);
              e.target.value = '';
            }
          }}
        />

        {/* Modal Header */}
        <div className="px-5 py-3.5 border-b border-[#222630] flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-2.5">
            <Scissors className="w-4 h-4 text-amber-400" aria-hidden="true" />
            <h2
              id="slicer-modal-title"
              className="font-display text-sm font-semibold text-[#f1f3f7]"
            >
              Import & Split Sprite Sheet
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sprite sheet slicer"
            className="p-1.5 rounded text-[#8e96a6] hover:text-[#f1f3f7] hover:bg-[#1e232f] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          {/* Left: Live Grid Overlay Preview */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDraggingFile(true);
            }}
            onDragLeave={() => setIsDraggingFile(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDraggingFile(false);
              const file = e.dataTransfer.files?.[0];
              if (file) loadSheetFile(file);
            }}
            className="flex-1 min-w-0 min-h-[280px] bg-[#0d0f13] flex flex-col items-center justify-center p-5 overflow-auto studio-scroll"
          >
            {!sourceImg ? (
              <div
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className={`w-full max-w-md rounded-lg border-2 border-dashed p-10 text-center transition-colors cursor-pointer ${
                  isDraggingFile
                    ? 'border-amber-400 bg-amber-500/10'
                    : 'border-[#2c3342] bg-[#141821] hover:border-amber-400/60 hover:bg-[#181d28]'
                }`}
              >
                <Grid3x3 className="w-7 h-7 mx-auto mb-3 text-amber-400" aria-hidden="true" />
                <p className="font-display text-sm font-semibold text-[#f1f3f7]">
                  Drop a single sprite sheet image
                </p>
                <p className="text-xs text-[#8e96a6] mt-1.5 leading-relaxed">
                  Choose any PNG, WebP, SVG, or JPG sprite sheet or horizontal strip to slice into individual editable frames.
                </p>
                <span className="inline-flex items-center gap-1.5 mt-4 px-3.5 py-2 rounded-md text-xs font-semibold bg-amber-400 text-[#111318]">
                  <Upload className="w-3.5 h-3.5" />
                  Select Sprite Sheet
                </span>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-3 max-w-full">
                <div className="rounded-md border border-[#262b36] p-2.5 checkerboard-dark shadow-2xl">
                  <canvas
                    ref={previewCanvasRef}
                    style={{
                      maxWidth: 'min(100%, 600px)',
                      maxHeight: '55vh',
                      width: 'auto',
                      height: 'auto',
                      aspectRatio: `${sheetDims.w} / ${sheetDims.h}`,
                    }}
                    className="block"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-center gap-4 text-[11px] font-mono tabular-nums text-[#8e96a6]">
                  <span>
                    Source: {sheetDims.w}×{sheetDims.h} px
                  </span>
                  <span>
                    Cell: {slicePlan.cellW}×{slicePlan.cellH} px
                  </span>
                  <span>
                    Grid: {slicePlan.cols}×{slicePlan.rows}
                  </span>
                  <span className="text-amber-300">
                    {validFrameCount} {validFrameCount === 1 ? 'frame' : 'frames'}
                    {skippedCount > 0 ? ` (${skippedCount} empty skipped)` : ''}
                  </span>
                </div>
              </div>
            )}
            {errorMsg && (
              <p className="mt-3 text-xs text-red-400 font-medium">{errorMsg}</p>
            )}
          </div>

          {/* Right: Slicing Controls */}
          <div className="w-full lg:w-[300px] shrink-0 border-t lg:border-t-0 lg:border-l border-[#222630] bg-[#12151b] p-4 overflow-y-auto studio-scroll space-y-4">
            {/* Source file bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#d4d9e3]">Source Sheet</span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-[11px] font-medium text-amber-400 hover:text-amber-300 cursor-pointer"
                >
                  {sourceImg ? 'Change file' : 'Browse'}
                </button>
              </div>
              <p className="text-xs font-mono text-[#8e96a6] truncate bg-[#161a22] border border-[#242936] rounded px-2.5 py-1.5">
                {sourceName || 'No sheet selected'}
              </p>
            </div>

            {/* Split Mode */}
            <div className="space-y-2 pt-3 border-t border-[#1e222c]">
              <span className="block text-xs font-semibold text-[#d4d9e3]">Split Method</span>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'grid', label: 'Cols × Rows' },
                    { id: 'size', label: 'Tile Size (px)' },
                  ] as { id: SliceMode; label: string }[]
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      if (m.id === 'size' && sourceImg) {
                        setOptions((prev) => ({
                          ...prev,
                          mode: 'size',
                          tileWidth: Math.max(4, slicePlan.cellW),
                          tileHeight: Math.max(4, slicePlan.cellH),
                        }));
                      } else if (m.id === 'grid' && sourceImg) {
                        setOptions((prev) => ({
                          ...prev,
                          mode: 'grid',
                          cols: Math.max(1, slicePlan.cols),
                          rows: Math.max(1, slicePlan.rows),
                        }));
                      } else {
                        updateOpt('mode', m.id);
                      }
                    }}
                    className={`py-1.5 px-2 text-xs font-medium rounded border transition-colors cursor-pointer ${
                      options.mode === m.id
                        ? 'border-amber-400/70 bg-amber-500/15 text-amber-300'
                        : 'border-[#252a36] bg-[#161a22] text-[#9ba3b4] hover:text-[#e8eaef]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Grid or Tile Dimensions */}
            {options.mode === 'grid' ? (
              <div className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="slice-cols"
                      className="block text-[11px] text-[#8e96a6] mb-1"
                    >
                      Columns
                    </label>
                    <input
                      id="slice-cols"
                      type="number"
                      min={1}
                      max={64}
                      value={options.cols}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isFinite(v) && v >= 1) updateOpt('cols', Math.min(64, v));
                      }}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded bg-[#161a22] border border-[#282e3c] text-[#f1f3f7] focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="slice-rows"
                      className="block text-[11px] text-[#8e96a6] mb-1"
                    >
                      Rows
                    </label>
                    <input
                      id="slice-rows"
                      type="number"
                      min={1}
                      max={64}
                      value={options.rows}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isFinite(v) && v >= 1) updateOpt('rows', Math.min(64, v));
                      }}
                      className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded bg-[#161a22] border border-[#282e3c] text-[#f1f3f7] focus:outline-none focus:border-amber-400"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {QUICK_GRIDS.map((g) => (
                    <button
                      key={g.label}
                      type="button"
                      onClick={() =>
                        setOptions((prev) => ({
                          ...prev,
                          mode: 'grid',
                          cols: g.cols,
                          rows: g.rows,
                        }))
                      }
                      className={`py-1 text-[11px] font-mono tabular-nums rounded border transition-colors cursor-pointer ${
                        options.cols === g.cols && options.rows === g.rows
                          ? 'border-amber-400/70 bg-amber-500/15 text-amber-300'
                          : 'border-[#252a36] bg-[#161a22] text-[#9ba3b4] hover:text-[#e8eaef]'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label
                    htmlFor="slice-tile-w"
                    className="block text-[11px] text-[#8e96a6] mb-1"
                  >
                    Tile Width (px)
                  </label>
                  <input
                    id="slice-tile-w"
                    type="number"
                    min={4}
                    max={2048}
                    value={options.tileWidth}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v >= 4) updateOpt('tileWidth', Math.min(2048, v));
                    }}
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded bg-[#161a22] border border-[#282e3c] text-[#f1f3f7] focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label
                    htmlFor="slice-tile-h"
                    className="block text-[11px] text-[#8e96a6] mb-1"
                  >
                    Tile Height (px)
                  </label>
                  <input
                    id="slice-tile-h"
                    type="number"
                    min={4}
                    max={2048}
                    value={options.tileHeight}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (Number.isFinite(v) && v >= 4) updateOpt('tileHeight', Math.min(2048, v));
                    }}
                    className="w-full px-2.5 py-1.5 text-xs font-mono tabular-nums rounded bg-[#161a22] border border-[#282e3c] text-[#f1f3f7] focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>
            )}

            {/* Spacing & Offset */}
            <div className="space-y-2 pt-3 border-t border-[#1e222c]">
              <span className="block text-xs font-semibold text-[#d4d9e3]">Margin & Cell Gap</span>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="slice-mx" className="block text-[11px] text-[#8e96a6] mb-1">
                    Margin X (px)
                  </label>
                  <input
                    id="slice-mx"
                    type="number"
                    min={0}
                    max={256}
                    value={options.marginX}
                    onChange={(e) => updateOpt('marginX', Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded bg-[#161a22] border border-[#282e3c] text-[#f1f3f7] focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label htmlFor="slice-my" className="block text-[11px] text-[#8e96a6] mb-1">
                    Margin Y (px)
                  </label>
                  <input
                    id="slice-my"
                    type="number"
                    min={0}
                    max={256}
                    value={options.marginY}
                    onChange={(e) => updateOpt('marginY', Math.max(0, Number(e.target.value) || 0))}
                    className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded bg-[#161a22] border border-[#282e3c] text-[#f1f3f7] focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label htmlFor="slice-px" className="block text-[11px] text-[#8e96a6] mb-1">
                    Gap X (px)
                  </label>
                  <input
                    id="slice-px"
                    type="number"
                    min={0}
                    max={128}
                    value={options.paddingX}
                    onChange={(e) =>
                      updateOpt('paddingX', Math.max(0, Number(e.target.value) || 0))
                    }
                    className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded bg-[#161a22] border border-[#282e3c] text-[#f1f3f7] focus:outline-none focus:border-amber-400"
                  />
                </div>
                <div>
                  <label htmlFor="slice-py" className="block text-[11px] text-[#8e96a6] mb-1">
                    Gap Y (px)
                  </label>
                  <input
                    id="slice-py"
                    type="number"
                    min={0}
                    max={128}
                    value={options.paddingY}
                    onChange={(e) =>
                      updateOpt('paddingY', Math.max(0, Number(e.target.value) || 0))
                    }
                    className="w-full px-2 py-1 text-xs font-mono tabular-nums rounded bg-[#161a22] border border-[#282e3c] text-[#f1f3f7] focus:outline-none focus:border-amber-400"
                  />
                </div>
              </div>
            </div>

            {/* Order & Filtering */}
            <div className="space-y-2.5 pt-3 border-t border-[#1e222c]">
              <div>
                <span className="block text-[11px] text-[#8e96a6] mb-1.5">Frame Scan Order</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'row-major', label: 'Left → Right' },
                      { id: 'col-major', label: 'Top → Bottom' },
                    ] as { id: SliceOrder; label: string }[]
                  ).map((ord) => (
                    <button
                      key={ord.id}
                      type="button"
                      onClick={() => updateOpt('order', ord.id)}
                      className={`py-1.5 px-2 text-xs font-medium rounded border transition-colors cursor-pointer ${
                        options.order === ord.id
                          ? 'border-amber-400/70 bg-amber-500/15 text-amber-300'
                          : 'border-[#252a36] bg-[#161a22] text-[#9ba3b4] hover:text-[#e8eaef]'
                      }`}
                    >
                      {ord.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex items-center justify-between pt-1 cursor-pointer">
                <span className="text-xs text-[#b8c0cf]">Skip empty transparent cells</span>
                <input
                  type="checkbox"
                  checked={options.skipEmpty}
                  onChange={(e) => updateOpt('skipEmpty', e.target.checked)}
                  className="accent-amber-400 cursor-pointer"
                />
              </label>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-5 py-3 border-t border-[#222630] bg-[#101319] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <span className="text-xs text-[#8e96a6] font-mono tabular-nums">
            {sourceImg
              ? `Ready to extract ${validFrameCount} individual sprite ${validFrameCount === 1 ? 'image' : 'images'}`
              : 'Select a sprite sheet to preview slice grid'}
          </span>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-md text-xs font-medium text-[#b8c0cf] bg-[#191d27] hover:bg-[#232937] border border-[#282e3b] transition-colors cursor-pointer"
            >
              Cancel
            </button>

            {existingFrameCount > 0 && (
              <button
                type="button"
                disabled={!sourceImg || validFrameCount === 0 || isSlicing}
                onClick={() => handleConfirmSlice('append')}
                className="px-3.5 py-2 rounded-md text-xs font-semibold text-[#e8eaef] bg-[#212736] hover:bg-[#2c3447] disabled:opacity-40 disabled:cursor-not-allowed border border-[#323b4f] transition-colors cursor-pointer"
              >
                {isSlicing ? 'Splitting…' : `Append ${validFrameCount} Sprites`}
              </button>
            )}

            <button
              type="button"
              disabled={!sourceImg || validFrameCount === 0 || isSlicing}
              onClick={() => handleConfirmSlice('replace')}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-md text-xs font-semibold bg-amber-400 hover:bg-amber-300 disabled:opacity-40 disabled:cursor-not-allowed text-[#111318] transition-colors cursor-pointer"
            >
              <Scissors className="w-3.5 h-3.5" />
              {isSlicing
                ? 'Splitting…'
                : existingFrameCount > 0
                  ? `Replace with ${validFrameCount} Sprites`
                  : `Split & Import ${validFrameCount} Sprites`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
