import { AttackDirection, MatchEvent, MatchEventType, PitchZone } from '../types/events';
import { PlayerStats } from '../types/match';
import { MatchFrame } from '../types/tracking';

export interface PlayerMomentSegment {
  start: number;
  end: number;
  duration: number;
}

export interface PlayerAppearanceSummary {
  playerId: string;
  number: number;
  name: string;
  team: 'home' | 'away';
  ocrVerified?: boolean;
  totalSeconds: number;
  moments: PlayerMomentSegment[];
}

export interface GpuHealthInfo {
  status: string;
  version?: string;
  chunkedUpload?: boolean;
  driveMounted?: boolean;
  tracker?: string;
  gpu: boolean;
  gpuName?: string;
  vramGb?: number;
  model?: string;
  authRequired?: boolean;
}

export interface DriveVideoItem {
  name: string;
  path: string;
  folder: string;
  sizeMb: number;
}

export interface GpuAnalysisResult {
  matchTitle?: string;
  durationSeconds?: number;
  events: MatchEvent[];
  frames: MatchFrame[];
  players: PlayerStats[];
  playerAppearances: PlayerAppearanceSummary[];
  teamStats?: {
    home?: {
      name?: string;
      primaryColor?: string;
      score?: number;
      possessionPercent?: number;
      expectedGoalsXG?: number;
      totalShots?: number;
      shotsOnTarget?: number;
      fouls?: number;
    };
    away?: {
      name?: string;
      primaryColor?: string;
      score?: number;
      possessionPercent?: number;
      expectedGoalsXG?: number;
      totalShots?: number;
      shotsOnTarget?: number;
      fouls?: number;
    };
  };
  meta?: {
    gpu?: boolean;
    gpuName?: string;
    vramGb?: number;
    ocrEnabled?: boolean;
    ocrDetectedPlayers?: number;
    halftimeSwitchSeconds?: number | null;
    exportedFrames?: number;
    model?: string;
  };
  warnings: string[];
}

export function mapGpuEventType(raw: string): MatchEventType {
  const t = String(raw || '').toUpperCase();
  if (t === 'RECOVERY') return 'INTERCEPTION';
  if (t === 'TURNOVER') return 'TURNOVER_LOST';
  if (t === 'CORNER') return 'CORNER_KICK';
  if (t === 'PASS' || t === 'CROSS') return 'GOOD_CROSS';
  const valid: MatchEventType[] = [
    'BAD_PASS',
    'TURNOVER_LOST',
    'BAD_CROSS',
    'BAD_HEADER',
    'LONG_PASS',
    'GOOD_THROUGH_BALL',
    'GOOD_CROSS',
    'FOUL',
    'YELLOW_CARD',
    'RED_CARD',
    'GOAL',
    'SHOT_ON_TARGET',
    'SHOT_OFF_TARGET',
    'CORNER_KICK',
    'OFFSIDE',
    'INTERCEPTION',
    'KEY_PASS',
    'TACTICAL_GAP',
  ];
  return (valid.includes(t as MatchEventType) ? t : 'TACTICAL_GAP') as MatchEventType;
}

export function mapGpuZone(raw?: string): PitchZone | undefined {
  if (!raw) return undefined;
  const z = raw.toLowerCase();
  if (z === 'inicio' || z === 'zona_1') return 'ZONA_1';
  if (z === 'media' || z === 'zona_2') return 'ZONA_2';
  if (z === 'finalizacion' || z === 'zona_3') return 'ZONA_3';
  return undefined;
}

