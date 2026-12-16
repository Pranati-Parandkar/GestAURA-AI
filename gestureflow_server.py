#!/usr/bin/env python3
"""
GestureFlow AI — Persistent Python Vision & Windows Automation Engine
Runs webcam capture (OpenCV), hand & face tracking (MediaPipe), gesture classification,
and system-wide Windows control (PyAutoGUI) independently of browser tab focus or page navigation.
Communicates with the React dashboard over ws://localhost:8765/ws.
"""

from __future__ import annotations

import asyncio
import atexit
import base64
import copy
import json
import logging
import math
import os
import platform
import signal
import threading
import time
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

import cv2
import mediapipe as mp
import pyautogui
import websockets
from websockets.exceptions import ConnectionClosed

# ---------------------------------------------------------------------------
# PyAutoGUI Safety & Timing Configuration
# ---------------------------------------------------------------------------
pyautogui.FAILSAFE = True  # Moving cursor to top-left corner (0, 0) aborts automation
pyautogui.PAUSE = 0.0

HOST = "localhost"
PORT = 8765
WS_PATH = "/ws"

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(message)s",
    datefmt="%H:%M:%S",
)
log = logging.getLogger("gestureflow-engine")

# ---------------------------------------------------------------------------
# Protocol Allowlists & Default Mode Mappings (Matched 1:1 with React Frontend)
# ---------------------------------------------------------------------------
VALID_MODES = frozenset({"universal", "browser", "presentation", "media", "drawing"})
VALID_CONTROL_STATUSES = frozenset({"idle", "active", "paused", "emergency_stopped"})

DISCRETE_GESTURES = frozenset({
    "pinch",
    "open_palm",
    "thumbs_up",
    "thumbs_down",
    "three_fingers",
})

CONTINUOUS_GESTURES = frozenset({
    "index_point",
    "closed_fist",
    "peace_sign",
})

VALID_GESTURES = DISCRETE_GESTURES | CONTINUOUS_GESTURES

ACTION_EVENT_MAP: dict[str, tuple[str, str]] = {
    "cursor_move": ("Move Windows Cursor", "mouse.move_normalized"),
    "left_click": ("Left Mouse Click", "mouse.click(left)"),
    "right_click": ("Right Mouse Click", "mouse.click(right)"),
    "double_click": ("Double Left Click", "mouse.double_click(left)"),
    "drag_hold": ("Drag & Hold (Mouse Down)", "mouse.drag_hold"),
    "scroll_vertical": ("Smooth Vertical Scroll", "mouse.scroll_dy"),
    "scroll_up": ("Scroll Up Step", "mouse.scroll(+120)"),
    "scroll_down": ("Scroll Down Step", "mouse.scroll(-120)"),
    "pause_tracking": ("Neutral / Pause Pointer", "system.neutral_hold"),
    "alt_tab": ("Switch Window (Alt+Tab)", "hotkey(alt, tab)"),
    "task_view": ("Windows Task View (Win+Tab)", "hotkey(win, tab)"),
    "minimize_window": ("Minimize Active Window", "hotkey(win, down)"),
    "browser_back": ("Browser Back (Alt+Left)", "hotkey(alt, left)"),
    "browser_forward": ("Browser Forward (Alt+Right)", "hotkey(alt, right)"),
    "next_tab": ("Next Browser Tab (Ctrl+Tab)", "hotkey(ctrl, tab)"),
    "new_tab": ("Open New Tab (Ctrl+T)", "hotkey(ctrl, t)"),
    "zoom_in": ("Zoom In (Ctrl++)", "hotkey(ctrl, plus)"),
    "zoom_out": ("Zoom Out (Ctrl+-)", "hotkey(ctrl, minus)"),
    "next_slide": ("Next Slide (Right Arrow)", "key.press(right)"),
    "prev_slide": ("Previous Slide (Left Arrow)", "key.press(left)"),
    "laser_pointer": ("Move Laser Pointer", "mouse.move_normalized"),
    "start_slideshow": ("Start Slideshow (F5)", "key.press(f5)"),
    "blackout_screen": ("Blackout Slide (B)", "key.press(b)"),
    "exit_slideshow": ("End Slideshow (Esc)", "key.press(esc)"),
    "media_play_pause": ("Play / Pause Media", "media.play_pause"),
    "volume_up": ("Volume Up", "media.volume_up"),
    "volume_down": ("Volume Down", "media.volume_down"),
    "media_mute": ("Mute / Unmute Audio", "media.volume_mute"),
    "next_track": ("Next Track", "media.next_track"),
    "prev_track": ("Previous Track", "media.prev_track"),
    "pen_draw": ("Brush Stroke (Pen Down)", "mouse.drag_hold"),
    "pen_hover": ("Hover Stylus Cursor", "mouse.move_normalized"),
    "undo_stroke": ("Undo Stroke (Ctrl+Z)", "hotkey(ctrl, z)"),
    "redo_stroke": ("Redo Stroke (Ctrl+Y)", "hotkey(ctrl, y)"),
    "eraser_toggle": ("Toggle Eraser (E)", "key.press(e)"),
    "brush_size_up": ("Increase Brush Size (])", "key.press(])"),
}

