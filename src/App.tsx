import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { InspectorPanel } from './components/InspectorPanel';
import { PresetSidebar } from './components/PresetSidebar';
import { SpriteInputWorkspace } from './components/SpriteInputWorkspace';
import { StageViewport } from './components/StageViewport';
import { TopBar } from './components/TopBar';
import { FX_PRESETS } from './data/presets';
import {
  bakeCustomHorizontalStrip,
  bakeCustomSpriteSheet,
  buildCustomAtlasJson,
  createPresetThumbnail,
  DEFAULT_CUSTOM_SHEET_SETTINGS,
  DEFAULT_SPRITE_ADJUSTMENTS,
  loadDataUrlAsSpriteFrame,
  loadImageFileAsSpriteFrame,
  renderCustomFrameRgbaCanvas,
  resolveCustomSheetLayout,
  serializeFrameToSavedData,
  SplitExportSizeMode,
} from './engine/customSheetEngine';
import {
  bakeFxSequence,
  bakeHorizontalStrip,
  bakeSpriteSheet,
  buildAtlasJson,
} from './engine/particleEngine';
import {
  deleteSpritePresetFromStore,
  loadAllSpritePresets,
  saveSpritePresetToStore,
} from './engine/spritePresetStore';
import {
  buildAlphaMatteCanvas,
  canvasToPngBytes,
  createZipBlob,
  ZipFileEntry,
} from './engine/zipExport';
import { useParameterHistory } from './hooks/useParameterHistory';
import {
  CustomSheetSettings,
  CustomSpriteFrame,
  CustomSpritePreset,
  FxCategory,
  FxParameters,
  FxPreset,
  SpriteAdjustments,
  WorkspaceView,
} from './types/fx';

interface FxSnapshot {
  selectedPresetId: string;
  params: FxParameters;
}

interface CustomWorkspaceSnapshot {
  frames: CustomSpriteFrame[];
  settings: CustomSheetSettings;
}

const CUSTOM_STORAGE_KEY = 'atelier_fx_custom_presets_v1';

function loadCustomPresets(): FxPreset[] {
  try {
    const raw = localStorage.getItem(CUSTOM_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const fallback = FX_PRESETS[0].params;
    return parsed.map((p: FxPreset) => ({
      ...p,
      params: { ...fallback, ...p.params },
    }));
  } catch {
    return [];
  }
}

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '') || 'fx_sprite'
  );
}

function downloadCanvasPng(canvas: HTMLCanvasElement, filename: string) {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 'image/png');
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function downloadTextFile(content: string, filename: string, mime = 'application/json') {
  const blob = new Blob([content], { type: mime });
  downloadBlob(blob, filename);
}