export function mapGpuEventsToMatchEvents(rawEvents: any[]): MatchEvent[] {
  return (rawEvents || []).map((ev, idx) => {
    const ts = Number(ev.timestamp || 0);
    const clipStart = ev.clipStart != null ? Number(ev.clipStart) : Math.max(0, ts - 7);
    const clipEnd = ev.clipEnd != null ? Number(ev.clipEnd) : ts + 9;
    const type = mapGpuEventType(ev.type);
    const zone = mapGpuZone(ev.zone);
    return {
      id: String(ev.id || `gpu_${Date.now()}_${idx}`),
      type,
      title: String(ev.title || `Evento IA (${type})`),
      description: String(ev.description || `Detectado por Servidor GPU (${ev.source || 'YOLO + Zonas'})`),
      timestamp: ts,
      duration: Math.max(6, Math.round(clipEnd - clipStart)),
      clipStart,
      clipEnd,
      team: ev.team === 'away' ? 'away' : 'home',
      primaryPlayerId: String(ev.primaryPlayerId || ''),
      primaryPlayerName: ev.primaryPlayerName ? String(ev.primaryPlayerName) : undefined,
      primaryPlayerNumber:
        ev.primaryPlayerNumber != null && Number.isFinite(Number(ev.primaryPlayerNumber))
          ? Number(ev.primaryPlayerNumber)
          : undefined,
      secondaryPlayerId: ev.secondaryPlayerId ? String(ev.secondaryPlayerId) : undefined,
      pitchPos: {
        x: Number(ev.pitchX ?? ev.pitchPos?.x ?? 52.5),
        y: Number(ev.pitchY ?? ev.pitchPos?.y ?? 34),
      },
      zone,
      severity:
        type === 'GOAL' || type === 'RED_CARD'
          ? 'critical'
          : type === 'TURNOVER_LOST' || type === 'FOUL' || type === 'BAD_CROSS'
          ? 'high'
          : 'medium',
      tags: ['GPU-IA', ev.zone ? String(ev.zone) : 'tactical'],
      aiConfidence: Number(ev.aiConfidence ?? 0.86),
      feedbackStatus: 'pending',
      source: 'video-ai',
    };
  });
}

function mapGpuPlayers(rawPlayers: any[]): PlayerStats[] {
  return (rawPlayers || []).map((p, idx) => ({
    id: String(p.id || `GPU_P${idx + 1}`),
    number: Number(p.number ?? idx + 1),
    name: String(p.name || `Jugador #${p.number ?? idx + 1}`),
    team: p.team === 'away' ? 'away' : 'home',
    role: (['GK', 'DEF', 'MID', 'FWD'].includes(p.role) ? p.role : 'MID') as PlayerStats['role'],
    totalDistanceKm: Number(p.totalDistanceKm ?? 0),
    topSpeedKmh: Number(p.topSpeedKmh ?? 0),
    sprintsCount: Number(p.sprintsCount ?? 0),
    passesCompleted: Number(p.passesCompleted ?? 0),
    passesAttempted: Number(p.passesAttempted ?? 0),
    turnovers: Number(p.turnovers ?? 0),
    interceptions: Number(p.interceptions ?? 0),
    foulsCommitted: Number(p.foulsCommitted ?? 0),
    foulsDrawn: Number(p.foulsDrawn ?? 0),
    shots: Number(p.shots ?? 0),
    goals: Number(p.goals ?? 0),
    rating: Number(p.rating ?? 7.0),
    heatPoints: Array.isArray(p.heatPoints) ? p.heatPoints : [],
  }));
}

export function parseGpuAnalysisJson(raw: any): GpuAnalysisResult {
  const obj = raw && typeof raw === 'object' ? raw : {};
  return {
    matchTitle: obj.matchTitle,
    durationSeconds: obj.durationSeconds,
    events: mapGpuEventsToMatchEvents(obj.events || []),
    frames: Array.isArray(obj.frames) ? (obj.frames as MatchFrame[]) : [],
    players: mapGpuPlayers(obj.players || []),
    playerAppearances: Array.isArray(obj.playerAppearances)
      ? (obj.playerAppearances as PlayerAppearanceSummary[])
      : [],
    teamStats: obj.teamStats,
    meta: obj.meta,
    warnings: Array.isArray(obj.warnings) ? obj.warnings : [],
  };
}

