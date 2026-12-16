import type { GestureId, NormalizedLandmark } from '../types/gesture';

function distance2D(a: NormalizedLandmark, b: NormalizedLandmark): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function isFingerExtended(
  landmarks: NormalizedLandmark[],
  tipIdx: number,
  pipIdx: number,
  mcpIdx: number
): boolean {
  const wrist = landmarks[0];
  const tip = landmarks[tipIdx];
  const pip = landmarks[pipIdx];
  const mcp = landmarks[mcpIdx];

  const tipToWrist = distance2D(tip, wrist);
  const pipToWrist = distance2D(pip, wrist);
  const mcpToWrist = distance2D(mcp, wrist);

  return tipToWrist > pipToWrist * 1.08 && pipToWrist > mcpToWrist * 0.96;
}

export interface ClassificationOutput {
  gesture: GestureId;
  confidence: number;
  pinchDistance: number;
  cursorRaw: { x: number; y: number };
}

export function classifyHandLandmarks(
  landmarks: NormalizedLandmark[],
  baseScore = 0.9
): ClassificationOutput {
  if (landmarks.length < 21) {
    return {
      gesture: 'none',
      confidence: 0,
      pinchDistance: 1,
      cursorRaw: { x: 0.5, y: 0.5 },
    };
  }

  const wrist = landmarks[0];
  const thumbTip = landmarks[4];
  const thumbIp = landmarks[3];
  const indexMcp = landmarks[5];
  const indexTip = landmarks[8];
  const pinkyMcp = landmarks[17];

  // Palm scale reference for scale-invariant thresholds
  const palmScale = Math.max(distance2D(wrist, landmarks[9]), distance2D(indexMcp, pinkyMcp), 0.05);
  const pinchDistance = distance2D(thumbTip, indexTip) / palmScale;

  const indexOpen = isFingerExtended(landmarks, 8, 6, 5);
  const middleOpen = isFingerExtended(landmarks, 12, 10, 9);
  const ringOpen = isFingerExtended(landmarks, 16, 14, 13);
  const pinkyOpen = isFingerExtended(landmarks, 20, 18, 17);

  // Thumb extension relative to palm center / index MCP
  const thumbAbducted =
    distance2D(thumbTip, pinkyMcp) > distance2D(thumbIp, pinkyMcp) * 1.12 &&
    distance2D(thumbTip, indexMcp) > palmScale * 0.42;

  const cursorRaw = {
    x: Math.min(1, Math.max(0, indexTip.x)),
    y: Math.min(1, Math.max(0, indexTip.y)),
  };

  let gesture: GestureId = 'none';
  let confidence = 0.68;

  // 1. Pinch check (thumb tip & index tip close together)
  if (pinchDistance < 0.34 && !ringOpen) {
    gesture = 'pinch';
    confidence = Math.min(0.99, Math.max(0.76, (1 - pinchDistance / 0.42) * baseScore));
  }
  // 2. Open palm (4 or 5 fingers extended)
  else if (indexOpen && middleOpen && ringOpen && pinkyOpen && thumbAbducted) {
    gesture = 'open_palm';
    confidence = Math.min(0.98, 0.94 * baseScore + 0.04);
  }
  // 3. Three fingers (index, middle, ring extended; pinky curled)
  else if (indexOpen && middleOpen && ringOpen && !pinkyOpen) {
    gesture = 'three_fingers';
    confidence = Math.min(0.96, 0.9 * baseScore + 0.03);
  }
  // 4. Peace sign (index & middle extended; ring & pinky curled)
  else if (indexOpen && middleOpen && !ringOpen && !pinkyOpen) {
    gesture = 'peace_sign';
    confidence = Math.min(0.97, 0.92 * baseScore + 0.03);
  }
  // 5. Index point (index extended; middle, ring, pinky curled)
  else if (indexOpen && !middleOpen && !ringOpen && !pinkyOpen) {
    gesture = 'index_point';
    confidence = Math.min(0.98, 0.93 * baseScore + 0.03);
  }
  // 6. Thumbs up / down (all 4 fingers curled, thumb extended vertically)
  else if (!indexOpen && !middleOpen && !ringOpen && !pinkyOpen && thumbAbducted) {
    const thumbDy = thumbTip.y - landmarks[2].y;
    if (thumbDy < -palmScale * 0.25) {
      gesture = 'thumbs_up';
      confidence = Math.min(0.96, 0.91 * baseScore + 0.02);
    } else if (thumbDy > palmScale * 0.25) {
      gesture = 'thumbs_down';
      confidence = Math.min(0.95, 0.89 * baseScore + 0.02);
    } else {
      gesture = 'closed_fist';
      confidence = Math.min(0.93, 0.85 * baseScore);
    }
  }
  // 7. Closed fist (all fingers curled)
  else if (!indexOpen && !middleOpen && !ringOpen && !pinkyOpen) {
    gesture = 'closed_fist';
    confidence = Math.min(0.96, 0.9 * baseScore + 0.02);
  }
  // Fallback soft match for partial open hand
  else if (indexOpen && middleOpen && ringOpen && pinkyOpen) {
    gesture = 'open_palm';
    confidence = Math.min(0.9, 0.82 * baseScore);
  }

  return {
    gesture,
    confidence: Number(confidence.toFixed(2)),
    pinchDistance: Number(pinchDistance.toFixed(3)),
    cursorRaw,
  };
}

