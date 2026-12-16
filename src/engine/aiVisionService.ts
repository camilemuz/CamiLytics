import {
  AttackDirection,
  CameraViewportEstimate,
  MatchEvent,
  MatchEventType,
  PitchZone,
  PITCH_ZONES_CATALOG,
  getActionLabel,
} from '../types/events';
import { AITrainingProfile } from './aiTrainingStore';

export interface CapturedFrame {
  timestamp: number;
  imageBase64: string;
  mimeType: string;
}

export interface PreviousCameraContext {
  lastZone: PitchZone;
  lastBallX: number;
  lastLandmark: string;
  secondsSinceLast: number;
}

export interface SequenceAnalysisResult {
  currentZone: PitchZone;
  zoneReasoning: string;
  ballPitchX: number;
  ballPitchY: number;
  cameraViewport: CameraViewportEstimate;
  detectedAttackDirection?: AttackDirection;
  halftimeSideSwitch?: boolean;
  events: MatchEvent[];
}

interface RawDetection {
  actionType: MatchEventType;
  zone: PitchZone;
  timestamp: number;
  title: string;
  description: string;
  team: 'home' | 'away';
  playerNumber?: number;
  confidence: number;
  pitchX: number;
  pitchY: number;
  severity: 'low' | 'medium' | 'high' | 'critical';
  tags?: string[];
  coachTip?: string;
}

/**
 * Captura un fotograma JPEG comprimido (640px ancho máx) desde un <video> o <canvas>
 * para enviarlo de forma eficiente al motor de visión multimodal.
 */
export function captureFrameFromSource(
  source: HTMLVideoElement | HTMLCanvasElement,
  timestamp: number,
  maxWidth = 640,
  quality = 0.72
): CapturedFrame | null {
  const srcWidth =
    source instanceof HTMLVideoElement ? source.videoWidth : source.width;
  const srcHeight =
    source instanceof HTMLVideoElement ? source.videoHeight : source.height;

  if (!srcWidth || !srcHeight) return null;

  const scale = Math.min(1, maxWidth / srcWidth);
  const targetW = Math.max(160, Math.round(srcWidth * scale));
  const targetH = Math.max(90, Math.round(srcHeight * scale));

  const offscreen = document.createElement('canvas');
  offscreen.width = targetW;
  offscreen.height = targetH;
  const ctx = offscreen.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(source, 0, 0, targetW, targetH);
  const imageBase64 = offscreen.toDataURL('image/jpeg', quality);
  return {
    timestamp,
    imageBase64,
    mimeType: 'image/jpeg',
  };
}

/**
 * Extrae una ráfaga de fotogramas secuenciales de un video HTML5 en una ventana de tiempo [startSec, endSec]
 * usando un elemento <video> oculto independiente para no interferir con la reproducción del usuario.
 */
export async function extractVideoWindowFrames(
  videoUrl: string,
  startSec: number,
  endSec: number,
  frameCount = 4
): Promise<CapturedFrame[]> {
  return new Promise((resolve, reject) => {
    const tempVideo = document.createElement('video');
    tempVideo.src = videoUrl;
    tempVideo.muted = true;
    tempVideo.playsInline = true;
    tempVideo.crossOrigin = 'anonymous';
    tempVideo.preload = 'auto';

    const cleanup = () => {
      tempVideo.pause();
      tempVideo.removeAttribute('src');
      tempVideo.load();
    };

    tempVideo.onerror = () => {
      cleanup();
      reject(new Error('No se pudieron extraer fotogramas del vídeo.'));
    };

    tempVideo.onloadedmetadata = async () => {
      try {
        const dur = tempVideo.duration || endSec;
        const safeStart = Math.max(0, Math.min(startSec, Math.max(0, dur - 0.5)));
        const safeEnd = Math.max(safeStart + 0.4, Math.min(endSec, dur));
        const count = Math.max(2, Math.min(6, frameCount));
        const step = (safeEnd - safeStart) / (count - 1);

        const frames: CapturedFrame[] = [];

        for (let i = 0; i < count; i++) {
          const targetT = Math.min(dur - 0.05, safeStart + step * i);
          await seekVideoTo(tempVideo, targetT);
          const cap = captureFrameFromSource(tempVideo, targetT, 640, 0.72);
          if (cap) frames.push(cap);
        }

        cleanup();
        resolve(frames);
      } catch (err) {
        cleanup();
        reject(err);
      }
    };
  });
}

function seekVideoTo(video: HTMLVideoElement, timeSec: number): Promise<void> {
  return new Promise((resolve) => {
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      video.removeEventListener('seeked', done);
      resolve();
    };
    video.addEventListener('seeked', done, { once: true });
    video.currentTime = Math.max(0, timeSec);
    setTimeout(done, 700);
  });
}

/**
 * Envía una secuencia temporal de fotogramas + contexto de cámara móvil + memoria de entrenamiento al servidor.
 */
const BACKEND_API_URL =
  import.meta.env.VITE_BACKEND_URL || 'https://camilytics.onrender.com';