DEFAULT_MODE_MAPPINGS: dict[str, dict[str, dict[str, Any]]] = {
    "universal": {
        "index_point": {"actionId": "cursor_move", "enabled": True},
        "pinch": {"actionId": "left_click", "enabled": True},
        "closed_fist": {"actionId": "drag_hold", "enabled": True},
        "open_palm": {"actionId": "pause_tracking", "enabled": True},
        "peace_sign": {"actionId": "scroll_vertical", "enabled": True},
        "thumbs_up": {"actionId": "right_click", "enabled": True},
        "thumbs_down": {"actionId": "minimize_window", "enabled": True},
        "three_fingers": {"actionId": "alt_tab", "enabled": True},
    },
    "browser": {
        "index_point": {"actionId": "cursor_move", "enabled": True},
        "pinch": {"actionId": "left_click", "enabled": True},
        "closed_fist": {"actionId": "browser_back", "enabled": True},
        "open_palm": {"actionId": "pause_tracking", "enabled": True},
        "peace_sign": {"actionId": "scroll_vertical", "enabled": True},
        "thumbs_up": {"actionId": "zoom_in", "enabled": True},
        "thumbs_down": {"actionId": "zoom_out", "enabled": True},
        "three_fingers": {"actionId": "next_tab", "enabled": True},
    },
    "presentation": {
        "index_point": {"actionId": "laser_pointer", "enabled": True},
        "pinch": {"actionId": "next_slide", "enabled": True},
        "closed_fist": {"actionId": "blackout_screen", "enabled": True},
        "open_palm": {"actionId": "pause_tracking", "enabled": True},
        "peace_sign": {"actionId": "prev_slide", "enabled": True},
        "thumbs_up": {"actionId": "start_slideshow", "enabled": True},
        "thumbs_down": {"actionId": "exit_slideshow", "enabled": True},
        "three_fingers": {"actionId": "next_slide", "enabled": True},
    },
    "media": {
        "index_point": {"actionId": "cursor_move", "enabled": True},
        "pinch": {"actionId": "media_play_pause", "enabled": True},
        "closed_fist": {"actionId": "media_mute", "enabled": True},
        "open_palm": {"actionId": "media_play_pause", "enabled": True},
        "peace_sign": {"actionId": "next_track", "enabled": True},
        "thumbs_up": {"actionId": "volume_up", "enabled": True},
        "thumbs_down": {"actionId": "volume_down", "enabled": True},
        "three_fingers": {"actionId": "prev_track", "enabled": True},
    },
    "drawing": {
        "index_point": {"actionId": "pen_hover", "enabled": True},
        "pinch": {"actionId": "pen_draw", "enabled": True},
        "closed_fist": {"actionId": "eraser_toggle", "enabled": True},
        "open_palm": {"actionId": "pause_tracking", "enabled": True},
        "peace_sign": {"actionId": "undo_stroke", "enabled": True},
        "thumbs_up": {"actionId": "brush_size_up", "enabled": True},
        "thumbs_down": {"actionId": "redo_stroke", "enabled": True},
        "three_fingers": {"actionId": "right_click", "enabled": True},
    },
}

ALLOWED_HOTKEYS: dict[str, tuple[str, ...]] = {
    "hotkey(alt, tab)": ("alt", "tab"),
    "hotkey(win, tab)": ("winleft", "tab"),
    "hotkey(win, down)": ("winleft", "down"),
    "hotkey(alt, left)": ("alt", "left"),
    "hotkey(alt, right)": ("alt", "right"),
    "hotkey(ctrl, tab)": ("ctrl", "tab"),
    "hotkey(ctrl, t)": ("ctrl", "t"),
    "hotkey(ctrl, plus)": ("ctrl", "="),
    "hotkey(ctrl, minus)": ("ctrl", "-"),
    "hotkey(ctrl, z)": ("ctrl", "z"),
    "hotkey(ctrl, y)": ("ctrl", "y"),
}

ALLOWED_KEY_PRESSES: dict[str, str] = {
    "key.press(right)": "right",
    "key.press(left)": "left",
    "key.press(f5)": "f5",
    "key.press(b)": "b",
    "key.press(esc)": "escape",
    "key.press(e)": "e",
    "key.press(])": "]",
}

ALLOWED_MEDIA_KEYS: dict[str, str] = {
    "media.play_pause": "playpause",
    "media.volume_up": "volumeup",
    "media.volume_down": "volumedown",
    "media.volume_mute": "volumemute",
    "media.next_track": "nexttrack",
    "media.prev_track": "prevtrack",
}

CONTINUOUS_EVENTS = frozenset({
    "mouse.move_normalized",
    "mouse.drag_hold",
    "mouse.scroll_dy",
    "system.neutral_hold",
})

ALLOWED_DISCRETE_EVENTS = (
    frozenset({
        "mouse.click(left)",
        "mouse.click(right)",
        "mouse.double_click(left)",
        "mouse.scroll(+120)",
        "mouse.scroll(-120)",
    })
    | frozenset(ALLOWED_HOTKEYS.keys())
    | frozenset(ALLOWED_KEY_PRESSES.keys())
    | frozenset(ALLOWED_MEDIA_KEYS.keys())
)

ALL_ALLOWED_EVENTS = CONTINUOUS_EVENTS | ALLOWED_DISCRETE_EVENTS

RESOLUTION_MAP = {
    "480p": (640, 480),
    "720p": (1280, 720),
    "1080p": (1920, 1080),
}


def clamp(val: float, low: float, high: float) -> float:
    return max(low, min(high, val))


