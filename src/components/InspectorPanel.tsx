import { Check, Copy, Download, FileArchive, Redo2, RotateCcw, Undo2 } from 'lucide-react';
import { useState } from 'react';
import {
  EmissionMode,
  FxParameters,
  OpacityCurve,
  OutlineMode,
  ParticleShape,
  ShadingStyle,
} from '../types/fx';

type InspectorTab = 'emitter' | 'physics' | 'look' | 'export';

interface InspectorPanelProps {
  params: FxParameters;
  isDirty: boolean;
  cols: number;
  rows: number;
  canUndo: boolean;
  canRedo: boolean;
  undoCount: number;
  redoCount: number;
  onUndo: () => void;
  onRedo: () => void;
  onChange: <K extends keyof FxParameters>(key: K, value: FxParameters[K]) => void;
  onBatchChange: (patch: Partial<FxParameters>) => void;
  onResetPreset: () => void;
  onExportSheetPng: () => void;
  onExportStripPng: () => void;
  onExportSplitZip: (includeAlphaMasks: boolean) => Promise<void>;
  onExportAtlasJson: () => void;
  onCopyAtlasJson: () => Promise<boolean>;
}

const QUICK_PALETTES: { name: string; start: string; mid: string; end: string }[] = [
  { name: 'Amber Fire', start: '#fffbe6', mid: '#ffd24c', end: '#ff6b1a' },
  { name: 'Ocean Water', start: '#ffffff', mid: '#38bdf8', end: '#0284c7' },
  { name: 'Warm Dust', start: '#efe4d0', mid: '#c6b69b', end: '#7f715d' },
  { name: 'Ash Smoke', start: '#d4d4d8', mid: '#71717a', end: '#3f3f46' },
  { name: 'Arcane Cyan', start: '#f0fdff', mid: '#38bdf8', end: '#2563eb' },
  { name: 'Toxic Slime', start: '#f7fee7', mid: '#84cc16', end: '#3f6212' },
];