export async function analyzeFrameSequenceWithAI(params: {
  frames: CapturedFrame[];
  mode: 'video' | 'live';
  trainingProfile: AITrainingProfile;
  previousContext?: PreviousCameraContext | null;
  teamContext: {
    homeName: string;
    homeColor: string;
    awayName: string;
    awayColor: string;
  };
}): Promise<SequenceAnalysisResult> {
  const { frames, mode, trainingProfile, previousContext = null, teamContext } = params;

  const payload = JSON.stringify({
    frames,
    mode,
    cameraMode: trainingProfile.cameraMode,
    attackDirection: trainingProfile.attackDirection,
    previousContext,
    sensitivity: trainingProfile.sensitivity,
    teamContext,
    customDefinitions: trainingProfile.customDefinitions,
    trainingExamples: trainingProfile.examples.slice(0, 12).map((ex) => ({
      id: ex.id,
      label: ex.label,
      zone: ex.zone,
      feedbackType: ex.feedbackType,
      originalPrediction: ex.originalPrediction,
      coachNote: ex.coachNote,
      imageBase64: ex.imageBase64,
    })),
  });

  let response: Response | null = null;
  let lastFetchErr: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      response = await fetch(`${BACKEND_API_URL}/api/ai/analyze-sequence`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      });
      break;
    } catch (err) {
      lastFetchErr = err;
      if (attempt === 0) {
        await new Promise((r) => setTimeout(r, 4000));
      }
    }
  }

  if (!response) {
    const rawMsg = lastFetchErr instanceof Error ? lastFetchErr.message : '';
    throw new Error(
      `El servidor IA en Render se está despertando o actualizando (${rawMsg || 'sin conexión'}). Espera 15 segundos y vuelve a pulsar Analizar.`
    );
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('El servidor IA está iniciándose o devolvió un formato inesperado. Intenta de nuevo en 15 segundos.');
  }

  if (!response.ok) {
    const errBody = await response.json().catch(() => ({}));
    throw new Error(errBody.error || `Error del servidor IA (${response.status})`);
  }

  const data = (await response.json()) as {
    currentZone: PitchZone;
    zoneConfidence?: number;
    detectedLandmark?: string;
    cameraPan?: 'left' | 'right' | 'static' | 'zoom-in';
    viewportStartX?: number;
    viewportEndX?: number;
    zoneReasoning: string;
    ballPitchX: number;
    ballPitchY: number;
    detectedAttackDirection?: AttackDirection;
    halftimeSideSwitch?: boolean;
    detections: RawDetection[];
  };

  const midFrameThumb = frames[Math.floor(frames.length / 2)]?.imageBase64;
  const baseTimestamp = frames[Math.floor(frames.length / 2)]?.timestamp ?? 0;

  const rawStart = Math.max(0, Math.min(100, Number(data.viewportStartX ?? 0)));
  const rawEnd = Math.max(rawStart + 10, Math.min(105, Number(data.viewportEndX ?? 105)));

  const cameraViewport: CameraViewportEstimate = {
    xStartMeters: rawStart,
    xEndMeters: rawEnd,
    detectedLandmark: data.detectedLandmark || 'Referencia de campo detectada',
    panDirection: data.cameraPan || 'static',
    zoneConfidence: Math.max(0, Math.min(1, Number(data.zoneConfidence ?? 0.8))),
  };

  const events: MatchEvent[] = (data.detections || []).map((d, idx) => {
    const ts = typeof d.timestamp === 'number' && !Number.isNaN(d.timestamp) ? d.timestamp : baseTimestamp;
    const zoneInfo = PITCH_ZONES_CATALOG[d.zone] || PITCH_ZONES_CATALOG.ZONA_2;
    const actionLabel = getActionLabel(d.actionType);
    const mergedTags = Array.from(
      new Set([actionLabel, zoneInfo.shortLabel, ...(d.tags || [])])
    ).slice(0, 5);

    return {
      id: `ai-${mode}-${Date.now()}-${idx}`,
      type: d.actionType,
      title: d.title || `${actionLabel} en ${zoneInfo.label}`,
      description: d.description || `Acción detectada en ${zoneInfo.label}.`,
      timestamp: ts,
      duration: 16,
      clipStart: Math.max(0, ts - 7),
      clipEnd: ts + 9,
      team: d.team === 'away' ? 'away' : 'home',
      primaryPlayerId: d.playerNumber ? `P${d.playerNumber}` : '',
      primaryPlayerNumber: d.playerNumber,
      primaryPlayerName: d.playerNumber ? `Jugador #${d.playerNumber}` : undefined,
      pitchPos: {
        x: Math.max(0, Math.min(105, Number(d.pitchX) || 52.5)),
        y: Math.max(0, Math.min(68, Number(d.pitchY) || 34)),
      },
      zone: d.zone,
      severity: d.severity || 'medium',
      tags: mergedTags,
      aiConfidence: Math.max(0, Math.min(1, Number(d.confidence) || 0.75)),
      videoThumbnail: midFrameThumb,
      coachTip: d.coachTip,
      feedbackStatus: 'pending',
      source: mode === 'live' ? 'live-ai' : 'video-ai',
    };
  });

  return {
    currentZone: data.currentZone || 'ZONA_2',
    zoneReasoning: data.zoneReasoning || '',
    ballPitchX: Math.max(0, Math.min(105, Number(data.ballPitchX) || 52.5)),
    ballPitchY: Math.max(0, Math.min(68, Number(data.ballPitchY) || 34)),
    cameraViewport,
    detectedAttackDirection: data.detectedAttackDirection,
    halftimeSideSwitch: Boolean(data.halftimeSideSwitch),
    events,
  };
}
