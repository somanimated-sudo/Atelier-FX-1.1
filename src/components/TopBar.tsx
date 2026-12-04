import { Download, FileArchive, Redo2, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { WorkspaceView } from '../types/fx';

interface TopBarProps {
  activeView: WorkspaceView;
  canUndo: boolean;
  canRedo: boolean;
  undoCount: number;
  redoCount: number;
  onUndo: () => void;
  onRedo: () => void;
  onSelectView: (view: WorkspaceView) => void;
  onExportPng: () => void;
  onExportSplitZip: () => Promise<void>;
}

const VIEW_ITEMS: { id: WorkspaceView; label: string }[] = [
  { id: 'emitter', label: 'Live Emitter' },
  { id: 'sheet', label: 'Sprite Sheet' },
  { id: 'strip', label: 'Frame Strip' },
  { id: 'input', label: 'Sprite Input' },
];

export function TopBar({
  activeView,
  canUndo,
  canRedo,
  undoCount,
  redoCount,
  onUndo,
  onRedo,
  onSelectView,
  onExportPng,
  onExportSplitZip,
}: TopBarProps) {
  const [isExportingZip, setIsExportingZip] = useState(false);

  const handleSplitClick = async () => {
    if (isExportingZip) return;
    setIsExportingZip(true);
    try {
      await onExportSplitZip();
    } finally {
      setIsExportingZip(false);
    }
  };

  return (
    <header className="h-14 shrink-0 border-b border-[#222630] bg-[#12151b] px-5 flex items-center justify-between gap-6">
      {/* Zone 1: Brand wordmark, version & creator attribution */}
      <div className="flex items-baseline gap-2 whitespace-nowrap shrink-0">
        <span className="font-display text-base font-bold tracking-tight text-[#f1f3f7]">
          Atelier FX
        </span>
        <span className="font-mono text-[11px] font-medium text-amber-400/90">
          v1.1
        </span>
        <span aria-hidden="true" className="text-[#353b4a] text-xs select-none">
          ·
        </span>
        <span className="text-xs font-medium text-[#8e96a6]">
          by <span className="text-[#c6cddb] font-semibold">SomFx</span>
        </span>
      </div>

      {/* Zone 2: Clean single-line view navigation links */}
      <nav aria-label="Workspace views" className="flex items-center gap-6">
        {VIEW_ITEMS.map((item) => {
          const isActive = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectView(item.id)}
              className={`relative py-1.5 text-sm font-medium whitespace-nowrap shrink-0 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-400 rounded-sm cursor-pointer ${
                isActive
                  ? 'text-[#f8fafc]'
                  : 'text-[#8e96a6] hover:text-[#d4d9e3]'
              }`}
            >
              {item.label}
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 -bottom-[13px] h-[2px] bg-amber-500"
                />
              )}
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Undo/Redo & Global Export Actions */}
      <div className="flex items-center gap-2 shrink-0">
        <div
          className="inline-flex items-center rounded-md border border-[#262b36] bg-[#0e1014] p-0.5"
          role="group"
          aria-label="Parameter history"
        >
          <button
            type="button"
            disabled={!canUndo}
            onClick={onUndo}
            title={
              canUndo
                ? `Undo parameter change (Ctrl+Z) · ${undoCount} ${undoCount === 1 ? 'step' : 'steps'}`
                : 'Nothing to undo (Ctrl+Z)'
            }
            aria-label="Undo"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#d4d9e3] hover:text-[#f8fafc] hover:bg-[#1e2430] disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-[#d4d9e3] disabled:cursor-not-allowed rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden xl:inline">Undo</span>
          </button>
          <span aria-hidden="true" className="w-px h-4 bg-[#262b36]" />
          <button
            type="button"
            disabled={!canRedo}
            onClick={onRedo}
            title={
              canRedo
                ? `Redo parameter change (Ctrl+Shift+Z / Ctrl+Y) · ${redoCount} ${redoCount === 1 ? 'step' : 'steps'}`
                : 'Nothing to redo (Ctrl+Shift+Z)'
            }
            aria-label="Redo"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#d4d9e3] hover:text-[#f8fafc] hover:bg-[#1e2430] disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-[#d4d9e3] disabled:cursor-not-allowed rounded transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
          >
            <Redo2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden xl:inline">Redo</span>
          </button>
        </div>

        <span aria-hidden="true" className="w-px h-5 bg-[#222630] mx-0.5" />

        <button
          type="button"
          disabled={isExportingZip}
          onClick={handleSplitClick}
          title="Download all individual frames as 32-bit RGBA PNGs with alpha channel (.ZIP)"
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-[#f1f3f7] bg-[#1b212e] hover:bg-[#252d3e] active:bg-[#171c27] disabled:opacity-50 border border-amber-400/40 rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          <FileArchive className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
          {isExportingZip ? 'Packaging…' : 'Export Split RGBA'}
        </button>

        <button
          type="button"
          onClick={onExportPng}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-[#111318] bg-amber-400 hover:bg-amber-300 active:bg-amber-500 rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          Export PNG Sheet
        </button>
      </div>
    </header>
  );
}
