import { useState } from 'react';
import { Copy, Check, PlugZap, Unplug, Send } from 'lucide-react';
import { DoodleSquiggle } from './GestureIcon';
import type {
  BackendConnectionStatus,
  WsInboundBackendInfo,
  WsWireMessage,
} from '../types/gesture';

interface PythonBridgeViewProps {
  wsUrl: string;
  onChangeWsUrl: (url: string) => void;
  backendStatus: BackendConnectionStatus;
  backendError: string | null;
  backendInfo: WsInboundBackendInfo;
  wireMessages: WsWireMessage[];
  onConnect: () => void;
  onDisconnect: () => void;
  onSendPing: () => void;
  onClearWire: () => void;
}

const PYTHON_STARTER_CODE = `import asyncio
import json
import websockets
import pyautogui  # pip install websockets pyautogui

pyautogui.FAILSAFE = True
pyautogui.PAUSE = 0
SCREEN_W, SCREEN_H = pyautogui.size()

is_dragging = False
last_scroll_y = None

def release_drag():
    global is_dragging
    if is_dragging:
        pyautogui.mouseUp()
        is_dragging = False

async def handle_client(websocket):
    global last_scroll_y
    await websocket.send(json.dumps({
        "type": "backend_status",
        "os": "Windows",
        "python_version": "3.11+",
        "automation_driver": "pyautogui"
    }))

    async for raw in websocket:
        msg = json.loads(raw)
        kind = msg.get("type")

        if kind in ("emergency_stop", "control_state") and msg.get("status") != "active":
            release_drag()
            last_scroll_y = None
            if kind == "emergency_stop":
                print("E-STOP triggered:", msg.get("reason"))
            continue

        if kind == "gesture_command":
            ev = msg.get("windowsEvent", "")
            cur = msg.get("cursor")
            scroll_speed = float(msg.get("scrollSpeed", 1.5))

            if ev != "mouse.drag_hold":
                release_drag()
            if ev != "mouse.scroll_dy":
                last_scroll_y = None

            if ev == "mouse.move_normalized" and cur:
                pyautogui.moveTo(cur["x"] * SCREEN_W, cur["y"] * SCREEN_H)
            elif ev == "mouse.drag_hold" and cur:
                pyautogui.moveTo(cur["x"] * SCREEN_W, cur["y"] * SCREEN_H)
                if not is_dragging:
                    pyautogui.mouseDown()
                    is_dragging = True
            elif ev == "mouse.scroll_dy" and cur:
                if last_scroll_y is not None:
                    dy = (last_scroll_y - cur["y"]) * 900 * scroll_speed
                    if abs(dy) > 4:
                        pyautogui.scroll(int(dy))
                last_scroll_y = cur["y"]
            elif ev == "mouse.click(left)":
                pyautogui.click()
            elif ev == "mouse.click(right)":
                pyautogui.rightClick()
            elif ev == "mouse.double_click(left)":
                pyautogui.doubleClick()
            elif ev == "mouse.scroll(+120)":
                pyautogui.scroll(120)
            elif ev == "mouse.scroll(-120)":
                pyautogui.scroll(-120)
            elif ev.startswith("hotkey(") and ev.endswith(")"):
                keys = [k.strip() for k in ev[7:-1].split(",")]
                pyautogui.hotkey(*keys)
            elif ev.startswith("key.press(") and ev.endswith(")"):
                pyautogui.press(ev[10:-1].strip())
            elif ev == "media.play_pause":
                pyautogui.press("playpause")
            elif ev == "media.volume_up":
                pyautogui.press("volumeup")
            elif ev == "media.volume_down":
                pyautogui.press("volumedown")
            elif ev == "media.volume_mute":
                pyautogui.press("volumemute")
            elif ev == "media.next_track":
                pyautogui.press("nexttrack")
            elif ev == "media.prev_track":
                pyautogui.press("prevtrack")

async def main():
    async with websockets.serve(handle_client, "localhost", 8765):
        print("GestureFlow Python Bridge listening on ws://localhost:8765/ws")
        await asyncio.Future()

if __name__ == "__main__":
    asyncio.run(main())`;

