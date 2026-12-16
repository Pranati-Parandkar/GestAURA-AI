import type {
  ActionDefinition,
  AppSettings,
  GestureDefinition,
  GestureId,
  ModeMappingsMap,
  OperatingModeDefinition,
  OperatingModeId,
} from '../types/gesture';

export const OPERATING_MODES: OperatingModeDefinition[] = [
  {
    id: 'universal',
    name: 'Universal Mode',
    shortLabel: 'Universal',
    description: 'Full Windows desktop pointer, click, drag, scroll, and task switching.',
    primaryTarget: 'Windows Desktop',
  },
  {
    id: 'browser',
    name: 'Browser Mode',
    shortLabel: 'Browser',
    description: 'Web navigation, smooth page scrolling, tab switching, and history back/forward.',
    primaryTarget: 'Web Browser',
  },
  {
    id: 'presentation',
    name: 'Presentation Mode',
    shortLabel: 'Presentation',
    description: 'Slide progression, virtual laser pointer cursor, and screen blackout.',
    primaryTarget: 'PowerPoint / Slides',
  },
  {
    id: 'media',
    name: 'Media Mode',
    shortLabel: 'Media',
    description: 'Touchless playback toggle, volume control, mute, and track skipping.',
    primaryTarget: 'Media & Audio',
  },
  {
    id: 'drawing',
    name: 'Drawing Mode',
    shortLabel: 'Drawing',
    description: 'Precision air-stylus brush strokes, hover positioning, and quick undo.',
    primaryTarget: 'Canvas & Whiteboard',
  },
];

export const GESTURE_DEFINITIONS: GestureDefinition[] = [
  {
    id: 'index_point',
    name: 'Index Point',
    postureHint: 'Extend index finger only; keep remaining fingers curled.',
    continuous: true,
  },
  {
    id: 'pinch',
    name: 'Pinch Click',
    postureHint: 'Touch thumb tip and index fingertip together.',
    continuous: false,
  },
  {
    id: 'closed_fist',
    name: 'Closed Fist',
    postureHint: 'Curl all five fingers inward toward the palm.',
    continuous: true,
  },
  {
    id: 'open_palm',
    name: 'Open Palm',
    postureHint: 'Spread all five fingers open facing the webcam.',
    continuous: false,
  },
  {
    id: 'peace_sign',
    name: 'Peace / Two-Finger',
    postureHint: 'Extend index and middle fingers in a V shape.',
    continuous: true,
  },
  {
    id: 'thumbs_up',
    name: 'Thumbs Up',
    postureHint: 'Extend thumb upward with fingers curled.',
    continuous: false,
  },
  {
    id: 'thumbs_down',
    name: 'Thumbs Down',
    postureHint: 'Extend thumb downward with fingers curled.',
    continuous: false,
  },
  {
    id: 'three_fingers',
    name: 'Three Fingers',
    postureHint: 'Extend index, middle, and ring fingers.',
    continuous: false,
  },
];