export default function App() {
  const [customPresets, setCustomPresets] = useState<FxPreset[]>(loadCustomPresets);
  const allPresets = useMemo(() => [...customPresets, ...FX_PRESETS], [customPresets]);

  // Procedural FX parameter history (undo/redo across all FX parameters & presets)
  const fxHistory = useParameterHistory<FxSnapshot>(() => ({
    selectedPresetId: FX_PRESETS[4].id, // Concussive Blast default
    params: { ...FX_PRESETS[4].params },
  }));
  const { selectedPresetId, params } = fxHistory.state;

  const [activeView, setActiveView] = useState<WorkspaceView>('emitter');
  const [currentFrame, setCurrentFrame] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  // Sprite Input workspace history (undo/redo across all Color, Transform, Pack & Frame edits)
  const customHistory = useParameterHistory<CustomWorkspaceSnapshot>(() => ({
    frames: [],
    settings: {
      ...DEFAULT_CUSTOM_SHEET_SETTINGS,
      adjustments: { ...DEFAULT_SPRITE_ADJUSTMENTS },
    },
  }));
  const { frames: customFrames, settings: customSheetSettings } = customHistory.state;
  const customSettingsRef = useRef<CustomSheetSettings>(customSheetSettings);
  customSettingsRef.current = customSheetSettings;

  const [savedSpritePresets, setSavedSpritePresets] = useState<CustomSpritePreset[]>([]);

  // Load saved custom sprite presets from IndexedDB on mount
  useEffect(() => {
    let active = true;
    loadAllSpritePresets().then((items) => {
      if (active) setSavedSpritePresets(items);
    });
    return () => {
      active = false;
    };
  }, []);

  const selectedPreset = useMemo(
    () => allPresets.find((p) => p.id === selectedPresetId) ?? FX_PRESETS[0],
    [allPresets, selectedPresetId]
  );

  const isDirty = useMemo(
    () => JSON.stringify(params) !== JSON.stringify(selectedPreset.params),
    [params, selectedPreset]
  );

  // Bake deterministic sequence whenever parameters change
  const sequence = useMemo(() => bakeFxSequence(params), [params]);

  // Keep currentFrame in bounds if frameCount shrinks
  useEffect(() => {
    setCurrentFrame((prev) => (prev >= sequence.frames.length ? 0 : prev));
  }, [sequence.frames.length]);

  // Playback animation loop (paused while viewing Sprite Input tab)
  const lastTickRef = useRef<number>(0);
  const accumRef = useRef<number>(0);

  useEffect(() => {
    if (!isPlaying || activeView === 'input') return;
    let rafId = 0;
    const frameIntervalMs = 1000 / Math.max(6, params.fps);
    lastTickRef.current = performance.now();
    accumRef.current = 0;

    const tick = (now: number) => {
      const delta = Math.min(100, now - lastTickRef.current);
      lastTickRef.current = now;
      accumRef.current += delta;

      if (accumRef.current >= frameIntervalMs) {
        const steps = Math.floor(accumRef.current / frameIntervalMs);
        accumRef.current -= steps * frameIntervalMs;
        setCurrentFrame((prev) => (prev + steps) % sequence.frames.length);
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, activeView, params.fps, sequence.frames.length]);

  // Keyboard playback shortcuts (Space = play/pause, Left/Right = step)
  useEffect(() => {
    if (activeView === 'input') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;

      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        setIsPlaying(false);
        setCurrentFrame((prev) => (prev - 1 + sequence.frames.length) % sequence.frames.length);
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        setIsPlaying(false);
        setCurrentFrame((prev) => (prev + 1) % sequence.frames.length);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeView, sequence.frames.length]);

  const showNotice = useCallback((msg: string) => {
    setExportNotice(msg);
    setTimeout(() => {
      setExportNotice((curr) => (curr === msg ? null : curr));
    }, 2400);
  }, []);

  const handleUndo = useCallback(() => {
    const ok = activeView === 'input' ? customHistory.undo() : fxHistory.undo();
    if (ok) {
      showNotice('Undid parameter change');
    }
  }, [activeView, customHistory, fxHistory, showNotice]);

  const handleRedo = useCallback(() => {
    const ok = activeView === 'input' ? customHistory.redo() : fxHistory.redo();
    if (ok) {
      showNotice('Redid parameter change');
    }
  }, [activeView, customHistory, fxHistory, showNotice]);

  // Global keyboard shortcuts for Undo (Ctrl/Cmd+Z) and Redo (Ctrl/Cmd+Shift+Z or Ctrl/Cmd+Y)
  useEffect(() => {
    const onUndoRedoKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (target) {
        if (target.isContentEditable || target.tagName === 'TEXTAREA') return;
        if (target.tagName === 'INPUT') {
          const inputType = (target as HTMLInputElement).type.toLowerCase();
          if (
            inputType === 'text' ||
            inputType === 'search' ||
            inputType === 'email' ||
            inputType === 'url' ||
            inputType === 'password' ||
            inputType === 'number'
          ) {
            return;
          }
        }
      }

      const key = e.key.toLowerCase();
      if (key === 'z' && !e.shiftKey) {
        e.preventDefault();
        handleUndo();
      } else if ((key === 'z' && e.shiftKey) || key === 'y') {
        e.preventDefault();
        handleRedo();
      }
    };
    window.addEventListener('keydown', onUndoRedoKeyDown);
    return () => window.removeEventListener('keydown', onUndoRedoKeyDown);
  }, [handleUndo, handleRedo]);

  const handleSelectPreset = useCallback(
    (preset: FxPreset) => {
      fxHistory.set(
        {
          selectedPresetId: preset.id,
          params: { ...preset.params },
        },
        {
          isEqual: (a, b) =>
            a.selectedPresetId === b.selectedPresetId &&
            JSON.stringify(a.params) === JSON.stringify(b.params),
        }
      );
      setCurrentFrame(0);
      setIsPlaying(true);
    },
    [fxHistory]
  );

  const handleParamChange = useCallback(
    <K extends keyof FxParameters>(key: K, value: FxParameters[K]) => {
      fxHistory.set(
        (prev) => {
          if (Object.is(prev.params[key], value)) return prev;
          return {
            ...prev,
            params: { ...prev.params, [key]: value },
          };
        },
        { coalesceKey: `fx:${String(key)}` }
      );
    },
    [fxHistory]
  );

  const handleBatchChange = useCallback(
    (patch: Partial<FxParameters>) => {
      const keys = Object.keys(patch).sort();
      fxHistory.set(
        (prev) => ({
          ...prev,
          params: { ...prev.params, ...patch },
        }),
        {
          coalesceKey: keys.length <= 2 ? `fx:batch:${keys.join(',')}` : undefined,
        }
      );
    },
    [fxHistory]
  );

  const handleResetPreset = useCallback(() => {
    fxHistory.set(
      (prev) => ({
        ...prev,
        params: { ...selectedPreset.params },
      }),
      {
        isEqual: (a, b) => JSON.stringify(a.params) === JSON.stringify(b.params),
      }
    );
  }, [fxHistory, selectedPreset.params]);

  const handleSaveCustomPreset = useCallback(
    (name: string, category: FxCategory) => {
      const newPreset: FxPreset = {
        id: `custom-${Date.now()}`,
        name,
        category,
        description: `Custom ${category} FX preset`,
        isCustom: true,
        params: { ...params },
      };
      const next = [newPreset, ...customPresets];
      setCustomPresets(next);
      fxHistory.set(
        (prev) => ({
          ...prev,
          selectedPresetId: newPreset.id,
        }),
        { skipHistory: true }
      );
      try {
        localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      showNotice(`Saved "${name}"`);
    },
    [params, customPresets, fxHistory, showNotice]
  );

  const handleDeleteCustomPreset = useCallback(
    (id: string) => {
      const next = customPresets.filter((p) => p.id !== id);
      setCustomPresets(next);
      try {
        localStorage.setItem(CUSTOM_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      if (selectedPresetId === id) {
        fxHistory.set({
          selectedPresetId: FX_PRESETS[0].id,
          params: { ...FX_PRESETS[0].params },
        });
      }
    },
    [customPresets, selectedPresetId, fxHistory]
  );

  const handleRandomizeSeed = useCallback(() => {
    fxHistory.set((prev) => ({
      ...prev,
      params: {
        ...prev.params,
        seed: Math.floor(1000 + Math.random() * 89999),
      },
    }));
    setCurrentFrame(0);
    setIsPlaying(true);
  }, [fxHistory]);

  const handleStepFrame = useCallback(
    (delta: number) => {
      setIsPlaying(false);
      setCurrentFrame((prev) => (prev + delta + sequence.frames.length) % sequence.frames.length);
    },
    [sequence.frames.length]
  );

  const handleRestart = useCallback(() => {
    setCurrentFrame(0);
    setIsPlaying(true);
  }, []);

  const handleSelectFrame = useCallback((index: number) => {
    setIsPlaying(false);
    setCurrentFrame(index);
  }, []);

  // Procedural FX Exports
  const handleExportSheetPng = useCallback(() => {
    const sheet = bakeSpriteSheet(
      sequence.frames,
      sequence.cols,
      sequence.rows,
      params.padding
    );
    const slug = slugify(selectedPreset.name);
    const filename = `${slug}_${params.frameSize}x${params.frameSize}_${sequence.cols}x${sequence.rows}.png`;
    downloadCanvasPng(sheet, filename);
    showNotice(`Exported ${filename}`);
  }, [sequence, params.padding, params.frameSize, selectedPreset.name, showNotice]);

  const handleExportStripPng = useCallback(() => {
    const strip = bakeHorizontalStrip(sequence.frames, params.padding);
    const slug = slugify(selectedPreset.name);
    const filename = `${slug}_${params.frameSize}px_strip_${sequence.frames.length}f.png`;
    downloadCanvasPng(strip, filename);
    showNotice(`Exported ${filename}`);
  }, [sequence.frames, params.padding, params.frameSize, selectedPreset.name, showNotice]);

  const handleExportProceduralSplitZip = useCallback(
    async (includeAlphaMasks = false) => {
      const slug = slugify(selectedPreset.name);
      const entries: ZipFileEntry[] = [];
      for (let i = 0; i < sequence.frames.length; i++) {
        const idxStr = String(i + 1).padStart(4, '0');
        const bytes = await canvasToPngBytes(sequence.frames[i]);
        entries.push({
          name: `${slug}_${idxStr}.png`,
          data: bytes,
        });
        if (includeAlphaMasks) {
          const matteCanvas = buildAlphaMatteCanvas(sequence.frames[i]);
          const matteBytes = await canvasToPngBytes(matteCanvas);
          entries.push({
            name: `alpha/${slug}_alpha_${idxStr}.png`,
            data: matteBytes,
          });
        }
      }
      const zipBlob = createZipBlob(entries);
      const filename = `${slug}_${params.frameSize}px_rgba_${sequence.frames.length}f.zip`;
      downloadBlob(zipBlob, filename);
      showNotice(
        includeAlphaMasks
          ? `Exported ${sequence.frames.length} RGBA PNGs + alpha masks`
          : `Exported ${sequence.frames.length} RGBA PNGs in ${filename}`
      );
    },
    [sequence.frames, params.frameSize, selectedPreset.name, showNotice]
  );

  const handleExportAtlasJson = useCallback(() => {
    const json = buildAtlasJson(selectedPreset.name, params, sequence.cols, sequence.rows);
    const slug = slugify(selectedPreset.name);
    const filename = `${slug}_atlas.json`;
    downloadTextFile(json, filename);
    showNotice(`Exported ${filename}`);
  }, [selectedPreset.name, params, sequence.cols, sequence.rows, showNotice]);

  const handleCopyAtlasJson = useCallback(async () => {
    const json = buildAtlasJson(selectedPreset.name, params, sequence.cols, sequence.rows);
    try {
      await navigator.clipboard.writeText(json);
      return true;
    } catch {
      return false;
    }
  }, [selectedPreset.name, params, sequence.cols, sequence.rows]);

  // Sprite Input Tab Handlers
  const handleAddCustomFiles = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList)
        .filter((f) => f.type.startsWith('image/') || /\.(png|webp|jpe?g|gif|svg)$/i.test(f.name))
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));

      if (files.length === 0) {
        showNotice('Please select PNG, WebP, SVG, or JPG image files');
        return;
      }

      const settled = await Promise.allSettled(files.map((f) => loadImageFileAsSpriteFrame(f)));
      const loaded: CustomSpriteFrame[] = [];
      for (const item of settled) {
        if (item.status === 'fulfilled') {
          loaded.push(item.value);
        }
      }

      if (loaded.length > 0) {
        customHistory.set((prev) => ({
          ...prev,
          frames: [...prev.frames, ...loaded],
        }));
        showNotice(`Added ${loaded.length} sprite ${loaded.length === 1 ? 'frame' : 'frames'}`);
      } else {
        showNotice('Could not decode selected image files');
      }
    },
    [customHistory, showNotice]
  );

  const handleImportSlicedFrames = useCallback(
    (slicedFrames: CustomSpriteFrame[], sourceName: string, mode: 'replace' | 'append') => {
      const slug = slugify(sourceName.replace(/\.[^.]+$/, ''));
      customHistory.set((prev) => {
        if (mode === 'replace') {
          return {
            frames: slicedFrames,
            settings: {
              ...prev.settings,
              sheetName: `${slug}_sheet`,
            },
          };
        }
        return {
          frames: [...prev.frames, ...slicedFrames],
          settings:
            prev.frames.length === 0
              ? { ...prev.settings, sheetName: `${slug}_sheet` }
              : prev.settings,
        };
      });
      showNotice(
        `Split "${sourceName}" into ${slicedFrames.length} ${slicedFrames.length === 1 ? 'sprite' : 'sprites'}`
      );
    },
    [customHistory, showNotice]
  );

  const handleSaveSpritePreset = useCallback(
    async (name: string, category: FxCategory) => {
      if (customFrames.length === 0) return;
      const layout = resolveCustomSheetLayout(customFrames, customSheetSettings);
      const serializedFrames = customFrames.map(serializeFrameToSavedData);
      const thumbnailDataUrl = createPresetThumbnail(customFrames, customSheetSettings);

      const newPreset: CustomSpritePreset = {
        id: `sp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        name,
        category,
        createdAt: Date.now(),
        thumbnailDataUrl,
        frameCount: serializedFrames.length,
        tileWidth: layout.tileW,
        tileHeight: layout.tileH,
        settings: {
          ...customSheetSettings,
          adjustments: { ...customSheetSettings.adjustments },
        },
        frames: serializedFrames,
      };

      try {
        await saveSpritePresetToStore(newPreset);
        setSavedSpritePresets((prev) => [newPreset, ...prev]);
        showNotice(`Saved sprite preset "${name}"`);
      } catch {
        showNotice('Could not save sprite preset in browser storage');
      }
    },
    [customFrames, customSheetSettings, showNotice]
  );

  const handleLoadSpritePreset = useCallback(
    async (preset: CustomSpritePreset, mode: 'replace' | 'append') => {
      try {
        const decoded = await Promise.all(
          preset.frames.map((f) =>
            loadDataUrlAsSpriteFrame(f.dataUrl, f.name, f.flipX, f.adjustments)
          )
        );
        customHistory.set((prev) => ({
          frames: mode === 'replace' ? decoded : [...prev.frames, ...decoded],
          settings:
            mode === 'replace'
              ? {
                  ...DEFAULT_CUSTOM_SHEET_SETTINGS,
                  ...preset.settings,
                  adjustments: {
                    ...DEFAULT_SPRITE_ADJUSTMENTS,
                    ...(preset.settings?.adjustments ?? {}),
                  },
                }
              : prev.settings,
        }));
        showNotice(
          mode === 'replace'
            ? `Loaded "${preset.name}" (${decoded.length}f)`
            : `Appended ${decoded.length} sprites from "${preset.name}"`
        );
      } catch {
        showNotice(`Could not load preset "${preset.name}"`);
      }
    },
    [customHistory, showNotice]
  );

  const handleDeleteSpritePreset = useCallback(
    async (id: string) => {
      try {
        await deleteSpritePresetFromStore(id);
        setSavedSpritePresets((prev) => prev.filter((p) => p.id !== id));
        showNotice('Deleted saved sprite preset');
      } catch {
        showNotice('Failed to delete preset');
      }
    },
    [showNotice]
  );

  const handleImportCurrentFxToCustom = useCallback(async () => {
    const slug = slugify(selectedPreset.name);
    const loaded = await Promise.all(
      sequence.frames.map((canvas, idx) =>
        loadDataUrlAsSpriteFrame(
          canvas.toDataURL('image/png'),
          `${slug}_${String(idx + 1).padStart(3, '0')}.png`
        )
      )
    );
    customHistory.set((prev) => ({
      frames: [...prev.frames, ...loaded],
      settings:
        prev.frames.length === 0
          ? {
              ...prev.settings,
              sheetName: `${slug}_sheet`,
              fps: params.fps,
            }
          : prev.settings,
    }));
    showNotice(`Imported ${loaded.length} frames from "${selectedPreset.name}"`);
  }, [sequence.frames, selectedPreset.name, params.fps, customHistory, showNotice]);

  const handleReorderCustomFrames = useCallback(
    (fromIndex: number, toIndex: number) => {
      customHistory.set((prev) => {
        if (
          fromIndex < 0 ||
          toIndex < 0 ||
          fromIndex >= prev.frames.length ||
          toIndex >= prev.frames.length ||
          fromIndex === toIndex
        ) {
          return prev;
        }
        const nextFrames = [...prev.frames];
        const [moved] = nextFrames.splice(fromIndex, 1);
        nextFrames.splice(toIndex, 0, moved);
        return { ...prev, frames: nextFrames };
      });
    },
    [customHistory]
  );

  const handleReverseCustomFrames = useCallback(() => {
    customHistory.set((prev) => {
      if (prev.frames.length < 2) return prev;
      return { ...prev, frames: [...prev.frames].reverse() };
    });
  }, [customHistory]);

  const handleToggleFlipCustomFrame = useCallback(
    (id: string) => {
      customHistory.set((prev) => ({
        ...prev,
        frames: prev.frames.map((f) => (f.id === id ? { ...f, flipX: !f.flipX } : f)),
      }));
    },
    [customHistory]
  );

  const handleFlipAllFramesX = useCallback(() => {
    customHistory.set((prev) => {
      if (prev.frames.length === 0) return prev;
      return {
        ...prev,
        frames: prev.frames.map((f) => ({ ...f, flipX: !f.flipX })),
      };
    });
  }, [customHistory]);

  const handleUpdateFrameAdjustments = useCallback(
    (id: string, patch: Partial<SpriteAdjustments>) => {
      const keys = Object.keys(patch).sort();
      customHistory.set(
        (prev) => ({
          ...prev,
          frames: prev.frames.map((f) =>
            f.id === id
              ? {
                  ...f,
                  adjustments: {
                    ...(f.adjustments ?? {}),
                    ...patch,
                  },
                }
              : f
          ),
        }),
        {
          coalesceKey: keys.length <= 2 ? `custom:frame:${id}:${keys.join(',')}` : undefined,
        }
      );
    },
    [customHistory]
  );

  const handleDuplicateCustomFrame = useCallback(
    (id: string) => {
      customHistory.set((prev) => {
        const idx = prev.frames.findIndex((f) => f.id === id);
        if (idx === -1) return prev;
        const source = prev.frames[idx];
        const copy: CustomSpriteFrame = {
          ...source,
          id: `dup-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          ...(source.adjustments ? { adjustments: { ...source.adjustments } } : {}),
        };
        const nextFrames = [...prev.frames];
        nextFrames.splice(idx + 1, 0, copy);
        return { ...prev, frames: nextFrames };
      });
    },
    [customHistory]
  );

  const handleRemoveCustomFrame = useCallback(
    (id: string) => {
      customHistory.set((prev) => {
        const nextFrames = prev.frames.filter((f) => f.id !== id);
        if (nextFrames.length === prev.frames.length) return prev;
        return { ...prev, frames: nextFrames };
      });
    },
    [customHistory]
  );

  const handleClearCustomFrames = useCallback(() => {
    customHistory.set((prev) => {
      if (prev.frames.length === 0) return prev;
      return { ...prev, frames: [] };
    });
  }, [customHistory]);

  const handleUpdateCustomSettings = useCallback(
    <K extends keyof CustomSheetSettings>(key: K, value: CustomSheetSettings[K]) => {
      let coalesceKey: string | undefined = `custom:setting:${String(key)}`;
      if (key === 'adjustments') {
        const prevAdj = customSettingsRef.current.adjustments;
        const nextAdj = value as SpriteAdjustments;
        const changedKeys = (Object.keys(nextAdj) as (keyof SpriteAdjustments)[]).filter(
          (k) => !Object.is(prevAdj[k], nextAdj[k])
        );
        if (changedKeys.length === 0) return;
        coalesceKey =
          changedKeys.length <= 2
            ? `custom:adj:${changedKeys.sort().join(',')}`
            : undefined;
      }
      customHistory.set(
        (prev) => {
          if (Object.is(prev.settings[key], value)) return prev;
          return {
            ...prev,
            settings: { ...prev.settings, [key]: value },
          };
        },
        { coalesceKey }
      );
    },
    [customHistory]
  );

  const handleBatchCustomSettings = useCallback(
    (patch: Partial<CustomSheetSettings>) => {
      const keys = Object.keys(patch).sort();
      customHistory.set(
        (prev) => ({
          ...prev,
          settings: { ...prev.settings, ...patch },
        }),
        {
          coalesceKey: keys.length <= 2 ? `custom:batch:${keys.join(',')}` : undefined,
        }
      );
    },
    [customHistory]
  );

  const handleExportCustomSheetPng = useCallback(() => {
    if (customFrames.length === 0) {
      showNotice('Add sprite images first to export a custom sheet');
      return;
    }
    const { canvas, layout } = bakeCustomSpriteSheet(customFrames, customSheetSettings);
    const slug = slugify(customSheetSettings.sheetName);
    const filename = `${slug}_${layout.tileW}x${layout.tileH}_${layout.cols}x${layout.rows}.png`;
    downloadCanvasPng(canvas, filename);
    showNotice(`Exported ${filename}`);
  }, [customFrames, customSheetSettings, showNotice]);

  const handleExportCustomStripPng = useCallback(() => {
    if (customFrames.length === 0) {
      showNotice('Add sprite images first to export a strip');
      return;
    }
    const { canvas, layout } = bakeCustomHorizontalStrip(customFrames, customSheetSettings);
    const slug = slugify(customSheetSettings.sheetName);
    const filename = `${slug}_${layout.tileW}x${layout.tileH}_strip_${customFrames.length}f.png`;
    downloadCanvasPng(canvas, filename);
    showNotice(`Exported ${filename}`);
  }, [customFrames, customSheetSettings, showNotice]);

  const handleExportCustomSplitZip = useCallback(
    async (sizeMode: SplitExportSizeMode, includeAlphaMasks: boolean) => {
      if (customFrames.length === 0) {
        showNotice('Add sprite images first to export split sprites');
        return;
      }
      const layout = resolveCustomSheetLayout(customFrames, customSheetSettings);
      const slug = slugify(customSheetSettings.sheetName);
      const entries: ZipFileEntry[] = [];

      for (let i = 0; i < customFrames.length; i++) {
        const frame = customFrames[i];
        const frameCanvas = renderCustomFrameRgbaCanvas(
          frame,
          customSheetSettings,
          layout,
          sizeMode
        );
        const idxStr = String(i + 1).padStart(4, '0');
        const rgbaBytes = await canvasToPngBytes(frameCanvas);
        entries.push({
          name: `${slug}_${idxStr}.png`,
          data: rgbaBytes,
        });

        if (includeAlphaMasks) {
          const matteCanvas = buildAlphaMatteCanvas(frameCanvas);
          const matteBytes = await canvasToPngBytes(matteCanvas);
          entries.push({
            name: `alpha/${slug}_alpha_${idxStr}.png`,
            data: matteBytes,
          });
        }
      }

      const zipBlob = createZipBlob(entries);
      const sizeTag = sizeMode === 'packed' ? `${layout.tileW}x${layout.tileH}` : 'native';
      const filename = `${slug}_sprites_${sizeTag}_${customFrames.length}f_rgba.zip`;
      downloadBlob(zipBlob, filename);
      showNotice(
        includeAlphaMasks
          ? `Exported ${customFrames.length} RGBA sprites + alpha masks`
          : `Exported ${customFrames.length} RGBA sprites in ${filename}`
      );
    },
    [customFrames, customSheetSettings, showNotice]
  );

  const handleExportCustomSingleFramePng = useCallback(
    (index: number, sizeMode: SplitExportSizeMode) => {
      if (customFrames.length === 0) return;
      const safeIdx = Math.max(0, Math.min(index, customFrames.length - 1));
      const frame = customFrames[safeIdx];
      const layout = resolveCustomSheetLayout(customFrames, customSheetSettings);
      const canvas = renderCustomFrameRgbaCanvas(frame, customSheetSettings, layout, sizeMode);
      const slug = slugify(customSheetSettings.sheetName);
      const filename = `${slug}_${String(safeIdx + 1).padStart(4, '0')}_rgba.png`;
      downloadCanvasPng(canvas, filename);
      showNotice(`Exported ${filename}`);
    },
    [customFrames, customSheetSettings, showNotice]
  );

  const handleExportCustomAtlasJson = useCallback(() => {
    if (customFrames.length === 0) return;
    const json = buildCustomAtlasJson(customFrames, customSheetSettings);
    const slug = slugify(customSheetSettings.sheetName);
    const filename = `${slug}_atlas.json`;
    downloadTextFile(json, filename);
    showNotice(`Exported ${filename}`);
  }, [customFrames, customSheetSettings, showNotice]);

  const handleCopyCustomAtlasJson = useCallback(async () => {
    if (customFrames.length === 0) return false;
    const json = buildCustomAtlasJson(customFrames, customSheetSettings);
    try {
      await navigator.clipboard.writeText(json);
      return true;
    } catch {
      return false;
    }
  }, [customFrames, customSheetSettings]);

  const handleTopBarExportPng = useCallback(() => {
    if (activeView === 'input') {
      handleExportCustomSheetPng();
    } else {
      handleExportSheetPng();
    }
  }, [activeView, handleExportCustomSheetPng, handleExportSheetPng]);

  const handleTopBarExportSplitZip = useCallback(async () => {
    if (activeView === 'input') {
      await handleExportCustomSplitZip('packed', false);
    } else {
      await handleExportProceduralSplitZip(false);
    }
  }, [activeView, handleExportCustomSplitZip, handleExportProceduralSplitZip]);

  const activeCanUndo = activeView === 'input' ? customHistory.canUndo : fxHistory.canUndo;
  const activeCanRedo = activeView === 'input' ? customHistory.canRedo : fxHistory.canRedo;
  const activeUndoCount = activeView === 'input' ? customHistory.undoCount : fxHistory.undoCount;
  const activeRedoCount = activeView === 'input' ? customHistory.redoCount : fxHistory.redoCount;

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#0e1014] text-[#e8eaef] lg:overflow-hidden">
      <TopBar
        activeView={activeView}
        canUndo={activeCanUndo}
        canRedo={activeCanRedo}
        undoCount={activeUndoCount}
        redoCount={activeRedoCount}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onSelectView={setActiveView}
        onExportPng={handleTopBarExportPng}
        onExportSplitZip={handleTopBarExportSplitZip}
      />

      {activeView === 'input' ? (
        <SpriteInputWorkspace
          frames={customFrames}
          settings={customSheetSettings}
          savedPresets={savedSpritePresets}
          activePresetName={selectedPreset.name}
          activeFxFrameCount={sequence.frames.length}
          canUndo={customHistory.canUndo}
          canRedo={customHistory.canRedo}
          undoCount={customHistory.undoCount}
          redoCount={customHistory.redoCount}
          onUndo={handleUndo}
          onRedo={handleRedo}
          onAddFiles={handleAddCustomFiles}
          onImportSlicedFrames={handleImportSlicedFrames}
          onImportCurrentFx={handleImportCurrentFxToCustom}
          onReorderFrames={handleReorderCustomFrames}
          onReverseFrames={handleReverseCustomFrames}
          onToggleFlipFrame={handleToggleFlipCustomFrame}
          onFlipAllFramesX={handleFlipAllFramesX}
          onUpdateFrameAdjustments={handleUpdateFrameAdjustments}
          onDuplicateFrame={handleDuplicateCustomFrame}
          onRemoveFrame={handleRemoveCustomFrame}
          onClearFrames={handleClearCustomFrames}
          onSaveSpritePreset={handleSaveSpritePreset}
          onLoadSpritePreset={handleLoadSpritePreset}
          onDeleteSpritePreset={handleDeleteSpritePreset}
          onUpdateSettings={handleUpdateCustomSettings}
          onBatchSettings={handleBatchCustomSettings}
          onExportSheetPng={handleExportCustomSheetPng}
          onExportStripPng={handleExportCustomStripPng}
          onExportSplitZip={handleExportCustomSplitZip}
          onExportSingleFramePng={handleExportCustomSingleFramePng}
          onExportAtlasJson={handleExportCustomAtlasJson}
          onCopyAtlasJson={handleCopyCustomAtlasJson}
        />
      ) : (
        <div className="flex-1 min-h-0 flex flex-col lg:flex-row lg:overflow-hidden">
          <PresetSidebar
            presets={allPresets}
            selectedPresetId={selectedPreset.id}
            onSelectPreset={handleSelectPreset}
            onSaveCustomPreset={handleSaveCustomPreset}
            onDeleteCustomPreset={handleDeleteCustomPreset}
            onRandomizeSeed={handleRandomizeSeed}
          />

          <StageViewport
            sequence={sequence}
            params={params}
            activeView={activeView}
            currentFrame={currentFrame}
            isPlaying={isPlaying}
            onTogglePlay={() => setIsPlaying((p) => !p)}
            onStepFrame={handleStepFrame}
            onRestart={handleRestart}
            onSelectFrame={handleSelectFrame}
            onSelectView={setActiveView}
          />

          <InspectorPanel
            params={params}
            isDirty={isDirty}
            cols={sequence.cols}
            rows={sequence.rows}
            canUndo={fxHistory.canUndo}
            canRedo={fxHistory.canRedo}
            undoCount={fxHistory.undoCount}
            redoCount={fxHistory.redoCount}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onChange={handleParamChange}
            onBatchChange={handleBatchChange}
            onResetPreset={handleResetPreset}
            onExportSheetPng={handleExportSheetPng}
            onExportStripPng={handleExportStripPng}
            onExportSplitZip={handleExportProceduralSplitZip}
            onExportAtlasJson={handleExportAtlasJson}
            onCopyAtlasJson={handleCopyAtlasJson}
          />
        </div>
      )}

      {exportNotice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 px-3.5 py-2 text-xs font-medium bg-[#1a1f29] text-[#f8fafc] border border-amber-500/40 rounded-md shadow-xl"
        >
          {exportNotice}
        </div>
      )}
    </div>
  );
}