export function PythonBridgeView({
  wsUrl,
  onChangeWsUrl,
  backendStatus,
  backendError,
  backendInfo,
  wireMessages,
  onConnect,
  onDisconnect,
  onSendPing,
  onClearWire,
}: PythonBridgeViewProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(PYTHON_STARTER_CODE);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  return (
    <div className="space-y-6">
      {/* Architecture Boundary + Connection Card */}
      <div className="doodle-card overflow-hidden">
        <div className="p-5 lg:p-6 bg-[#D45242] text-white border-b-[2.5px] border-[#1E1726] flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="font-display text-xl font-bold text-white">
              Python WebSocket Bridge Interface
            </h1>
            <DoodleSquiggle className="w-28 h-2.5 text-[#D5E03B] mt-0.5" />
            <p className="mt-1.5 text-xs font-semibold text-white/95 max-w-2xl leading-relaxed">
              Webcam capture, 21-point MediaPipe tracking, and system-wide Windows automation run persistently inside your local <code className="font-mono">gestureflow_server.py</code> background engine, staying active even when you switch Chrome tabs or navigate pages.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <input
              type="text"
              value={wsUrl}
              onChange={(e) => onChangeWsUrl(e.target.value)}
              aria-label="Python WebSocket URL"
              className="px-3 py-2 rounded-xl text-xs font-mono font-semibold bg-white text-[#1E1726] border-2 border-[#1E1726] w-56 focus:outline-none focus:ring-2 focus:ring-[#F0C419]"
            />
            {backendStatus === 'connected' || backendStatus === 'connecting' ? (
              <button
                type="button"
                onClick={onDisconnect}
                className="doodle-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#E06B8F] text-[#1E1726] cursor-pointer whitespace-nowrap"
              >
                <Unplug className="w-3.5 h-3.5" strokeWidth={2.5} />
                <span>Disconnect</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onConnect}
                className="doodle-btn inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-[#D5E03B] text-[#1E1726] cursor-pointer whitespace-nowrap"
              >
                <PlugZap className="w-3.5 h-3.5" strokeWidth={2.5} />
                <span>Connect</span>
              </button>
            )}

            <button
              type="button"
              onClick={onSendPing}
              disabled={backendStatus !== 'connected'}
              className="doodle-btn inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-[#F0C419] text-[#1E1726] cursor-pointer whitespace-nowrap"
            >
              <Send className="w-3.5 h-3.5" strokeWidth={2.5} />
              <span>Ping</span>
            </button>
          </div>
        </div>

        <div className="px-5 lg:px-6 py-4 bg-white flex flex-wrap items-center gap-6 text-xs font-semibold">
          <div>
            <span className="text-[#4B3F57]">Connection State: </span>
            <span
              className={`font-bold ${
                backendStatus === 'connected'
                  ? 'text-[#2D7A39]'
                  : backendStatus === 'connecting'
                  ? 'text-[#2B77A8]'
                  : backendStatus === 'error'
                  ? 'text-[#C43C2E]'
                  : 'text-[#1E1726]'
              }`}
            >
              {backendStatus === 'connected'
                ? 'Connected'
                : backendStatus === 'connecting'
                ? 'Connecting'
                : backendStatus === 'error'
                ? 'Unreachable (Preview Mode)'
                : 'Disconnected'}
            </span>
          </div>

          {backendInfo.os && (
            <div>
              <span className="text-[#4B3F57]">Host OS: </span>
              <span className="font-mono font-bold text-[#1E1726]">{backendInfo.os}</span>
            </div>
          )}

          {backendInfo.automationDriver && (
            <div>
              <span className="text-[#4B3F57]">Driver: </span>
              <span className="font-mono font-bold text-[#1E1726]">{backendInfo.automationDriver}</span>
            </div>
          )}

          {backendError && <p className="text-[#C43C2E]">{backendError}</p>}
        </div>
      </div>

      {/* 2-Column Protocol Inspector & Starter Python Server */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-stretch">
        {/* Live Wire Inspector */}
        <section className="doodle-card overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b-[2.5px] border-[#1E1726] bg-[#358FC9] text-white flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-white">
                WebSocket Packet Inspector
              </h2>
              <p className="text-xs font-semibold text-white/90">
                Real JSON frames emitted by the frontend
              </p>
            </div>
            <button
              type="button"
              onClick={onClearWire}
              className="doodle-btn px-3 py-1 rounded-xl text-xs font-bold bg-[#F0C419] text-[#1E1726] cursor-pointer"
            >
              Clear
            </button>
          </div>

          <div className="p-4 flex-1 max-h-[380px] overflow-y-auto space-y-2.5 font-mono text-[11px] bg-white">
            {wireMessages.length === 0 ? (
              <p className="text-[#4B3F57] py-10 text-center font-sans text-xs font-semibold">
                No WebSocket packets yet. Switch modes, click Start Control, or trigger a gesture to inspect the outbound JSON protocol.
              </p>
            ) : (
              wireMessages.map((msg) => (
                <div
                  key={msg.id}
                  className="p-3 rounded-xl bg-[#F4ECE1]/65 border-2 border-[#1E1726]/25"
                >
                  <div className="flex items-center justify-between text-[10px] font-bold mb-1">
                    <span
                      className={
                        msg.direction === 'outbound' ? 'text-[#2B77A8]' : 'text-[#2D7A39]'
                      }
                    >
                      {msg.direction === 'outbound' ? 'OUTBOUND' : 'INBOUND'} · {msg.type}
                    </span>
                    <span className="text-[#4B3F57] tabular-nums">
                      {new Date(msg.timestamp).toLocaleTimeString()}
                    </span>
                  </div>
                  <pre className="text-[#1E1726] whitespace-pre-wrap break-all">
                    {JSON.stringify(msg.payload)}
                  </pre>
                </div>
              ))
            )}
          </div>
        </section>

        {/* Starter Python Daemon Code */}
        <section className="doodle-card overflow-hidden flex flex-col">
          <div className="px-5 py-3.5 border-b-[2.5px] border-[#1E1726] bg-[#EC9C1F] flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-bold text-[#1E1726]">
                Minimal Python Bridge Reference
              </h2>
              <p className="text-xs font-semibold text-[#1E1726]/85">
                Full persistent vision engine is ready in <code className="font-mono">gestureflow_server.py</code>
              </p>
            </div>
            <button
              type="button"
              onClick={handleCopy}
              className="doodle-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-[#3BA84D] text-white cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#D5E03B]" strokeWidth={2.5} /> : <Copy className="w-3.5 h-3.5" strokeWidth={2.5} />}
              <span>{copied ? 'Copied!' : 'Copy'}</span>
            </button>
          </div>

          <pre className="p-4 flex-1 max-h-[380px] overflow-auto text-[11px] leading-relaxed font-mono text-[#1E1726] bg-white">
            {PYTHON_STARTER_CODE}
          </pre>
        </section>
      </div>
    </div>
  );
}
