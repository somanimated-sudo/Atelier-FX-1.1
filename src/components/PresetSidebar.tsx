import { BookmarkPlus, Search, Shuffle, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { FxCategory, FxPreset } from '../types/fx';

interface PresetSidebarProps {
  presets: FxPreset[];
  selectedPresetId: string;
  onSelectPreset: (preset: FxPreset) => void;
  onSaveCustomPreset: (name: string, category: FxCategory) => void;
  onDeleteCustomPreset: (id: string) => void;
  onRandomizeSeed: () => void;
}

const CATEGORIES: { id: FxCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'dust', label: 'Dust' },
  { id: 'explosion', label: 'Explosion' },
  { id: 'fire', label: 'Fire' },
  { id: 'splash', label: 'Splash' },
  { id: 'smoke', label: 'Smoke' },
];

const CATEGORY_LABEL: Record<FxCategory, string> = {
  dust: 'Dust',
  explosion: 'Explosion',
  fire: 'Fire',
  splash: 'Splash',
  smoke: 'Smoke',
};

export function PresetSidebar({
  presets,
  selectedPresetId,
  onSelectPreset,
  onSaveCustomPreset,
  onDeleteCustomPreset,
  onRandomizeSeed,
}: PresetSidebarProps) {
  const [categoryFilter, setCategoryFilter] = useState<FxCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customCat, setCustomCat] = useState<FxCategory>('explosion');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return presets.filter((p) => {
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [presets, categoryFilter, query]);

  const handleSaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = customName.trim();
    if (!trimmed) return;
    onSaveCustomPreset(trimmed, customCat);
    setCustomName('');
    setIsSaving(false);
  };

  return (
    <aside className="relative z-10 w-full lg:w-[248px] xl:w-[272px] shrink-0 border-b lg:border-b-0 lg:border-r border-[#222630] bg-[#12151b] flex flex-col min-h-0 lg:overflow-hidden">
      {/* Header & Search */}
      <div className="p-4 border-b border-[#222630] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-sm font-semibold text-[#f1f3f7]">
            FX Varieties
          </h2>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onRandomizeSeed}
              title="Randomize particle seed"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#cbd2df] hover:text-white bg-[#1a1e27] hover:bg-[#232834] border border-[#2a303d] rounded transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Shuffle className="w-3.5 h-3.5" aria-hidden="true" />
              New Seed
            </button>
            <button
              type="button"
              onClick={() => setIsSaving((v) => !v)}
              title="Save current settings as preset"
              className="inline-flex items-center justify-center p-1.5 text-[#cbd2df] hover:text-amber-300 bg-[#1a1e27] hover:bg-[#232834] border border-[#2a303d] rounded transition-colors cursor-pointer shrink-0"
              aria-label="Save current preset"
            >
              <BookmarkPlus className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {isSaving && (
          <form onSubmit={handleSaveSubmit} className="p-2.5 bg-[#171b23] border border-[#2c3240] rounded-md space-y-2">
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="Preset name..."
              className="w-full px-2.5 py-1.5 text-xs bg-[#0e1014] border border-[#2a303d] rounded text-[#f1f3f7] placeholder-[#6b7385] focus:outline-none focus:border-amber-500"
              autoFocus
            />
            <div className="flex items-center gap-2">
              <select
                value={customCat}
                onChange={(e) => setCustomCat(e.target.value as FxCategory)}
                className="flex-1 px-2 py-1 text-xs bg-[#0e1014] border border-[#2a303d] rounded text-[#d4d9e3] focus:outline-none focus:border-amber-500"
              >
                <option value="dust">Dust</option>
                <option value="explosion">Explosion</option>
                <option value="fire">Fire</option>
                <option value="splash">Splash</option>
                <option value="smoke">Smoke</option>
              </select>
              <button
                type="submit"
                className="px-3 py-1 text-xs font-semibold bg-amber-400 text-[#111318] rounded hover:bg-amber-300 cursor-pointer whitespace-nowrap"
              >
                Save
              </button>
            </div>
          </form>
        )}

        {/* Search */}
        <div className="relative">
          <Search
            className="w-3.5 h-3.5 text-[#6b7385] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter presets..."
            aria-label="Filter FX presets"
            className="w-full pl-8 pr-3 py-1.5 text-xs bg-[#0e1014] border border-[#252a35] rounded-md text-[#e8eaef] placeholder-[#6b7385] focus:outline-none focus:border-amber-500/80"
          />
        </div>

        {/* Category segmented filter */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-[#0e1014] border border-[#222630] rounded-md">
          {CATEGORIES.map((cat) => {
            const active = categoryFilter === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setCategoryFilter(cat.id)}
                className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#222733] text-[#f8fafc]'
                    : 'text-[#8e96a6] hover:text-[#d4d9e3]'
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Preset List */}
      <div className="flex-1 overflow-y-auto studio-scroll divide-y divide-[#1c2029] max-h-[260px] lg:max-h-none">
        {filtered.length === 0 ? (
          <div className="p-6 text-center space-y-2">
            <p className="text-xs text-[#8e96a6]">No FX varieties match your filter.</p>
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('all');
                setQuery('');
              }}
              className="text-xs font-medium text-amber-400 hover:text-amber-300 cursor-pointer"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          filtered.map((preset) => {
            const isSelected = preset.id === selectedPresetId;
            return (
              <div
                key={preset.id}
                className={`group relative flex items-start gap-3 px-4 py-3 transition-colors ${
                  isSelected
                    ? 'bg-[#1a1f29]'
                    : 'hover:bg-[#161a22]'
                }`}
              >
                <button
                  type="button"
                  onClick={() => onSelectPreset(preset)}
                  className="flex-1 text-left flex items-start gap-3 min-w-0 cursor-pointer focus-visible:outline-none"
                >
                  {/* Color ramp preview block */}
                  <div
                    className="w-8 h-8 rounded shrink-0 border border-[#2b313e] mt-0.5"
                    style={{
                      background: `radial-gradient(circle at 35% 35%, ${preset.params.colorStart}, ${preset.params.colorMid} 58%, ${preset.params.colorEnd})`,
                    }}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-semibold truncate ${
                          isSelected ? 'text-amber-300' : 'text-[#e8eaef]'
                        }`}
                      >
                        {preset.name}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#7c8496] mt-0.5 truncate">
                      {CATEGORY_LABEL[preset.category]} · {preset.params.frameCount}f · {preset.params.shape.replace('-', ' ')}
                    </p>
                    <p className="text-[11px] text-[#959daf] mt-1 line-clamp-1">
                      {preset.description}
                    </p>
                  </div>
                </button>

                {preset.isCustom && (
                  <button
                    type="button"
                    onClick={() => onDeleteCustomPreset(preset.id)}
                    title="Delete custom preset"
                    aria-label={`Delete ${preset.name}`}
                    className="p-1 text-[#6b7385] hover:text-rose-400 transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
