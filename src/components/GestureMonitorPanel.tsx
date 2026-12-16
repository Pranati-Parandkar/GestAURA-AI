import { motion } from 'motion/react';
import { ArrowRight, SlidersHorizontal } from 'lucide-react';
import {
  getActionById,
  getGestureDefinition,
  getModeDefinition,
} from '../constants/modes';
import { GestureGlyph } from './GestureIcon';
import type {
  ActiveView,
  AppSettings,
  BackendConnectionStatus,
  ControlStatus,
  DetectedGestureState,
  ModeMappingsMap,
  OperatingModeId,
} from '../types/gesture';

interface GestureMonitorPanelProps {
  detection: DetectedGestureState;
  activeMode: OperatingModeId;
  mappings: ModeMappingsMap;
  controlStatus: ControlStatus;
  backendStatus: BackendConnectionStatus;
  settings: AppSettings;
  cooldownProgress: number;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onNavigate: (view: ActiveView) => void;
}

export function GestureMonitorPanel({
  detection,
  activeMode,
  mappings,
  controlStatus,
  backendStatus,
  settings,
  cooldownProgress,
  onUpdateSettings,
  onNavigate,
}: GestureMonitorPanelProps) {
  const modeDef = getModeDefinition(activeMode);
  const gestureDef = getGestureDefinition(detection.gesture);
  const activeRule =
    detection.gesture !== 'none' ? mappings[activeMode][detection.gesture] : null;
  const mappedAction =
    activeRule && activeRule.enabled ? getActionById(activeRule.actionId) : null;

  const confidencePercent = Math.round(detection.confidence * 100);
  const meetsThreshold = detection.confidence >= settings.confidenceThreshold;

  const dispatchLabel =
    controlStatus === 'emergency_stopped'
      ? 'Blocked (Emergency Stop Active)'
      : controlStatus === 'paused'
      ? 'Paused (Camera Live — Click Resume)'
      : controlStatus === 'idle'
      ? 'Preview Only (Control Stopped)'
      : !mappedAction
      ? 'Unmapped / Disabled Gesture'
      : !meetsThreshold
      ? `Below Threshold (${Math.round(settings.confidenceThreshold * 100)}%)`
      : backendStatus === 'connected'
      ? 'Active (Persistent Python Engine)'
      : 'Ready (Python Backend Offline)';

  return (
    <aside
      aria-label="Gesture detection and live tuning"
      className="doodle-card h-full flex flex-col justify-between overflow-hidden"
    >
      {/* Section 1: Vibrant Magenta Top Detection Block */}
      <div className="p-5 bg-[#CE267D] text-white border-b-[2.5px] border-[#1E1726]">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-base font-bold text-white">
            Gesture Detection
          </h2>
          <span className="text-xs font-bold text-[#F0C419]">{modeDef.name}</span>
        </div>

        <div className="mt-4 flex items-start gap-3.5">
          <motion.div
            key={detection.gesture}
            initial={{ scale: 0.85, rotate: -6 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: 'spring', stiffness: 420, damping: 18 }}
            className={`w-13 h-13 rounded-2xl flex items-center justify-center shrink-0 border-2 border-[#1E1726] shadow-[3px_3px_0px_#1E1726] ${
              gestureDef ? 'bg-[#F0C419] text-[#1E1726]' : 'bg-white text-[#1E1726]'
            }`}
          >
            <GestureGlyph gesture={detection.gesture} className="w-6 h-6" />
          </motion.div>

          <div className="min-w-0 flex-1">
            <div className="flex items-baseline justify-between gap-2">
              <p className="font-display text-xl font-bold text-white truncate">
                {gestureDef ? gestureDef.name : 'No Hand Yet'}
              </p>
              {detection.handedness !== 'Unknown' && gestureDef && (
                <span className="text-xs font-mono font-bold text-[#D5E03B] shrink-0">
                  {detection.handedness}
                </span>
              )}
            </div>

            <p className="mt-0.5 text-xs font-semibold text-white/90 leading-relaxed">
              {gestureDef
                ? gestureDef.postureHint
                : 'Wave or show a hand pose in front of your webcam!'}
            </p>
          </div>
        </div>

        {/* Confidence Meter */}
        <div className="mt-5">
          <div className="flex items-center justify-between text-xs mb-1.5">
            <span className="font-bold text-white/95">Recognition Confidence</span>
            <span className="font-mono font-bold text-[#D5E03B] tabular-nums">
              {gestureDef ? `${confidencePercent}%` : '0%'}
            </span>
          </div>
          <div className="h-3.5 rounded-full bg-[#1E1726]/30 border-2 border-[#1E1726] overflow-hidden p-0.5">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#D5E03B] via-[#F0C419] to-[#EC9C1F] transition-all duration-150"
              style={{ width: `${gestureDef ? confidencePercent : 0}%` }}
            />
          </div>
        </div>
      </div>

      {/* Section 2: Vibrant Leaf Green Action Strip */}
      <div className="px-5 py-4 bg-[#428346] text-white border-b-[2.5px] border-[#1E1726]">
        <div className="flex items-center justify-between text-xs text-white/90">
          <span className="font-bold">Mapped Windows Action</span>
          <span className="font-mono text-[11px] font-semibold text-[#F0C419]">
            {mappedAction ? mappedAction.windowsEvent : '—'}
          </span>
        </div>

        <p className="mt-1 font-display text-base font-bold text-[#D5E03B] truncate">
          {mappedAction ? mappedAction.label : 'No Action Assigned'}
        </p>

        <p
          className={`mt-1 text-xs font-bold ${
            controlStatus === 'emergency_stopped'
              ? 'text-[#FFD7D2]'
              : controlStatus === 'active' && backendStatus === 'connected' && mappedAction
              ? 'text-[#D5E03B]'
              : 'text-white/90'
          }`}
        >
          {dispatchLabel}
        </p>
      </div>

      {/* Section 3: Crisp High-Contrast Quick Tuning */}
      <div className="p-5 space-y-4 bg-white flex-1">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-bold text-[#1E1726]">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#CE267D]" strokeWidth={2.5} />
            <span>Quick Tuning</span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('mappings')}
            className="inline-flex items-center gap-1 text-xs font-bold text-[#8E52A6] hover:text-[#CE267D] transition-colors cursor-pointer"
          >
            <span>Customize Gestures</span>
            <ArrowRight className="w-3.5 h-3.5" strokeWidth={2.5} />
          </button>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label htmlFor="quick-sensitivity" className="font-bold text-[#4B3F57]">
              Cursor Sensitivity
            </label>
            <span className="font-mono font-bold text-[#1E1726] tabular-nums">
              {settings.cursorSensitivity.toFixed(2)}×
            </span>
          </div>
          <input
            id="quick-sensitivity"
            type="range"
            min={0.4}
            max={3.0}
            step={0.05}
            value={settings.cursorSensitivity}
            onChange={(e) =>
              onUpdateSettings({ cursorSensitivity: parseFloat(e.target.value) })
            }
            className="gf-slider w-full"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label htmlFor="quick-scroll" className="font-bold text-[#4B3F57]">
              Scroll Speed
            </label>
            <span className="font-mono font-bold text-[#1E1726] tabular-nums">
              {settings.scrollSpeed.toFixed(1)}×
            </span>
          </div>
          <input
            id="quick-scroll"
            type="range"
            min={0.5}
            max={4.0}
            step={0.1}
            value={settings.scrollSpeed}
            onChange={(e) =>
              onUpdateSettings({ scrollSpeed: parseFloat(e.target.value) })
            }
            className="gf-slider w-full"
          />
        </div>

        <div>
          <div className="flex items-center justify-between text-xs mb-1.5">
            <label htmlFor="quick-cooldown" className="font-bold text-[#4B3F57]">
              Gesture Cooldown
            </label>
            <span className="font-mono font-bold text-[#1E1726] tabular-nums">
              {settings.gestureCooldownMs} ms
            </span>
          </div>
          <input
            id="quick-cooldown"
            type="range"
            min={100}
            max={1500}
            step={50}
            value={settings.gestureCooldownMs}
            onChange={(e) =>
              onUpdateSettings({ gestureCooldownMs: parseInt(e.target.value, 10) })
            }
            className="gf-slider w-full"
          />
          {cooldownProgress > 0 && (
            <div className="mt-1.5 h-2 rounded-full bg-[#EFE5D8] border border-[#1E1726] overflow-hidden">
              <div
                className="h-full bg-[#CE267D] transition-all duration-75"
                style={{ width: `${Math.round(cooldownProgress * 100)}%` }}
              />
            </div>
          )}
        </div>
      </div>
    </aside>
  );
}
