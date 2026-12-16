import { useCallback, useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { ShieldAlert, RotateCcw } from 'lucide-react';
import {
  DEFAULT_MODE_MAPPINGS,
  DEFAULT_SETTINGS,
  getActionById,
  getGestureDefinition,
} from './constants/modes';
import { useWebcamVision } from './hooks/useWebcamVision';
import { pythonBridge } from './services/pythonBackendBridge';
import { Sidebar } from './components/Sidebar';
import { ControlHeader } from './components/ControlHeader';
import { CameraViewport } from './components/CameraViewport';
import { GestureMonitorPanel } from './components/GestureMonitorPanel';
import { ActivityHistoryTable } from './components/ActivityHistoryTable';
import { MappingsView } from './components/MappingsView';
import { SettingsView } from './components/SettingsView';
import { PythonBridgeView } from './components/PythonBridgeView';
import type {
  ActiveView,
  ActivityLogEntry,
  AppSettings,
  BackendConnectionStatus,
  ControlStatus,
  DetectedGestureState,
  GestureId,
  ModeMappingsMap,
  OperatingModeId,
  PythonEngineStatePacket,
  WsInboundBackendInfo,
  WsWireMessage,
} from './types/gesture';

const SETTINGS_STORAGE_KEY = 'gestureflow_settings_v1';
const MAPPINGS_STORAGE_KEY = 'gestureflow_mappings_v1';
const MAX_ACTIVITY_ENTRIES = 120;

function loadStoredSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function loadStoredMappings(): ModeMappingsMap {
  try {
    const raw = localStorage.getItem(MAPPINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_MODE_MAPPINGS;
    const parsed = JSON.parse(raw) as Partial<ModeMappingsMap>;
    return {
      universal: { ...DEFAULT_MODE_MAPPINGS.universal, ...parsed.universal },
      browser: { ...DEFAULT_MODE_MAPPINGS.browser, ...parsed.browser },
      presentation: { ...DEFAULT_MODE_MAPPINGS.presentation, ...parsed.presentation },
      media: { ...DEFAULT_MODE_MAPPINGS.media, ...parsed.media },
      drawing: { ...DEFAULT_MODE_MAPPINGS.drawing, ...parsed.drawing },
    };
  } catch {
    return DEFAULT_MODE_MAPPINGS;
  }
}

const INITIAL_DETECTION: DetectedGestureState = {
  gesture: 'none',
  confidence: 0,
  handedness: 'Unknown',
  cursorNormalized: null,
  pinchDistance: null,
  landmarks: null,
  faceBox: null,
  previewJpeg: null,
  source: 'webcam_mediapipe',
  timestamp: 0,
};

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>('dashboard');
  const [activeMode, setActiveMode] = useState<OperatingModeId>('universal');
  const [controlStatus, setControlStatus] = useState<ControlStatus>('idle');
  const [settings, setSettings] = useState<AppSettings>(loadStoredSettings);
  const [mappings, setMappings] = useState<ModeMappingsMap>(loadStoredMappings);
  const [detection, setDetection] = useState<DetectedGestureState>(INITIAL_DETECTION);
  const [activityLog, setActivityLog] = useState<ActivityLogEntry[]>([]);
  const [cooldownProgress, setCooldownProgress] = useState<number>(0);
  const [testPadOpen, setTestPadOpen] = useState<boolean>(false);

  const [backendStatus, setBackendStatus] = useState<BackendConnectionStatus>(
    pythonBridge.getStatus()
  );
  const [backendError, setBackendError] = useState<string | null>(null);
  const [backendInfo, setBackendInfo] = useState<WsInboundBackendInfo>({});
  const [remoteEngineState, setRemoteEngineState] = useState<PythonEngineStatePacket | null>(
    null
  );
  const [wireMessages, setWireMessages] = useState<WsWireMessage[]>(() =>
    pythonBridge.getWireHistory()
  );

  const lastDiscreteTriggerAtRef = useRef<number>(0);
  const lastContinuousEmitAtRef = useRef<number>(0);
  const lastLoggedGestureRef = useRef<GestureId>('none');
  const lastEstopLogAtRef = useRef<number>(0);

  const stateRef = useRef({
    activeMode,
    controlStatus,
    settings,
    mappings,
    backendStatus,
  });

  useEffect(() => {
    stateRef.current = {
      activeMode,
      controlStatus,
      settings,
      mappings,
      backendStatus,
    };
  }, [activeMode, controlStatus, settings, mappings, backendStatus]);

  useEffect(() => {
    pythonBridge.setUrl(settings.wsUrl);
  }, [settings.wsUrl]);

  // Persist user settings & mappings
  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
    } catch {
      // Storage quota ignored
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem(MAPPINGS_STORAGE_KEY, JSON.stringify(mappings));
    } catch {
      // Storage quota ignored
    }
  }, [mappings]);

  const appendActivity = useCallback((entry: Omit<ActivityLogEntry, 'id'>) => {
    const newEntry: ActivityLogEntry = {
      ...entry,
      id: `${entry.timestamp}-${Math.random().toString(36).slice(2, 7)}`,
    };
    setActivityLog((prev) => [newEntry, ...prev].slice(0, MAX_ACTIVITY_ENTRIES));
  }, []);

  // Gesture dispatch pipeline (for Test Pad or browser-fallback webcam mode)
  const processDetectedGesture = useCallback(
    (frame: DetectedGestureState) => {
      setDetection(frame);

      // Remote Python frames are already executed & acknowledged by Python via action_ack
      if (frame.source === 'python_ws') {
        return;
      }

      const {
        activeMode: mode,
        controlStatus: ctrl,
        settings: cfg,
        mappings: map,
      } = stateRef.current;

      if (frame.gesture === 'none') {
        lastLoggedGestureRef.current = 'none';
        return;
      }

      if (frame.confidence < cfg.confidenceThreshold) {
        return;
      }

      const rule = map[mode][frame.gesture];
      if (!rule || !rule.enabled) {
        return;
      }

      const action = getActionById(rule.actionId);
      const gestureDef = getGestureDefinition(frame.gesture);
      const now = Date.now();

      if (ctrl === 'emergency_stopped') {
        if (now - lastEstopLogAtRef.current > 1200) {
          lastEstopLogAtRef.current = now;
          appendActivity({
            timestamp: now,
            mode,
            gesture: frame.gesture,
            actionLabel: action.label,
            windowsEvent: action.windowsEvent,
            confidence: frame.confidence,
            dispatchStatus: 'estop_blocked',
            source: frame.source,
          });
        }
        return;
      }

      if (ctrl === 'idle' || ctrl === 'paused') {
        if (lastLoggedGestureRef.current !== frame.gesture) {
          lastLoggedGestureRef.current = frame.gesture;
          appendActivity({
            timestamp: now,
            mode,
            gesture: frame.gesture,
            actionLabel: action.label,
            windowsEvent: action.windowsEvent,
            confidence: frame.confidence,
            dispatchStatus: 'preview_only',
            source: frame.source,
          });
        }
        return;
      }

      // Control is ACTIVE
      const isContinuousAction =
        gestureDef?.continuous &&
        (action.category === 'pointer' ||
          action.id === 'laser_pointer' ||
          action.id === 'pen_hover' ||
          action.id === 'pen_draw');

      if (isContinuousAction) {
        if (now - lastContinuousEmitAtRef.current >= 50) {
          lastContinuousEmitAtRef.current = now;
          const sent = pythonBridge.sendPacket({
            type: 'gesture_command',
            timestamp: now,
            mode,
            gesture: frame.gesture,
            actionId: action.id,
            windowsEvent: action.windowsEvent,
            confidence: frame.confidence,
            cursor: frame.cursorNormalized,
            sensitivity: cfg.cursorSensitivity,
            scrollSpeed: cfg.scrollSpeed,
          });

          if (lastLoggedGestureRef.current !== frame.gesture) {
            lastLoggedGestureRef.current = frame.gesture;
            appendActivity({
              timestamp: now,
              mode,
              gesture: frame.gesture,
              actionLabel: action.label,
              windowsEvent: action.windowsEvent,
              confidence: frame.confidence,
              dispatchStatus: sent ? 'dispatched_ws' : 'preview_only',
              source: frame.source,
            });
          }
        }
        return;
      }

      // Discrete gesture trigger with cooldown enforcement
      const elapsed = now - lastDiscreteTriggerAtRef.current;
      if (elapsed < cfg.gestureCooldownMs) {
        return;
      }

      lastDiscreteTriggerAtRef.current = now;
      lastLoggedGestureRef.current = frame.gesture;
      setCooldownProgress(1);

      const sent = pythonBridge.sendPacket({
        type: 'gesture_command',
        timestamp: now,
        mode,
        gesture: frame.gesture,
        actionId: action.id,
        windowsEvent: action.windowsEvent,
        confidence: frame.confidence,
        cursor: frame.cursorNormalized,
        sensitivity: cfg.cursorSensitivity,
        scrollSpeed: cfg.scrollSpeed,
      });

      appendActivity({
        timestamp: now,
        mode,
        gesture: frame.gesture,
        actionLabel: action.label,
        windowsEvent: action.windowsEvent,
        confidence: frame.confidence,
        dispatchStatus: sent ? 'dispatched_ws' : 'preview_only',
        source: frame.source,
      });
    },
    [appendActivity]
  );

  // Cooldown visual decay timer
  useEffect(() => {
    if (cooldownProgress <= 0) return;
    const interval = window.setInterval(() => {
      const elapsed = Date.now() - lastDiscreteTriggerAtRef.current;
      const remaining = Math.max(0, 1 - elapsed / settings.gestureCooldownMs);
      setCooldownProgress(remaining);
      if (remaining <= 0) {
        window.clearInterval(interval);
      }
    }, 45);
    return () => window.clearInterval(interval);
  }, [cooldownProgress, settings.gestureCooldownMs]);

  const isBackendConnected = backendStatus === 'connected';

  // Local browser webcam fallback — paused whenever Python engine owns the webcam or Test Pad is open
  const {
    videoRef,
    canvasRef,
    cameraStatus: localCameraStatus,
    cameraError: localCameraError,
    visionStatus: localVisionStatus,
    visionMessage: localVisionMessage,
    devices,
    activeResolution: localActiveResolution,
    measuredFps: localMeasuredFps,
    startCamera,
    stopCamera,
    refreshDevices,
  } = useWebcamVision(settings, processDetectedGesture, testPadOpen || isBackendConnected);

  // Subscribe to persistent Python WebSocket bridge events (stays alive across all internal pages)
  useEffect(() => {
    const unsubscribe = pythonBridge.subscribe({
      onStatusChange: (status, err) => {
        setBackendStatus(status);
        setBackendError(err ?? null);

        if (status === 'connected') {
          // Ensure browser releases webcam so Python OpenCV engine has exclusive access on Windows
          stopCamera();
          const { settings: cfg, mappings: map } = stateRef.current;
          pythonBridge.sendPacket({
            type: 'settings_sync',
            timestamp: Date.now(),
            settings: {
              cursorSensitivity: cfg.cursorSensitivity,
              scrollSpeed: cfg.scrollSpeed,
              gestureCooldownMs: cfg.gestureCooldownMs,
              confidenceThreshold: cfg.confidenceThreshold,
              mirrorFeed: cfg.mirrorFeed,
              showFaceTracking: cfg.showFaceTracking,
              cameraResolution: cfg.cameraResolution,
              cameraFps: cfg.cameraFps,
            },
          });
          pythonBridge.sendPacket({
            type: 'mappings_sync',
            timestamp: Date.now(),
            mappings: map,
          });
        } else if (status === 'disconnected' || status === 'error') {
          setRemoteEngineState(null);
        }
      },
      onBackendInfo: (info) => {
        setBackendInfo(info);
      },
      onEngineState: (engine) => {
        setRemoteEngineState(engine);
        setControlStatus(engine.controlStatus);
        setActiveMode(engine.activeMode);
      },
      onActionAck: (ack) => {
        if (!ack.gesture) return;
        const action = ack.actionId ? getActionById(ack.actionId) : null;
        if (ack.status === 'executed') {
          lastDiscreteTriggerAtRef.current = ack.timestamp;
          setCooldownProgress(1);
        }
        appendActivity({
          timestamp: ack.timestamp,
          mode: ack.mode ?? stateRef.current.activeMode,
          gesture: ack.gesture,
          actionLabel: action?.label ?? ack.detail,
          windowsEvent: ack.windowsEvent ?? action?.windowsEvent ?? 'windows.action',
          confidence: ack.confidence ?? 0.9,
          dispatchStatus:
            ack.status === 'estop_blocked'
              ? 'estop_blocked'
              : ack.status === 'cooldown_active'
              ? 'cooldown_skipped'
              : 'dispatched_ws',
          source: 'python_ws',
        });
      },
      onWireMessage: () => {
        setWireMessages([...pythonBridge.getWireHistory()]);
      },
      onRemoteVisionFrame: (frame) => {
        processDetectedGesture(frame);
      },
    });
    return unsubscribe;
  }, [appendActivity, processDetectedGesture, stopCamera]);

  useEffect(() => {
    pythonBridge.setAutoReconnect(settings.autoReconnectWs);
  }, [settings.autoReconnectWs]);

  // Connect to persistent Python background engine on initial studio launch
  useEffect(() => {
    pythonBridge.setAutoReconnect(stateRef.current.settings.autoReconnectWs);
    pythonBridge.connect(stateRef.current.settings.wsUrl);
  }, []);

  // Effective telemetry prefers persistent Python engine whenever connected
  const effectiveCameraStatus =
    isBackendConnected && remoteEngineState
      ? remoteEngineState.cameraStatus
      : localCameraStatus;
  const effectiveCameraError =
    isBackendConnected && remoteEngineState
      ? remoteEngineState.cameraError
      : localCameraError;
  const effectiveResolution =
    isBackendConnected && remoteEngineState
      ? remoteEngineState.activeResolution
      : localActiveResolution;
  const effectiveMeasuredFps =
    isBackendConnected && remoteEngineState
      ? remoteEngineState.measuredFps
      : localMeasuredFps;
  const effectiveVisionStatus =
    isBackendConnected && remoteEngineState
      ? remoteEngineState.visionMode === 'unavailable'
        ? 'unavailable'
        : remoteEngineState.cameraStatus === 'active'
        ? 'ready'
        : 'idle'
      : localVisionStatus;
  const effectiveVisionMessage =
    isBackendConnected && remoteEngineState
      ? remoteEngineState.visionMode === 'unavailable'
        ? 'MediaPipe failed to initialize in gestureflow_server.py.'
        : null
      : localVisionMessage;

  const resolveDeviceIndex = (deviceId: string): number => {
    if (!deviceId) return 0;
    const idx = devices.findIndex((d) => d.deviceId === deviceId);
    return idx >= 0 ? idx : 0;
  };

  const handleToggleCamera = () => {
    if (isBackendConnected) {
      if (effectiveCameraStatus === 'active' || effectiveCameraStatus === 'requesting') {
        pythonBridge.sendPacket({
          type: 'camera_control',
          timestamp: Date.now(),
          action: 'stop',
        });
      } else {
        setTestPadOpen(false);
        stopCamera();
        pythonBridge.sendPacket({
          type: 'camera_control',
          timestamp: Date.now(),
          action: 'start',
          resolution: settings.cameraResolution,
          fps: settings.cameraFps,
          deviceIndex: resolveDeviceIndex(settings.selectedDeviceId),
          mirror: settings.mirrorFeed,
        });
      }
      return;
    }

    if (localCameraStatus === 'active' || localCameraStatus === 'requesting') {
      stopCamera();
    } else {
      setTestPadOpen(false);
      void startCamera();
    }
  };

  const handleSelectMode = (mode: OperatingModeId) => {
    setActiveMode(mode);
    lastLoggedGestureRef.current = 'none';
    pythonBridge.sendPacket({
      type: 'mode_change',
      timestamp: Date.now(),
      mode,
    });
  };

  const handleStartControl = () => {
    if (controlStatus === 'emergency_stopped') return;
    setTestPadOpen(false);
    setControlStatus('active');
    lastLoggedGestureRef.current = 'none';
    if (isBackendConnected) {
      stopCamera();
      pythonBridge.sendPacket({
        type: 'mappings_sync',
        timestamp: Date.now(),
        mappings,
      });
    }
    pythonBridge.sendPacket({
      type: 'control_state',
      timestamp: Date.now(),
      status: 'active',
      mode: activeMode,
    });
  };

  const handlePauseControl = () => {
    if (controlStatus !== 'active') return;
    setControlStatus('paused');
    setCooldownProgress(0);
    lastLoggedGestureRef.current = 'none';
    pythonBridge.sendPacket({
      type: 'control_state',
      timestamp: Date.now(),
      status: 'paused',
      mode: activeMode,
    });
  };

  const handleResumeControl = () => {
    if (controlStatus !== 'paused') return;
    setControlStatus('active');
    lastLoggedGestureRef.current = 'none';
    pythonBridge.sendPacket({
      type: 'control_state',
      timestamp: Date.now(),
      status: 'active',
      mode: activeMode,
    });
  };

  const handleStopControl = () => {
    setControlStatus('idle');
    setCooldownProgress(0);
    lastLoggedGestureRef.current = 'none';
    if (!isBackendConnected) {
      stopCamera();
    }
    pythonBridge.sendPacket({
      type: 'control_state',
      timestamp: Date.now(),
      status: 'idle',
      mode: activeMode,
    });
  };

  const handleEmergencyStop = useCallback(() => {
    setControlStatus('emergency_stopped');
    setCooldownProgress(0);
    lastLoggedGestureRef.current = 'none';
    stopCamera();
    pythonBridge.sendPacket({
      type: 'emergency_stop',
      timestamp: Date.now(),
      reason: 'Operator triggered Emergency Stop',
    });
  }, [stopCamera]);

  const handleResetEmergencyStop = () => {
    setControlStatus('idle');
    pythonBridge.sendPacket({
      type: 'control_state',
      timestamp: Date.now(),
      status: 'idle',
      mode: activeMode,
    });
  };

  // Global Escape key -> Immediate Emergency Stop
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
        handleEmergencyStop();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleEmergencyStop]);

  const handleUpdateSettings = (
    patch: Partial<AppSettings>,
    restartCamPatch?: Partial<AppSettings>
  ) => {
    const next = { ...settings, ...patch };
    setSettings(next);

    pythonBridge.sendPacket({
      type: 'settings_sync',
      timestamp: Date.now(),
      settings: {
        cursorSensitivity: next.cursorSensitivity,
        scrollSpeed: next.scrollSpeed,
        gestureCooldownMs: next.gestureCooldownMs,
        confidenceThreshold: next.confidenceThreshold,
        mirrorFeed: next.mirrorFeed,
        showFaceTracking: next.showFaceTracking,
        cameraResolution: next.cameraResolution,
        cameraFps: next.cameraFps,
      },
    });

    if (restartCamPatch && effectiveCameraStatus === 'active') {
      if (isBackendConnected) {
        pythonBridge.sendPacket({
          type: 'camera_control',
          timestamp: Date.now(),
          action: 'start',
          resolution: next.cameraResolution,
          fps: next.cameraFps,
          deviceIndex: resolveDeviceIndex(next.selectedDeviceId),
          mirror: next.mirrorFeed,
        });
      } else {
        void startCamera(restartCamPatch);
      }
    }
  };

  const handleUpdateMappingRule = (
    mode: OperatingModeId,
    gesture: Exclude<GestureId, 'none'>,
    patch: { actionId?: string; enabled?: boolean }
  ) => {
    const next: ModeMappingsMap = {
      ...mappings,
      [mode]: {
        ...mappings[mode],
        [gesture]: {
          ...mappings[mode][gesture],
          ...patch,
        },
      },
    };
    setMappings(next);
    pythonBridge.sendPacket({
      type: 'mappings_sync',
      timestamp: Date.now(),
      mappings: next,
    });
  };

  const handleResetModeDefaults = (mode: OperatingModeId) => {
    const next: ModeMappingsMap = {
      ...mappings,
      [mode]: DEFAULT_MODE_MAPPINGS[mode],
    };
    setMappings(next);
    pythonBridge.sendPacket({
      type: 'mappings_sync',
      timestamp: Date.now(),
      mappings: next,
    });
  };

  return (
    <div className="min-h-screen text-[#1E1726] flex flex-col lg:flex-row relative overflow-x-hidden">
      {/* Subtle Vibrant Doodle Background Accents */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <motion.div
          animate={{ y: [0, -10, 0], rotate: [0, 6, 0] }}
          transition={{ duration: 7, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute -top-12 right-16 w-48 h-48 rounded-full bg-[#CE267D]/12 blur-2xl"
        />
        <motion.div
          animate={{ y: [0, 12, 0], rotate: [0, -5, 0] }}
          transition={{ duration: 8.5, repeat: Infinity, ease: 'easeInOut' }}
          className="absolute bottom-12 right-1/4 w-56 h-56 rounded-full bg-[#3E9693]/14 blur-2xl"
        />
      </div>

      <Sidebar
        activeView={activeView}
        onSelectView={setActiveView}
        backendStatus={backendStatus}
        wsUrl={settings.wsUrl}
        onConnectWs={() => pythonBridge.connect(settings.wsUrl)}
        onDisconnectWs={() => pythonBridge.disconnect()}
      />

      <div className="flex-1 min-w-0 flex flex-col relative z-10">
        <ControlHeader
          activeMode={activeMode}
          onSelectMode={handleSelectMode}
          controlStatus={controlStatus}
          onStartControl={handleStartControl}
          onPauseControl={handlePauseControl}
          onResumeControl={handleResumeControl}
          onStopControl={handleStopControl}
          onEmergencyStop={handleEmergencyStop}
          onResetEmergencyStop={handleResetEmergencyStop}
          cameraStatus={effectiveCameraStatus}
          onToggleCamera={handleToggleCamera}
        />

        {/* Emergency Stop Safety Alert Strip */}
        {controlStatus === 'emergency_stopped' && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            role="alert"
            className="mx-4 lg:mx-6 mt-4 px-4 py-3 rounded-2xl bg-[#D45242] text-white border-2 border-[#1E1726] shadow-[3px_3px_0px_#1E1726] flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2.5 text-xs font-bold text-white">
              <ShieldAlert className="w-4 h-4 text-[#F0C419] shrink-0" strokeWidth={2.5} />
              <span>
                Emergency Stop Active: All gesture commands to the local Python Windows backend are locked.
              </span>
            </div>
            <button
              type="button"
              onClick={handleResetEmergencyStop}
              className="doodle-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-[#F0C419] text-[#1E1726] cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={2.5} />
              <span>Reset &amp; Unlock</span>
            </button>
          </motion.div>
        )}

        <main className="flex-1 p-4 lg:p-6">
          <AnimatePresence mode="wait">
            {activeView === 'dashboard' && (
              <motion.div
                key="dashboard"
                initial={{ opacity: 0, y: 8, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.99 }}
                transition={{ type: 'spring', stiffness: 360, damping: 26 }}
                className="space-y-6"
              >
                {/* Primary Workspace Split: Live Camera + Gesture Detection/Quick Settings */}
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-stretch">
                  <div className="xl:col-span-8">
                    <CameraViewport
                      videoRef={videoRef}
                      canvasRef={canvasRef}
                      backendConnected={isBackendConnected}
                      cameraStatus={effectiveCameraStatus}
                      cameraError={effectiveCameraError}
                      visionStatus={effectiveVisionStatus}
                      visionMessage={effectiveVisionMessage}
                      activeResolution={effectiveResolution}
                      measuredFps={effectiveMeasuredFps}
                      settings={settings}
                      controlStatus={controlStatus}
                      detection={detection}
                      testPadOpen={testPadOpen}
                      onToggleTestPad={setTestPadOpen}
                      onStartCamera={() => {
                        setTestPadOpen(false);
                        if (isBackendConnected) {
                          stopCamera();
                          pythonBridge.sendPacket({
                            type: 'camera_control',
                            timestamp: Date.now(),
                            action: 'start',
                            resolution: settings.cameraResolution,
                            fps: settings.cameraFps,
                            deviceIndex: resolveDeviceIndex(settings.selectedDeviceId),
                            mirror: settings.mirrorFeed,
                          });
                        } else {
                          void startCamera();
                        }
                      }}
                      onUpdateSettings={(p, r) => handleUpdateSettings(p, r)}
                      onSyntheticDetection={processDetectedGesture}
                    />
                  </div>

                  <div className="xl:col-span-4 flex flex-col">
                    <GestureMonitorPanel
                      detection={detection}
                      activeMode={activeMode}
                      mappings={mappings}
                      controlStatus={controlStatus}
                      backendStatus={backendStatus}
                      settings={settings}
                      cooldownProgress={cooldownProgress}
                      onUpdateSettings={(p) => handleUpdateSettings(p)}
                      onNavigate={setActiveView}
                    />
                  </div>
                </div>

                {/* Activity History */}
                <ActivityHistoryTable
                  entries={activityLog}
                  onClear={() => setActivityLog([])}
                />
              </motion.div>
            )}

            {activeView === 'mappings' && (
              <motion.div
                key="mappings"
                initial={{ opacity: 0, y: 8, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.99 }}
                transition={{ type: 'spring', stiffness: 360, damping: 26 }}
              >
                <MappingsView
                  activeMode={activeMode}
                  onSelectMode={handleSelectMode}
                  mappings={mappings}
                  onUpdateRule={handleUpdateMappingRule}
                  onResetModeDefaults={handleResetModeDefaults}
                />
              </motion.div>
            )}

            {activeView === 'settings' && (
              <motion.div
                key="settings"
                initial={{ opacity: 0, y: 8, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.99 }}
                transition={{ type: 'spring', stiffness: 360, damping: 26 }}
              >
                <SettingsView
                  settings={settings}
                  devices={devices}
                  onUpdateSettings={handleUpdateSettings}
                  onResetSettings={() => {
                    setSettings(DEFAULT_SETTINGS);
                    pythonBridge.sendPacket({
                      type: 'settings_sync',
                      timestamp: Date.now(),
                      settings: {
                        cursorSensitivity: DEFAULT_SETTINGS.cursorSensitivity,
                        scrollSpeed: DEFAULT_SETTINGS.scrollSpeed,
                        gestureCooldownMs: DEFAULT_SETTINGS.gestureCooldownMs,
                        confidenceThreshold: DEFAULT_SETTINGS.confidenceThreshold,
                        mirrorFeed: DEFAULT_SETTINGS.mirrorFeed,
                        showFaceTracking: DEFAULT_SETTINGS.showFaceTracking,
                        cameraResolution: DEFAULT_SETTINGS.cameraResolution,
                        cameraFps: DEFAULT_SETTINGS.cameraFps,
                      },
                    });
                  }}
                  onRefreshDevices={() => void refreshDevices()}
                />
              </motion.div>
            )}

            {activeView === 'bridge' && (
              <motion.div
                key="bridge"
                initial={{ opacity: 0, y: 8, scale: 0.99 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.99 }}
                transition={{ type: 'spring', stiffness: 360, damping: 26 }}
              >
                <PythonBridgeView
                  wsUrl={settings.wsUrl}
                  onChangeWsUrl={(url) => handleUpdateSettings({ wsUrl: url })}
                  backendStatus={backendStatus}
                  backendError={backendError}
                  backendInfo={backendInfo}
                  wireMessages={wireMessages}
                  onConnect={() => pythonBridge.connect(settings.wsUrl)}
                  onDisconnect={() => pythonBridge.disconnect()}
                  onSendPing={() =>
                    pythonBridge.sendPacket({ type: 'ping', timestamp: Date.now() })
                  }
                  onClearWire={() => {
                    pythonBridge.clearWireHistory();
                    setWireMessages([]);
                  }}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