export function InspectorPanel({
  params,
  isDirty,
  cols,
  rows,
  canUndo,
  canRedo,
  undoCount,
  redoCount,
  onUndo,
  onRedo,
  onChange,
  onBatchChange,
  onResetPreset,
  onExportSheetPng,
  onExportStripPng,
  onExportSplitZip,
  onExportAtlasJson,
  onCopyAtlasJson,
}: InspectorPanelProps) {
  const [activeTab, setActiveTab] = useState<InspectorTab>('emitter');
  const [copiedJson, setCopiedJson] = useState(false);
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [includeAlphaMasks, setIncludeAlphaMasks] = useState(false);

  const sheetWidth = cols * params.frameSize + Math.max(0, cols - 1) * params.padding;
  const sheetHeight = rows * params.frameSize + Math.max(0, rows - 1) * params.padding;

  const handleCopyJson = async () => {
    const ok = await onCopyAtlasJson();
    if (ok) {
      setCopiedJson(true);
      setTimeout(() => setCopiedJson(false), 1800);
    }
  };

  return (
    <aside className="relative z-10 w-full lg:w-[304px] xl:w-[332px] shrink-0 border-t lg:border-t-0 lg:border-l border-[#222630] bg-[#12151b] flex flex-col min-h-0 lg:overflow-hidden">
      {/* Inspector Header + Tabs */}
      <div className="px-4 pt-3.5 pb-3 border-b border-[#222630] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-[#f1f3f7]">
            Parameters
          </h2>
          <div className="flex items-center gap-1.5">
            <div className="inline-flex items-center rounded border border-[#262b36] bg-[#0e1014] p-0.5">
              <button
                type="button"
                disabled={!canUndo}
                onClick={onUndo}
                title={canUndo ? `Undo (Ctrl+Z) · ${undoCount}` : 'Nothing to undo'}
                aria-label="Undo parameter change"
                className="p-1 text-[#c6cddb] hover:text-[#f8fafc] hover:bg-[#1e2430] disabled:opacity-30 disabled:hover:bg-transparent disabled:cursor-not-allowed rounded-sm transition-colors cursor-pointer"
              >
                <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={!canRedo}
                onClick={onRedo}
                title={canRedo ? `Redo (Ctrl+Shift+Z) · ${redoCount}` : 'Nothing to redo'}
                aria-label="Redo parameter change"
                className="p-1 text-[#c6cddb] hover:text-[#f8fafc] hover:bg-[#1e2430] disabled:opacity-30 disabled:hover:bg-transparent disabled:cursor-not-allowed rounded-sm transition-colors cursor-pointer"
              >
                <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>
            {isDirty && (
              <button
                type="button"
                onClick={onResetPreset}
                className="inline-flex items-center gap-1 text-xs font-medium text-amber-400 hover:text-amber-300 transition-colors cursor-pointer whitespace-nowrap ml-1"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                Reset
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1 p-1 bg-[#0e1014] border border-[#222630] rounded-md">
          {(
            [
              { id: 'emitter', label: 'Emitter' },
              { id: 'physics', label: 'Physics' },
              { id: 'look', label: 'Look' },
              { id: 'export', label: 'Export' },
            ] as { id: InspectorTab; label: string }[]
          ).map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#222733] text-[#f8fafc]'
                    : 'text-[#8e96a6] hover:text-[#d4d9e3]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Inspector Scrollable Controls */}
      <div className="flex-1 overflow-y-auto studio-scroll p-4 space-y-5">
        {activeTab === 'emitter' && (
          <>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-[#b8c0cf]">
                  Emission Mode
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'burst', label: 'Burst' },
                      { id: 'continuous', label: 'Seamless Loop' },
                      { id: 'radial', label: 'Radial Ring' },
                      { id: 'cone', label: 'Directional Cone' },
                    ] as { id: EmissionMode; label: string }[]
                  ).map((mode) => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => onChange('emissionMode', mode.id)}
                      className={`px-2.5 py-2 text-xs font-medium rounded border text-left transition-colors cursor-pointer whitespace-nowrap ${
                        params.emissionMode === mode.id
                          ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                          : 'bg-[#171b23] border-[#262c38] text-[#9ea6b5] hover:text-[#e8eaef]'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>

              <SliderRow
                label="Particle Count"
                value={params.particleCount}
                min={4}
                max={120}
                step={1}
                onChange={(v) => onChange('particleCount', v)}
              />

              <SliderRow
                label="Spawn Radius"
                value={params.spawnRadius}
                min={0}
                max={48}
                step={1}
                unit="px"
                onChange={(v) => onChange('spawnRadius', v)}
              />

              <SliderRow
                label="Origin Vertical Anchor"
                value={Math.round(params.originY * 100)}
                min={15}
                max={90}
                step={1}
                unit="%"
                onChange={(v) => onChange('originY', v / 100)}
              />

              {params.emissionMode !== 'continuous' && (
                <SliderRow
                  label="Burst Spawn Window"
                  value={Math.round(params.spawnWindow * 100)}
                  min={0}
                  max={60}
                  step={2}
                  unit="%"
                  onChange={(v) => onChange('spawnWindow', v / 100)}
                />
              )}

              <SeedInput
                seed={params.seed}
                onChange={(val) => onChange('seed', val)}
              />
            </div>

            <div className="border-t border-[#222630] pt-4 space-y-3">
              <h3 className="text-xs font-semibold text-[#e8eaef]">
                Secondary Accent Layers
              </h3>

              {/* Core Flash */}
              <div className="space-y-2">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-xs text-[#b8c0cf]">Core Star Flash</span>
                  <input
                    type="checkbox"
                    checked={params.flashEnabled}
                    onChange={(e) => onChange('flashEnabled', e.target.checked)}
                    className="accent-amber-400 w-4 h-4 cursor-pointer"
                  />
                </label>
                {params.flashEnabled && (
                  <div className="pl-2 space-y-2">
                    <SliderRow
                      label="Flash Radius"
                      value={params.flashSize}
                      min={10}
                      max={64}
                      step={1}
                      unit="px"
                      onChange={(v) => onChange('flashSize', v)}
                    />
                    <ColorField
                      label="Flash Color"
                      value={params.flashColor}
                      onChange={(v) => onChange('flashColor', v)}
                    />
                  </div>
                )}
              </div>

              {/* Shockwave / Water Ripples */}
              <div className="space-y-2">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-xs text-[#b8c0cf]">Shockwave / Water Ripples</span>
                  <input
                    type="checkbox"
                    checked={params.ringEnabled}
                    onChange={(e) => onChange('ringEnabled', e.target.checked)}
                    className="accent-amber-400 w-4 h-4 cursor-pointer"
                  />
                </label>
                {params.ringEnabled && (
                  <div className="pl-2 space-y-2">
                    <SliderRow
                      label="Ripple Rings"
                      value={params.ringCount}
                      min={1}
                      max={3}
                      step={1}
                      onChange={(v) => onChange('ringCount', v)}
                    />
                    <SliderRow
                      label="Max Ring Radius"
                      value={params.ringMaxRadius}
                      min={16}
                      max={64}
                      step={1}
                      unit="px"
                      onChange={(v) => onChange('ringMaxRadius', v)}
                    />
                    <SliderRow
                      label="Ring Stroke"
                      value={params.ringWidth}
                      min={1}
                      max={10}
                      step={0.5}
                      unit="px"
                      onChange={(v) => onChange('ringWidth', v)}
                    />
                    <ColorField
                      label="Ring Color"
                      value={params.ringColor}
                      onChange={(v) => onChange('ringColor', v)}
                    />
                  </div>
                )}
              </div>

              {/* Crescent Slash Arcs */}
              <div className="space-y-2">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-xs text-[#b8c0cf]">Crescent Slash Arcs</span>
                  <input
                    type="checkbox"
                    checked={params.arcsEnabled}
                    onChange={(e) => onChange('arcsEnabled', e.target.checked)}
                    className="accent-amber-400 w-4 h-4 cursor-pointer"
                  />
                </label>
                {params.arcsEnabled && (
                  <div className="pl-2 space-y-2">
                    <SliderRow
                      label="Arc Count"
                      value={params.arcCount}
                      min={1}
                      max={6}
                      step={1}
                      onChange={(v) => onChange('arcCount', v)}
                    />
                    <SliderRow
                      label="Arc Radius"
                      value={params.arcRadius}
                      min={16}
                      max={62}
                      step={1}
                      unit="px"
                      onChange={(v) => onChange('arcRadius', v)}
                    />
                    <ColorField
                      label="Arc Color"
                      value={params.arcColor}
                      onChange={(v) => onChange('arcColor', v)}
                    />
                  </div>
                )}
              </div>

              {/* Secondary Sparks */}
              <div className="space-y-2">
                <label className="flex items-center justify-between gap-2 cursor-pointer">
                  <span className="text-xs text-[#b8c0cf]">Embers &amp; Droplet Sparks</span>
                  <input
                    type="checkbox"
                    checked={params.sparksEnabled}
                    onChange={(e) => onChange('sparksEnabled', e.target.checked)}
                    className="accent-amber-400 w-4 h-4 cursor-pointer"
                  />
                </label>
                {params.sparksEnabled && (
                  <div className="pl-2 space-y-2">
                    <SliderRow
                      label="Spark Count"
                      value={params.sparkCount}
                      min={2}
                      max={48}
                      step={1}
                      onChange={(v) => onChange('sparkCount', v)}
                    />
                    <ColorField
                      label="Spark Color"
                      value={params.sparkColor}
                      onChange={(v) => onChange('sparkColor', v)}
                    />
                  </div>
                )}
              </div>
            </div>
          </>
        )}

        {activeTab === 'physics' && (
          <div className="space-y-3.5">
            <SliderRow
              label="Min Speed"
              value={params.speedMin}
              min={0}
              max={240}
              step={2}
              unit="px/s"
              onChange={(v) =>
                onBatchChange({
                  speedMin: v,
                  speedMax: Math.max(v, params.speedMax),
                })
              }
            />

            <SliderRow
              label="Max Speed"
              value={params.speedMax}
              min={5}
              max={260}
              step={2}
              unit="px/s"
              onChange={(v) =>
                onBatchChange({
                  speedMax: v,
                  speedMin: Math.min(v, params.speedMin),
                })
              }
            />

            <SliderRow
              label="Direction Angle"
              value={params.directionAngle}
              min={-180}
              max={180}
              step={5}
              unit="°"
              onChange={(v) => onChange('directionAngle', v)}
            />

            <SliderRow
              label="Spread Angle"
              value={params.spreadAngle}
              min={0}
              max={360}
              step={4}
              unit="°"
              onChange={(v) => onChange('spreadAngle', v)}
            />

            <div className="border-t border-[#222630] pt-3.5 space-y-3.5">
              <SliderRow
                label="Gravity (Up / Down)"
                value={params.gravity}
                min={-300}
                max={500}
                step={10}
                unit="px/s²"
                onChange={(v) => onChange('gravity', v)}
              />

              <SliderRow
                label="Air Drag"
                value={Number(params.drag.toFixed(2))}
                min={0}
                max={0.25}
                step={0.01}
                onChange={(v) => onChange('drag', v)}
              />

              <SliderRow
                label="Curl Turbulence"
                value={params.turbulence}
                min={0}
                max={140}
                step={2}
                onChange={(v) => onChange('turbulence', v)}
              />

              <SliderRow
                label="Erosion / Tear Cutouts"
                value={Math.round(params.erosion * 100)}
                min={0}
                max={100}
                step={5}
                unit="%"
                onChange={(v) => onChange('erosion', v / 100)}
              />
            </div>

            <div className="border-t border-[#222630] pt-3.5 space-y-3.5">
              <SliderRow
                label="Start Size"
                value={params.sizeStart}
                min={1}
                max={42}
                step={0.5}
                unit="px"
                onChange={(v) => onChange('sizeStart', v)}
              />

              <SliderRow
                label="End Size"
                value={params.sizeEnd}
                min={0.5}
                max={42}
                step={0.5}
                unit="px"
                onChange={(v) => onChange('sizeEnd', v)}
              />

              <SliderRow
                label="Velocity Stretch"
                value={Number(params.stretch.toFixed(2))}
                min={0}
                max={2.4}
                step={0.05}
                onChange={(v) => onChange('stretch', v)}
              />

              <SliderRow
                label="Spin Speed"
                value={params.rotationSpeed}
                min={0}
                max={240}
                step={5}
                unit="°/s"
                onChange={(v) => onChange('rotationSpeed', v)}
              />
            </div>
          </div>
        )}

        {activeTab === 'look' && (
          <div className="space-y-4">
            {/* Render Style */}
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#b8c0cf]">
                Render Style
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'stylized', label: 'Stylized Cel' },
                    { id: 'smooth', label: 'Soft Smooth' },
                    { id: 'additive', label: 'Additive' },
                  ] as { id: ShadingStyle; label: string }[]
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => onChange('shading', s.id)}
                    className={`px-2 py-1.5 text-xs font-medium rounded border text-center transition-colors cursor-pointer whitespace-nowrap ${
                      params.shading === s.id
                        ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                        : 'bg-[#171b23] border-[#262c38] text-[#9ea6b5] hover:text-[#e8eaef]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Particle Shape */}
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#b8c0cf]">
                Silhouette Shape
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    { id: 'toon-blob', label: 'Cauliflower Puff' },
                    { id: 'flame-tongue', label: 'Flame Tongue' },
                    { id: 'liquid-tendril', label: 'Liquid Tendril' },
                    { id: 'wind-ribbon', label: 'Wind Ribbon' },
                    { id: 'spark-streak', label: 'Spark Streak' },
                    { id: 'soft-orb', label: 'Soft Orb' },
                    { id: 'starburst', label: 'Starburst' },
                    { id: 'pixel-square', label: 'Pixel Square' },
                  ] as { id: ParticleShape; label: string }[]
                ).map((shape) => (
                  <button
                    key={shape.id}
                    type="button"
                    onClick={() => onChange('shape', shape.id)}
                    className={`px-2.5 py-1.5 text-xs font-medium rounded border text-left transition-colors cursor-pointer whitespace-nowrap ${
                      params.shape === shape.id
                        ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                        : 'bg-[#171b23] border-[#262c38] text-[#9ea6b5] hover:text-[#e8eaef]'
                    }`}
                  >
                    {shape.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Stylized Cel & Bloom Controls */}
            <div className="border-t border-[#222630] pt-4 space-y-3.5">
              {params.shading === 'stylized' && (
                <>
                  <div className="space-y-1.5">
                    <span className="block text-xs font-medium text-[#b8c0cf]">
                      Cel Tonal Bands
                    </span>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[2, 3, 4].map((b) => (
                        <button
                          key={b}
                          type="button"
                          onClick={() => onChange('celBands', b)}
                          className={`py-1.5 font-mono text-xs tabular-nums rounded border transition-colors cursor-pointer ${
                            params.celBands === b
                              ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                              : 'bg-[#171b23] border-[#262c38] text-[#9ea6b5] hover:text-[#e8eaef]'
                          }`}
                        >
                          {b} Bands
                        </button>
                      ))}
                    </div>
                  </div>

                  <SliderRow
                    label="Blob Merge Cohesion"
                    value={Math.round(params.cohesion * 100)}
                    min={0}
                    max={100}
                    step={5}
                    unit="%"
                    onChange={(v) => onChange('cohesion', v / 100)}
                  />

                  <SliderRow
                    label="Cel Light Angle"
                    value={params.lightAngle}
                    min={-180}
                    max={180}
                    step={5}
                    unit="°"
                    onChange={(v) => onChange('lightAngle', v)}
                  />
                </>
              )}

              {/* Hand-Drawn Ink & Line Boil */}
              <div className="border-t border-[#222630] pt-3.5 space-y-3.5">
                <span className="block text-xs font-semibold text-[#e8eaef]">
                  Hand-Drawn Ink Feel
                </span>

                <SliderRow
                  label="Hand-Drawn Wobble"
                  value={Math.round((params.handDrawn ?? 0) * 100)}
                  min={0}
                  max={100}
                  step={5}
                  unit="%"
                  onChange={(v) => onChange('handDrawn', v / 100)}
                />

                <SliderRow
                  label="Animation Line Boil"
                  value={Math.round((params.lineBoil ?? 0) * 100)}
                  min={0}
                  max={100}
                  step={5}
                  unit="%"
                  onChange={(v) => onChange('lineBoil', v / 100)}
                />

                {params.shading === 'stylized' && (
                  <>
                    <SliderRow
                      label="Inner Ink Fold Lines"
                      value={Math.round((params.innerInk ?? 0) * 100)}
                      min={0}
                      max={100}
                      step={5}
                      unit="%"
                      onChange={(v) => onChange('innerInk', v / 100)}
                    />

                    <SliderRow
                      label="Sketch Grain & Hatching"
                      value={Math.round((params.sketchGrain ?? 0) * 100)}
                      min={0}
                      max={100}
                      step={5}
                      unit="%"
                      onChange={(v) => onChange('sketchGrain', v / 100)}
                    />
                  </>
                )}
              </div>

              <div className="border-t border-[#222630] pt-3.5 space-y-3.5">
                <SliderRow
                  label="Outer Bloom / Glow"
                  value={Math.round(params.glowIntensity * 100)}
                  min={0}
                  max={100}
                  step={5}
                  unit="%"
                  onChange={(v) => onChange('glowIntensity', v / 100)}
                />

                <SliderRow
                  label="Smoke Afterburn (Explosions)"
                  value={Math.round(params.smokeAfterburn * 100)}
                  min={0}
                  max={100}
                  step={5}
                  unit="%"
                  onChange={(v) => onChange('smokeAfterburn', v / 100)}
                />
              </div>
            </div>

            {/* 3-Stop Color Ramp */}
            <div className="border-t border-[#222630] pt-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[#b8c0cf]">Color Palette Bands</span>
              </div>

              <div
                className="h-3 w-full rounded border border-[#2b313e]"
                style={{
                  background: `linear-gradient(90deg, ${params.colorStart} 0%, ${params.colorMid} 48%, ${params.colorEnd} 100%)`,
                }}
              />

              <div className="space-y-2">
                <ColorField
                  label="Core / Highlight"
                  value={params.colorStart}
                  onChange={(v) => onChange('colorStart', v)}
                />
                <ColorField
                  label="Mid Body"
                  value={params.colorMid}
                  onChange={(v) => onChange('colorMid', v)}
                />
                <ColorField
                  label="Outer / Shadow"
                  value={params.colorEnd}
                  onChange={(v) => onChange('colorEnd', v)}
                />
              </div>

              {/* Quick Palettes */}
              <div className="pt-1">
                <span className="block text-[11px] text-[#7c8496] mb-1.5">
                  Quick Ramps
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {QUICK_PALETTES.map((pal) => (
                    <button
                      key={pal.name}
                      type="button"
                      onClick={() =>
                        onBatchChange({
                          colorStart: pal.start,
                          colorMid: pal.mid,
                          colorEnd: pal.end,
                        })
                      }
                      className="flex items-center gap-1.5 px-2 py-1 text-[11px] bg-[#171b23] hover:bg-[#1f2530] border border-[#262c38] rounded text-[#cbd2df] cursor-pointer truncate"
                    >
                      <span
                        className="w-3 h-3 rounded-xs shrink-0"
                        style={{
                          background: `linear-gradient(135deg, ${pal.start}, ${pal.mid}, ${pal.end})`,
                        }}
                      />
                      <span className="truncate">{pal.name.split(' ')[1]}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Opacity, Outline & Pixel Art */}
            <div className="border-t border-[#222630] pt-4 space-y-3.5">
              <SliderRow
                label="Master Opacity"
                value={Math.round(params.opacity * 100)}
                min={10}
                max={100}
                step={2}
                unit="%"
                onChange={(v) => onChange('opacity', v / 100)}
              />

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-[#b8c0cf]">
                  Opacity Curve
                </span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { id: 'fade-out', label: 'Fade Out' },
                      { id: 'bell', label: 'Smooth Bell' },
                      { id: 'sharp-pop', label: 'Sharp Pop' },
                      { id: 'steady', label: 'Steady Hold' },
                    ] as { id: OpacityCurve; label: string }[]
                  ).map((curve) => (
                    <button
                      key={curve.id}
                      type="button"
                      onClick={() => onChange('opacityCurve', curve.id)}
                      className={`px-2 py-1.5 text-xs font-medium rounded border text-left transition-colors cursor-pointer whitespace-nowrap ${
                        params.opacityCurve === curve.id
                          ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                          : 'bg-[#171b23] border-[#262c38] text-[#9ea6b5] hover:text-[#e8eaef]'
                      }`}
                    >
                      {curve.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-medium text-[#b8c0cf]">
                  Edge Outline
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'none', label: 'None' },
                      { id: 'dark-ink', label: 'Toon Ink' },
                      { id: 'bright-rim', label: 'Core Glow' },
                    ] as { id: OutlineMode; label: string }[]
                  ).map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      onClick={() => onChange('outlineMode', o.id)}
                      className={`px-2 py-1.5 text-xs font-medium rounded border text-center transition-colors cursor-pointer whitespace-nowrap ${
                        params.outlineMode === o.id
                          ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                          : 'bg-[#171b23] border-[#262c38] text-[#9ea6b5] hover:text-[#e8eaef]'
                      }`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
                {params.outlineMode !== 'none' && (
                  <div className="pt-1 space-y-2">
                    <SliderRow
                      label="Outline Width"
                      value={params.outlineWidth}
                      min={1}
                      max={4}
                      step={0.2}
                      unit="px"
                      onChange={(v) => onChange('outlineWidth', v)}
                    />
                    <ColorField
                      label="Outline Color"
                      value={params.outlineColor}
                      onChange={(v) => onChange('outlineColor', v)}
                    />
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs font-medium text-[#b8c0cf]">
                  Pixel Art Quantize
                </span>
                <div className="grid grid-cols-5 gap-1">
                  {[1, 2, 3, 4, 6].map((px) => (
                    <button
                      key={px}
                      type="button"
                      onClick={() => onChange('pixelSize', px)}
                      className={`py-1.5 font-mono text-xs tabular-nums rounded border transition-colors cursor-pointer ${
                        params.pixelSize === px
                          ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                          : 'bg-[#171b23] border-[#262c38] text-[#9ea6b5] hover:text-[#e8eaef]'
                      }`}
                    >
                      {px === 1 ? 'Off' : `${px}px`}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'export' && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#b8c0cf]">
                Tile Resolution
              </span>
              <div className="grid grid-cols-4 gap-1.5">
                {[64, 96, 128, 256].map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => onChange('frameSize', sz)}
                    className={`py-1.5 font-mono text-xs tabular-nums rounded border transition-colors cursor-pointer ${
                      params.frameSize === sz
                        ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                        : 'bg-[#171b23] border-[#262c38] text-[#9ea6b5] hover:text-[#e8eaef]'
                    }`}
                  >
                    {sz}px
                  </button>
                ))}
              </div>
            </div>

            <SliderRow
              label="Total Frames"
              value={params.frameCount}
              min={4}
              max={36}
              step={1}
              unit="f"
              onChange={(v) => onChange('frameCount', v)}
            />

            <SliderRow
              label="Playback Frame Rate"
              value={params.fps}
              min={6}
              max={60}
              step={1}
              unit="fps"
              onChange={(v) => onChange('fps', v)}
            />

            <SliderRow
              label={`Grid Columns${params.columns === 0 ? ` (Auto: ${cols})` : ''}`}
              value={params.columns}
              min={0}
              max={12}
              step={1}
              onChange={(v) => onChange('columns', v)}
            />

            <SliderRow
              label="Cell Padding"
              value={params.padding}
              min={0}
              max={8}
              step={1}
              unit="px"
              onChange={(v) => onChange('padding', v)}
            />

            {/* Output Summary */}
            <div className="border-t border-[#222630] pt-4 space-y-2 text-xs">
              <div className="flex items-center justify-between text-[#8e96a6]">
                <span>Output Texture</span>
                <span className="font-mono tabular-nums text-[#e8eaef]">
                  {sheetWidth} × {sheetHeight} px
                </span>
              </div>
              <div className="flex items-center justify-between text-[#8e96a6]">
                <span>Grid Layout</span>
                <span className="font-mono tabular-nums text-[#e8eaef]">
                  {cols} cols × {rows} rows
                </span>
              </div>
              <div className="flex items-center justify-between text-[#8e96a6]">
                <span>Sequence Duration</span>
                <span className="font-mono tabular-nums text-[#e8eaef]">
                  {(params.frameCount / params.fps).toFixed(2)}s
                </span>
              </div>
            </div>

            {/* Export Actions */}
            <div className="border-t border-[#222630] pt-4 space-y-2">
              <button
                type="button"
                onClick={onExportSheetPng}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-[#111318] bg-amber-400 hover:bg-amber-300 rounded-md transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Download Sprite Sheet (.PNG)
              </button>

              <button
                type="button"
                onClick={onExportStripPng}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-[#e8eaef] bg-[#1a1e27] hover:bg-[#232834] border border-[#2a303d] rounded-md transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                Download 1-Row Strip (.PNG)
              </button>

              <div className="pt-1 space-y-2">
                <button
                  type="button"
                  disabled={isExportingZip}
                  onClick={async () => {
                    if (isExportingZip) return;
                    setIsExportingZip(true);
                    try {
                      await onExportSplitZip(includeAlphaMasks);
                    } finally {
                      setIsExportingZip(false);
                    }
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-semibold text-[#f8fafc] bg-[#1d2433] hover:bg-[#273145] disabled:opacity-40 border border-amber-400/40 rounded-md transition-colors cursor-pointer"
                >
                  <FileArchive className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                  {isExportingZip
                    ? 'Packaging RGBA ZIP…'
                    : `Download Split Frames (.ZIP · RGBA)`}
                </button>
                <label className="flex items-center justify-between gap-2 px-0.5 cursor-pointer">
                  <span className="text-[11px] text-[#9ea6b5]">Include separate alpha masks</span>
                  <input
                    type="checkbox"
                    checked={includeAlphaMasks}
                    onChange={(e) => setIncludeAlphaMasks(e.target.checked)}
                    className="accent-amber-400 cursor-pointer"
                  />
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onExportAtlasJson}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#cbd2df] bg-[#171b23] hover:bg-[#212632] border border-[#262c38] rounded-md transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Atlas .JSON
                </button>

                <button
                  type="button"
                  onClick={handleCopyJson}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#cbd2df] bg-[#171b23] hover:bg-[#212632] border border-[#262c38] rounded-md transition-colors cursor-pointer"
                >
                  {copiedJson ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      Copy JSON
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

function SliderRow({
  label,
  value,
  min,
  max,
  step,
  unit,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-[#b8c0cf]">{label}</span>
        <span className="font-mono text-xs tabular-nums text-[#e8eaef]">
          {value}
          {unit ? <span className="text-[#7c8496] ml-0.5">{unit}</span> : null}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="studio-slider"
      />
    </div>
  );
}

function SeedInput({
  seed,
  onChange,
}: {
  seed: number;
  onChange: (value: number) => void;
}) {
  const [draft, setDraft] = useState(String(seed));
  const [prevSeed, setPrevSeed] = useState(seed);

  if (seed !== prevSeed) {
    setPrevSeed(seed);
    setDraft(String(seed));
  }

  return (
    <div className="pt-1 flex items-center justify-between gap-3">
      <label htmlFor="seed-input" className="text-xs font-medium text-[#b8c0cf]">
        Deterministic Seed
      </label>
      <div className="flex items-center gap-1.5">
        <input
          id="seed-input"
          type="text"
          inputMode="numeric"
          value={draft}
          onChange={(e) => {
            const raw = e.target.value.replace(/[^0-9]/g, '');
            setDraft(raw);
            const parsed = parseInt(raw, 10);
            if (!isNaN(parsed)) {
              onChange(parsed);
            }
          }}
          onBlur={() => {
            const parsed = parseInt(draft, 10);
            if (isNaN(parsed)) {
              setDraft(String(seed));
            } else {
              setDraft(String(parsed));
              onChange(parsed);
            }
          }}
          className="w-24 px-2 py-1 text-right font-mono text-xs tabular-nums bg-[#0e1014] border border-[#262c38] rounded text-[#e8eaef] focus:outline-none focus:border-amber-500"
        />
        <button
          type="button"
          onClick={() => onChange(Math.floor(1000 + Math.random() * 89999))}
          className="px-2.5 py-1 text-xs font-medium bg-[#1a1e27] hover:bg-[#232834] border border-[#2a303d] rounded text-[#d4d9e3] cursor-pointer"
        >
          Roll
        </button>
      </div>
    </div>
  );
}

function normalizeHex(raw: string): string | null {
  const clean = raw.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(clean)) return `#${clean.toLowerCase()}`;
  if (/^[0-9a-fA-F]{3}$/.test(clean)) {
    return `#${clean[0]}${clean[0]}${clean[1]}${clean[1]}${clean[2]}${clean[2]}`.toLowerCase();
  }
  return null;
}

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [prevValue, setPrevValue] = useState(value);

  if (value !== prevValue) {
    setPrevValue(value);
    setDraft(value);
  }

  const normalized = normalizeHex(value) ?? '#ffffff';

  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs text-[#9ea6b5]">{label}</span>
      <div className="flex items-center gap-1.5">
        <input
          type="color"
          value={normalized}
          onChange={(e) => {
            setDraft(e.target.value);
            onChange(e.target.value);
          }}
          aria-label={label}
          className="w-6 h-6 p-0 border border-[#2c3342] rounded bg-transparent cursor-pointer"
        />
        <input
          type="text"
          value={draft}
          onChange={(e) => {
            const next = e.target.value;
            setDraft(next);
            const valid = normalizeHex(next);
            if (valid) onChange(valid);
          }}
          onBlur={() => {
            const valid = normalizeHex(draft);
            if (valid) {
              setDraft(valid);
              onChange(valid);
            } else {
              setDraft(value);
            }
          }}
          maxLength={7}
          className="w-20 px-2 py-1 font-mono text-[11px] bg-[#0e1014] border border-[#262c38] rounded text-[#e8eaef] focus:outline-none focus:border-amber-500"
        />
      </div>
    </div>
  );
}