export async function checkGpuServerHealth(baseUrl: string, apiToken?: string): Promise<GpuHealthInfo> {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  const headers: Record<string, string> = {};
  if (apiToken?.trim()) headers['X-API-Key'] = apiToken.trim();
  const res = await fetch(`${clean}/health`, { headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Error HTTP ${res.status}`);
  }
  return data as GpuHealthInfo;
}

export async function listDriveVideos(
  baseUrl: string,
  apiToken?: string
): Promise<{ mounted: boolean; videos: DriveVideoItem[] }> {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  const headers: Record<string, string> = {};
  if (apiToken?.trim()) headers['X-API-Key'] = apiToken.trim();
  const res = await fetch(`${clean}/api/drive/videos`, { headers });
  if (res.status === 404) {
    return { mounted: false, videos: [] };
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.detail || `Error HTTP ${res.status} listando Google Drive.`);
  }
  return {
    mounted: Boolean(data.mounted),
    videos: Array.isArray(data.videos) ? (data.videos as DriveVideoItem[]) : [],
  };
}

function uploadWithProgress(
  url: string,
  formData: FormData,
  headers: Record<string, string>,
  onUploadProgress: (fraction: number) => void
): Promise<any> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', url, true);
    for (const [k, v] of Object.entries(headers)) {
      xhr.setRequestHeader(k, v);
    }
    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        onUploadProgress(evt.loaded / evt.total);
      }
    };
    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(parsed);
        } else {
          reject(new Error(parsed.detail || `Error HTTP ${xhr.status} al subir el vídeo a la GPU.`));
        }
      } catch {
        reject(new Error(`Respuesta inesperada del servidor GPU (HTTP ${xhr.status}).`));
      }
    };
    xhr.onerror = () => {
      reject(
        new Error(
          'No se pudo conectar con la URL de Google Colab. Verifica que la pestaña de Colab siga abierta y ejecutándose.'
        )
      );
    };
    xhr.send(formData);
  });
}

const CHUNK_SIZE_BYTES = 18 * 1024 * 1024; // 18 MB por trozo (siempre bajo el límite de 100 MB de Cloudflare)

async function uploadFileChunked(params: {
  cleanUrl: string;
  headers: Record<string, string>;
  file: Blob;
  fileName: string;
  homeName: string;
  awayName: string;
  homeColor: string;
  awayColor: string;
  attackDirection: AttackDirection;
  maxSeconds?: number;
  onProgress?: (percent: number, message: string) => void;
}): Promise<string> {
  const { cleanUrl, headers, file, fileName } = params;
  const initForm = new FormData();
  initForm.append('filename', fileName || 'partido.mp4');

  const initRes = await fetch(`${cleanUrl}/api/upload/init`, {
    method: 'POST',
    headers,
    body: initForm,
  });

  // Si el Colab aún tiene la versión 2.0 (sin /api/upload/init), usar /api/analyze directo
  if (initRes.status === 404) {
    if (file.size > 90 * 1024 * 1024) {
      throw new Error(
        'Tu servidor de Google Colab tiene la versión anterior y el vídeo pesa más de 90 MB. En Colab ejecuta todas las celdas de nuevo para actualizarlo.'
      );
    }
    const formData = new FormData();
    formData.append('file', file, fileName || 'partido.mp4');
    formData.append('home_name', params.homeName || 'Mi Equipo');
    formData.append('away_name', params.awayName || 'Equipo Rival');
    formData.append('home_color', params.homeColor || '#DC2626');
    formData.append('away_color', params.awayColor || '#38BDF8');
    formData.append('attack_direction', params.attackDirection || 'left-to-right');
    formData.append('enable_ocr', 'true');
    if (params.maxSeconds && params.maxSeconds > 0) {
      formData.append('max_seconds', String(params.maxSeconds));
    }

    const startData = await uploadWithProgress(`${cleanUrl}/api/analyze`, formData, headers, (frac) => {
      const pct = Math.max(2, Math.min(28, Math.round(2 + frac * 26)));
      params.onProgress?.(pct, `Subiendo vídeo a GPU... ${Math.round(frac * 100)}%`);
    });
    if (!startData?.jobId) throw new Error(startData?.detail || 'No se recibió jobId del servidor GPU.');
    return String(startData.jobId);
  }

  const initData = await initRes.json().catch(() => ({}));
  if (!initRes.ok || !initData.uploadId) {
    throw new Error(initData.detail || `Error HTTP ${initRes.status} al iniciar la subida.`);
  }

  const uploadId = String(initData.uploadId);
  const totalBytes = file.size;
  const totalMb = (totalBytes / (1024 * 1024)).toFixed(0);
  const totalChunks = Math.max(1, Math.ceil(totalBytes / CHUNK_SIZE_BYTES));

  for (let i = 0; i < totalChunks; i++) {
    const start = i * CHUNK_SIZE_BYTES;
    const end = Math.min(totalBytes, start + CHUNK_SIZE_BYTES);
    const slice = file.slice(start, end);

    let uploadedOk = false;
    let lastErr: Error | null = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const chunkForm = new FormData();
        chunkForm.append('upload_id', uploadId);
        chunkForm.append('chunk_index', String(i));
        chunkForm.append('chunk', slice, `chunk_${i}.bin`);

        await uploadWithProgress(`${cleanUrl}/api/upload/chunk`, chunkForm, headers, (chunkFrac) => {
          const sentBytes = start + (end - start) * chunkFrac;
          const overallFrac = totalBytes > 0 ? sentBytes / totalBytes : 1;
          const sentMb = (sentBytes / (1024 * 1024)).toFixed(0);
          const pct = Math.max(2, Math.min(28, Math.round(2 + overallFrac * 26)));
          params.onProgress?.(
            pct,
            `Subiendo vídeo a GPU... ${sentMb} MB / ${totalMb} MB (${Math.round(overallFrac * 100)}%)`
          );
        });
        uploadedOk = true;
        break;
      } catch (err) {
        lastErr = err instanceof Error ? err : new Error('Fallo de red subiendo bloque.');
        if (attempt < 2) {
          await new Promise((r) => setTimeout(r, 1500 * (attempt + 1)));
        }
      }
    }
    if (!uploadedOk) {
      throw lastErr || new Error('No se pudo completar la subida del vídeo al servidor GPU.');
    }
  }

  params.onProgress?.(29, 'Vídeo subido al 100%. Arrancando YOLOv8 en GPU...');

  const finishForm = new FormData();
  finishForm.append('upload_id', uploadId);
  finishForm.append('home_name', params.homeName || 'Mi Equipo');
  finishForm.append('away_name', params.awayName || 'Equipo Rival');
  finishForm.append('home_color', params.homeColor || '#DC2626');
  finishForm.append('away_color', params.awayColor || '#38BDF8');
  finishForm.append('attack_direction', params.attackDirection || 'left-to-right');
  finishForm.append('enable_ocr', 'true');
  if (params.maxSeconds && params.maxSeconds > 0) {
    finishForm.append('max_seconds', String(params.maxSeconds));
  }

  const finRes = await fetch(`${cleanUrl}/api/upload/finish`, {
    method: 'POST',
    headers,
    body: finishForm,
  });
  const finData = await finRes.json().catch(() => ({}));
  if (!finRes.ok || !finData.jobId) {
    throw new Error(finData.detail || `Error HTTP ${finRes.status} al iniciar el motor GPU.`);
  }
  return String(finData.jobId);
}

async function pollGpuJob(
  cleanUrl: string,
  jobId: string,
  headers: Record<string, string>,
  basePct: number,
  onProgress?: (percent: number, message: string) => void
): Promise<GpuAnalysisResult> {
  let consecutiveFailures = 0;
  while (true) {
    await new Promise((r) => setTimeout(r, 2000));
    let job: any;
    try {
      const pollRes = await fetch(`${cleanUrl}/api/jobs/${jobId}`, { headers });
      job = await pollRes.json().catch(() => ({}));
      if (!pollRes.ok) {
        throw new Error(job.detail || `Error HTTP ${pollRes.status} consultando el estado.`);
      }
      consecutiveFailures = 0;
    } catch (err) {
      consecutiveFailures += 1;
      if (consecutiveFailures >= 5) {
        throw err instanceof Error ? err : new Error('Se perdió la conexión con el servidor GPU.');
      }
      continue;
    }

    const span = 100 - basePct;
    const gpuPct = Math.round(basePct + Math.max(0, Math.min(1, Number(job.progress || 0))) * span);
    onProgress?.(Math.min(99, gpuPct), job.message || 'Procesando partido en GPU...');

    if (job.status === 'done') {
      const raw = job.result || {};
      onProgress?.(100, '¡Análisis GPU completado!');
      return {
        matchTitle: raw.matchTitle,
        durationSeconds: raw.durationSeconds,
        events: mapGpuEventsToMatchEvents(raw.events || []),
        frames: Array.isArray(raw.frames) ? (raw.frames as MatchFrame[]) : [],
        players: mapGpuPlayers(raw.players || []),
        playerAppearances: Array.isArray(raw.playerAppearances)
          ? (raw.playerAppearances as PlayerAppearanceSummary[])
          : [],
        teamStats: raw.teamStats,
        meta: raw.meta,
        warnings: Array.isArray(raw.warnings) ? raw.warnings : [],
      };
    }

    if (job.status === 'error') {
      throw new Error(job.error || 'El motor GPU devolvió un error al procesar el vídeo.');
    }
  }
}

export async function runGpuDriveAnalysis(params: {
  drivePath: string;
  baseUrl: string;
  apiToken?: string;
  homeName: string;
  awayName: string;
  homeColor: string;
  awayColor: string;
  attackDirection: AttackDirection;
  maxSeconds?: number;
  onProgress?: (percent: number, message: string) => void;
}): Promise<GpuAnalysisResult> {
  const cleanUrl = params.baseUrl.trim().replace(/\/+$/, '');
  if (!cleanUrl) {
    throw new Error('Debes pegar la URL del servidor GPU de Google Colab.');
  }
  const headers: Record<string, string> = {};
  if (params.apiToken?.trim()) headers['X-API-Key'] = params.apiToken.trim();

  params.onProgress?.(3, 'Abriendo vídeo directo desde Google Drive en Tesla T4 (0s de subida)...');

  const form = new FormData();
  form.append('video_path', params.drivePath);
  form.append('home_name', params.homeName || 'Mi Equipo');
  form.append('away_name', params.awayName || 'Equipo Rival');
  form.append('home_color', params.homeColor || '#DC2626');
  form.append('away_color', params.awayColor || '#38BDF8');
  form.append('attack_direction', params.attackDirection || 'left-to-right');
  form.append('enable_ocr', 'true');
  if (params.maxSeconds && params.maxSeconds > 0) {
    form.append('max_seconds', String(params.maxSeconds));
  }

  const res = await fetch(`${cleanUrl}/api/analyze-local`, {
    method: 'POST',
    headers,
    body: form,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.jobId) {
    throw new Error(data.detail || `Error HTTP ${res.status} al abrir vídeo desde Google Drive.`);
  }

  params.onProgress?.(5, 'Vídeo abierto desde Drive. Analizando en Tesla T4...');
  return pollGpuJob(cleanUrl, String(data.jobId), headers, 5, params.onProgress);
}

export async function runGpuMatchAnalysis(params: {
  file: Blob;
  fileName: string;
  baseUrl: string;
  apiToken?: string;
  homeName: string;
  awayName: string;
  homeColor: string;
  awayColor: string;
  attackDirection: AttackDirection;
  maxSeconds?: number;
  onProgress?: (percent: number, message: string) => void;
}): Promise<GpuAnalysisResult> {
  const cleanUrl = params.baseUrl.trim().replace(/\/+$/, '');
  if (!cleanUrl) {
    throw new Error('Debes pegar la URL del servidor GPU de Google Colab.');
  }

  const headers: Record<string, string> = {};
  if (params.apiToken?.trim()) headers['X-API-Key'] = params.apiToken.trim();

  params.onProgress?.(2, 'Conectando y preparando subida al servidor GPU (Google Colab)...');

  const jobId = await uploadFileChunked({
    cleanUrl,
    headers,
    file: params.file,
    fileName: params.fileName,
    homeName: params.homeName,
    awayName: params.awayName,
    homeColor: params.homeColor,
    awayColor: params.awayColor,
    attackDirection: params.attackDirection,
    maxSeconds: params.maxSeconds,
    onProgress: params.onProgress,
  });

  params.onProgress?.(30, 'Vídeo recibido en GPU. Cargando YOLOv8 + Tracker...');
  return pollGpuJob(cleanUrl, jobId, headers, 30, params.onProgress);
}
