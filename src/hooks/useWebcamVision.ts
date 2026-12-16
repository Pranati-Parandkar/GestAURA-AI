import { useCallback, useEffect, useRef, useState } from 'react';
import { FaceDetector, FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { classifyHandLandmarks } from '../services/gestureClassifier';
import type {
  AppSettings,
  CameraResolution,
  CameraStatus,
  DetectedGestureState,
  FaceDetectionBox,
  NormalizedLandmark,
  VisionEngineStatus,
} from '../types/gesture';

const MEDIAPIPE_WASM_URL =
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm';
const HAND_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task';
const FACE_MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';

const HAND_CONNECTIONS: Array<[number, number]> = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const FINGERTIP_INDICES = new Set([4, 8, 12, 16, 20]);

function getResolutionConstraints(res: CameraResolution): { width: number; height: number } {
  switch (res) {
    case '1080p':
      return { width: 1920, height: 1080 };
    case '480p':
      return { width: 640, height: 480 };
    case '720p':
    default:
      return { width: 1280, height: 720 };
  }
}

export interface CameraDeviceOption {
  deviceId: string;
  label: string;
}

export function useWebcamVision(
  settings: AppSettings,
  onDetection: (state: DetectedGestureState) => void,
  paused = false
) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const handLandmarkerRef = useRef<HandLandmarker | null>(null);
  const faceDetectorRef = useRef<FaceDetector | null>(null);
  const rafRef = useRef<number | null>(null);
  const smoothedCursorRef = useRef<{ x: number; y: number } | null>(null);
  const lastFrameTimeRef = useRef<number>(-1);
  const cameraRequestIdRef = useRef<number>(0);
  const settingsRef = useRef(settings);
  const onDetectionRef = useRef(onDetection);
  const pausedRef = useRef(paused);

  const [cameraStatus, setCameraStatus] = useState<CameraStatus>('off');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [visionStatus, setVisionStatus] = useState<VisionEngineStatus>('idle');
  const [visionMessage, setVisionMessage] = useState<string | null>(null);
  const [devices, setDevices] = useState<CameraDeviceOption[]>([]);
  const [activeResolution, setActiveResolution] = useState<string>('—');
  const [measuredFps, setMeasuredFps] = useState<number>(0);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  useEffect(() => {
    onDetectionRef.current = onDetection;
  }, [onDetection]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const all = await navigator.mediaDevices.enumerateDevices();
      const videoInputs = all
        .filter((d) => d.kind === 'videoinput')
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Camera ${idx + 1}`,
        }));
      setDevices(videoInputs);
    } catch {
      // Device enumeration can be restricted before permission
    }
  }, []);

  useEffect(() => {
    void refreshDevices();
  }, [refreshDevices]);

  const ensureVisionModels = useCallback(async () => {
    if (handLandmarkerRef.current) {
      setVisionStatus('ready');
      return;
    }
    setVisionStatus('loading');
    setVisionMessage('Loading MediaPipe hand & face vision models...');

    try {
      const vision = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_URL);

      let handLandmarker: HandLandmarker;
      try {
        handLandmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence: 0.55,
          minTrackingConfidence: 0.55,
        });
      } catch {
        // Fallback to CPU delegate when GPU delegate is unsupported
        handLandmarker = await HandLandmarker.createFromOptions(vision, {
          baseOptions: { modelAssetPath: HAND_MODEL_URL, delegate: 'CPU' },
          runningMode: 'VIDEO',
          numHands: 1,
          minHandDetectionConfidence: 0.55,
          minHandPresenceConfidence: 0.55,
          minTrackingConfidence: 0.55,
        });
      }
      handLandmarkerRef.current = handLandmarker;

      try {
        faceDetectorRef.current = await FaceDetector.createFromOptions(vision, {
          baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: 'GPU' },
          runningMode: 'VIDEO',
          minDetectionConfidence: 0.55,
        });
      } catch {
        try {
          faceDetectorRef.current = await FaceDetector.createFromOptions(vision, {
            baseOptions: { modelAssetPath: FACE_MODEL_URL, delegate: 'CPU' },
            runningMode: 'VIDEO',
            minDetectionConfidence: 0.55,
          });
        } catch {
          faceDetectorRef.current = null;
        }
      }

      setVisionStatus('ready');
      setVisionMessage(null);
    } catch (err) {
      setVisionStatus('unavailable');
      setVisionMessage(
        err instanceof Error
          ? `MediaPipe model load failed (${err.message}). Camera preview remains active.`
          : 'Vision models unavailable offline. Connect Python backend or use Gesture Test Pad.'
      );
    }
  }, []);

  const drawOverlay = useCallback(
    (
      ctx: CanvasRenderingContext2D,
      width: number,
      height: number,
      landmarks: NormalizedLandmark[] | null,
      faceBox: FaceDetectionBox | null,
      mirror: boolean,
      showLandmarks: boolean,
      showFace: boolean,
      gestureLabel: string
    ) => {
      ctx.clearRect(0, 0, width, height);

      const mapX = (nx: number) => (mirror ? (1 - nx) * width : nx * width);
      const mapY = (ny: number) => ny * height;

      if (showFace && faceBox) {
        const fx = mirror
          ? (1 - (faceBox.originX + faceBox.width)) * width
          : faceBox.originX * width;
        const fy = faceBox.originY * height;
        const fw = faceBox.width * width;
        const fh = faceBox.height * height;

        ctx.save();
        // Rounded cartoon doodle frame around face
        ctx.strokeStyle = '#2D2235';
        ctx.lineWidth = 4.5;
        ctx.setLineDash([10, 7]);
        ctx.beginPath();
        ctx.roundRect(fx, fy, fw, fh, 18);
        ctx.stroke();

        ctx.strokeStyle = '#F0C419';
        ctx.lineWidth = 2.8;
        ctx.beginPath();
        ctx.roundRect(fx, fy, fw, fh, 18);
        ctx.stroke();

        ctx.setLineDash([]);
        ctx.fillStyle = '#F0C419';
        ctx.strokeStyle = '#1E1726';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(fx, Math.max(6, fy - 28), 110, 22, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#1E1726';
        ctx.font = '700 11px "JetBrains Mono", monospace';
        ctx.fillText(`Face ${Math.round(faceBox.score * 100)}%`, fx + 8, Math.max(21, fy - 13));
        ctx.restore();
      }

      if (showLandmarks && landmarks && landmarks.length >= 21) {
        ctx.save();
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';

        // Chunky ink outline pass for cartoon hand bones
        ctx.strokeStyle = '#1E1726';
        ctx.lineWidth = 7;
        for (const [startIdx, endIdx] of HAND_CONNECTIONS) {
          const a = landmarks[startIdx];
          const b = landmarks[endIdx];
          ctx.beginPath();
          ctx.moveTo(mapX(a.x), mapY(a.y));
          ctx.lineTo(mapX(b.x), mapY(b.y));
          ctx.stroke();
        }

        // Vibrant 4-palette bone fill pass
        const gradient = ctx.createLinearGradient(0, 0, width, height);
        gradient.addColorStop(0, '#CE267D');
        gradient.addColorStop(0.5, '#F0C419');
        gradient.addColorStop(1, '#D5E03B');

        ctx.strokeStyle = gradient;
        ctx.lineWidth = 3.5;
        for (const [startIdx, endIdx] of HAND_CONNECTIONS) {
          const a = landmarks[startIdx];
          const b = landmarks[endIdx];
          ctx.beginPath();
          ctx.moveTo(mapX(a.x), mapY(a.y));
          ctx.lineTo(mapX(b.x), mapY(b.y));
          ctx.stroke();
        }

        // Pinch vector line between thumb tip (4) and index tip (8)
        const thumbTip = landmarks[4];
        const indexTip = landmarks[8];
        ctx.beginPath();
        ctx.setLineDash([5, 5]);
        ctx.strokeStyle = gestureLabel === 'pinch' ? '#D5E03B' : '#358FC9';
        ctx.lineWidth = gestureLabel === 'pinch' ? 3.5 : 2.2;
        ctx.moveTo(mapX(thumbTip.x), mapY(thumbTip.y));
        ctx.lineTo(mapX(indexTip.x), mapY(indexTip.y));
        ctx.stroke();
        ctx.setLineDash([]);

        // Draw 21 chunky cartoon joints
        landmarks.forEach((pt, idx) => {
          const px = mapX(pt.x);
          const py = mapY(pt.y);
          const isTip = FINGERTIP_INDICES.has(idx);

          ctx.beginPath();
          ctx.arc(px, py, isTip ? 7.2 : 5, 0, Math.PI * 2);
          ctx.fillStyle = isTip ? '#EC9C1F' : '#D5E03B';
          ctx.fill();
          ctx.lineWidth = 2.2;
          ctx.strokeStyle = '#1E1726';
          ctx.stroke();

          if (isTip) {
            ctx.beginPath();
            ctx.arc(px - 1.6, py - 1.6, 1.8, 0, Math.PI * 2);
            ctx.fillStyle = '#FFFFFF';
            ctx.fill();
          }
        });

        ctx.restore();
      }
    },
    []
  );

  const stopCamera = useCallback(() => {
    cameraRequestIdRef.current += 1;
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      ctx?.clearRect(0, 0, canvasRef.current.width, canvasRef.current.height);
    }
    lastFrameTimeRef.current = -1;
    smoothedCursorRef.current = null;
    setCameraStatus('off');
    setActiveResolution('—');
    setMeasuredFps(0);
    onDetectionRef.current({
      gesture: 'none',
      confidence: 0,
      handedness: 'Unknown',
      cursorNormalized: null,
      pinchDistance: null,
      landmarks: null,
      faceBox: null,
      source: 'webcam_mediapipe',
      timestamp: Date.now(),
    });
  }, []);

  const startCamera = useCallback(
    async (overrideSettings?: Partial<AppSettings>) => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraStatus('error');
        setCameraError('This browser does not support webcam access (getUserMedia).');
        return;
      }

      stopCamera();
      const requestId = ++cameraRequestIdRef.current;
      const effectiveSettings = { ...settingsRef.current, ...overrideSettings };

      setCameraStatus('requesting');
      setCameraError(null);

      const { width, height } = getResolutionConstraints(effectiveSettings.cameraResolution);
      const constraints: MediaStreamConstraints = {
        audio: false,
        video: {
          width: { ideal: width },
          height: { ideal: height },
          frameRate: { ideal: effectiveSettings.cameraFps },
          ...(effectiveSettings.selectedDeviceId
            ? { deviceId: { exact: effectiveSettings.selectedDeviceId } }
            : { facingMode: 'user' }),
        },
      };

      try {
        const stream = await navigator.mediaDevices.getUserMedia(constraints);

        // Guard against Stop Camera clicked while permission prompt was open
        if (requestId !== cameraRequestIdRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;

        const video = videoRef.current;
        if (!video) return;

        video.srcObject = stream;
        await video.play();

        if (requestId !== cameraRequestIdRef.current) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        const track = stream.getVideoTracks()[0];
        const trackSettings = track?.getSettings();
        if (trackSettings?.width && trackSettings?.height) {
          setActiveResolution(`${trackSettings.width}×${trackSettings.height}`);
        } else {
          setActiveResolution(`${width}×${height}`);
        }

        setCameraStatus('active');
        void refreshDevices();
        void ensureVisionModels();

        let frameCounter = 0;
        let fpsWindowStart = performance.now();

        const processLoop = () => {
          const currentVideo = videoRef.current;
          const canvas = canvasRef.current;
          if (!currentVideo || !streamRef.current || requestId !== cameraRequestIdRef.current) return;

          const now = performance.now();
          frameCounter += 1;
          if (now - fpsWindowStart >= 1000) {
            setMeasuredFps(frameCounter);
            frameCounter = 0;
            fpsWindowStart = now;
          }

          if (
            !pausedRef.current &&
            canvas &&
            currentVideo.readyState >= 2 &&
            currentVideo.videoWidth > 0 &&
            currentVideo.videoHeight > 0
          ) {
            if (
              canvas.width !== currentVideo.videoWidth ||
              canvas.height !== currentVideo.videoHeight
            ) {
              canvas.width = currentVideo.videoWidth;
              canvas.height = currentVideo.videoHeight;
            }

            const ctx = canvas.getContext('2d');
            let detectedLandmarks: NormalizedLandmark[] | null = null;
            let detectedFaceBox: FaceDetectionBox | null = null;
            let handedness: 'Left' | 'Right' | 'Unknown' = 'Unknown';
            let gesture = 'none' as DetectedGestureState['gesture'];
            let confidence = 0;
            let pinchDistance: number | null = null;
            let cursorNormalized: { x: number; y: number } | null = null;

            if (currentVideo.currentTime !== lastFrameTimeRef.current) {
              lastFrameTimeRef.current = currentVideo.currentTime;
              const ts = Math.round(now);

              if (handLandmarkerRef.current) {
                try {
                  const handResult = handLandmarkerRef.current.detectForVideo(currentVideo, ts);
                  if (handResult.landmarks && handResult.landmarks.length > 0) {
                    detectedLandmarks = handResult.landmarks[0].map((lm) => ({
                      x: lm.x,
                      y: lm.y,
                      z: lm.z ?? 0,
                    }));
                    const handCat = handResult.handednesses?.[0]?.[0];
                    if (handCat?.categoryName === 'Left' || handCat?.categoryName === 'Right') {
                      handedness = handCat.categoryName;
                    }
                    const baseScore = handCat?.score ?? 0.9;
                    const classified = classifyHandLandmarks(detectedLandmarks, baseScore);
                    gesture = classified.gesture;
                    confidence = classified.confidence;
                    pinchDistance = classified.pinchDistance;

                    const rawX = settingsRef.current.mirrorFeed
                      ? 1 - classified.cursorRaw.x
                      : classified.cursorRaw.x;
                    const rawY = classified.cursorRaw.y;

                    const alpha = Math.min(
                      0.65,
                      Math.max(0.18, settingsRef.current.cursorSensitivity * 0.28)
                    );
                    const prev = smoothedCursorRef.current;
                    const nextCursor = prev
                      ? {
                          x: Number((prev.x + (rawX - prev.x) * alpha).toFixed(4)),
                          y: Number((prev.y + (rawY - prev.y) * alpha).toFixed(4)),
                        }
                      : {
                          x: Number(rawX.toFixed(4)),
                          y: Number(rawY.toFixed(4)),
                        };
                    smoothedCursorRef.current = nextCursor;
                    cursorNormalized = nextCursor;
                  }
                } catch {
                  // Skip transient frame error
                }
              }

              if (faceDetectorRef.current && settingsRef.current.showFaceTracking) {
                try {
                  const faceResult = faceDetectorRef.current.detectForVideo(currentVideo, ts);
                  const firstFace = faceResult.detections?.[0];
                  if (firstFace?.boundingBox) {
                    detectedFaceBox = {
                      originX: firstFace.boundingBox.originX / currentVideo.videoWidth,
                      originY: firstFace.boundingBox.originY / currentVideo.videoHeight,
                      width: firstFace.boundingBox.width / currentVideo.videoWidth,
                      height: firstFace.boundingBox.height / currentVideo.videoHeight,
                      score: firstFace.categories?.[0]?.score ?? 0.9,
                    };
                  }
                } catch {
                  // Skip transient frame error
                }
              }

              if (ctx) {
                drawOverlay(
                  ctx,
                  canvas.width,
                  canvas.height,
                  detectedLandmarks,
                  detectedFaceBox,
                  settingsRef.current.mirrorFeed,
                  settingsRef.current.showLandmarks,
                  settingsRef.current.showFaceTracking,
                  gesture
                );
              }

              onDetectionRef.current({
                gesture,
                confidence,
                handedness,
                cursorNormalized,
                pinchDistance,
                landmarks: detectedLandmarks,
                faceBox: detectedFaceBox,
                source: 'webcam_mediapipe',
                timestamp: Date.now(),
              });
            }
          }

          rafRef.current = requestAnimationFrame(processLoop);
        };

        rafRef.current = requestAnimationFrame(processLoop);
      } catch (err) {
        if (requestId !== cameraRequestIdRef.current) return;
        setCameraStatus('error');
        if (err instanceof DOMException && err.name === 'NotAllowedError') {
          setCameraError(
            'Webcam permission was denied. Allow camera access in your browser bar to stream live video.'
          );
        } else if (err instanceof DOMException && err.name === 'NotFoundError') {
          setCameraError(
            'No physical webcam detected. Connect a camera or use the Gesture Test Pad / Python WebSocket stream.'
          );
        } else {
          setCameraError(err instanceof Error ? err.message : 'Unable to start webcam stream.');
        }
      }
    },
    [drawOverlay, ensureVisionModels, refreshDevices, stopCamera]
  );

  useEffect(() => {
    return () => {
      stopCamera();
      handLandmarkerRef.current?.close();
      faceDetectorRef.current?.close();
    };
  }, [stopCamera]);

  return {
    videoRef,
    canvasRef,
    cameraStatus,
    cameraError,
    visionStatus,
    visionMessage,
    devices,
    activeResolution,
    measuredFps,
    startCamera,
    stopCamera,
    refreshDevices,
  };
}