export const ACTION_CATALOG: ActionDefinition[] = [
  // Pointer & Universal
  { id: 'cursor_move', label: 'Move Windows Cursor', windowsEvent: 'mouse.move_normalized', category: 'pointer' },
  { id: 'left_click', label: 'Left Mouse Click', windowsEvent: 'mouse.click(left)', category: 'pointer' },
  { id: 'right_click', label: 'Right Mouse Click', windowsEvent: 'mouse.click(right)', category: 'pointer' },
  { id: 'double_click', label: 'Double Left Click', windowsEvent: 'mouse.double_click(left)', category: 'pointer' },
  { id: 'drag_hold', label: 'Drag & Hold (Mouse Down)', windowsEvent: 'mouse.drag_hold', category: 'pointer' },
  { id: 'scroll_vertical', label: 'Smooth Vertical Scroll', windowsEvent: 'mouse.scroll_dy', category: 'pointer' },
  { id: 'scroll_up', label: 'Scroll Up Step', windowsEvent: 'mouse.scroll(+120)', category: 'pointer' },
  { id: 'scroll_down', label: 'Scroll Down Step', windowsEvent: 'mouse.scroll(-120)', category: 'pointer' },
  { id: 'pause_tracking', label: 'Neutral / Pause Pointer', windowsEvent: 'system.neutral_hold', category: 'system' },
  { id: 'alt_tab', label: 'Switch Window (Alt+Tab)', windowsEvent: 'hotkey(alt, tab)', category: 'system' },
  { id: 'task_view', label: 'Windows Task View (Win+Tab)', windowsEvent: 'hotkey(win, tab)', category: 'system' },
  { id: 'minimize_window', label: 'Minimize Active Window', windowsEvent: 'hotkey(win, down)', category: 'system' },

  // Browser
  { id: 'browser_back', label: 'Browser Back (Alt+Left)', windowsEvent: 'hotkey(alt, left)', category: 'navigation' },
  { id: 'browser_forward', label: 'Browser Forward (Alt+Right)', windowsEvent: 'hotkey(alt, right)', category: 'navigation' },
  { id: 'next_tab', label: 'Next Browser Tab (Ctrl+Tab)', windowsEvent: 'hotkey(ctrl, tab)', category: 'navigation' },
  { id: 'new_tab', label: 'Open New Tab (Ctrl+T)', windowsEvent: 'hotkey(ctrl, t)', category: 'navigation' },
  { id: 'zoom_in', label: 'Zoom In (Ctrl++)', windowsEvent: 'hotkey(ctrl, plus)', category: 'navigation' },
  { id: 'zoom_out', label: 'Zoom Out (Ctrl+-)', windowsEvent: 'hotkey(ctrl, minus)', category: 'navigation' },

  // Presentation
  { id: 'next_slide', label: 'Next Slide (Right Arrow)', windowsEvent: 'key.press(right)', category: 'presentation' },
  { id: 'prev_slide', label: 'Previous Slide (Left Arrow)', windowsEvent: 'key.press(left)', category: 'presentation' },
  { id: 'laser_pointer', label: 'Move Laser Pointer', windowsEvent: 'mouse.move_normalized', category: 'presentation' },
  { id: 'start_slideshow', label: 'Start Slideshow (F5)', windowsEvent: 'key.press(f5)', category: 'presentation' },
  { id: 'blackout_screen', label: 'Blackout Slide (B)', windowsEvent: 'key.press(b)', category: 'presentation' },
  { id: 'exit_slideshow', label: 'End Slideshow (Esc)', windowsEvent: 'key.press(esc)', category: 'presentation' },

  // Media
  { id: 'media_play_pause', label: 'Play / Pause Media', windowsEvent: 'media.play_pause', category: 'media' },
  { id: 'volume_up', label: 'Volume Up', windowsEvent: 'media.volume_up', category: 'media' },
  { id: 'volume_down', label: 'Volume Down', windowsEvent: 'media.volume_down', category: 'media' },
  { id: 'media_mute', label: 'Mute / Unmute Audio', windowsEvent: 'media.volume_mute', category: 'media' },
  { id: 'next_track', label: 'Next Track', windowsEvent: 'media.next_track', category: 'media' },
  { id: 'prev_track', label: 'Previous Track', windowsEvent: 'media.prev_track', category: 'media' },

  // Drawing
  { id: 'pen_draw', label: 'Brush Stroke (Pen Down)', windowsEvent: 'mouse.drag_hold', category: 'drawing' },
  { id: 'pen_hover', label: 'Hover Stylus Cursor', windowsEvent: 'mouse.move_normalized', category: 'drawing' },
  { id: 'undo_stroke', label: 'Undo Stroke (Ctrl+Z)', windowsEvent: 'hotkey(ctrl, z)', category: 'drawing' },
  { id: 'redo_stroke', label: 'Redo Stroke (Ctrl+Y)', windowsEvent: 'hotkey(ctrl, y)', category: 'drawing' },
  { id: 'eraser_toggle', label: 'Toggle Eraser (E)', windowsEvent: 'key.press(e)', category: 'drawing' },
  { id: 'brush_size_up', label: 'Increase Brush Size (])', windowsEvent: 'key.press(])', category: 'drawing' },
];

