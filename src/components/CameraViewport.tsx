import { useState, type RefObject } from 'react';
import { motion } from 'motion/react';
import {
  Camera,
  FlipHorizontal2,
  ScanFace,
  Waypoints,
  FlaskConical,
  AlertTriangle,
} from 'lucide-react';
import { GESTURE_DEFINITIONS } from '../constants/modes';
import {
  buildSyntheticHandLandmarks,
  classifyHandLandmarks,
} from '../services/gestureClassifier';
import type {
  AppSettings,
  CameraStatus,
  ControlStatus,
  DetectedGestureState,
  FaceDetectionBox,
  GestureId,
  NormalizedLandmark,
  VisionEngineStatus,
} from '../types/gesture';

interface CameraViewportProps {
  videoRef: RefObject<HTMLVideoElement | null>;
  canvasRef: RefObject<HTMLCanvasElement | null>;
  backendConnected: boolean;
  cameraStatus: CameraStatus;
  cameraError: string | null;
  visionStatus: VisionEngineStatus;
  visionMessage: string | null;
  activeResolution: string;
  measuredFps: number;
  settings: AppSettings;
  controlStatus: ControlStatus;
  detection: DetectedGestureState;
  testPadOpen: boolean;
  onToggleTestPad: (open: boolean) => void;
  onStartCamera: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>, restartCamPatch?: Partial<AppSettings>) => void;
  onSyntheticDetection: (state: DetectedGestureState) => void;
}

const HAND_BONES: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

