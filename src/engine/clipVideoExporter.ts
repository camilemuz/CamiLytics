import { MatchEvent, PITCH_ZONES_CATALOG, getActionLabel } from '../types/events';
import { TelestratorElement } from '../types/telestrator';

export interface ClipExportOptions {
  matchTitle?: string;
  playerLabel?: string;
  jerseyNumber?: number;
  includeOverlay?: boolean;
  onProgress?: (percent: number, statusText: string) => void;
}

function drawTelestratorOnCanvas(
  ctx: CanvasRenderingContext2D,
  elements: TelestratorElement[] | undefined,
  w: number,
  h: number
) {
  if (!elements || elements.length === 0) return;

  for (const el of elements) {
    ctx.save();
    ctx.strokeStyle = el.color || '#00F5D4';
    ctx.fillStyle = el.color || '#00F5D4';
    ctx.lineWidth = Math.max(2.5, (el.strokeWidth || 4) * (w / 1280));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const pts = el.points || [];
    if (pts.length === 0) {
      ctx.restore();
      continue;
    }

    const toX = (nx: number) => nx * w;
    const toY = (ny: number) => ny * h;

    if ((el.type === 'arrow' || el.type === 'curved_arrow') && pts.length >= 2) {
      const start = pts[0];
      const end = pts[pts.length - 1];
      const sx = toX(start.x);
      const sy = toY(start.y);
      const ex = toX(end.x);
      const ey = toY(end.y);

      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      const angle = Math.atan2(ey - sy, ex - sx);
      const headLen = Math.max(12, w * 0.018);
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex - headLen * Math.cos(angle - Math.PI / 6), ey - headLen * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(ex - headLen * Math.cos(angle + Math.PI / 6), ey - headLen * Math.sin(angle + Math.PI / 6));
      ctx.closePath();
      ctx.fill();
    } else if ((el.type === 'spotlight' || el.type === 'zone_circle') && pts.length >= 1) {
      const center = pts[0];
      const cx = toX(center.x);
      const cy = toY(center.y);
      const edge = pts[pts.length - 1];
      const rx =
        pts.length >= 2
          ? Math.max(24, Math.hypot(toX(edge.x) - cx, toY(edge.y) - cy))
          : Math.max(28, w * 0.035);
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, rx * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (el.type === 'zone_rect' && pts.length >= 2) {
      const p0 = pts[0];
      const p1 = pts[pts.length - 1];
      const x = Math.min(toX(p0.x), toX(p1.x));
      const y = Math.min(toY(p0.y), toY(p1.y));
      const rw = Math.abs(toX(p1.x) - toX(p0.x));
      const rh = Math.abs(toY(p1.y) - toY(p0.y));
      ctx.globalAlpha = 0.22;
      ctx.fillRect(x, y, rw, rh);
      ctx.globalAlpha = 0.9;
      ctx.strokeRect(x, y, rw, rh);
    } else if (el.type === 'distance' && pts.length >= 2) {
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(toX(pts[0].x), toY(pts[0].y));
      ctx.lineTo(toX(pts[pts.length - 1].x), toY(pts[pts.length - 1].y));
      ctx.stroke();
    } else if (pts.length >= 2) {
      ctx.beginPath();
      ctx.moveTo(toX(pts[0].x), toY(pts[0].y));
      for (let i = 1; i < pts.length; i++) {
        ctx.lineTo(toX(pts[i].x), toY(pts[i].y));
      }
      ctx.stroke();
    }

    ctx.restore();
  }
}

function drawBroadcastOverlay(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  clip: Pick<MatchEvent, 'type' | 'title' | 'zone' | 'timestamp' | 'primaryPlayerNumber' | 'primaryPlayerName'>,
  options: ClipExportOptions
) {
  const pad = Math.round(w * 0.02);
  const badgeH = Math.round(h * 0.09);
  const y = h - badgeH - pad;

  ctx.save();
  // Bottom tactical lower-third pill
  ctx.fillStyle = 'rgba(2, 6, 23, 0.82)';
  ctx.beginPath();
  ctx.roundRect(pad, y, Math.min(w - pad * 2, w * 0.68), badgeH, 12);
  ctx.fill();

  ctx.strokeStyle = 'rgba(0, 245, 212, 0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const jersey = options.jerseyNumber ?? clip.primaryPlayerNumber;
  let textX = pad + 14;

  if (typeof jersey === 'number' && jersey > 0) {
    const chipW = Math.round(badgeH * 0.95);
    ctx.fillStyle = '#00F5D4';
    ctx.beginPath();
    ctx.roundRect(pad + 8, y + 8, chipW, badgeH - 16, 8);
    ctx.fill();

    ctx.fillStyle = '#020617';
    ctx.font = `900 ${Math.round(badgeH * 0.42)}px Inter, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`#${jersey}`, pad + 8 + chipW / 2, y + badgeH / 2 + 1);
    textX = pad + chipW + 22;
  }

  const mins = Math.floor(clip.timestamp / 60);
  const secs = Math.floor(clip.timestamp % 60);
  const timeStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  const actionLabel = getActionLabel(clip.type);
  const zoneLabel = clip.zone ? PITCH_ZONES_CATALOG[clip.zone]?.shortLabel || clip.zone : '';

  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#F8FAFC';
  ctx.font = `800 ${Math.round(badgeH * 0.34)}px Inter, system-ui, sans-serif`;
  const titleLine = options.playerLabel
    ? `${options.playerLabel} · ${actionLabel}`
    : `${actionLabel}`;
  ctx.fillText(titleLine, textX, y + badgeH * 0.16);

  ctx.fillStyle = '#94A3B8';
  ctx.font = `600 ${Math.round(badgeH * 0.25)}px Inter, system-ui, sans-serif`;
  ctx.fillText(
    `${zoneLabel ? `${zoneLabel} · ` : ''}${timeStr} · ${options.matchTitle || 'CamiLytics AI Pro'}`,
    textX,
    y + badgeH * 0.56
  );

  // Bottom-right semi-transparent CamiLytics logo watermark
  if (cachedWatermarkImg) {
    const logoSize = Math.max(22, Math.round(h * 0.045));
    const textSize = Math.round(h * 0.021);
    ctx.font = `700 ${textSize}px Inter, system-ui, sans-serif`;
    const brandText = 'CamiLytics';
    const textW = ctx.measureText(brandText).width;
    const boxW = logoSize + textW + 22;
    const boxH = logoSize + 10;
    const bx = w - boxW - pad;
    const by = h - boxH - pad;

    ctx.save();
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = 'rgba(6, 10, 19, 0.72)';
    ctx.beginPath();
    ctx.roundRect(bx, by, boxW, boxH, 8);
    ctx.fill();
    ctx.drawImage(cachedWatermarkImg, bx + 6, by + 5, logoSize, logoSize);
    ctx.fillStyle = '#F8FAFC';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(brandText, bx + logoSize + 12, by + boxH / 2);
    ctx.restore();
  } else {
    const wmText = 'CAMILYTICS AI PRO';
    ctx.font = `800 ${Math.round(h * 0.022)}px Inter, system-ui, sans-serif`;
    const wmW = ctx.measureText(wmText).width + 20;
    ctx.fillStyle = 'rgba(2, 6, 23, 0.7)';
    ctx.beginPath();
    ctx.roundRect(w - wmW - pad, pad, wmW, Math.round(h * 0.044), 8);
    ctx.fill();
    ctx.fillStyle = '#00F5D4';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(wmText, w - wmW / 2 - pad, pad + Math.round(h * 0.022));
  }

  ctx.restore();
}

let cachedWatermarkImg: HTMLImageElement | null = null;
function loadBrandWatermark(): Promise<HTMLImageElement | null> {
  if (cachedWatermarkImg) return Promise.resolve(cachedWatermarkImg);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      cachedWatermarkImg = img;
      resolve(img);
    };
    img.onerror = () => resolve(null);
    img.src = '/camilytics-logo.jpg';
  });
}