export const DEFAULT_MODE_MAPPINGS: ModeMappingsMap = {
  universal: {
    index_point: { gesture: 'index_point', actionId: 'cursor_move', enabled: true },
    pinch: { gesture: 'pinch', actionId: 'left_click', enabled: true },
    closed_fist: { gesture: 'closed_fist', actionId: 'drag_hold', enabled: true },
    open_palm: { gesture: 'open_palm', actionId: 'pause_tracking', enabled: true },
    peace_sign: { gesture: 'peace_sign', actionId: 'scroll_vertical', enabled: true },
    thumbs_up: { gesture: 'thumbs_up', actionId: 'right_click', enabled: true },
    thumbs_down: { gesture: 'thumbs_down', actionId: 'minimize_window', enabled: true },
    three_fingers: { gesture: 'three_fingers', actionId: 'alt_tab', enabled: true },
  },
  browser: {
    index_point: { gesture: 'index_point', actionId: 'cursor_move', enabled: true },
    pinch: { gesture: 'pinch', actionId: 'left_click', enabled: true },
    closed_fist: { gesture: 'closed_fist', actionId: 'browser_back', enabled: true },
    open_palm: { gesture: 'open_palm', actionId: 'pause_tracking', enabled: true },
    peace_sign: { gesture: 'peace_sign', actionId: 'scroll_vertical', enabled: true },
    thumbs_up: { gesture: 'thumbs_up', actionId: 'zoom_in', enabled: true },
    thumbs_down: { gesture: 'thumbs_down', actionId: 'zoom_out', enabled: true },
    three_fingers: { gesture: 'three_fingers', actionId: 'next_tab', enabled: true },
  },
  presentation: {
    index_point: { gesture: 'index_point', actionId: 'laser_pointer', enabled: true },
    pinch: { gesture: 'pinch', actionId: 'next_slide', enabled: true },
    closed_fist: { gesture: 'closed_fist', actionId: 'blackout_screen', enabled: true },
    open_palm: { gesture: 'open_palm', actionId: 'pause_tracking', enabled: true },
    peace_sign: { gesture: 'peace_sign', actionId: 'prev_slide', enabled: true },
    thumbs_up: { gesture: 'thumbs_up', actionId: 'start_slideshow', enabled: true },
    thumbs_down: { gesture: 'thumbs_down', actionId: 'exit_slideshow', enabled: true },
    three_fingers: { gesture: 'three_fingers', actionId: 'next_slide', enabled: true },
  },
  media: {
    index_point: { gesture: 'index_point', actionId: 'cursor_move', enabled: true },
    pinch: { gesture: 'pinch', actionId: 'media_play_pause', enabled: true },
    closed_fist: { gesture: 'closed_fist', actionId: 'media_mute', enabled: true },
    open_palm: { gesture: 'open_palm', actionId: 'media_play_pause', enabled: true },
    peace_sign: { gesture: 'peace_sign', actionId: 'next_track', enabled: true },
    thumbs_up: { gesture: 'thumbs_up', actionId: 'volume_up', enabled: true },
    thumbs_down: { gesture: 'thumbs_down', actionId: 'volume_down', enabled: true },
    three_fingers: { gesture: 'three_fingers', actionId: 'prev_track', enabled: true },
  },
  drawing: {
    index_point: { gesture: 'index_point', actionId: 'pen_hover', enabled: true },
    pinch: { gesture: 'pinch', actionId: 'pen_draw', enabled: true },
    closed_fist: { gesture: 'closed_fist', actionId: 'eraser_toggle', enabled: true },
    open_palm: { gesture: 'open_palm', actionId: 'pause_tracking', enabled: true },
    peace_sign: { gesture: 'peace_sign', actionId: 'undo_stroke', enabled: true },
    thumbs_up: { gesture: 'thumbs_up', actionId: 'brush_size_up', enabled: true },
    thumbs_down: { gesture: 'thumbs_down', actionId: 'redo_stroke', enabled: true },
    three_fingers: { gesture: 'three_fingers', actionId: 'right_click', enabled: true },
  },
};

export const DEFAULT_SETTINGS: AppSettings = {
  cursorSensitivity: 1.35,
  scrollSpeed: 1.5,
  gestureCooldownMs: 450,
  confidenceThreshold: 0.72,
  cameraResolution: '720p',
  cameraFps: 30,
  selectedDeviceId: '',
  mirrorFeed: true,
  showLandmarks: true,
  showFaceTracking: true,
  wsUrl: 'ws://localhost:8765/ws',
  autoReconnectWs: true,
};

export function getActionById(actionId: string): ActionDefinition {
  return (
    ACTION_CATALOG.find((action) => action.id === actionId) ?? {
      id: actionId,
      label: actionId,
      windowsEvent: 'custom.event',
      category: 'system',
    }
  );
}

export function getGestureDefinition(gestureId: GestureId): GestureDefinition | null {
  if (gestureId === 'none') return null;
  return GESTURE_DEFINITIONS.find((g) => g.id === gestureId) ?? null;
}

export function getModeDefinition(modeId: OperatingModeId): OperatingModeDefinition {
  return OPERATING_MODES.find((m) => m.id === modeId) ?? OPERATING_MODES[0];
}