# ---------------------------------------------------------------------------
# MediaPipe Vision Wrapper (Supports both mp.solutions & mp.tasks fallback)
# ---------------------------------------------------------------------------
class VisionDetector:
    def __init__(self) -> None:
        self.mode = "none"
        self._hands = None
        self._face = None
        self._task_hand = None
        self._init_models()

    def _init_models(self) -> None:
        if hasattr(mp, "solutions"):
            try:
                self._hands = mp.solutions.hands.Hands(
                    static_image_mode=False,
                    max_num_hands=1,
                    model_complexity=1,
                    min_detection_confidence=0.55,
                    min_tracking_confidence=0.55,
                )
                self._face = mp.solutions.face_detection.FaceDetection(
                    model_selection=0,
                    min_detection_confidence=0.55,
                )
                self.mode = "solutions"
                log.info("Initialized MediaPipe Solutions (Hands + FaceDetection).")
                return
            except Exception as exc:
                log.warning("mp.solutions init failed (%s); trying mp.tasks.", exc)

        # Fallback for newer MediaPipe Tasks-only distributions
        try:
            from mediapipe.tasks import python as mp_python
            from mediapipe.tasks.python import vision as mp_vision

            cache_dir = Path.home() / ".gestureflow"
            cache_dir.mkdir(parents=True, exist_ok=True)
            model_path = cache_dir / "hand_landmarker.task"
            if not model_path.exists():
                url = (
                    "https://storage.googleapis.com/mediapipe-models/"
                    "hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task"
                )
                log.info("Downloading hand_landmarker.task to %s...", model_path)
                urllib.request.urlretrieve(url, str(model_path))

            options = mp_vision.HandLandmarkerOptions(
                base_options=mp_python.BaseOptions(model_asset_path=str(model_path)),
                running_mode=mp_vision.RunningMode.VIDEO,
                num_hands=1,
                min_hand_detection_confidence=0.55,
                min_hand_presence_confidence=0.55,
                min_tracking_confidence=0.55,
            )
            self._task_hand = mp_vision.HandLandmarker.create_from_options(options)
            self.mode = "tasks"
            log.info("Initialized MediaPipe Tasks HandLandmarker.")
        except Exception as exc:
            self.mode = "unavailable"
            log.error("MediaPipe initialization failed: %s", exc)

    def detect(
        self, rgb_frame: Any, timestamp_ms: int, detect_face: bool = True
    ) -> tuple[list[dict[str, float]] | None, str, float, dict[str, float] | None]:
        landmarks: list[dict[str, float]] | None = None
        handedness = "Unknown"
        base_score = 0.9
        face_box: dict[str, float] | None = None

        if self.mode == "solutions" and self._hands is not None:
            hand_res = self._hands.process(rgb_frame)
            if hand_res.multi_hand_landmarks:
                lm_list = hand_res.multi_hand_landmarks[0].landmark
                landmarks = [
                    {"x": float(pt.x), "y": float(pt.y), "z": float(pt.z)}
                    for pt in lm_list
                ]
                if hand_res.multi_handedness:
                    cls = hand_res.multi_handedness[0].classification[0]
                    if cls.label in ("Left", "Right"):
                        handedness = cls.label
                    base_score = float(cls.score)

            if detect_face and self._face is not None:
                face_res = self._face.process(rgb_frame)
                if face_res.detections:
                    det = face_res.detections[0]
                    bbox = det.location_data.relative_bounding_box
                    face_box = {
                        "originX": float(bbox.xmin),
                        "originY": float(bbox.ymin),
                        "width": float(bbox.width),
                        "height": float(bbox.height),
                        "score": float(det.score[0]) if det.score else 0.9,
                    }

        elif self.mode == "tasks" and self._task_hand is not None:
            mp_img = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb_frame)
            result = self._task_hand.detect_for_video(mp_img, timestamp_ms)
            if result.hand_landmarks:
                landmarks = [
                    {"x": float(pt.x), "y": float(pt.y), "z": float(pt.z)}
                    for pt in result.hand_landmarks[0]
                ]
                if result.handedness and result.handedness[0]:
                    cat = result.handedness[0][0]
                    if cat.category_name in ("Left", "Right"):
                        handedness = cat.category_name
                    base_score = float(cat.score)

        return landmarks, handedness, base_score, face_box

    def close(self) -> None:
        if self._hands is not None:
            self._hands.close()
            self._hands = None
        if self._face is not None:
            self._face.close()
            self._face = None
        if self._task_hand is not None:
            self._task_hand.close()
            self._task_hand = None


# ---------------------------------------------------------------------------
# Geometric 21-Landmark Classifier (Mirrors src/services/gestureClassifier.ts)
# ---------------------------------------------------------------------------
def _dist2d(a: dict[str, float], b: dict[str, float]) -> float:
    return math.hypot(a["x"] - b["x"], a["y"] - b["y"])


def _is_finger_extended(
    lms: list[dict[str, float]], tip_idx: int, pip_idx: int, mcp_idx: int
) -> bool:
    wrist = lms[0]
    tip_to_wrist = _dist2d(lms[tip_idx], wrist)
    pip_to_wrist = _dist2d(lms[pip_idx], wrist)
    mcp_to_wrist = _dist2d(lms[mcp_idx], wrist)
    return tip_to_wrist > pip_to_wrist * 1.08 and pip_to_wrist > mcp_to_wrist * 0.96


def classify_hand_landmarks(
    lms: list[dict[str, float]], base_score: float = 0.9
) -> tuple[str, float, float, dict[str, float]]:
    if len(lms) < 21:
        return "none", 0.0, 1.0, {"x": 0.5, "y": 0.5}

    wrist = lms[0]
    thumb_tip = lms[4]
    thumb_ip = lms[3]
    index_mcp = lms[5]
    index_tip = lms[8]
    pinky_mcp = lms[17]

    palm_scale = max(_dist2d(wrist, lms[9]), _dist2d(index_mcp, pinky_mcp), 0.05)
    pinch_distance = _dist2d(thumb_tip, index_tip) / palm_scale

    index_open = _is_finger_extended(lms, 8, 6, 5)
    middle_open = _is_finger_extended(lms, 12, 10, 9)
    ring_open = _is_finger_extended(lms, 16, 14, 13)
    pinky_open = _is_finger_extended(lms, 20, 18, 17)

    thumb_abducted = (
        _dist2d(thumb_tip, pinky_mcp) > _dist2d(thumb_ip, pinky_mcp) * 1.12
        and _dist2d(thumb_tip, index_mcp) > palm_scale * 0.42
    )

    cursor_raw = {
        "x": clamp(index_tip["x"], 0.0, 1.0),
        "y": clamp(index_tip["y"], 0.0, 1.0),
    }

    gesture = "none"
    confidence = 0.68

    if pinch_distance < 0.34 and not ring_open:
        gesture = "pinch"
        confidence = min(0.99, max(0.76, (1.0 - pinch_distance / 0.42) * base_score))
    elif index_open and middle_open and ring_open and pinky_open and thumb_abducted:
        gesture = "open_palm"
        confidence = min(0.98, 0.94 * base_score + 0.04)
    elif index_open and middle_open and ring_open and not pinky_open:
        gesture = "three_fingers"
        confidence = min(0.96, 0.90 * base_score + 0.03)
    elif index_open and middle_open and not ring_open and not pinky_open:
        gesture = "peace_sign"
        confidence = min(0.97, 0.92 * base_score + 0.03)
    elif index_open and not middle_open and not ring_open and not pinky_open:
        gesture = "index_point"
        confidence = min(0.98, 0.93 * base_score + 0.03)
    elif not index_open and not middle_open and not ring_open and not pinky_open and thumb_abducted:
        thumb_dy = thumb_tip["y"] - lms[2]["y"]
        if thumb_dy < -palm_scale * 0.25:
            gesture = "thumbs_up"
            confidence = min(0.96, 0.91 * base_score + 0.02)
        elif thumb_dy > palm_scale * 0.25:
            gesture = "thumbs_down"
            confidence = min(0.95, 0.89 * base_score + 0.02)
        else:
            gesture = "closed_fist"
            confidence = min(0.93, 0.85 * base_score)
    elif not index_open and not middle_open and not ring_open and not pinky_open:
        gesture = "closed_fist"
        confidence = min(0.96, 0.90 * base_score + 0.02)
    elif index_open and middle_open and ring_open and pinky_open:
        gesture = "open_palm"
        confidence = min(0.90, 0.82 * base_score)

    return gesture, round(confidence, 2), round(pinch_distance, 3), cursor_raw


