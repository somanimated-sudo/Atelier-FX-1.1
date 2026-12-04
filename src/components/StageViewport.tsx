import {
  ChevronLeft,
  ChevronRight,
  Crosshair,
  Grid,
  Layers,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { BakedSequence, bakeSpriteSheet } from '../engine/particleEngine';
import { BackdropMode, FxParameters, WorkspaceView } from '../types/fx';

interface StageViewportProps {
  sequence: BakedSequence;
  params: FxParameters;
  activeView: WorkspaceView;
  currentFrame: number;
  isPlaying: boolean;
  onTogglePlay: () => void;
  onStepFrame: (delta: number) => void;
  onRestart: () => void;
  onSelectFrame: (index: number) => void;
  onSelectView: (view: WorkspaceView) => void;
}

const BACKDROP_CLASS: Record<BackdropMode, string> = {
  'checker-dark': 'checkerboard-dark',
  'checker-light': 'checkerboard-light',
  slate: 'bg-[#18202c]',
  charcoal: 'bg-[#090a0d]',
  ivory: 'bg-[#f4f3ef]',
};

const BACKDROP_OPTIONS: { id: BackdropMode; label: string }[] = [
  { id: 'checker-dark', label: 'Dark Grid' },
  { id: 'checker-light', label: 'Light Grid' },
  { id: 'charcoal', label: 'Obsidian' },
  { id: 'slate', label: 'Slate' },
  { id: 'ivory', label: 'Light' },
];

export function StageViewport({
  sequence,
  params,
  activeView,
  currentFrame,
  isPlaying,
  onTogglePlay,
  onStepFrame,
  onRestart,
  onSelectFrame,
  onSelectView,
}: StageViewportProps) {
  const [backdrop, setBackdrop] = useState<BackdropMode>('checker-dark');
  const [showGuides, setShowGuides] = useState(true);
  const [onionSkin, setOnionSkin] = useState(false);
  const [zoom, setZoom] = useState<number>(0); // 0 = Fit
  const [stageBox, setStageBox] = useState<{ w: number; h: number }>({ w: 420, h: 420 });
  const [hoveredTile, setHoveredTile] = useState<number | null>(null);

  const stageContainerRef = useRef<HTMLDivElement | null>(null);
  const emitterCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sheetCanvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const el = stageContainerRef.current;
    if (!el) return;
    const update = () => {
      setStageBox({
        w: Math.max(160, el.clientWidth - 48),
        h: Math.max(160, el.clientHeight - 76),
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const safeFrame = Math.min(currentFrame, Math.max(0, sequence.frames.length - 1));

  // Render Live Emitter frame
  useEffect(() => {
    if (activeView !== 'emitter') return;
    const canvas = emitterCanvasRef.current;
    if (!canvas) return;
    const size = sequence.frameSize;
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, size, size);
    ctx.imageSmoothingEnabled = params.pixelSize <= 1;

    if (onionSkin && sequence.frames.length > 2) {
      const prev2 = (safeFrame - 2 + sequence.frames.length) % sequence.frames.length;
      const prev1 = (safeFrame - 1 + sequence.frames.length) % sequence.frames.length;
      ctx.save();
      ctx.globalAlpha = 0.16;
      ctx.drawImage(sequence.frames[prev2], 0, 0);
      ctx.globalAlpha = 0.32;
      ctx.drawImage(sequence.frames[prev1], 0, 0);
      ctx.restore();
    }

    const activeCanvas = sequence.frames[safeFrame];
    if (activeCanvas) {
      ctx.drawImage(activeCanvas, 0, 0);
    }
  }, [activeView, sequence, safeFrame, onionSkin, params.pixelSize]);

  // Render Baked Sprite Sheet
  useEffect(() => {
    if (activeView !== 'sheet') return;
    const canvas = sheetCanvasRef.current;
    if (!canvas) return;
    const baked = bakeSpriteSheet(sequence.frames, sequence.cols, sequence.rows, params.padding);
    canvas.width = baked.width;
    canvas.height = baked.height;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, baked.width, baked.height);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(baked, 0, 0);
  }, [activeView, sequence, params.padding]);

  const sheetWidth =
    sequence.cols * sequence.frameSize + Math.max(0, sequence.cols - 1) * params.padding;
  const sheetHeight =
    sequence.rows * sequence.frameSize + Math.max(0, sequence.rows - 1) * params.padding;

  const fitSize = Math.min(384, Math.max(128, Math.floor(Math.min(stageBox.w, stageBox.h))));
  const displayEmitterSize =
    zoom === 0 ? fitSize : Math.max(64, sequence.frameSize * zoom);

  return (
    <main className="relative z-0 flex-1 min-w-0 min-h-[440px] lg:min-h-0 flex flex-col bg-[#0e1014] overflow-hidden">
      {/* Stage Controls Toolbar */}
      <div className="min-h-12 px-4 py-2 border-b border-[#222630] bg-[#12151b] flex flex-wrap items-center justify-between gap-3">
        {/* Playback group */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onTogglePlay}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-[#222733] hover:bg-[#2c3342] text-[#f8fafc] rounded transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {isPlaying ? (
              <>
                <Pause className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                Pause
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                Play
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => onStepFrame(-1)}
            title="Previous frame"
            aria-label="Previous frame"
            className="p-1.5 text-[#aeb6c4] hover:text-white bg-[#191d26] hover:bg-[#232834] border border-[#262c38] rounded transition-colors cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => onStepFrame(1)}
            title="Next frame"
            aria-label="Next frame"
            className="p-1.5 text-[#aeb6c4] hover:text-white bg-[#191d26] hover:bg-[#232834] border border-[#262c38] rounded transition-colors cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onRestart}
            title="Restart sequence"
            aria-label="Restart sequence"
            className="p-1.5 text-[#aeb6c4] hover:text-white bg-[#191d26] hover:bg-[#232834] border border-[#262c38] rounded transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          </button>

          <span className="ml-2 font-mono text-xs tabular-nums text-[#aeb6c4] whitespace-nowrap">
            {String(safeFrame + 1).padStart(2, '0')} / {String(sequence.frames.length).padStart(2, '0')}
            <span className="text-[#5e6678] mx-1.5">·</span>
            {params.fps} fps
          </span>
        </div>

        {/* Display & Backdrop options */}
        <div className="flex flex-wrap items-center gap-2">
          {activeView === 'emitter' && (
            <>
              <div className="flex items-center p-0.5 bg-[#0e1014] border border-[#242936] rounded">
                {[
                  { val: 0, label: 'Fit' },
                  { val: 1, label: '1x' },
                  { val: 2, label: '2x' },
                  { val: 3, label: '3x' },
                ].map((z) => (
                  <button
                    key={z.val}
                    type="button"
                    onClick={() => setZoom(z.val)}
                    className={`px-2 py-1 font-mono text-[11px] tabular-nums rounded transition-colors cursor-pointer ${
                      zoom === z.val
                        ? 'bg-[#252b38] text-amber-300'
                        : 'text-[#8e96a6] hover:text-[#e8eaef]'
                    }`}
                  >
                    {z.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setOnionSkin((v) => !v)}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
                  onionSkin
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                    : 'bg-[#171b23] border-[#262c38] text-[#9ea6b5] hover:text-[#e8eaef]'
                }`}
              >
                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                Onion Skin
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => setShowGuides((v) => !v)}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
              showGuides
                ? 'bg-[#222733] border-[#363d4d] text-[#f1f3f7]'
                : 'bg-[#171b23] border-[#262c38] text-[#9ea6b5] hover:text-[#e8eaef]'
            }`}
          >
            {activeView === 'sheet' ? (
              <Grid className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            Guides
          </button>

          <label className="sr-only" htmlFor="backdrop-select">
            Canvas Backdrop
          </label>
          <select
            id="backdrop-select"
            value={backdrop}
            onChange={(e) => setBackdrop(e.target.value as BackdropMode)}
            className="px-2.5 py-1.5 text-xs font-medium bg-[#171b23] border border-[#262c38] rounded text-[#d4d9e3] focus:outline-none focus:border-amber-500 cursor-pointer"
          >
            {BACKDROP_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Stage Canvas Area */}
      <div
        ref={stageContainerRef}
        className="flex-1 min-h-0 relative overflow-auto studio-scroll flex p-4 sm:p-6"
      >
        {activeView === 'emitter' && (
          <div className="m-auto flex flex-col items-center gap-3 shrink-0">
            <div
              onClick={onRestart}
              title="Click canvas to trigger burst"
              className={`relative border border-[#2b313e] shadow-2xl cursor-pointer select-none overflow-hidden ${BACKDROP_CLASS[backdrop]}`}
              style={{
                width: displayEmitterSize,
                height: displayEmitterSize,
              }}
            >
              <canvas
                ref={emitterCanvasRef}
                className="w-full h-full block"
                style={{
                  imageRendering: params.pixelSize > 1 ? 'pixelated' : 'auto',
                }}
              />

              {showGuides && (
                <svg
                  className="absolute inset-0 w-full h-full pointer-events-none"
                  viewBox="0 0 100 100"
                  preserveAspectRatio="none"
                >
                  {/* Center vertical guide */}
                  <line
                    x1="50"
                    y1="0"
                    x2="50"
                    y2="100"
                    stroke="rgba(245, 158, 11, 0.25)"
                    strokeWidth="0.4"
                    strokeDasharray="2 2"
                  />
                  {/* Emitter origin Y guide */}
                  <line
                    x1="0"
                    y1={params.originY * 100}
                    x2="100"
                    y2={params.originY * 100}
                    stroke="rgba(245, 158, 11, 0.35)"
                    strokeWidth="0.4"
                    strokeDasharray="2 2"
                  />
                  {/* Origin crosshair dot */}
                  <circle
                    cx="50"
                    cy={params.originY * 100}
                    r="1.4"
                    fill="none"
                    stroke="rgba(251, 191, 36, 0.85)"
                    strokeWidth="0.5"
                  />
                </svg>
              )}
            </div>

            <p className="font-mono text-[11px] tabular-nums text-[#7c8496]">
              Tile {params.frameSize}×{params.frameSize} px · {params.emissionMode === 'continuous' ? 'Seamless Loop' : 'One-Shot Burst'} · Seed {params.seed} · Click stage to replay
            </p>
          </div>
        )}

        {activeView === 'sheet' && (
          <div className="m-auto flex flex-col items-center gap-4 max-w-full">
            <div
              className={`relative border border-[#2b313e] shadow-2xl overflow-hidden ${BACKDROP_CLASS[backdrop]}`}
              style={{
                aspectRatio: `${sheetWidth} / ${sheetHeight}`,
                maxWidth: '100%',
                maxHeight: '56vh',
              }}
            >
              <canvas
                ref={sheetCanvasRef}
                className="block w-full h-full"
                style={{
                  imageRendering: params.pixelSize > 1 ? 'pixelated' : 'auto',
                }}
              />

              {/* Interactive Grid Overlay */}
              <div
                className="absolute inset-0 grid"
                style={{
                  gridTemplateColumns: `repeat(${sequence.cols}, minmax(0, 1fr))`,
                  gridTemplateRows: `repeat(${sequence.rows}, minmax(0, 1fr))`,
                  gap:
                    params.padding > 0
                      ? `${(params.padding / sheetHeight) * 100}% ${(params.padding / sheetWidth) * 100}%`
                      : undefined,
                }}
              >
                {Array.from({ length: sequence.cols * sequence.rows }).map((_, idx) => {
                  const hasFrame = idx < sequence.frames.length;
                  const isCurrent = idx === safeFrame;
                  const isHovered = idx === hoveredTile;
                  return (
                    <button
                      key={idx}
                      type="button"
                      disabled={!hasFrame}
                      onMouseEnter={() => setHoveredTile(hasFrame ? idx : null)}
                      onMouseLeave={() => setHoveredTile(null)}
                      onClick={() => {
                        if (!hasFrame) return;
                        onSelectFrame(idx);
                        onSelectView('emitter');
                      }}
                      className={`relative text-left transition-colors ${
                        hasFrame ? 'cursor-pointer' : 'cursor-default'
                      } ${
                        showGuides ? 'border border-white/15' : ''
                      } ${
                        isCurrent
                          ? 'ring-2 ring-inset ring-amber-400 bg-amber-400/10'
                          : isHovered
                          ? 'bg-white/10'
                          : ''
                      }`}
                    >
                      {showGuides && hasFrame && (
                        <span className="absolute top-1 left-1 font-mono text-[10px] tabular-nums text-white/75 bg-black/55 px-1 rounded-xs">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="font-mono text-[11px] tabular-nums text-[#8e96a6] flex flex-wrap items-center justify-center gap-3 text-center">
              <span>
                Sheet: {sheetWidth}×{sheetHeight} px
              </span>
              <span aria-hidden="true">·</span>
              <span>
                Grid: {sequence.cols} cols × {sequence.rows} rows
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {hoveredTile !== null
                  ? `Tile #${hoveredTile + 1} (Col ${(hoveredTile % sequence.cols) + 1}, Row ${
                      Math.floor(hoveredTile / sequence.cols) + 1
                    }) · Click to inspect`
                  : 'Click any tile to inspect in Live Emitter'}
              </span>
            </div>
          </div>
        )}

        {activeView === 'strip' && (
          <div className="m-auto w-full max-w-5xl space-y-3">
            <div className="flex items-center justify-between text-xs text-[#8e96a6]">
              <span>
                Frame-by-Frame Sequence ({sequence.frames.length} frames at {params.fps} fps)
              </span>
              <span className="font-mono tabular-nums">
                Total duration: {sequence.durationSec.toFixed(2)}s
              </span>
            </div>
            <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-2.5">
              {sequence.frames.map((frameCanvas, idx) => (
                <FrameTileButton
                  key={idx}
                  canvas={frameCanvas}
                  index={idx}
                  isSelected={idx === safeFrame}
                  backdropClass={BACKDROP_CLASS[backdrop]}
                  pixelated={params.pixelSize > 1}
                  onClick={() => onSelectFrame(idx)}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Interactive Frame Scrubber */}
      <div className="border-t border-[#222630] bg-[#12151b] px-4 py-2.5">
        <div className="flex items-center gap-1.5 overflow-x-auto studio-scroll pb-0.5">
          {sequence.frames.map((frameCanvas, idx) => (
            <MiniScrubberThumb
              key={idx}
              canvas={frameCanvas}
              index={idx}
              isSelected={idx === safeFrame}
              pixelated={params.pixelSize > 1}
              onClick={() => onSelectFrame(idx)}
            />
          ))}
        </div>
      </div>
    </main>
  );
}

function FrameTileButton({
  canvas,
  index,
  isSelected,
  backdropClass,
  pixelated,
  onClick,
}: {
  canvas: HTMLCanvasElement;
  index: number;
  isSelected: boolean;
  backdropClass: string;
  pixelated: boolean;
  onClick: () => void;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.width = canvas.width;
    el.height = canvas.height;
    const ctx = el.getContext('2d')!;
    ctx.clearRect(0, 0, el.width, el.height);
    ctx.imageSmoothingEnabled = !pixelated;
    ctx.drawImage(canvas, 0, 0);
  }, [canvas, pixelated]);

  return (
    <button
      type="button"
      onClick={onClick}
      className={`group relative aspect-square rounded overflow-hidden border transition-all cursor-pointer ${backdropClass} ${
        isSelected
          ? 'border-amber-400 ring-1 ring-amber-400'
          : 'border-[#272d3a] hover:border-[#495266]'
      }`}
    >
      <canvas
        ref={ref}
        className="w-full h-full block"
        style={{ imageRendering: pixelated ? 'pixelated' : 'auto' }}
      />
      <span
        className={`absolute top-1 left-1.5 font-mono text-[10px] tabular-nums px-1 rounded-xs ${
          isSelected ? 'bg-amber-400 text-[#111318] font-semibold' : 'bg-black/60 text-[#cbd2df]'
        }`}
      >
        {String(index + 1).padStart(2, '0')}
      </span>
    </button>
  );
}

function MiniScrubberThumb({
  canvas,
  index,
  isSelected,
  pixelated,
  onClick,
}: {
  canvas: HTMLCanvasElement;
  index: number;
  isSelected: boolean;
  pixelated: boolean;
  onClick: () => void;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.width = 48;
    el.height = 48;
    const ctx = el.getContext('2d')!;
    ctx.clearRect(0, 0, 48, 48);
    ctx.imageSmoothingEnabled = !pixelated;
    ctx.drawImage(canvas, 0, 0, 48, 48);
  }, [canvas, pixelated]);

  return (
    <button
      type="button"
      onClick={onClick}
      title={`Jump to frame ${index + 1}`}
      className={`relative w-10 h-10 shrink-0 rounded border checkerboard-dark overflow-hidden transition-colors cursor-pointer ${
        isSelected
          ? 'border-amber-400 ring-1 ring-amber-400'
          : 'border-[#272d3a] hover:border-[#4a5368]'
      }`}
    >
      <canvas
        ref={ref}
        className="w-full h-full block"
        style={{ imageRendering: pixelated ? 'pixelated' : 'auto' }}
      />
      <span className="absolute bottom-0 right-0.5 font-mono text-[9px] tabular-nums text-[#aeb6c4]">
        {index + 1}
      </span>
    </button>
  );
}