function selectSupportedMimeType(): string {
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const mime of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) {
      return mime;
    }
  }
  return 'video/webm';
}

function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function sanitizeFileName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_\-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
}

function waitForEvent(el: HTMLVideoElement, eventName: string, timeoutMs = 8000): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const timer = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        cleanup();
        reject(new Error(`Tiempo de espera agotado (${eventName}) al preparar el vídeo.`));
      }
    }, timeoutMs);

    const onEvent = () => {
      if (!settled) {
        settled = true;
        cleanup();
        resolve();
      }
    };

    const onError = () => {
      if (!settled) {
        settled = true;
        cleanup();
        reject(new Error('No se pudo leer el vídeo fuente (verifica que el archivo esté cargado localmente).'));
      }
    };

    const cleanup = () => {
      window.clearTimeout(timer);
      el.removeEventListener(eventName, onEvent);
      el.removeEventListener('error', onError);
    };

    el.addEventListener(eventName, onEvent, { once: true });
    el.addEventListener('error', onError, { once: true });
  });
}

async function prepareHiddenVideo(videoUrl: string): Promise<HTMLVideoElement> {
  const video = document.createElement('video');
  video.crossOrigin = 'anonymous';
  video.muted = true;
  video.playsInline = true;
  video.preload = 'auto';
  video.src = videoUrl;
  video.load();
  await waitForEvent(video, 'loadedmetadata', 10000);
  return video;
}