# ---------------------------------------------------------------------------
# Persistent Engine State (Survives browser tab switches, navigation, reloads)
# ---------------------------------------------------------------------------
@dataclass
class PersistentEngineState:
    control_status: str = "idle"  # idle | active | paused | emergency_stopped
    active_mode: str = "universal"
    camera_desired: bool = False
    camera_status: str = "off"    # off | requesting | active | error
    camera_error: str | None = None
    camera_resolution: str = "720p"
    camera_fps: int = 30
    camera_device_index: int = 0
    mirror_feed: bool = True
    show_face_tracking: bool = True
    active_resolution: str = "—"
    measured_fps: int = 0

    cursor_sensitivity: float = 1.35
    scroll_speed: float = 1.5
    gesture_cooldown_ms: int = 450
    confidence_threshold: float = 0.72

    mappings: dict[str, dict[str, dict[str, Any]]] = field(
        default_factory=lambda: copy.deepcopy(DEFAULT_MODE_MAPPINGS)
    )

    is_dragging: bool = False
    last_scroll_y: float | None = None
    last_discrete_exec_at: float = 0.0
    last_continuous_log_gesture: str = "none"
    smoothed_cursor: tuple[float, float] | None = None

    screen_w: int = field(default_factory=lambda: pyautogui.size()[0])
    screen_h: int = field(default_factory=lambda: pyautogui.size()[1])


