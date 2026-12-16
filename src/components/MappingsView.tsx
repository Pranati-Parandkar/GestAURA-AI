import { RotateCcw } from 'lucide-react';
import {
  ACTION_CATALOG,
  GESTURE_DEFINITIONS,
  OPERATING_MODES,
  getActionById,
} from '../constants/modes';
import { DoodleSquiggle, GestureGlyph } from './GestureIcon';
import type {
  GestureId,
  ModeMappingsMap,
  OperatingModeId,
} from '../types/gesture';

interface MappingsViewProps {
  activeMode: OperatingModeId;
  onSelectMode: (mode: OperatingModeId) => void;
  mappings: ModeMappingsMap;
  onUpdateRule: (
    mode: OperatingModeId,
    gesture: Exclude<GestureId, 'none'>,
    patch: { actionId?: string; enabled?: boolean }
  ) => void;
  onResetModeDefaults: (mode: OperatingModeId) => void;
}

const MODE_VIBRANTS: Record<OperatingModeId, string> = {
  universal: 'bg-[#CE267D] text-white',
  browser: 'bg-[#358FC9] text-white',
  presentation: 'bg-[#EC9C1F] text-[#1E1726]',
  media: 'bg-[#8E52A6] text-white',
  drawing: 'bg-[#428346] text-white',
};

const ICON_CYCLE = [
  'bg-[#F0C419] text-[#1E1726]',
  'bg-[#D5E03B] text-[#1E1726]',
  'bg-[#E06B8F] text-[#1E1726]',
  'bg-[#3E9693] text-white',
];

export function MappingsView({
  activeMode,
  onSelectMode,
  mappings,
  onUpdateRule,
  onResetModeDefaults,
}: MappingsViewProps) {
  const modeMeta = OPERATING_MODES.find((m) => m.id === activeMode) ?? OPERATING_MODES[0];
  const modeRules = mappings[activeMode];

  return (
    <div className="space-y-6">
      <div className="doodle-card overflow-hidden">
        <div className="p-5 lg:p-6 bg-[#CE267D] text-white border-b-[2.5px] border-[#1E1726] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="font-display text-xl font-bold text-white">
              Gesture Customization
            </h1>
            <DoodleSquiggle className="w-28 h-2.5 text-[#D5E03B] mt-0.5" />
            <p className="mt-1.5 text-xs font-semibold text-white/95">
              {modeMeta.description} Changes apply immediately to live gesture dispatching.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1 p-1 rounded-2xl bg-white border-2 border-[#1E1726] overflow-x-auto">
              {OPERATING_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onSelectMode(m.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                    activeMode === m.id
                      ? `${MODE_VIBRANTS[m.id]} border-2 border-[#1E1726] shadow-[2px_2px_0px_#1E1726]`
                      : 'text-[#4B3F57] hover:text-[#1E1726] border-2 border-transparent'
                  }`}
                >
                  {m.shortLabel}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onResetModeDefaults(activeMode)}
              className="doodle-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#F0C419] text-[#1E1726] cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={2.5} />
              <span>Reset Mode</span>
            </button>
          </div>
        </div>

        <div className="p-5 lg:p-6 divide-y-2 divide-dashed divide-[#1E1726]/15 bg-white">
          {GESTURE_DEFINITIONS.map((gesture, idx) => {
            const rule = modeRules[gesture.id];
            const action = getActionById(rule.actionId);

            return (
              <div
                key={gesture.id}
                className="py-4 first:pt-1 last:pb-1 flex flex-col md:flex-row md:items-center md:justify-between gap-4"
              >
                <div className="flex items-start gap-3.5 min-w-0">
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 border-2 border-[#1E1726] shadow-[2.5px_2.5px_0px_#1E1726] ${
                      rule.enabled
                        ? ICON_CYCLE[idx % ICON_CYCLE.length]
                        : 'bg-[#EFE5D8] text-[#4B3F57]'
                    }`}
                  >
                    <GestureGlyph gesture={gesture.id} className="w-5 h-5" />
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 text-sm font-bold text-[#1E1726]">
                      <span>{gesture.name}</span>
                      <span aria-hidden="true" className="text-[#4B3F57]">·</span>
                      <span className="text-xs font-semibold text-[#4B3F57]">
                        {gesture.continuous ? 'Continuous' : 'Discrete Trigger'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs font-semibold text-[#4B3F57]">
                      {gesture.postureHint}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  <div className="min-w-[240px]">
                    <label htmlFor={`action-${gesture.id}`} className="sr-only">
                      Windows Action for {gesture.name}
                    </label>
                    <select
                      id={`action-${gesture.id}`}
                      value={rule.actionId}
                      disabled={!rule.enabled}
                      onChange={(e) =>
                        onUpdateRule(activeMode, gesture.id, { actionId: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl text-xs font-bold bg-white text-[#1E1726] border-2 border-[#1E1726] focus:outline-none focus:ring-2 focus:ring-[#CE267D] disabled:opacity-50"
                    >
                      {ACTION_CATALOG.map((act) => (
                        <option key={act.id} value={act.id}>
                          {act.label}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-[11px] font-mono font-semibold text-[#4B3F57]">
                      {rule.enabled ? action.windowsEvent : 'Disabled'}
                    </p>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={rule.enabled}
                    onClick={() =>
                      onUpdateRule(activeMode, gesture.id, { enabled: !rule.enabled })
                    }
                    className={`doodle-btn px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer whitespace-nowrap ${
                      rule.enabled
                        ? 'bg-[#3BA84D] text-white'
                        : 'bg-[#EFE5D8] text-[#4B3F57]'
                    }`}
                  >
                    {rule.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
