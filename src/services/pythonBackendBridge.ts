import type {
  BackendConnectionStatus,
  CameraStatus,
  ControlStatus,
  DetectedGestureState,
  FaceDetectionBox,
  GestureId,
  NormalizedLandmark,
  OperatingModeId,
  PythonEngineStatePacket,
  WsActionAckPacket,
  WsInboundBackendInfo,
  WsOutboundPacket,
  WsWireMessage,
} from '../types/gesture';

export type BridgeEventListener = {
  onStatusChange?: (status: BackendConnectionStatus, errorMessage?: string | null) => void;
  onBackendInfo?: (info: WsInboundBackendInfo) => void;
  onWireMessage?: (msg: WsWireMessage) => void;
  onRemoteVisionFrame?: (frame: DetectedGestureState) => void;
  onEngineState?: (state: PythonEngineStatePacket) => void;
  onActionAck?: (ack: WsActionAckPacket) => void;
};

const MAX_WIRE_LOG = 50;

export class PythonBackendBridge {
  private socket: WebSocket | null = null;
  private status: BackendConnectionStatus = 'disconnected';
  private url: string = 'ws://localhost:8765/ws';
  private autoReconnect = true;
  private manualDisconnect = false;
  private reconnectTimer: number | null = null;
  private reconnectAttempt = 0;
  private listeners: Set<BridgeEventListener> = new Set();
  private wireHistory: WsWireMessage[] = [];
  private backendInfo: WsInboundBackendInfo = {};