/**
 * Generates normalized 21-point MediaPipe-compatible hand landmarks for the optional
 * Interactive Gesture Lab pad when testing without a physical webcam.
 */
export function buildSyntheticHandLandmarks(
  gesture: Exclude<GestureId, 'none'>,
  center: { x: number; y: number }
): NormalizedLandmark[] {
  const cx = center.x;
  const cy = center.y;
  const s = 0.14;

  const p = (dx: number, dy: number, z = 0): NormalizedLandmark => ({
    x: Math.min(0.96, Math.max(0.04, cx + dx * s)),
    y: Math.min(0.96, Math.max(0.04, cy + dy * s)),
    z,
  });

  // Wrist + palm base
  const pts: NormalizedLandmark[] = new Array(21);
  pts[0] = p(0, 1.05);
  pts[1] = p(-0.32, 0.82);
  pts[2] = p(-0.52, 0.45);
  pts[5] = p(-0.34, 0.12);
  pts[9] = p(-0.08, 0.06);
  pts[13] = p(0.18, 0.12);
  pts[17] = p(0.42, 0.24);

  const curlFinger = (baseIdx: number, bx: number, by: number) => {
    pts[baseIdx + 1] = p(bx, by - 0.18);
    pts[baseIdx + 2] = p(bx + 0.02, by + 0.05);
    pts[baseIdx + 3] = p(bx + 0.03, by + 0.24);
  };

  const extendFinger = (baseIdx: number, bx: number, by: number, len = 1.0, tilt = 0) => {
    pts[baseIdx + 1] = p(bx + tilt * 0.3, by - 0.36 * len);
    pts[baseIdx + 2] = p(bx + tilt * 0.65, by - 0.68 * len);
    pts[baseIdx + 3] = p(bx + tilt, by - 0.98 * len);
  };

  // Default curled thumb
  pts[3] = p(-0.42, 0.26);
  pts[4] = p(-0.18, 0.34);

  switch (gesture) {
    case 'open_palm':
      pts[3] = p(-0.74, 0.18);
      pts[4] = p(-0.96, -0.08);
      extendFinger(5, -0.34, 0.12, 0.95, -0.14);
      extendFinger(9, -0.08, 0.06, 1.05, -0.02);
      extendFinger(13, 0.18, 0.12, 0.96, 0.1);
      extendFinger(17, 0.42, 0.24, 0.78, 0.22);
      break;
    case 'index_point':
      extendFinger(5, -0.34, 0.12, 1.02, -0.04);
      curlFinger(9, -0.08, 0.06);
      curlFinger(13, 0.18, 0.12);
      curlFinger(17, 0.42, 0.24);
      break;
    case 'pinch':
      pts[3] = p(-0.52, 0.06);
      pts[4] = p(-0.32, -0.22);
      pts[6] = p(-0.36, -0.14);
      pts[7] = p(-0.34, -0.25);
      pts[8] = p(-0.31, -0.23);
      extendFinger(9, -0.08, 0.06, 0.86, 0.02);
      extendFinger(13, 0.18, 0.12, 0.78, 0.08);
      curlFinger(17, 0.42, 0.24);
      break;
    case 'closed_fist':
      curlFinger(5, -0.34, 0.12);
      curlFinger(9, -0.08, 0.06);
      curlFinger(13, 0.18, 0.12);
      curlFinger(17, 0.42, 0.24);
      break;
    case 'peace_sign':
      extendFinger(5, -0.34, 0.12, 1.0, -0.18);
      extendFinger(9, -0.08, 0.06, 1.05, 0.16);
      curlFinger(13, 0.18, 0.12);
      curlFinger(17, 0.42, 0.24);
      break;
    case 'three_fingers':
      extendFinger(5, -0.34, 0.12, 0.98, -0.16);
      extendFinger(9, -0.08, 0.06, 1.05, 0.0);
      extendFinger(13, 0.18, 0.12, 0.95, 0.14);
      curlFinger(17, 0.42, 0.24);
      break;
    case 'thumbs_up':
      pts[3] = p(-0.6, -0.08);
      pts[4] = p(-0.68, -0.58);
      curlFinger(5, -0.34, 0.12);
      curlFinger(9, -0.08, 0.06);
      curlFinger(13, 0.18, 0.12);
      curlFinger(17, 0.42, 0.24);
      break;
    case 'thumbs_down':
      pts[2] = p(-0.52, 0.52);
      pts[3] = p(-0.62, 0.95);
      pts[4] = p(-0.68, 1.42);
      curlFinger(5, -0.34, 0.12);
      curlFinger(9, -0.08, 0.06);
      curlFinger(13, 0.18, 0.12);
      curlFinger(17, 0.42, 0.24);
      break;
  }

  return pts;
}
