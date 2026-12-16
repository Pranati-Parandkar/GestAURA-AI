import { RotateCcw, RefreshCw } from 'lucide-react';
import type { CameraDeviceOption } from '../hooks/useWebcamVision';
import { DoodleSquiggle } from './GestureIcon';
import type { AppSettings, CameraResolution } from '../types/gesture';

interface SettingsViewProps {
  settings: AppSettings;
  devices: CameraDeviceOption[];
  onUpdateSettings: (patch: Partial<AppSettings>, restartCamPatch?: Partial<AppSettings>) => void;
  onResetSettings: () => void;
  onRefreshDevices: () => void;
}

export function SettingsView({
  settings,
  devices,
  onUpdateSettings,
  onResetSettings,
  onRefreshDevices,
}: SettingsViewProps) {
  return (
    <div className="space-y-6">
      <div className="doodle-card overflow-hidden">
        {/* Vibrant Leaf Green Header */}
        <div className="p-5 lg:p-6 bg-[#428346] text-white border-b-[2.5px] border-[#1E1726] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-xl font-bold text-white">
              Settings &amp; Camera Configuration
            </h1>
            <DoodleSquiggle className="w-28 h-2.5 text-[#F0C419] mt-0.5" />
            <p className="mt-1.5 text-xs font-semibold text-white/95">
              Tune cursor speed, scroll rate, cooldown timer, webcam stream, and WebSocket address.
            </p>
          </div>
          <button
            type="button"
            onClick={onResetSettings}
            className="doodle-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#D45242] text-white cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" strokeWidth={2.5} />
            <span>Reset Defaults</span>
          </button>
        </div>

        <div className="p-5 lg:p-6 bg-white divide-y-2 divide-dashed divide-[#1E1726]/20">
          {/* Section 1: Control Dynamics */}
          <div className="pb-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div>
              <h2 className="font-display text-base font-bold text-[#1E1726]">
                Control Dynamics
              </h2>
              <p className="mt-1 text-xs font-semibold text-[#4B3F57] leading-relaxed">
                Sensitivity and cooldown parameters sync live with your Python backend when connected.
              </p>
            </div>

            <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <div className="flex items-center justify-between text-xs mb-2">
                  <label htmlFor="set-sensitivity" className="font-bold text-[#1E1726]">
                    Cursor Sensitivity
                  </label>
                  <span className="font-mono font-bold text-[#1E1726] bg-[#F0C419] px-2 py-0.5 rounded-lg border-2 border-[#1E1726] tabular-nums">
                    {settings.cursorSensitivity.toFixed(2)}×
                  </span>
                </div>
                <input
                  id="set-sensitivity"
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
                <p className="mt-1.5 text-[11px] font-semibold text-[#4B3F57]">
                  Scales pointer travel gain and smoothing response.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-2">
                  <label htmlFor="set-scroll" className="font-bold text-[#1E1726]">
                    Scroll Speed
                  </label>
                  <span className="font-mono font-bold text-white bg-[#358FC9] px-2 py-0.5 rounded-lg border-2 border-[#1E1726] tabular-nums">
                    {settings.scrollSpeed.toFixed(1)}×
                  </span>
                </div>
                <input
                  id="set-scroll"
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
                <p className="mt-1.5 text-[11px] font-semibold text-[#4B3F57]">
                  Multiplier for vertical scroll deltas in Universal &amp; Browser modes.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-2">
                  <label htmlFor="set-cooldown" className="font-bold text-[#1E1726]">
                    Gesture Cooldown
                  </label>
                  <span className="font-mono font-bold text-white bg-[#CE267D] px-2 py-0.5 rounded-lg border-2 border-[#1E1726] tabular-nums">
                    {settings.gestureCooldownMs} ms
                  </span>
                </div>
                <input
                  id="set-cooldown"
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
                <p className="mt-1.5 text-[11px] font-semibold text-[#4B3F57]">
                  Minimum interval between discrete actions (clicks, slides, media keys).
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-2">
                  <label htmlFor="set-confidence" className="font-bold text-[#1E1726]">
                    Confidence Threshold
                  </label>
                  <span className="font-mono font-bold text-[#1E1726] bg-[#D5E03B] px-2 py-0.5 rounded-lg border-2 border-[#1E1726] tabular-nums">
                    {Math.round(settings.confidenceThreshold * 100)}%
                  </span>
                </div>
                <input
                  id="set-confidence"
                  type="range"
                  min={0.5}
                  max={0.95}
                  step={0.01}
                  value={settings.confidenceThreshold}
                  onChange={(e) =>
                    onUpdateSettings({ confidenceThreshold: parseFloat(e.target.value) })
                  }
                  className="gf-slider w-full"
                />
                <p className="mt-1.5 text-[11px] font-semibold text-[#4B3F57]">
                  Ignores low-confidence hand detections below this score.
                </p>
              </div>
            </div>
          </div>

          {/* Section 2: Camera Settings */}
          <div className="py-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div>
              <h2 className="font-display text-base font-bold text-[#1E1726]">
                Camera &amp; Vision Overlays
              </h2>
              <p className="mt-1 text-xs font-semibold text-[#4B3F57] leading-relaxed">
                Select your webcam source, resolution, frame rate, and canvas doodle overlays.
              </p>
            </div>

            <div className="lg:col-span-2 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="set-device" className="text-xs font-bold text-[#1E1726]">
                      Camera Device
                    </label>
                    <button
                      type="button"
                      onClick={onRefreshDevices}
                      className="text-[11px] font-bold text-[#8E52A6] hover:text-[#CE267D] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" strokeWidth={2.5} />
                      <span>Scan</span>
                    </button>
                  </div>
                  <select
                    id="set-device"
                    value={settings.selectedDeviceId}
                    onChange={(e) => {
                      const patch = { selectedDeviceId: e.target.value };
                      onUpdateSettings(patch, patch);
                    }}
                    className="w-full px-3 py-2 rounded-xl text-xs font-bold bg-white text-[#1E1726] border-2 border-[#1E1726] focus:outline-none focus:ring-2 focus:ring-[#358FC9]"
                  >
                    <option value="">Default System Camera</option>
                    {devices.map((d) => (
                      <option key={d.deviceId} value={d.deviceId}>
                        {d.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="set-res" className="block text-xs font-bold text-[#1E1726] mb-1.5">
                    Resolution
                  </label>
                  <select
                    id="set-res"
                    value={settings.cameraResolution}
                    onChange={(e) => {
                      const patch = {
                        cameraResolution: e.target.value as CameraResolution,
                      };
                      onUpdateSettings(patch, patch);
                    }}
                    className="w-full px-3 py-2 rounded-xl text-xs font-bold bg-white text-[#1E1726] border-2 border-[#1E1726] focus:outline-none focus:ring-2 focus:ring-[#358FC9]"
                  >
                    <option value="480p">640 × 480 (480p)</option>
                    <option value="720p">1280 × 720 (720p HD)</option>
                    <option value="1080p">1920 × 1080 (1080p FHD)</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="set-fps" className="block text-xs font-bold text-[#1E1726] mb-1.5">
                    Target Frame Rate
                  </label>
                  <select
                    id="set-fps"
                    value={settings.cameraFps}
                    onChange={(e) => {
                      const patch = {
                        cameraFps: parseInt(e.target.value, 10) as 30 | 60,
                      };
                      onUpdateSettings(patch, patch);
                    }}
                    className="w-full px-3 py-2 rounded-xl text-xs font-bold bg-white text-[#1E1726] border-2 border-[#1E1726] focus:outline-none focus:ring-2 focus:ring-[#358FC9]"
                  >
                    <option value={30}>30 FPS (Balanced)</option>
                    <option value={60}>60 FPS (Low Latency)</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap gap-3 pt-1">
                {(
                  [
                    { key: 'mirrorFeed', label: 'Mirror Webcam Preview', bg: 'bg-[#D5E03B] text-[#1E1726]' },
                    { key: 'showLandmarks', label: 'Show Hand Landmarks', bg: 'bg-[#F0C419] text-[#1E1726]' },
                    { key: 'showFaceTracking', label: 'Show Face Framing Box', bg: 'bg-[#E06B8F] text-[#1E1726]' },
                  ] as const
                ).map((toggle) => {
                  const active = settings[toggle.key];
                  return (
                    <button
                      key={toggle.key}
                      type="button"
                      role="switch"
                      aria-checked={active}
                      onClick={() => onUpdateSettings({ [toggle.key]: !active })}
                      className={`doodle-btn px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                        active ? toggle.bg : 'bg-[#EFE5D8] text-[#4B3F57]'
                      }`}
                    >
                      {toggle.label}: {active ? 'On' : 'Off'}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Section 3: Python Backend Endpoint */}
          <div className="pt-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div>
              <h2 className="font-display text-base font-bold text-[#1E1726]">
                WebSocket Bridge Endpoint
              </h2>
              <p className="mt-1 text-xs font-semibold text-[#4B3F57] leading-relaxed">
                Address of your local Python Windows control server.
              </p>
            </div>

            <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
              <div>
                <label htmlFor="set-wsurl" className="block text-xs font-bold text-[#1E1726] mb-1.5">
                  Local Backend WebSocket URL
                </label>
                <input
                  id="set-wsurl"
                  type="text"
                  value={settings.wsUrl}
                  onChange={(e) => onUpdateSettings({ wsUrl: e.target.value })}
                  placeholder="ws://localhost:8765/ws"
                  className="w-full px-3 py-2 rounded-xl text-xs font-mono font-semibold bg-white text-[#1E1726] border-2 border-[#1E1726] focus:outline-none focus:ring-2 focus:ring-[#358FC9]"
                />
              </div>

              <div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={settings.autoReconnectWs}
                  onClick={() =>
                    onUpdateSettings({ autoReconnectWs: !settings.autoReconnectWs })
                  }
                  className={`doodle-btn px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    settings.autoReconnectWs
                      ? 'bg-[#8E52A6] text-white'
                      : 'bg-[#EFE5D8] text-[#4B3F57]'
                  }`}
                >
                  Auto-Reconnect WebSocket: {settings.autoReconnectWs ? 'Enabled' : 'Disabled'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