class GestureFlowEngine:
    def __init__(self) -> None:
        self.state = PersistentEngineState()
        self.lock = threading.RLock()
        self.clients: set[Any] = set()
        self.loop: asyncio.AbstractEventLoop | None = None
        self.stop_event = threading.Event()
        self.vision = VisionDetector()
        self._cap: cv2.VideoCapture | None = None
        self._worker_thread: threading.Thread | None = None

    def start_background_worker(self, loop: asyncio.AbstractEventLoop) -> None:
        self.loop = loop
        if self._worker_thread is None or not self._worker_thread.is_alive():
            self._worker_thread = threading.Thread(
                target=self._vision_loop,
                name="GestureFlowVisionWorker",
                daemon=True,
            )
            self._worker_thread.start()

    def shutdown(self) -> None:
        log.info("Shutting down persistent GestureFlow engine...")
        self.stop_event.set()
        with self.lock:
            self.state.control_status = "idle"
            self.state.camera_desired = False
            self._release_all_inputs_locked()
            self._close_camera_locked()
        if self._worker_thread and self._worker_thread.is_alive():
            self._worker_thread.join(timeout=2.0)
        self.vision.close()
        log.info("Camera and automation inputs safely released.")

    def _release_all_inputs_locked(self) -> None:
        if self.state.is_dragging:
            try:
                pyautogui.mouseUp(button="left")
            except Exception as exc:
                log.warning("Mouse release warning: %s", exc)
            self.state.is_dragging = False
        self.state.last_scroll_y = None
        self.state.last_continuous_log_gesture = "none"

    def _close_camera_locked(self) -> None:
        if self._cap is not None:
            try:
                self._cap.release()
            except Exception:
                pass
            self._cap = None
        self.state.camera_status = "off"
        self.state.active_resolution = "—"
        self.state.measured_fps = 0
        self.state.smoothed_cursor = None

    def _open_camera_locked(self) -> bool:
        self._close_camera_locked()
        self.state.camera_status = "requesting"
        self.state.camera_error = None
        idx = self.state.camera_device_index
        width, height = RESOLUTION_MAP.get(self.state.camera_resolution, (1280, 720))

        cap = None
        if platform.system() == "Windows":
            cap = cv2.VideoCapture(idx, cv2.CAP_DSHOW)
            if not cap or not cap.isOpened():
                if cap:
                    cap.release()
                cap = cv2.VideoCapture(idx)
        else:
            cap = cv2.VideoCapture(idx)

        if not cap or not cap.isOpened():
            if cap:
                cap.release()
            self.state.camera_status = "error"
            self.state.camera_desired = False
            self.state.camera_error = (
                f"Unable to open webcam index {idx}. Ensure no other app is locking the camera."
            )
            log.error(self.state.camera_error)
            return False

        cap.set(cv2.CAP_PROP_FRAME_WIDTH, width)
        cap.set(cv2.CAP_PROP_FRAME_HEIGHT, height)
        cap.set(cv2.CAP_PROP_FPS, self.state.camera_fps)
        actual_w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)) or width
        actual_h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT)) or height

        self._cap = cap
        self.state.camera_status = "active"
        self.state.active_resolution = f"{actual_w}×{actual_h}"
        log.info("Webcam opened (%s @ %dfps)", self.state.active_resolution, self.state.camera_fps)
        return True

    def broadcast(self, payload: dict[str, Any]) -> None:
        if self.loop is None or not self.clients:
            return
        msg_str = json.dumps(payload)

        async def _send_all() -> None:
            stale = []
            for ws in list(self.clients):
                try:
                    await ws.send(msg_str)
                except Exception:
                    stale.append(ws)
            for ws in stale:
                self.clients.discard(ws)

        try:
            asyncio.run_coroutine_threadsafe(_send_all(), self.loop)
        except RuntimeError:
            pass

    def build_engine_state_packet(self) -> dict[str, Any]:
        with self.lock:
            return {
                "type": "engine_state",
                "controlStatus": self.state.control_status,
                "activeMode": self.state.active_mode,
                "cameraStatus": self.state.camera_status,
                "cameraError": self.state.camera_error,
                "activeResolution": self.state.active_resolution,
                "measuredFps": self.state.measured_fps,
                "visionMode": self.vision.mode,
                "timestamp": int(time.time() * 1000),
            }

    def build_status_packet(self, detail: str | None = None) -> dict[str, Any]:
        pkt: dict[str, Any] = {
            "type": "backend_status",
            "os": f"{platform.system()} {platform.release()}".strip(),
            "python_version": platform.python_version(),
            "automation_driver": f"pyautogui + mediapipe ({self.vision.mode})",
            "failsafe": bool(pyautogui.FAILSAFE),
            "timestamp": int(time.time() * 1000),
        }
        if detail:
            pkt["detail"] = detail
        return pkt

    def _map_cursor_to_screen(self, nx: float, ny: float, sensitivity: float) -> tuple[int, int]:
        gain = clamp(sensitivity, 0.25, 3.5)
        scaled_x = clamp(0.5 + (nx - 0.5) * (0.85 + (gain - 1.0) * 0.45), 0.002, 0.998)
        scaled_y = clamp(0.5 + (ny - 0.5) * (0.85 + (gain - 1.0) * 0.45), 0.002, 0.998)
        px = int(scaled_x * max(1, self.state.screen_w - 1))
        py = int(scaled_y * max(1, self.state.screen_h - 1))
        return px, py

    def execute_windows_action_locked(
        self,
        gesture: str,
        confidence: float,
        cursor: dict[str, float] | None,
        sensitivity: float,
        scroll_speed: float,
    ) -> tuple[str, str, str, str] | None:
        """
        Looks up active mode mapping and executes PyAutoGUI action directly on Windows.
        Returns (ack_status, detail, action_id, windows_event) or None if no ack needed.
        """
        mode_map = self.state.mappings.get(self.state.active_mode, {})
        rule = mode_map.get(gesture)
        if not rule or not rule.get("enabled", True):
            return None

        action_id = str(rule.get("actionId", ""))
        action_meta = ACTION_EVENT_MAP.get(action_id)
        if not action_meta:
            return None
        action_label, windows_event = action_meta

        if windows_event not in ALL_ALLOWED_EVENTS:
            return "rejected", f"Blocked unallowlisted event {windows_event}", action_id, windows_event

        if windows_event != "mouse.drag_hold" and self.state.is_dragging:
            self._release_all_inputs_locked()

        if windows_event != "mouse.scroll_dy":
            self.state.last_scroll_y = None

        # Continuous Pointer / Laser / Pen Hover
        if windows_event == "mouse.move_normalized":
            if not cursor:
                return None
            px, py = self._map_cursor_to_screen(cursor["x"], cursor["y"], sensitivity)
            pyautogui.moveTo(px, py)
            if self.state.last_continuous_log_gesture != gesture:
                self.state.last_continuous_log_gesture = gesture
                return "executed", f"{action_label} -> ({px}, {py})", action_id, windows_event
            return None

        # Continuous Drag & Drop / Brush Stroke
        if windows_event == "mouse.drag_hold":
            if not cursor:
                return None
            px, py = self._map_cursor_to_screen(cursor["x"], cursor["y"], sensitivity)
            if not self.state.is_dragging:
                pyautogui.moveTo(px, py)
                pyautogui.mouseDown(button="left")
                self.state.is_dragging = True
                self.state.last_continuous_log_gesture = gesture
                return "executed", f"Started {action_label} at ({px}, {py})", action_id, windows_event
            pyautogui.moveTo(px, py)
            return None

        # Continuous Smooth Scroll
        if windows_event == "mouse.scroll_dy":
            if not cursor:
                return None
            cur_y = clamp(float(cursor["y"]), 0.0, 1.0)
            if self.state.last_scroll_y is None:
                self.state.last_scroll_y = cur_y
                return None
            delta_y = self.state.last_scroll_y - cur_y
            self.state.last_scroll_y = cur_y
            scroll_amount = int(delta_y * 950 * clamp(scroll_speed, 0.2, 6.0))
            if abs(scroll_amount) >= 8:
                pyautogui.scroll(scroll_amount)
                if self.state.last_continuous_log_gesture != gesture:
                    self.state.last_continuous_log_gesture = gesture
                    return "executed", f"Smooth scroll ({scroll_amount:+d})", action_id, windows_event
            return None

        # Neutral / Pause Pointer
        if windows_event == "system.neutral_hold":
            self._release_all_inputs_locked()
            if self.state.last_continuous_log_gesture != gesture:
                self.state.last_continuous_log_gesture = gesture
                return "executed", "Neutral hold (inputs released)", action_id, windows_event
            return None

        # Discrete Actions — Enforce Cooldown
        now_ms = time.monotonic() * 1000.0
        elapsed = now_ms - self.state.last_discrete_exec_at
        if elapsed < self.state.gesture_cooldown_ms:
            return None

        self.state.last_discrete_exec_at = now_ms
        self.state.last_continuous_log_gesture = gesture

        if windows_event == "mouse.click(left)":
            pyautogui.click(button="left")
            return "executed", "Left click", action_id, windows_event

        if windows_event == "mouse.click(right)":
            pyautogui.rightClick()
            return "executed", "Right click", action_id, windows_event

        if windows_event == "mouse.double_click(left)":
            pyautogui.doubleClick(button="left")
            return "executed", "Double click", action_id, windows_event

        if windows_event == "mouse.scroll(+120)":
            amt = int(120 * scroll_speed)
            pyautogui.scroll(amt)
            return "executed", f"Scrolled up (+{amt})", action_id, windows_event

        if windows_event == "mouse.scroll(-120)":
            amt = int(-120 * scroll_speed)
            pyautogui.scroll(amt)
            return "executed", f"Scrolled down ({amt})", action_id, windows_event

        if windows_event in ALLOWED_HOTKEYS:
            keys = ALLOWED_HOTKEYS[windows_event]
            pyautogui.hotkey(*keys)
            return "executed", f"Hotkey {'+'.join(keys)}", action_id, windows_event

        if windows_event in ALLOWED_KEY_PRESSES:
            key = ALLOWED_KEY_PRESSES[windows_event]
            pyautogui.press(key)
            return "executed", f"Pressed {key}", action_id, windows_event

        if windows_event in ALLOWED_MEDIA_KEYS:
            mkey = ALLOWED_MEDIA_KEYS[windows_event]
            pyautogui.press(mkey)
            return "executed", f"Media {mkey}", action_id, windows_event

        return "rejected", f"Unhandled event {windows_event}", action_id, windows_event

    def _vision_loop(self) -> None:
        """
        Persistent background loop: captures webcam, runs MediaPipe, executes Windows
        actions even when Chrome is minimized/unfocused, and broadcasts preview frames.
        """
        fps_counter = 0
        fps_window_start = time.monotonic()
        last_preview_sent = 0.0
        last_state_sent = 0.0

        while not self.stop_event.is_set():
            with self.lock:
                desired = self.state.camera_desired
                target_fps = self.state.camera_fps
                mirror = self.state.mirror_feed
                show_face = self.state.show_face_tracking
                ctrl_status = self.state.control_status
                sensitivity = self.state.cursor_sensitivity
                scroll_speed = self.state.scroll_speed
                conf_threshold = self.state.confidence_threshold

                if desired and self._cap is None and self.state.camera_status != "error":
                    opened = self._open_camera_locked()
                    self.broadcast(self.build_engine_state_packet())
                    if not opened:
                        time.sleep(0.25)
                        continue
                elif not desired and self._cap is not None:
                    self._release_all_inputs_locked()
                    self._close_camera_locked()
                    self.broadcast(self.build_engine_state_packet())
                    self.broadcast({
                        "type": "vision_frame",
                        "gesture": "none",
                        "confidence": 0.0,
                        "handedness": "Unknown",
                        "cursor": None,
                        "pinch_distance": None,
                        "landmarks": None,
                        "face_box": None,
                        "preview_jpeg": None,
                        "timestamp": int(time.time() * 1000),
                    })
                    time.sleep(0.1)
                    continue

                cap = self._cap

            if cap is None:
                time.sleep(0.08)
                continue

            loop_start = time.monotonic()
            ok, frame = cap.read()
            if not ok or frame is None:
                with self.lock:
                    self.state.camera_status = "error"
                    self.state.camera_error = "Camera frame read failed."
                    self.state.camera_desired = False
                    self._close_camera_locked()
                self.broadcast(self.build_engine_state_packet())
                time.sleep(0.2)
                continue

            if mirror:
                frame = cv2.flip(frame, 1)

            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            ts_ms = int(time.monotonic() * 1000)
            landmarks, handedness, base_score, face_box = self.vision.detect(
                rgb, ts_ms, detect_face=show_face
            )

            gesture = "none"
            confidence = 0.0
            pinch_distance: float | None = None
            cursor_norm: dict[str, float] | None = None

            if landmarks:
                gesture, confidence, pinch_distance, cursor_raw = classify_hand_landmarks(
                    landmarks, base_score
                )
                with self.lock:
                    alpha = clamp(sensitivity * 0.28, 0.18, 0.65)
                    prev = self.state.smoothed_cursor
                    if prev is None:
                        sx, sy = cursor_raw["x"], cursor_raw["y"]
                    else:
                        sx = prev[0] + (cursor_raw["x"] - prev[0]) * alpha
                        sy = prev[1] + (cursor_raw["y"] - prev[1]) * alpha
                    self.state.smoothed_cursor = (round(sx, 4), round(sy, 4))
                    cursor_norm = {"x": self.state.smoothed_cursor[0], "y": self.state.smoothed_cursor[1]}
            else:
                with self.lock:
                    self.state.smoothed_cursor = None
                    if self.state.is_dragging:
                        self._release_all_inputs_locked()

            # Execute Windows automation directly in Python when armed!
            ack_result = None
            if gesture != "none" and confidence >= conf_threshold and ctrl_status == "active":
                with self.lock:
                    if self.state.control_status == "active":
                        try:
                            ack_result = self.execute_windows_action_locked(
                                gesture=gesture,
                                confidence=confidence,
                                cursor=cursor_norm,
                                sensitivity=sensitivity,
                                scroll_speed=scroll_speed,
                            )
                        except pyautogui.FailSafeException:
                            self.state.control_status = "emergency_stopped"
                            self.state.camera_desired = False
                            self._release_all_inputs_locked()
                            self._close_camera_locked()
                            log.error("PyAutoGUI FailSafe triggered at (0, 0)! Engaging E-STOP.")
                            self.broadcast(self.build_engine_state_packet())
                            self.broadcast({
                                "type": "action_ack",
                                "status": "estop_blocked",
                                "detail": "PyAutoGUI corner failsafe triggered — Emergency Stop engaged",
                                "gesture": gesture,
                                "timestamp": int(time.time() * 1000),
                            })
                            continue
                        except Exception as exc:
                            log.exception("Action execution error")
                            self.broadcast({
                                "type": "action_ack",
                                "status": "rejected",
                                "detail": f"Execution error: {exc}",
                                "gesture": gesture,
                                "timestamp": int(time.time() * 1000),
                            })

            if ack_result is not None:
                ack_status, detail, action_id, win_event = ack_result
                self.broadcast({
                    "type": "action_ack",
                    "status": ack_status,
                    "detail": detail,
                    "gesture": gesture,
                    "actionId": action_id,
                    "windowsEvent": win_event,
                    "mode": self.state.active_mode,
                    "confidence": confidence,
                    "timestamp": int(time.time() * 1000),
                })

            fps_counter += 1
            now_mono = time.monotonic()
            if now_mono - fps_window_start >= 1.0:
                with self.lock:
                    self.state.measured_fps = fps_counter
                fps_counter = 0
                fps_window_start = now_mono

            # Broadcast live preview frame + landmarks to connected React dashboards (~20 FPS)
            if self.clients and (now_mono - last_preview_sent >= 0.048):
                last_preview_sent = now_mono
                h, w = frame.shape[:2]
                preview_frame = frame
                if w > 640:
                    scale = 640.0 / w
                    preview_frame = cv2.resize(frame, (640, int(h * scale)))
                ok_jpg, buf = cv2.imencode(".jpg", preview_frame, [int(cv2.IMWRITE_JPEG_QUALITY), 68])
                preview_b64 = base64.b64encode(buf.tobytes()).decode("ascii") if ok_jpg else None

                self.broadcast({
                    "type": "vision_frame",
                    "gesture": gesture,
                    "confidence": confidence,
                    "handedness": handedness,
                    "cursor": cursor_norm,
                    "pinch_distance": pinch_distance,
                    "landmarks": landmarks,
                    "face_box": face_box,
                    "preview_jpeg": preview_b64,
                    "timestamp": int(time.time() * 1000),
                })

            if self.clients and (now_mono - last_state_sent >= 1.0):
                last_state_sent = now_mono
                self.broadcast(self.build_engine_state_packet())

            # Pace loop to target FPS
            frame_budget = 1.0 / max(15, target_fps)
            elapsed = time.monotonic() - loop_start
            if elapsed < frame_budget:
                time.sleep(frame_budget - elapsed)