function SvgHandOverlay({ landmarks }: { landmarks: NormalizedLandmark[] }) {
  if (landmarks.length < 21) return null;
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="absolute inset-0 w-full h-full pointer-events-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="gf-cartoon-bone" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#CE267D" />
          <stop offset="50%" stopColor="#F0C419" />
          <stop offset="100%" stopColor="#D5E03B" />
        </linearGradient>
      </defs>
      {/* Ink outline pass */}
      {HAND_BONES.map(([a, b], idx) => (
        <line
          key={`ink-${idx}`}
          x1={landmarks[a].x * 100}
          y1={landmarks[a].y * 100}
          x2={landmarks[b].x * 100}
          y2={landmarks[b].y * 100}
          stroke="#1E1726"
          strokeWidth="1.45"
          strokeLinecap="round"
        />
      ))}
      {/* Vibrant bone fill pass */}
      {HAND_BONES.map(([a, b], idx) => (
        <line
          key={`fill-${idx}`}
          x1={landmarks[a].x * 100}
          y1={landmarks[a].y * 100}
          x2={landmarks[b].x * 100}
          y2={landmarks[b].y * 100}
          stroke="url(#gf-cartoon-bone)"
          strokeWidth="0.78"
          strokeLinecap="round"
        />
      ))}
      {landmarks.map((pt, idx) => {
        const isTip = idx === 4 || idx === 8 || idx === 12 || idx === 16 || idx === 20;
        return (
          <g key={idx}>
            <circle
              cx={pt.x * 100}
              cy={pt.y * 100}
              r={isTip ? 1.5 : 1.0}
              fill={isTip ? '#EC9C1F' : '#D5E03B'}
              stroke="#1E1726"
              strokeWidth="0.45"
            />
            {isTip && (
              <circle
                cx={pt.x * 100 - 0.35}
                cy={pt.y * 100 - 0.35}
                r="0.38"
                fill="#FFFFFF"
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}

function SvgFaceOverlay({ faceBox }: { faceBox: FaceDetectionBox }) {
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="absolute inset-0 w-full h-full pointer-events-none"
      aria-hidden="true"
    >
      <rect
        x={faceBox.originX * 100}
        y={faceBox.originY * 100}
        width={faceBox.width * 100}
        height={faceBox.height * 100}
        rx="2"
        fill="none"
        stroke="#1E1726"
        strokeWidth="1.2"
        strokeDasharray="2.5 2"
      />
      <rect
        x={faceBox.originX * 100}
        y={faceBox.originY * 100}
        width={faceBox.width * 100}
        height={faceBox.height * 100}
        rx="2"
        fill="none"
        stroke="#358FC9"
        strokeWidth="0.65"
        strokeDasharray="2.5 2"
      />
    </svg>
  );
}

export function CameraViewport({
  videoRef,
  canvasRef,
  backendConnected,
  cameraStatus,
  cameraError,
  visionStatus,
  visionMessage,
  activeResolution,
  measuredFps,
  settings,
  controlStatus,
  detection,
  testPadOpen,
  onToggleTestPad,
  onStartCamera,
  onUpdateSettings,
  onSyntheticDetection,
}: CameraViewportProps) {
  const [testGesture, setTestGesture] = useState<Exclude<GestureId, 'none'>>('index_point');
  const [testCenter, setTestCenter] = useState<{ x: number; y: number }>({ x: 0.5, y: 0.55 });
  const [testLandmarks, setTestLandmarks] = useState<NormalizedLandmark[]>(() =>
    buildSyntheticHandLandmarks('index_point', { x: 0.5, y: 0.55 })
  );

  const isRemoteStreamActive =
    backendConnected &&
    cameraStatus === 'active' &&
    Boolean(detection.previewJpeg) &&
    !testPadOpen;

  const cameraStatusLabel =
    cameraStatus === 'active'
      ? backendConnected
        ? 'Python Engine Camera Live'
        : 'Camera Connected'
      : cameraStatus === 'requesting'
      ? backendConnected
        ? 'Starting Python Camera...'
        : 'Requesting Permission...'
      : cameraStatus === 'error'
      ? 'Camera Unavailable'
      : 'Camera Off';

  const visionLabel =
    visionStatus === 'ready'
      ? backendConnected
        ? 'Persistent Background MediaPipe'
        : 'Hand + Face Tracking Ready'
      : visionStatus === 'loading'
      ? 'Loading Vision Models...'
      : visionStatus === 'unavailable'
      ? 'Model Offline'
      : 'Vision Standby';

  const emitTestGesture = (
    gestureId: Exclude<GestureId, 'none'>,
    center: { x: number; y: number }
  ) => {
    const lms = buildSyntheticHandLandmarks(gestureId, center);
    setTestLandmarks(lms);
    const classified = classifyHandLandmarks(lms, 0.96);
    onSyntheticDetection({
      gesture: classified.gesture === 'none' ? gestureId : classified.gesture,
      confidence: Math.max(0.88, classified.confidence),
      handedness: 'Right',
      cursorNormalized: { x: Number(center.x.toFixed(4)), y: Number(center.y.toFixed(4)) },
      pinchDistance: classified.pinchDistance,
      landmarks: lms,
      faceBox: null,
      source: 'manual_test',
      timestamp: Date.now(),
    });
  };

  const handlePadPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1 && e.type === 'pointermove') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.min(0.92, Math.max(0.08, (e.clientX - rect.left) / rect.width));
    const ny = Math.min(0.9, Math.max(0.14, (e.clientY - rect.top) / rect.height));
    const center = { x: nx, y: ny };
    setTestCenter(center);
    emitTestGesture(testGesture, center);
  };

  return (
    <section
      aria-label="Live camera preview"
      className="doodle-card overflow-hidden flex flex-col h-full"
    >
      {/* Viewport Header (Vibrant Cerulean Blue Block) */}
      <div className="px-4 lg:px-5 py-3.5 border-b-[2.5px] border-[#1E1726] bg-[#358FC9] text-white flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <h2 className="font-display text-base font-bold text-white">
              Live Camera Sketchbook
            </h2>
            {cameraStatus === 'active' && (
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#D5E03B]">
                <span
                  className="w-2 h-2 rounded-full bg-[#D5E03B] border border-[#1E1726] animate-pulse"
                  aria-hidden="true"
                />
                Live
              </span>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs font-semibold text-white/90 tabular-nums">
            <span>{cameraStatusLabel}</span>
            <span aria-hidden="true">·</span>
            <span>{activeResolution}</span>
            {cameraStatus === 'active' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">{measuredFps} fps</span>
              </>
            )}
            <span aria-hidden="true">·</span>
            <span>{visionLabel}</span>
          </div>
        </div>

        {/* Viewport Overlay Toggles */}
        <div className="flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onUpdateSettings({ mirrorFeed: !settings.mirrorFeed })}
            aria-pressed={settings.mirrorFeed}
            title="Mirror webcam horizontally"
            className={`doodle-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
              settings.mirrorFeed
                ? 'bg-[#D5E03B] text-[#1E1726]'
                : 'bg-white text-[#4B3F57]'
            }`}
          >
            <FlipHorizontal2 className="w-3.5 h-3.5" strokeWidth={2.4} />
            <span>Mirror</span>
          </button>

          <button
            type="button"
            onClick={() => onUpdateSettings({ showLandmarks: !settings.showLandmarks })}
            aria-pressed={settings.showLandmarks}
            title="Toggle 21-point hand skeleton overlay"
            className={`doodle-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
              settings.showLandmarks
                ? 'bg-[#F0C419] text-[#1E1726]'
                : 'bg-white text-[#4B3F57]'
            }`}
          >
            <Waypoints className="w-3.5 h-3.5" strokeWidth={2.4} />
            <span>Landmarks</span>
          </button>

          <button
            type="button"
            onClick={() => onUpdateSettings({ showFaceTracking: !settings.showFaceTracking })}
            aria-pressed={settings.showFaceTracking}
            title="Toggle face detection framing overlay"
            className={`doodle-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
              settings.showFaceTracking
                ? 'bg-[#E06B8F] text-[#1E1726]'
                : 'bg-white text-[#4B3F57]'
            }`}
          >
            <ScanFace className="w-3.5 h-3.5" strokeWidth={2.4} />
            <span>Face Box</span>
          </button>

          <button
            type="button"
            onClick={() => onToggleTestPad(!testPadOpen)}
            aria-pressed={testPadOpen}
            title="Test gesture landmarks & WebSocket output without a camera"
            className={`doodle-btn inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
              testPadOpen
                ? 'bg-[#CE267D] text-white'
                : 'bg-white text-[#4B3F57]'
            }`}
          >
            <FlaskConical className="w-3.5 h-3.5" strokeWidth={2.4} />
            <span>Test Pad</span>
          </button>
        </div>
      </div>

      {/* 16:9 Live Video & Landmark Canvas */}
      <div className="relative aspect-video w-full bg-[#1E1726] overflow-hidden">
        {/* Persistent Python Background Engine JPEG Stream (Already mirrored server-side if mirrorFeed is true) */}
        {isRemoteStreamActive && detection.previewJpeg && (
          <img
            src={detection.previewJpeg}
            alt="Live webcam preview streamed from Python engine"
            className="absolute inset-0 w-full h-full object-cover"
          />
        )}

        {/* Browser Fallback Webcam Video */}
        <video
          ref={videoRef}
          playsInline
          muted
          className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-200 ${
            !isRemoteStreamActive && cameraStatus === 'active' && !testPadOpen
              ? 'opacity-100'
              : 'opacity-0 pointer-events-none'
          } ${settings.mirrorFeed ? 'scale-x-[-1]' : ''}`}
        />

        {/* Real-time Browser MediaPipe Landmark & Face Canvas (Fallback mode) */}
        <canvas
          ref={canvasRef}
          className={`absolute inset-0 w-full h-full object-cover pointer-events-none ${
            !isRemoteStreamActive && cameraStatus === 'active' && !testPadOpen
              ? 'opacity-100'
              : 'opacity-0'
          }`}
        />

        {/* Remote Python WebSocket Face Box & Hand Landmark Overlays */}
        {!testPadOpen &&
          detection.source === 'python_ws' &&
          settings.showFaceTracking &&
          detection.faceBox && <SvgFaceOverlay faceBox={detection.faceBox} />}

        {!testPadOpen &&
          detection.source === 'python_ws' &&
          detection.landmarks &&
          settings.showLandmarks && <SvgHandOverlay landmarks={detection.landmarks} />}

        {/* Optional Interactive Gesture Test Pad */}
        {testPadOpen && (
          <div className="absolute inset-0 bg-[#E06B8F] flex flex-col select-none">
            <div className="p-3 border-b-2 border-[#1E1726] bg-[#EC9C1F] flex flex-wrap items-center justify-between gap-2 z-20">
              <span className="text-xs font-extrabold text-[#1E1726]">
                Gesture Test Pad · Pick a pose &amp; drag below
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                {GESTURE_DEFINITIONS.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      setTestGesture(g.id);
                      emitTestGesture(g.id, testCenter);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border-2 transition-all cursor-pointer whitespace-nowrap ${
                      testGesture === g.id
                        ? 'bg-[#D5E03B] text-[#1E1726] border-[#1E1726] shadow-[2px_2px_0px_#1E1726]'
                        : 'bg-white text-[#1E1726] border-[#1E1726]/40 hover:border-[#1E1726]'
                    }`}
                  >
                    {g.name}
                  </button>
                ))}
              </div>
            </div>

            <div
              onPointerDown={handlePadPointer}
              onPointerMove={handlePadPointer}
              className="relative flex-1 cursor-crosshair bg-[radial-gradient(rgba(30,23,38,0.16)_1.4px,transparent_1.4px)] [background-size:20px_20px]"
            >
              {settings.showLandmarks && <SvgHandOverlay landmarks={testLandmarks} />}
              <div className="pointer-events-none absolute inset-x-0 bottom-2 px-4 flex items-center justify-between text-[11px] font-mono font-bold text-[#1E1726]">
                <span>
                  Synthetic Hand · ({testCenter.x.toFixed(2)}, {testCenter.y.toFixed(2)})
                </span>
                <span>Live classifier &amp; cooldown active</span>
              </div>
            </div>
          </div>
        )}

        {/* Camera Off / Permission Error State (Rich Vibrant Teal + Terracotta Color Block) */}
        {cameraStatus !== 'active' && !testPadOpen && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-b from-[#3E9693] via-[#3E9693] to-[#8E52A6]">
            <motion.div
              animate={{ y: [0, -5, 0] }}
              transition={{ duration: 2.5, repeat: Infinity, ease: 'easeInOut' }}
              className="w-15 h-15 rounded-2xl bg-[#F0C419] border-[2.5px] border-[#1E1726] shadow-[4px_4px_0px_#1E1726] flex items-center justify-center text-[#1E1726] mb-3.5"
            >
              {cameraStatus === 'error' ? (
                <AlertTriangle className="w-6 h-6 text-[#D45242]" strokeWidth={2.5} />
              ) : (
                <Camera className="w-6 h-6" strokeWidth={2.5} />
              )}
            </motion.div>

            <h3 className="font-display text-xl font-bold text-white drop-shadow-[0_1px_0_rgba(30,23,38,0.45)]">
              {cameraStatus === 'requesting'
                ? 'Waiting for Webcam Permission...'
                : cameraStatus === 'error'
                ? 'Webcam Feed Unavailable'
                : 'Webcam Sketchbook Ready'}
            </h3>

            <p className="mt-1.5 max-w-md text-xs font-bold leading-relaxed text-white/95">
              {cameraError
                ? cameraError
                : backendConnected
                ? 'Python background vision engine is connected. Turn on the camera or press Start Control to keep gesture tracking active across Chrome tabs and desktop apps.'
                : 'Turn on your laptop webcam to preview hand landmarks and face framing, or start gestureflow_server.py for background Windows control.'}
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onStartCamera}
                disabled={cameraStatus === 'requesting'}
                className="doodle-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-[#D5E03B] text-[#1E1726] cursor-pointer whitespace-nowrap"
              >
                <Camera className="w-3.5 h-3.5" strokeWidth={2.5} />
                <span>{cameraStatus === 'requesting' ? 'Starting...' : 'Turn On Camera'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onToggleTestPad(true);
                  emitTestGesture(testGesture, testCenter);
                }}
                className="doodle-btn inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-[#CE267D] text-white cursor-pointer whitespace-nowrap"
              >
                <FlaskConical className="w-3.5 h-3.5" strokeWidth={2.5} />
                <span>Open Gesture Test Pad</span>
              </button>
            </div>
          </div>
        )}

        {/* Bottom Active Telemetry Pill */}
        {(cameraStatus === 'active' || testPadOpen) && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 px-3.5 py-2.5 flex items-center justify-between gap-3">
            <div className="inline-flex items-center gap-3 px-3 py-1.5 rounded-xl bg-[#F0C419] border-2 border-[#1E1726] shadow-[2.5px_2.5px_0px_#1E1726] text-xs font-mono font-bold text-[#1E1726] tabular-nums">
              <span>
                Control:{' '}
                <strong
                  className={
                    controlStatus === 'active'
                      ? 'text-[#1E6B2B]'
                      : controlStatus === 'emergency_stopped'
                      ? 'text-[#A8201A]'
                      : controlStatus === 'paused'
                      ? 'text-[#8E52A6]'
                      : 'text-[#1E1726]'
                  }
                >
                  {controlStatus === 'active'
                    ? 'ARMED'
                    : controlStatus === 'paused'
                    ? 'PAUSED'
                    : controlStatus === 'emergency_stopped'
                    ? 'E-STOP'
                    : 'STOPPED'}
                </strong>
              </span>
              {detection.cursorNormalized && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    ({detection.cursorNormalized.x.toFixed(2)}, {detection.cursorNormalized.y.toFixed(2)})
                  </span>
                </>
              )}
            </div>

            {visionMessage && (
              <span className="px-2.5 py-1 rounded-lg bg-[#D5E03B] border-2 border-[#1E1726] text-[11px] font-bold text-[#1E1726] truncate max-w-[50%]">
                {visionMessage}
              </span>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