  subscribe(listener: BridgeEventListener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  getStatus(): BackendConnectionStatus {
    return this.status;
  }

  getUrl(): string {
    return this.url;
  }

  setUrl(targetUrl: string): void {
    this.url = targetUrl.trim();
  }

  getWireHistory(): WsWireMessage[] {
    return this.wireHistory;
  }

  getBackendInfo(): WsInboundBackendInfo {
    return this.backendInfo;
  }

  setAutoReconnect(enabled: boolean): void {
    this.autoReconnect = enabled;
    if (!enabled && this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  connect(targetUrl?: string): void {
    if (targetUrl) {
      this.url = targetUrl.trim();
    }

    this.manualDisconnect = false;
    this.reconnectAttempt = 0;

    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    this.openSocket();
  }

  private openSocket(): void {
    if (this.socket) {
      this.socket.onopen = null;
      this.socket.onclose = null;
      this.socket.onerror = null;
      this.socket.onmessage = null;
      if (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING) {
        this.socket.close();
      }
      this.socket = null;
    }

    if (!this.url.startsWith('ws://') && !this.url.startsWith('wss://')) {
      this.updateStatus('error', 'WebSocket URL must start with ws:// or wss://');
      return;
    }

    this.updateStatus('connecting', null);

    try {
      const ws = new WebSocket(this.url);
      this.socket = ws;

      ws.onopen = () => {
        this.reconnectAttempt = 0;
        this.updateStatus('connected', null);
        this.sendPacket({
          type: 'ping',
          timestamp: Date.now(),
        });
      };

      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(String(event.data)) as Record<string, unknown>;
          const msgType = typeof data.type === 'string' ? data.type : 'unknown';

          // Avoid flooding wire log with 20 FPS base64 JPEG blobs; keep lightweight metadata
          if (msgType === 'vision_frame') {
            this.recordWireMessage('inbound', msgType, {
              ...data,
              preview_jpeg: typeof data.preview_jpeg === 'string' ? '<jpeg_frame>' : null,
            });
          } else {
            this.recordWireMessage('inbound', msgType, data);
          }

          if (msgType === 'backend_status') {
            this.backendInfo = {
              os: typeof data.os === 'string' ? data.os : undefined,
              pythonVersion: typeof data.python_version === 'string' ? data.python_version : undefined,
              automationDriver:
                typeof data.automation_driver === 'string' ? data.automation_driver : undefined,
              latencyMs: typeof data.latency_ms === 'number' ? data.latency_ms : undefined,
            };
            this.listeners.forEach((l) => l.onBackendInfo?.(this.backendInfo));
          } else if (msgType === 'engine_state') {
            const statePacket: PythonEngineStatePacket = {
              controlStatus: (typeof data.controlStatus === 'string'
                ? data.controlStatus
                : 'idle') as ControlStatus,
              activeMode: (typeof data.activeMode === 'string'
                ? data.activeMode
                : 'universal') as OperatingModeId,
              cameraStatus: (typeof data.cameraStatus === 'string'
                ? data.cameraStatus
                : 'off') as CameraStatus,
              cameraError: typeof data.cameraError === 'string' ? data.cameraError : null,
              activeResolution:
                typeof data.activeResolution === 'string' ? data.activeResolution : '—',
              measuredFps: typeof data.measuredFps === 'number' ? data.measuredFps : 0,
              visionMode: typeof data.visionMode === 'string' ? data.visionMode : 'none',
              timestamp: typeof data.timestamp === 'number' ? data.timestamp : Date.now(),
            };
            this.listeners.forEach((l) => l.onEngineState?.(statePacket));
          } else if (msgType === 'action_ack') {
            const ackPacket: WsActionAckPacket = {
              status: (typeof data.status === 'string'
                ? data.status
                : 'executed') as WsActionAckPacket['status'],
              detail: typeof data.detail === 'string' ? data.detail : '',
              gesture:
                typeof data.gesture === 'string' && data.gesture !== 'none'
                  ? (data.gesture as Exclude<GestureId, 'none'>)
                  : undefined,
              actionId: typeof data.actionId === 'string' ? data.actionId : undefined,
              windowsEvent: typeof data.windowsEvent === 'string' ? data.windowsEvent : undefined,
              mode: typeof data.mode === 'string' ? (data.mode as OperatingModeId) : undefined,
              confidence: typeof data.confidence === 'number' ? data.confidence : undefined,
              timestamp: typeof data.timestamp === 'number' ? data.timestamp : Date.now(),
            };
            this.listeners.forEach((l) => l.onActionAck?.(ackPacket));
          } else if (msgType === 'vision_frame') {
            const landmarks = Array.isArray(data.landmarks)
              ? (data.landmarks as NormalizedLandmark[])
              : null;
            const faceBox =
              data.face_box && typeof data.face_box === 'object'
                ? (data.face_box as FaceDetectionBox)
                : null;
            const previewJpeg =
              typeof data.preview_jpeg === 'string' && data.preview_jpeg.length > 0
                ? `data:image/jpeg;base64,${data.preview_jpeg}`
                : null;
            const gesture = (typeof data.gesture === 'string' ? data.gesture : 'none') as GestureId;
            const confidence = typeof data.confidence === 'number' ? data.confidence : 0;
            const handedness =
              data.handedness === 'Left' || data.handedness === 'Right'
                ? data.handedness
                : 'Unknown';

            this.listeners.forEach((l) =>
              l.onRemoteVisionFrame?.({
                gesture,
                confidence,
                handedness,
                cursorNormalized:
                  data.cursor && typeof data.cursor === 'object'
                    ? (data.cursor as { x: number; y: number })
                    : null,
                pinchDistance: typeof data.pinch_distance === 'number' ? data.pinch_distance : null,
                landmarks,
                faceBox,
                previewJpeg,
                source: 'python_ws',
                timestamp: typeof data.timestamp === 'number' ? data.timestamp : Date.now(),
              })
            );
          }
        } catch {
          this.recordWireMessage('inbound', 'raw_text', { raw: String(event.data) });
        }
      };

      ws.onerror = () => {
        this.updateStatus(
          'error',
          `Unable to reach local Python backend at ${this.url}. Running in frontend preview mode.`
        );
      };

      ws.onclose = (ev) => {
        this.socket = null;
        if (this.status !== 'error') {
          this.updateStatus(
            'disconnected',
            ev.wasClean ? null : `Disconnected from ${this.url} (code ${ev.code})`
          );
        }
        if (this.autoReconnect && !this.manualDisconnect) {
          const delay = Math.min(8000, 1000 * Math.pow(1.6, this.reconnectAttempt));
          this.reconnectAttempt += 1;
          this.reconnectTimer = window.setTimeout(() => {
            this.openSocket();
          }, delay);
        }
      };
    } catch (err) {
      this.updateStatus(
        'error',
        err instanceof Error ? err.message : 'Failed to initialize WebSocket connection'
      );
    }
  }

  disconnect(): void {
    this.manualDisconnect = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.socket) {
      this.socket.onopen = null;
      this.socket.onclose = null;
      this.socket.onerror = null;
      this.socket.onmessage = null;
      this.socket.close();
      this.socket = null;
    }
    this.updateStatus('disconnected', null);
  }

  sendPacket(packet: WsOutboundPacket): boolean {
    this.recordWireMessage('outbound', packet.type, packet as unknown as Record<string, unknown>);

    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return false;
    }

    try {
      this.socket.send(JSON.stringify(packet));
      return true;
    } catch {
      return false;
    }
  }

  clearWireHistory(): void {
    this.wireHistory = [];
  }

  private updateStatus(status: BackendConnectionStatus, errorMessage?: string | null): void {
    this.status = status;
    this.listeners.forEach((l) => l.onStatusChange?.(status, errorMessage));
  }

  private recordWireMessage(
    direction: 'outbound' | 'inbound',
    type: string,
    payload: Record<string, unknown>
  ): void {
    const entry: WsWireMessage = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      direction,
      timestamp: Date.now(),
      type,
      payload,
    };
    this.wireHistory = [entry, ...this.wireHistory].slice(0, MAX_WIRE_LOG);
    this.listeners.forEach((l) => l.onWireMessage?.(entry));
  }
}

export const pythonBridge = new PythonBackendBridge();
