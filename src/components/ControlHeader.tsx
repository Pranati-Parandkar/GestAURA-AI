import { motion } from 'motion/react';
import {
  Camera,
  CameraOff,
  Play,
  Pause,
  Square,
  ShieldAlert,
  RotateCcw,
} from 'lucide-react';
import { OPERATING_MODES } from '../constants/modes';
import type {
  CameraStatus,
  ControlStatus,
  OperatingModeId,
} from '../types/gesture';

interface ControlHeaderProps {
  activeMode: OperatingModeId;
  onSelectMode: (mode: OperatingModeId) => void;
  controlStatus: ControlStatus;
  onStartControl: () => void;
  onPauseControl: () => void;
  onResumeControl: () => void;
  onStopControl: () => void;
  onEmergencyStop: () => void;
  onResetEmergencyStop: () => void;
  cameraStatus: CameraStatus;
  onToggleCamera: () => void;
}

const MODE_VIBRANT_STYLES: Record<OperatingModeId, string> = {
  universal: 'bg-[#CE267D] text-white',
  browser: 'bg-[#358FC9] text-white',
  presentation: 'bg-[#EC9C1F] text-[#1E1726]',
  media: 'bg-[#8E52A6] text-white',
  drawing: 'bg-[#428346] text-white',
};

export function ControlHeader({
  activeMode,
  onSelectMode,
  controlStatus,
  onStartControl,
  onPauseControl,
  onResumeControl,
  onStopControl,
  onEmergencyStop,
  onResetEmergencyStop,
  cameraStatus,
  onToggleCamera,
}: ControlHeaderProps) {
  const isEmergency = controlStatus === 'emergency_stopped';
  const isActive = controlStatus === 'active';
  const isPaused = controlStatus === 'paused';
  const canStop = isActive || isPaused;
  const isCameraOn = cameraStatus === 'active' || cameraStatus === 'requesting';

  return (
    <header className="border-b-[2.5px] border-[#1E1726] bg-[#3E9693] px-4 lg:px-6 py-3.5">
      <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3.5">
        {/* Operating Modes Bar */}
        <div
          role="tablist"
          aria-label="Operating modes"
          className="flex items-center gap-1.5 p-1.5 rounded-2xl bg-[#FFFFFF] border-2 border-[#1E1726] shadow-[3px_3px_0px_#1E1726] overflow-x-auto"
        >
          {OPERATING_MODES.map((mode) => {
            const selected = activeMode === mode.id;
            return (
              <motion.button
                key={mode.id}
                type="button"
                role="tab"
                aria-selected={selected}
                whileTap={{ scale: 0.96 }}
                onClick={() => onSelectMode(mode.id)}
                title={mode.description}
                className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E1726] ${
                  selected
                    ? `${MODE_VIBRANT_STYLES[mode.id]} border-2 border-[#1E1726] shadow-[2px_2px_0px_#1E1726]`
                    : 'text-[#4B3F57] hover:text-[#1E1726] hover:bg-[#F4ECE1] border-2 border-transparent'
                }`}
              >
                {mode.shortLabel}
              </motion.button>
            );
          })}
        </div>

        {/* Control Panel Actions */}
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onToggleCamera}
            className={`doodle-btn inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F0C419] ${
              isCameraOn
                ? 'bg-[#E06B8F] text-[#1E1726]'
                : 'bg-[#358FC9] text-white'
            }`}
          >
            {isCameraOn ? (
              <>
                <CameraOff className="w-3.5 h-3.5" strokeWidth={2.5} />
                <span>Camera Off</span>
              </>
            ) : (
              <>
                <Camera className="w-3.5 h-3.5" strokeWidth={2.5} />
                <span>Camera On</span>
              </>
            )}
          </button>

          {isActive ? (
            <button
              type="button"
              onClick={onPauseControl}
              className="doodle-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-[#EC9C1F] text-[#1E1726] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F0C419]"
            >
              <Pause className="w-3.5 h-3.5" strokeWidth={2.5} />
              <span>Pause</span>
            </button>
          ) : isPaused ? (
            <button
              type="button"
              onClick={onResumeControl}
              className="doodle-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-[#D5E03B] text-[#1E1726] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E1726]"
            >
              <Play className="w-3.5 h-3.5" strokeWidth={2.5} />
              <span>Resume</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onStartControl}
              disabled={isEmergency}
              className={`doodle-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#D5E03B] ${
                isEmergency
                  ? 'bg-[#EFE5D8] text-[#4B3F57] cursor-not-allowed'
                  : 'bg-[#F0C419] text-[#1E1726] cursor-pointer'
              }`}
            >
              <Play className="w-3.5 h-3.5" strokeWidth={2.5} />
              <span>Start Control</span>
            </button>
          )}

          <button
            type="button"
            onClick={onStopControl}
            disabled={!canStop}
            className={`doodle-btn inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E1726] ${
              canStop
                ? 'bg-[#FFFFFF] text-[#1E1726] cursor-pointer'
                : 'bg-[#EFE5D8] text-[#4B3F57] cursor-not-allowed'
            }`}
          >
            <Square className="w-3.5 h-3.5" strokeWidth={2.5} />
            <span>Stop Control</span>
          </button>

          {isEmergency ? (
            <button
              type="button"
              onClick={onResetEmergencyStop}
              className="doodle-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-[#D5E03B] text-[#1E1726] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E1726]"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={2.5} />
              <span>Reset E-Stop</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onEmergencyStop}
              className="doodle-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-[#D45242] text-white whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F0C419]"
            >
              <ShieldAlert className="w-3.5 h-3.5" strokeWidth={2.5} />
              <span>Emergency Stop</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
