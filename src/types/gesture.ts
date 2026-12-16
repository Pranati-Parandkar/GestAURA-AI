export type OperatingModeId =
  | 'universal'
  | 'browser'
  | 'presentation'
  | 'media'
  | 'drawing';

export type ControlStatus = 'idle' | 'active' | 'paused' | 'emergency_stopped';

export type CameraStatus = 'off' | 'requesting' | 'active' | 'error';

export type VisionEngineStatus = 'idle' | 'loading' | 'ready' | 'unavailable';

export type BackendConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'error';

export type GestureId =
  | 'index_point'
  | 'pinch'
  | 'closed_fist'
  | 'open_palm'
  | 'peace_sign'
  | 'thumbs_up'
  | 'thumbs_down'
  | 'three_fingers'
  | 'none';

export type ActiveView = 'dashboard' | 'mappings' | 'settings' | 'bridge';

export interface NormalizedLandmark {
  x: number;
  y: number;
  z: number;
}

export interface FaceDetectionBox {
  originX: number;
  originY: number;
  width: number;
  height: number;
  score: number;
}

export interface DetectedGestureState {
  gesture: GestureId;
  confidence: number;
  handedness: 'Left' | 'Right' | 'Unknown';
  cursorNormalized: { x: number; y: number } | null;
  pinchDistance: number | null;
  landmarks: NormalizedLandmark[] | null;
  faceBox: FaceDetectionBox | null;
  previewJpeg?: string | null;
  source: 'webcam_mediapipe' | 'python_ws' | 'manual_test';
  timestamp: number;
}

export interface OperatingModeDefinition {
  id: OperatingModeId;
  name: string;
  shortLabel: string;
  description: string;
  primaryTarget: string;
}

export interface GestureDefinition {
  id: Exclude<GestureId, 'none'>;
  name: string;
  postureHint: string;
  continuous: boolean;
}

export interface ActionDefinition {
  id: string;
  label: string;
  windowsEvent: string;
  category: 'pointer' | 'navigation' | 'presentation' | 'media' | 'drawing' | 'system';
}

export interface GestureMappingRule {
  gesture: Exclude<GestureId, 'none'>;
  actionId: string;
  enabled: boolean;
}

export type ModeMappingsMap = Record<OperatingModeId, Record<Exclude<GestureId, 'none'>, GestureMappingRule>>;

export type CameraResolution = '480p' | '720p' | '1080p';

export interface AppSettings {
  cursorSensitivity: number;
  scrollSpeed: number;
  gestureCooldownMs: number;
  confidenceThreshold: number;
  cameraResolution: CameraResolution;
  cameraFps: 30 | 60;
  selectedDeviceId: string;
  mirrorFeed: boolean;
  showLandmarks: boolean;
  showFaceTracking: boolean;
  wsUrl: string;
  autoReconnectWs: boolean;
}

export type DispatchStatus =
  | 'dispatched_ws'
  | 'preview_only'
  | 'cooldown_skipped'
  | 'estop_blocked';

export interface ActivityLogEntry {
  id: string;
  timestamp: number;
  mode: OperatingModeId;
  gesture: Exclude<GestureId, 'none'>;
  actionLabel: string;
  windowsEvent: string;
  confidence: number;
  dispatchStatus: DispatchStatus;
  source: 'webcam_mediapipe' | 'python_ws' | 'manual_test';
}

export interface WsWireMessage {
  id: string;
  direction: 'outbound' | 'inbound';
  timestamp: number;
  type: string;
  payload: Record<string, unknown>;
}

export type WsOutboundPacket =
  | {
      type: 'control_state';
      timestamp: number;
      status: ControlStatus;
      mode: OperatingModeId;
    }
  | {
      type: 'mode_change';
      timestamp: number;
      mode: OperatingModeId;
    }
    | {
        type: 'settings_sync';
        timestamp: number;
        settings: Pick<
          AppSettings,
          | 'cursorSensitivity'
          | 'scrollSpeed'
          | 'gestureCooldownMs'
          | 'confidenceThreshold'
          | 'mirrorFeed'
          | 'showFaceTracking'
          | 'cameraResolution'
          | 'cameraFps'
        >;
      }
    | {
        type: 'camera_control';
        timestamp: number;
        action: 'start' | 'stop';
        resolution?: CameraResolution;
        fps?: 30 | 60;
        deviceIndex?: number;
        mirror?: boolean;
      }
    | {
        type: 'mappings_sync';
        timestamp: number;
        mappings: ModeMappingsMap;
      }
    | {
        type: 'gesture_command';
        timestamp: number;
        mode: OperatingModeId;
        gesture: Exclude<GestureId, 'none'>;
        actionId: string;
        windowsEvent: string;
        confidence: number;
        cursor: { x: number; y: number } | null;
        sensitivity: number;
        scrollSpeed: number;
      }
    | {
        type: 'emergency_stop';
        timestamp: number;
        reason: string;
      }
    | {
        type: 'ping';
        timestamp: number;
      };

export interface PythonEngineStatePacket {
  controlStatus: ControlStatus;
  activeMode: OperatingModeId;
  cameraStatus: CameraStatus;
  cameraError: string | null;
  activeResolution: string;
  measuredFps: number;
  visionMode: string;
  timestamp: number;
}

export interface WsActionAckPacket {
  status: 'executed' | 'rejected' | 'cooldown_active' | 'estop_blocked';
  detail: string;
  gesture?: Exclude<GestureId, 'none'>;
  actionId?: string;
  windowsEvent?: string;
  mode?: OperatingModeId;
  confidence?: number;
  timestamp: number;
}

export interface WsInboundBackendInfo {
  os?: string;
  pythonVersion?: string;
  automationDriver?: string;
  latencyMs?: number;
}