ENGINE = GestureFlowEngine()


async def send_json(ws: Any, payload: dict[str, Any]) -> None:
    try:
        await ws.send(json.dumps(payload))
    except ConnectionClosed:
        pass


async def handle_client(websocket: Any, *_args: Any) -> None:
    req_path = getattr(getattr(websocket, "request", None), "path", None) or getattr(
        websocket, "path", WS_PATH
    )
    if req_path and req_path not in (WS_PATH, "/"):
        await websocket.close(code=1008, reason=f"Connect to {WS_PATH}")
        return

    peer = getattr(websocket, "remote_address", "client")
    ENGINE.clients.add(websocket)
    log.info("Dashboard connected from %s (total clients=%d)", peer, len(ENGINE.clients))

    # Send current persistent engine state immediately (allows seamless tab/page switching!)
    await send_json(websocket, ENGINE.build_status_packet("Connected to persistent Python engine"))
    await send_json(websocket, ENGINE.build_engine_state_packet())

    try:
        async for raw_message in websocket:
            try:
                msg = json.loads(raw_message)
            except json.JSONDecodeError:
                await send_json(
                    websocket, {"type": "action_ack", "status": "rejected", "detail": "Malformed JSON"}
                )
                continue

            if not isinstance(msg, dict):
                continue

            msg_type = msg.get("type")

            if msg_type == "ping":
                await send_json(
                    websocket,
                    {
                        "type": "pong",
                        "timestamp": int(time.time() * 1000),
                        "client_timestamp": msg.get("timestamp"),
                    },
                )
                await send_json(websocket, ENGINE.build_status_packet())
                await send_json(websocket, ENGINE.build_engine_state_packet())
                continue

            if msg_type == "camera_control":
                action = msg.get("action")
                with ENGINE.lock:
                    res = msg.get("resolution")
                    fps = msg.get("fps")
                    dev_idx = msg.get("deviceIndex")
                    mirror = msg.get("mirror")
                    restart_needed = False

                    if res in RESOLUTION_MAP and res != ENGINE.state.camera_resolution:
                        ENGINE.state.camera_resolution = res
                        restart_needed = True
                    if fps in (30, 60) and fps != ENGINE.state.camera_fps:
                        ENGINE.state.camera_fps = int(fps)
                        restart_needed = True
                    if isinstance(dev_idx, int) and dev_idx >= 0 and dev_idx != ENGINE.state.camera_device_index:
                        ENGINE.state.camera_device_index = dev_idx
                        restart_needed = True
                    if isinstance(mirror, bool):
                        ENGINE.state.mirror_feed = mirror

                    if action == "start":
                        if restart_needed and ENGINE._cap is not None:
                            ENGINE._close_camera_locked()
                        if ENGINE.state.camera_status == "error":
                            ENGINE.state.camera_status = "off"
                        ENGINE.state.camera_error = None
                        ENGINE.state.camera_desired = True
                    elif action == "stop":
                        ENGINE.state.camera_desired = False
                        if ENGINE.state.control_status == "active":
                            ENGINE.state.control_status = "paused"
                        ENGINE._release_all_inputs_locked()

                ENGINE.broadcast(ENGINE.build_engine_state_packet())
                continue

            if msg_type == "emergency_stop":
                with ENGINE.lock:
                    ENGINE.state.control_status = "emergency_stopped"
                    ENGINE.state.camera_desired = False
                    ENGINE._release_all_inputs_locked()
                    ENGINE._close_camera_locked()
                reason = str(msg.get("reason", "Operator triggered Emergency Stop"))
                log.warning("EMERGENCY STOP engaged: %s", reason)
                ENGINE.broadcast(ENGINE.build_engine_state_packet())
                ENGINE.broadcast({
                    "type": "action_ack",
                    "status": "estop_blocked",
                    "detail": f"Emergency stop engaged: {reason}",
                    "timestamp": int(time.time() * 1000),
                })
                continue

            if msg_type == "control_state":
                new_status = msg.get("status")
                new_mode = msg.get("mode")
                if new_status not in VALID_CONTROL_STATUSES:
                    continue
                with ENGINE.lock:
                    if new_mode in VALID_MODES:
                        ENGINE.state.active_mode = new_mode
                    ENGINE.state.control_status = new_status
                    if new_status == "active":
                        if ENGINE.state.camera_status == "error":
                            ENGINE.state.camera_status = "off"
                        ENGINE.state.camera_error = None
                        ENGINE.state.camera_desired = True
                    elif new_status == "paused":
                        ENGINE._release_all_inputs_locked()
                    elif new_status in ("idle", "emergency_stopped"):
                        ENGINE._release_all_inputs_locked()
                        # Disable camera access safely when control is disabled
                        ENGINE.state.camera_desired = False
                        ENGINE._close_camera_locked()
                log.info("Persistent control_state -> %s (mode=%s)", new_status, ENGINE.state.active_mode)
                ENGINE.broadcast(ENGINE.build_engine_state_packet())
                continue

            if msg_type == "mode_change":
                new_mode = msg.get("mode")
                if new_mode in VALID_MODES:
                    with ENGINE.lock:
                        ENGINE._release_all_inputs_locked()
                        ENGINE.state.active_mode = new_mode
                    log.info("Operating mode -> %s", new_mode)
                    ENGINE.broadcast(ENGINE.build_engine_state_packet())
                continue

            if msg_type == "settings_sync":
                cfg = msg.get("settings")
                if isinstance(cfg, dict):
                    with ENGINE.lock:
                        if isinstance(cfg.get("cursorSensitivity"), (int, float)):
                            ENGINE.state.cursor_sensitivity = clamp(float(cfg["cursorSensitivity"]), 0.2, 4.0)
                        if isinstance(cfg.get("scrollSpeed"), (int, float)):
                            ENGINE.state.scroll_speed = clamp(float(cfg["scrollSpeed"]), 0.2, 6.0)
                        if isinstance(cfg.get("gestureCooldownMs"), (int, float)):
                            ENGINE.state.gesture_cooldown_ms = int(clamp(float(cfg["gestureCooldownMs"]), 50, 5000))
                        if isinstance(cfg.get("confidenceThreshold"), (int, float)):
                            ENGINE.state.confidence_threshold = clamp(float(cfg["confidenceThreshold"]), 0.1, 0.99)
                        if isinstance(cfg.get("mirrorFeed"), bool):
                            ENGINE.state.mirror_feed = cfg["mirrorFeed"]
                        if isinstance(cfg.get("showFaceTracking"), bool):
                            ENGINE.state.show_face_tracking = cfg["showFaceTracking"]
                        if cfg.get("cameraResolution") in RESOLUTION_MAP:
                            ENGINE.state.camera_resolution = cfg["cameraResolution"]
                        if cfg.get("cameraFps") in (30, 60):
                            ENGINE.state.camera_fps = int(cfg["cameraFps"])
                continue

            if msg_type == "mappings_sync":
                incoming_mappings = msg.get("mappings")
                if isinstance(incoming_mappings, dict):
                    with ENGINE.lock:
                        for mode_key, rules in incoming_mappings.items():
                            if mode_key in VALID_MODES and isinstance(rules, dict):
                                ENGINE.state.mappings.setdefault(mode_key, {})
                                for g_key, rule_obj in rules.items():
                                    if g_key in VALID_GESTURES and isinstance(rule_obj, dict):
                                        act_id = rule_obj.get("actionId")
                                        enabled = bool(rule_obj.get("enabled", True))
                                        if isinstance(act_id, str) and act_id in ACTION_EVENT_MAP:
                                            ENGINE.state.mappings[mode_key][g_key] = {
                                                "actionId": act_id,
                                                "enabled": enabled,
                                            }
                continue

            if msg_type == "gesture_command":
                # Supports manual Test Pad commands from the frontend while active
                gesture = msg.get("gesture")
                action_id = msg.get("actionId")
                windows_event = msg.get("windowsEvent")
                confidence = float(msg.get("confidence", 0.0))
                cursor = msg.get("cursor")

                with ENGINE.lock:
                    if ENGINE.state.control_status != "active":
                        continue
                    if gesture not in VALID_GESTURES or windows_event not in ALL_ALLOWED_EVENTS:
                        continue
                    if confidence < ENGINE.state.confidence_threshold:
                        continue
                    try:
                        ack_status, detail, act, ev = (
                            ENGINE.execute_windows_action_locked(
                                gesture=gesture,
                                confidence=confidence,
                                cursor=cursor if isinstance(cursor, dict) else None,
                                sensitivity=float(msg.get("sensitivity", ENGINE.state.cursor_sensitivity)),
                                scroll_speed=float(msg.get("scrollSpeed", ENGINE.state.scroll_speed)),
                            )
                            or ("executed", "Processed", str(action_id), str(windows_event))
                        )
                        await send_json(
                            websocket,
                            {
                                "type": "action_ack",
                                "status": ack_status,
                                "detail": detail,
                                "gesture": gesture,
                                "actionId": act,
                                "windowsEvent": ev,
                                "mode": ENGINE.state.active_mode,
                                "confidence": confidence,
                                "timestamp": int(time.time() * 1000),
                            },
                        )
                    except pyautogui.FailSafeException:
                        ENGINE.state.control_status = "emergency_stopped"
                        ENGINE.state.camera_desired = False
                        ENGINE._release_all_inputs_locked()
                        ENGINE._close_camera_locked()
                        ENGINE.broadcast(ENGINE.build_engine_state_packet())

    except ConnectionClosed as exc:
        log.info("Dashboard disconnected (%s): code=%s", peer, exc.code)
    finally:
        ENGINE.clients.discard(websocket)
        # Do NOT stop persistent engine on browser tab switch/navigation —
        # Windows control continues running independently in the background!
        log.info("Removed dashboard client %s (remaining=%d). Engine remains persistent.", peer, len(ENGINE.clients))


async def run_server() -> None:
    loop = asyncio.get_running_loop()
    ENGINE.start_background_worker(loop)

    stop_async = asyncio.Event()

    def _on_signal() -> None:
        stop_async.set()

    for sig in (signal.SIGINT, signal.SIGTERM):
        try:
            loop.add_signal_handler(sig, _on_signal)
        except NotImplementedError:
            pass

    async with websockets.serve(handle_client, HOST, PORT, ping_interval=20, ping_timeout=20):
        log.info("GestureFlow AI persistent engine listening on ws://%s:%d%s", HOST, PORT, WS_PATH)
        log.info("Background webcam + MediaPipe + PyAutoGUI continues running across tab switches.")
        await stop_async.wait()


def main() -> None:
    atexit.register(ENGINE.shutdown)
    try:
        asyncio.run(run_server())
    except KeyboardInterrupt:
        log.info("Stopping GestureFlow AI engine (KeyboardInterrupt)...")
    finally:
        ENGINE.shutdown()


if __name__ == "__main__":
    main()