export async function exportClipsAsVideo(
  videoUrl: string,
  clips: Array<
    Pick<
      MatchEvent,
      | 'id'
      | 'type'
      | 'title'
      | 'timestamp'
      | 'clipStart'
      | 'clipEnd'
      | 'zone'
      | 'primaryPlayerNumber'
      | 'primaryPlayerName'
      | 'telestratorDrawings'
    >
  >,
  options: ClipExportOptions = {}
): Promise<void> {
  if (!videoUrl) {
    throw new Error('Primero carga el vídeo del partido para poder recortar y descargar los clips.');
  }
  if (clips.length === 0) {
    throw new Error('No hay clips seleccionados para exportar.');
  }
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('Tu navegador no soporta grabación de clips MediaRecorder.');
  }

  options.onProgress?.(3, 'Preparando motor de recorte de vídeo...');

  await loadBrandWatermark();
  const video = await prepareHiddenVideo(videoUrl);
  const srcW = video.videoWidth || 1280;
  const srcH = video.videoHeight || 720;
  // Cap output at 1280px wide for smooth real-time mobile & desktop recording
  const scale = srcW > 1280 ? 1280 / srcW : 1;
  const outW = Math.round(srcW * scale);
  const outH = Math.round(srcH * scale);

  const canvas = document.createElement('canvas');
  canvas.width = outW;
  canvas.height = outH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('No se pudo crear el lienzo de exportación.');
  }

  const stream = canvas.captureStream(30);
  const mimeType = selectSupportedMimeType();
  const chunks: Blob[] = [];
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 3_500_000,
  });

  const recordingDone = new Promise<Blob>((resolve, reject) => {
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };
    recorder.onerror = () => reject(new Error('Error durante la codificación del vídeo.'));
    recorder.onstop = () => {
      resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
    };
  });

  const sortedClips = [...clips].sort((a, b) => a.clipStart - b.clipStart);
  const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 99999;

  const totalClipDuration = sortedClips.reduce((acc, c) => {
    const start = Math.max(0, Math.min(duration - 0.5, c.clipStart));
    const end = Math.max(start + 1, Math.min(duration, c.clipEnd));
    return acc + (end - start);
  }, 0);

  let recordedElapsed = 0;
  let recorderStarted = false;

  try {
    for (let i = 0; i < sortedClips.length; i++) {
      const clip = sortedClips[i];
      const start = Math.max(0, Math.min(duration - 1, clip.clipStart));
      const end = Math.max(start + 2, Math.min(duration, clip.clipEnd + 0.35));
      const clipLen = end - start;

      options.onProgress?.(
        Math.min(96, Math.round((recordedElapsed / Math.max(1, totalClipDuration)) * 90) + 5),
        sortedClips.length === 1
          ? `Exportando jugada completa (${Math.round(clipLen)}s): ${getActionLabel(clip.type)}...`
          : `Grabando clip ${i + 1} de ${sortedClips.length} (${getActionLabel(clip.type)})...`
      );

      video.currentTime = start;
      await waitForEvent(video, 'seeked', 8000);
      ctx.drawImage(video, 0, 0, outW, outH);
      await video.play();

      if (!recorderStarted) {
        recorder.start(250);
        recorderStarted = true;
      }

      await new Promise<void>((resolveClip) => {
        let rafId = 0;
        const step = () => {
          const ct = video.currentTime;
          ctx.drawImage(video, 0, 0, outW, outH);

          if (clip.telestratorDrawings && clip.telestratorDrawings.length > 0) {
            drawTelestratorOnCanvas(ctx, clip.telestratorDrawings, outW, outH);
          }

          if (options.includeOverlay !== false) {
            drawBroadcastOverlay(ctx, outW, outH, clip, options);
          }

          const clipProgress = Math.max(0, Math.min(clipLen, ct - start));
          const pct = Math.min(
            97,
            Math.round(((recordedElapsed + clipProgress) / Math.max(1, totalClipDuration)) * 90) + 5
          );
          options.onProgress?.(
            pct,
            sortedClips.length === 1
              ? `Grabando ${getActionLabel(clip.type)} (${Math.round((clipProgress / clipLen) * 100)}%)`
              : `Reel #${options.jerseyNumber ?? ''} · Clip ${i + 1}/${sortedClips.length}`
          );

          if (ct >= end || video.ended) {
            video.pause();
            cancelAnimationFrame(rafId);
            resolveClip();
            return;
          }
          rafId = requestAnimationFrame(step);
        };
        rafId = requestAnimationFrame(step);
      });

      recordedElapsed += clipLen;
    }
  } finally {
    video.pause();
    if (recorder.state === 'recording') {
      try {
        recorder.requestData();
      } catch {
        // ignore if unsupported
      }
      await new Promise((r) => setTimeout(r, 180));
      recorder.stop();
    } else if (recorder.state !== 'inactive') {
      recorder.stop();
    }
    stream.getTracks().forEach((t) => t.stop());
  }

  options.onProgress?.(98, 'Finalizando archivo descargable...');
  const blob = await recordingDone;

  const jerseyPart = options.jerseyNumber ? `Jugador_${options.jerseyNumber}` : 'Clip';
  const fileName =
    sortedClips.length === 1
      ? `${sanitizeFileName(`CamiLytics_${jerseyPart}_${getActionLabel(sortedClips[0].type)}`)}.webm`
      : `${sanitizeFileName(`CamiLytics_Highlight_Reel_${jerseyPart}_${sortedClips.length}clips`)}.webm`;

  triggerBlobDownload(blob, fileName);
  options.onProgress?.(100, '¡Vídeo descargado!');
}
