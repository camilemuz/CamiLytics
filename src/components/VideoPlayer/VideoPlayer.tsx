import React, { useRef, useEffect, useState, useCallback } from 'react';
import { MatchFrame } from '../../types/tracking';
import { TelestratorElement, TelestratorTool, Point2D } from '../../types/telestrator';
import {
  AttackDirection,
  CameraMode,
  CameraViewportEstimate,
  PitchZone,
  PITCH_ZONES_CATALOG,
} from '../../types/events';
import { TrackingEngine } from '../../engine/trackingEngine';
import { TelestratorEngine } from '../../engine/telestratorEngine';
import { HomographyEngine } from '../../engine/homographyEngine';
import { Maximize2, Minimize2, ZoomIn, ZoomOut, RotateCcw, Sparkles, Radio, Video as VideoIcon, Compass, Focus, PauseCircle, ListVideo } from 'lucide-react';

export type MediaSourceMode = 'demo' | 'video' | 'live';

export interface LiveDetectionBanner {
  title: string;
  zone: PitchZone;
  confidence: number;
  polarity: 'positive' | 'negative' | 'neutral';
  coachTip?: string;
}

interface VideoPlayerProps {
  currentFrame: MatchFrame | null;
  currentTime: number;
  telestratorElements: TelestratorElement[];
  onAddTelestratorElement: (elem: TelestratorElement) => void;
  activeTool: TelestratorTool;
  currentColor: string;
  strokeWidth: number;
  showAIBoxes: boolean;
  showSpeedTags: boolean;
  showZones?: boolean;
  cameraMode?: CameraMode;
  cameraViewport?: CameraViewportEstimate | null;
  attackDirection?: AttackDirection;
  activeZone?: PitchZone | null;
  selectedPlayerId: string | null;
  onSelectPlayer: (id: string | null) => void;
  homeColor?: string;
  awayColor?: string;
  // Fuentes reales de vídeo y transmisión en vivo
  mediaMode?: MediaSourceMode;
  videoUrl?: string | null;
  liveStream?: MediaStream | null;
  isPlaying?: boolean;
  playbackRate?: number;
  volume?: number;
  isMuted?: boolean;
  onVideoDurationChange?: (duration: number) => void;
  onVideoTimeUpdate?: (time: number) => void;
  videoElementRef?: React.RefObject<HTMLVideoElement | null>;
  isAIAnalyzing?: boolean;
  liveBanner?: LiveDetectionBanner | null;
  aiBallPos?: { x: number; y: number } | null;
  isFreezeFrameActive?: boolean;
  freezeCountdown?: number;
  activePlaylistBanner?: {
    playlistName: string;
    currentIndex: number;
    total: number;
    clipTitle: string;
  } | null;
}

export const VideoPlayer: React.FC<VideoPlayerProps> = ({
  currentFrame,
  currentTime,
  telestratorElements,
  onAddTelestratorElement,
  activeTool,
  currentColor,
  strokeWidth,
  showAIBoxes,
  showSpeedTags,
  showZones = true,
  cameraMode = 'moving',
  cameraViewport = null,
  attackDirection = 'left-to-right',
  activeZone = null,
  selectedPlayerId,
  onSelectPlayer,
  homeColor = '#00F5D4',
  awayColor = '#FF4B4B',
  mediaMode = 'demo',
  videoUrl = null,
  liveStream = null,
  isPlaying = true,
  playbackRate = 1.0,
  volume = 1.0,
  isMuted = false,
  onVideoDurationChange,
  onVideoTimeUpdate,
  videoElementRef,
  isAIAnalyzing = false,
  liveBanner = null,
  aiBallPos = null,
  isFreezeFrameActive = false,
  freezeCountdown = 0,
  activePlaylistBanner = null,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const internalVideoRef = useRef<HTMLVideoElement | null>(null);
  const resolvedVideoRef = videoElementRef || internalVideoRef;

  // Estados de Zoom y Paneo Virtual (Cámara Panorámica + AI Follow Cam estilo Veo)
  const [zoomLevel, setZoomLevel] = useState<number>(1.0);
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [aiFollowCam, setAiFollowCam] = useState<boolean>(false);
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const [startPan, setStartPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Estados de dibujo temporal
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [currentPoints, setCurrentPoints] = useState<Point2D[]>([]);

  // Conectar MediaStream real en modo En Vivo
  useEffect(() => {
    const vid = resolvedVideoRef.current;
    if (!vid) return;

    if (mediaMode === 'live' && liveStream) {
      vid.srcObject = liveStream;
      vid.muted = true;
      vid.play().catch(() => {});
    } else {
      if (vid.srcObject) {
        vid.srcObject = null;
      }
    }
  }, [mediaMode, liveStream, resolvedVideoRef]);

  // Sincronizar reproducción de archivo de vídeo real
  useEffect(() => {
    const vid = resolvedVideoRef.current;
    if (!vid || mediaMode !== 'video') return;
    vid.playbackRate = playbackRate;
    if (isPlaying) {
      vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  }, [isPlaying, playbackRate, mediaMode, videoUrl, resolvedVideoRef]);

  // Sincronizar volumen y silencio del vídeo real
  useEffect(() => {
    const vid = resolvedVideoRef.current;
    if (!vid) return;
    vid.volume = Math.max(0, Math.min(1, volume));
    vid.muted = mediaMode === 'live' ? true : isMuted;
  }, [volume, isMuted, mediaMode, videoUrl, resolvedVideoRef]);

  // Sincronizar seek externo (clic en timeline o clip) hacia el <video> real
  useEffect(() => {
    const vid = resolvedVideoRef.current;
    if (!vid || mediaMode !== 'video') return;
    if (Math.abs(vid.currentTime - currentTime) > 0.35) {
      vid.currentTime = currentTime;
    }
  }, [currentTime, mediaMode, resolvedVideoRef]);

  // AI Follow Cam: Recorte digital inteligente y paneo suave siguiendo al balón / zona activa (Estilo Veo)
  useEffect(() => {
    if (!aiFollowCam) return;

    const targetZoom = 1.55;
    setZoomLevel(targetZoom);

    let normX = 0.5;
    let normY = 0.5;

    if (mediaMode === 'demo' && currentFrame) {
      normX = Math.max(0.08, Math.min(0.92, currentFrame.ball.pitchPos.x / 105));
      normY = Math.max(0.12, Math.min(0.88, currentFrame.ball.pitchPos.y / 68));
    } else if (aiBallPos) {
      normX = Math.max(0.1, Math.min(0.9, aiBallPos.x / 105));
      normY = Math.max(0.15, Math.min(0.85, aiBallPos.y / 68));
    } else if (cameraViewport) {
      const midX = (cameraViewport.xStartMeters + cameraViewport.xEndMeters) / 2;
      normX = Math.max(0.15, Math.min(0.85, midX / 105));
    }

    const maxPanX = 210;
    const maxPanY = 110;
    const targetPanX = Math.max(-maxPanX, Math.min(maxPanX, (0.5 - normX) * 460));
    const targetPanY = Math.max(-maxPanY, Math.min(maxPanY, (0.5 - normY) * 240));

    setPanOffset((prev) => ({
      x: prev.x + (targetPanX - prev.x) * 0.16,
      y: prev.y + (targetPanY - prev.y) * 0.16,
    }));
  }, [aiFollowCam, mediaMode, currentFrame, aiBallPos, cameraViewport]);

  // Determinar zona activa automáticamente en modo demo si no viene forzada por IA
  const effectiveActiveZone: PitchZone | null =
    activeZone ||
    (mediaMode === 'demo' && currentFrame
      ? HomographyEngine.getPitchZone(currentFrame.ball.pitchPos.x, attackDirection)
      : null);

  // Render Loop Principal del Canvas Overlay
  const renderCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    ctx.save();
    ctx.clearRect(0, 0, width, height);

    // Aplicar Transformaciones de Zoom y Paneo
    ctx.translate(width / 2, height / 2);
    ctx.scale(zoomLevel, zoomLevel);
    ctx.translate(-width / 2 + panOffset.x, -height / 2 + panOffset.y);

    // 1. En modo Demo dibujamos el fondo táctico del campo
    if (mediaMode === 'demo') {
      drawRealisticPitchBackground(ctx, width, height);
    }

    // 1b. Aros al ras del césped en todos los jugadores + foco brillante SOLO en el jugador seleccionado (Demo y Vídeo Real)
    if (currentFrame) {
      TrackingEngine.renderTrackingOverlay(ctx, currentFrame, width, height, {
        showBoxes: showAIBoxes,
        showNames: mediaMode === 'demo',
        showSpeed: showSpeedTags && mediaMode === 'demo',
        showBallTrail: mediaMode === 'demo',
        selectedPlayerId,
        homeColor,
        awayColor,
      });
    }

    // 2. Capa de Zonas Tácticas:
    // En cámara fija panorámica (o modo demo), dibujamos los 3 tercios fijos sobre la cancha.
    // En cámara móvil sobre vídeo/vivo real, NO dibujamos franjas fijas engañosas: usamos el HUD dinámico por landmarks.
    if (showZones && (cameraMode === 'fixed' || mediaMode === 'demo')) {
      drawTacticalZonesOverlay(ctx, width, height, attackDirection, effectiveActiveZone, mediaMode !== 'demo');
    }

    // 3. Dibujar Elementos de Telestrator Guardados
    TelestratorEngine.renderElements(ctx, telestratorElements, width, height);

    // 4. Dibujar Elemento que se está trazando actualmente en vivo
    if (isDrawing && currentPoints.length > 0) {
      const tempElement: TelestratorElement = {
        id: 'temp-drawing',
        type: activeTool,
        points: currentPoints,
        color: currentColor,
        strokeWidth: strokeWidth,
        opacity: 0.9,
        timestamp: currentTime,
        distanceMeters:
          activeTool === 'distance' && currentPoints.length >= 2
            ? calculateMetricDistance(currentPoints[0], currentPoints[currentPoints.length - 1])
            : undefined,
        spotlightRadius: 45,
      };
      TelestratorEngine.renderElements(ctx, [tempElement], width, height);
    }

    ctx.restore();
  }, [
    mediaMode,
    currentFrame,
    currentTime,
    telestratorElements,
    isDrawing,
    currentPoints,
    activeTool,
    currentColor,
    strokeWidth,
    showAIBoxes,
    showSpeedTags,
    showZones,
    cameraMode,
    attackDirection,
    effectiveActiveZone,
    selectedPlayerId,
    homeColor,
    awayColor,
    zoomLevel,
    panOffset,
  ]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  const getNormalizedClientPos = (clientX: number, clientY: number): Point2D => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const rawX = clientX - rect.left;
    const rawY = clientY - rect.top;

    const centerX = rect.width / 2;
    const centerY = rect.height / 2;
    const unscaledX = (rawX - centerX) / zoomLevel + centerX - panOffset.x;
    const unscaledY = (rawY - centerY) / zoomLevel + centerY - panOffset.y;

    return {
      x: Math.max(0, Math.min(1, unscaledX / rect.width)),
      y: Math.max(0, Math.min(1, unscaledY / rect.height)),
    };
  };

  const getNormalizedPos = (e: React.MouseEvent<HTMLCanvasElement>): Point2D =>
    getNormalizedClientPos(e.clientX, e.clientY);

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button === 1 || (e.button === 0 && e.shiftKey)) {
      setIsPanning(true);
      setStartPan({ x: e.clientX - panOffset.x, y: e.clientY - panOffset.y });
      return;
    }

    if (activeTool === 'cursor') {
      const norm = getNormalizedPos(e);
      if (currentFrame) {
        const clicked = currentFrame.players.find((p) => {
          const pad = 0.015;
          return (
            norm.x >= p.bbox.x - pad &&
            norm.x <= p.bbox.x + p.bbox.width + pad &&
            norm.y >= p.bbox.y - pad &&
            norm.y <= p.bbox.y + p.bbox.height + pad
          );
        });
        onSelectPlayer(clicked ? clicked.id : null);
      }
      return;
    }

    const pos = getNormalizedPos(e);
    setIsDrawing(true);
    setCurrentPoints([pos]);
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (isPanning) {
      setPanOffset({
        x: e.clientX - startPan.x,
        y: e.clientY - startPan.y,
      });
      return;
    }

    if (!isDrawing) return;

    const pos = getNormalizedPos(e);

    if (activeTool === 'freehand') {
      setCurrentPoints((prev) => [...prev, pos]);
    } else {
      setCurrentPoints((prev) => [prev[0], pos]);
    }
  };

  const handleMouseUp = () => {
    if (isPanning) {
      setIsPanning(false);
      return;
    }

    if (!isDrawing) return;
    setIsDrawing(false);

    if (currentPoints.length > 0 && activeTool !== 'cursor') {
      const newElem: TelestratorElement = {
        id: `tel-${Date.now()}`,
        type: activeTool,
        points: currentPoints,
        color: currentColor,
        strokeWidth: strokeWidth,
        opacity: 0.9,
        timestamp: currentTime,
        distanceMeters:
          activeTool === 'distance' && currentPoints.length >= 2
            ? calculateMetricDistance(currentPoints[0], currentPoints[1])
            : undefined,
        spotlightRadius: 45,
      };
      onAddTelestratorElement(newElem);
      setCurrentPoints([]);
    }
  };

  // Soporte táctil nativo para dibujar con dedo / tablet en Telestrator
  const handleTouchStart = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (activeTool === 'cursor' || e.touches.length === 0) return;
    const touch = e.touches[0];
    const pos = getNormalizedClientPos(touch.clientX, touch.clientY);
    setIsDrawing(true);
    setCurrentPoints([pos]);
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing || activeTool === 'cursor' || e.touches.length === 0) return;
    const touch = e.touches[0];
    const pos = getNormalizedClientPos(touch.clientX, touch.clientY);
    if (activeTool === 'freehand') {
      setCurrentPoints((prev) => [...prev, pos]);
    } else {
      setCurrentPoints((prev) => [prev[0], pos]);
    }
  };

  const handleTouchEnd = () => {
    handleMouseUp();
  };

  const calculateMetricDistance = (p1: Point2D, p2: Point2D): number => {
    const m1 = HomographyEngine.normalizedCanvasToPitch(p1);
    const m2 = HomographyEngine.normalizedCanvasToPitch(p2);
    return HomographyEngine.calculateDistanceMeters(m1, m2);
  };

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const videoTransformStyle: React.CSSProperties = {
    transform: `scale(${zoomLevel}) translate(${panOffset.x / zoomLevel}px, ${panOffset.y / zoomLevel}px)`,
    transformOrigin: 'center center',
  };

  return (
    <div
      ref={containerRef}
      className="relative w-full aspect-video glass-card overflow-hidden group flex items-center justify-center select-none shadow-2xl shadow-emerald-500/5 ring-1 ring-white/10 bg-slate-950"
    >
      {/* Elemento <video> real para archivos subidos o transmisión en vivo (cámara / pantalla) */}
      {(mediaMode === 'video' || mediaMode === 'live') && (
        <video
          ref={resolvedVideoRef}
          src={mediaMode === 'video' ? videoUrl || undefined : undefined}
          playsInline
          muted={mediaMode === 'live' || isMuted}
          onLoadedMetadata={(e) => {
            const dur = e.currentTarget.duration;
            if (dur && Number.isFinite(dur) && onVideoDurationChange) {
              onVideoDurationChange(dur);
            }
          }}
          onTimeUpdate={(e) => {
            if (mediaMode === 'video' && onVideoTimeUpdate) {
              onVideoTimeUpdate(e.currentTarget.currentTime);
            }
          }}
          style={videoTransformStyle}
          className="absolute inset-0 w-full h-full object-contain bg-black"
        />
      )}

      {/* Canvas Principal con Renderizado de Zonas, Tracking Demo & Telestrator (Mouse + Touch) */}
      <canvas
        ref={canvasRef}
        aria-label="Reproductor de vídeo con análisis de IA"
        width={1280}
        height={720}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className={`relative z-10 w-full h-full block ${
          activeTool === 'cursor' ? 'cursor-default' : 'cursor-crosshair touch-none'
        }`}
      />

      {/* Floating HUD: Fuente y Estado de Motor IA */}
      <div className="absolute top-2 left-2 sm:top-3 sm:left-3 z-20 bg-slate-950/85 backdrop-blur-md px-2 sm:px-3 py-1 sm:py-1.5 rounded-lg sm:rounded-xl border border-slate-800 flex items-center gap-1.5 sm:gap-2 text-[10px] sm:text-xs font-semibold shadow-lg max-w-[58%] sm:max-w-none">
        {mediaMode === 'live' ? (
          <>
            <Radio className="w-3.5 h-3.5 text-rose-500 animate-pulse" />
            <span className="text-rose-300 font-bold">EN VIVO</span>
          </>
        ) : mediaMode === 'video' ? (
          <>
            <VideoIcon className="w-3.5 h-3.5 text-cyan-400" />
            <span className="text-cyan-200 font-bold">VÍDEO REAL</span>
          </>
        ) : (
          <>
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span className="text-slate-200">Modo Demo 60 FPS</span>
          </>
        )}

        {effectiveActiveZone && (
          <span
            className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${PITCH_ZONES_CATALOG[effectiveActiveZone].bgClass}`}
          >
            {PITCH_ZONES_CATALOG[effectiveActiveZone].shortLabel}
          </span>
        )}

        {isAIAnalyzing && (
          <span className="flex items-center gap-1 text-[11px] text-emerald-400 border-l border-slate-700 pl-2">
            <Sparkles className="w-3 h-3 animate-spin" />
            Analizando IA...
          </span>
        )}
      </div>

      {/* Dynamic Moving-Camera Zone Compass HUD (cuando la cámara va en paneo/zoom sobre vídeo o en vivo) */}
      {showZones && mediaMode !== 'demo' && cameraMode === 'moving' && (
        <div className="absolute bottom-3 left-3 z-20 bg-slate-950/88 backdrop-blur-md px-3 py-2 rounded-xl border border-slate-700/80 shadow-xl flex flex-col gap-1.5 max-w-[360px]">
          <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-slate-300">
            <span className="flex items-center gap-1 text-cyan-300 uppercase tracking-wider">
              <Compass className="w-3 h-3" />
              Cámara Móvil · Zonas por Referencias
            </span>
            {cameraViewport && (
              <span className="font-mono text-emerald-400">
                {Math.round(cameraViewport.zoneConfidence * 100)}%
              </span>
            )}
          </div>
          <div className="grid grid-cols-3 gap-1">
            {(attackDirection === 'left-to-right'
              ? (['ZONA_1', 'ZONA_2', 'ZONA_3'] as PitchZone[])
              : (['ZONA_3', 'ZONA_2', 'ZONA_1'] as PitchZone[])
            ).map((z) => {
              const meta = PITCH_ZONES_CATALOG[z];
              const isAct = effectiveActiveZone === z;
              return (
                <div
                  key={z}
                  className={`px-2 py-1 rounded-md text-[10px] font-extrabold text-center border transition-all ${
                    isAct
                      ? meta.bgClass
                      : 'bg-slate-900/70 border-slate-800 text-slate-500'
                  }`}
                >
                  {meta.shortLabel}
                </div>
              );
            })}
          </div>
          {cameraViewport && (
            <div className="text-[10px] text-slate-300 truncate flex items-center gap-1.5">
              <span className="text-slate-500 font-semibold">Ref:</span>
              <span className="truncate">{cameraViewport.detectedLandmark}</span>
              <span className="text-cyan-400 font-mono shrink-0">
                {cameraViewport.panDirection === 'right'
                  ? '→ Paneo Der'
                  : cameraViewport.panDirection === 'left'
                  ? '← Paneo Izq'
                  : cameraViewport.panDirection === 'zoom-in'
                  ? '⊕ Zoom'
                  : '• Estable'}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Live AI Detection Alert Toast sobre el vídeo */}
      {liveBanner && (
        <div
          className={`absolute bottom-4 left-4 right-28 z-20 backdrop-blur-md rounded-xl px-4 py-2.5 border shadow-2xl flex items-center justify-between gap-3 ${
            liveBanner.polarity === 'negative'
              ? 'bg-rose-950/85 border-rose-500/50 text-rose-100'
              : liveBanner.polarity === 'positive'
              ? 'bg-emerald-950/85 border-emerald-500/50 text-emerald-100'
              : 'bg-sky-950/85 border-sky-500/50 text-sky-100'
          }`}
        >
          <div className="flex flex-col gap-0.5 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="text-xs font-extrabold tracking-wide uppercase">
                {liveBanner.title}
              </span>
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-black/40 border border-white/15">
                {PITCH_ZONES_CATALOG[liveBanner.zone].label}
              </span>
            </div>
            {liveBanner.coachTip && (
              <p className="text-[11px] opacity-90 truncate">{liveBanner.coachTip}</p>
            )}
          </div>
          <span className="text-xs font-mono font-bold shrink-0 px-2 py-0.5 rounded bg-black/40">
            {Math.round(liveBanner.confidence * 100)}% IA
          </span>
        </div>
      )}

      {/* Playlist Ribbon si hay una Charla Técnica / Playlist reproduciéndose */}
      {activePlaylistBanner && (
        <div className="absolute top-14 left-3 z-20 bg-emerald-950/90 backdrop-blur-md px-3 py-1.5 rounded-xl border border-emerald-500/40 shadow-lg flex items-center gap-2 text-xs text-emerald-100">
          <ListVideo className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          <span className="font-extrabold text-emerald-300">{activePlaylistBanner.playlistName}</span>
          <span className="text-[11px] font-mono bg-emerald-500/20 px-1.5 py-0.5 rounded text-emerald-200">
            Clip {activePlaylistBanner.currentIndex + 1}/{activePlaylistBanner.total}
          </span>
          <span className="text-slate-300 truncate max-w-[200px] hidden sm:inline">
            · {activePlaylistBanner.clipTitle}
          </span>
        </div>
      )}

      {/* TV-Broadcast Freeze-Frame Banner cuando se muestran dibujos del Telestrator anclados */}
      {isFreezeFrameActive && (
        <div className="absolute top-14 right-3 z-20 bg-amber-500/95 text-slate-950 px-3 py-1.5 rounded-xl shadow-xl font-extrabold text-xs flex items-center gap-2 animate-pulse">
          <PauseCircle className="w-4 h-4" />
          <span>PAUSA TÁCTICA · TELESTRATOR ({freezeCountdown}s)</span>
        </div>
      )}

      {/* Floating Camera Controls: AI Follow-Cam + Zoom & Reset (abajo a la derecha para jamás tapar el Radar 2D) */}
      <div className="absolute bottom-3 right-28 sm:right-32 z-20 flex items-center gap-1.5 bg-slate-950/85 backdrop-blur-md p-1 rounded-xl border border-slate-800 shadow-lg opacity-85 hover:opacity-100 transition-opacity">
        <button
          onClick={() => {
            setAiFollowCam((prev) => {
              const next = !prev;
              if (!next) {
                setZoomLevel(1.0);
                setPanOffset({ x: 0, y: 0 });
              }
              return next;
            });
          }}
          className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-extrabold transition-all ${
            aiFollowCam
              ? 'bg-emerald-500 text-slate-950 shadow-sm shadow-emerald-500/30'
              : 'text-slate-300 hover:text-white hover:bg-slate-800'
          }`}
          title="AI Follow Cam: auto-zoom y seguimiento digital del balón estilo cámara Veo"
        >
          <Focus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">AI Follow</span>
        </button>

        <div className="w-px h-4 bg-slate-800" />

        <button
          onClick={() => {
            setAiFollowCam(false);
            setZoomLevel((prev) => Math.min(2.5, prev + 0.25));
          }}
          className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-all"
          title="Acercar Zoom Virtual"
        >
          <ZoomIn className="w-4 h-4" />
        </button>

        <span className="text-[11px] font-mono text-emerald-400 font-bold px-1">
          {zoomLevel.toFixed(1)}x
        </span>

        <button
          onClick={() => {
            setAiFollowCam(false);
            setZoomLevel((prev) => Math.max(1.0, prev - 0.25));
          }}
          className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-all"
          title="Alejar Zoom Virtual"
        >
          <ZoomOut className="w-4 h-4" />
        </button>

        {(zoomLevel > 1.0 || aiFollowCam) && (
          <button
            onClick={() => {
              setAiFollowCam(false);
              setZoomLevel(1.0);
              setPanOffset({ x: 0, y: 0 });
            }}
            className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-all"
            title="Restablecer Vista Completa"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        )}

        <button
          onClick={toggleFullscreen}
          className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-all"
          title="Pantalla Completa"
        >
          {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
        </button>
      </div>

      {/* Brand Watermark Logo */}
      <div className="absolute bottom-3 right-3 z-20 pointer-events-none select-none opacity-65 flex items-center gap-1.5 px-2 py-1 rounded-lg bg-black/35 backdrop-blur-xs border border-white/10">
        <img
          src="/camilytics-logo.jpg"
          alt=""
          className="w-5 h-5 rounded-md object-cover"
        />
        <span className="text-[11px] font-bold tracking-tight text-white">CamiLytics</span>
      </div>
    </div>
  );
};

// Dibuja la división táctica en 3 Zonas (Zona 1 Inicial, Zona 2 Creación, Zona 3 Finalización)
function drawTacticalZonesOverlay(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  attackDirection: AttackDirection,
  activeZone: PitchZone | null,
  overRealVideo: boolean
) {
  const leftMargin = overRealVideo ? width * 0.02 : width * 0.05;
  const topMargin = overRealVideo ? height * 0.08 : height * 0.12;
  const fieldW = overRealVideo ? width * 0.96 : width * 0.9;
  const fieldH = overRealVideo ? height * 0.84 : height * 0.76;
  const thirdW = fieldW / 3;

  const orderedZones: PitchZone[] =
    attackDirection === 'left-to-right'
      ? ['ZONA_1', 'ZONA_2', 'ZONA_3']
      : ['ZONA_3', 'ZONA_2', 'ZONA_1'];

  ctx.save();

  orderedZones.forEach((zoneId, idx) => {
    const x = leftMargin + idx * thirdW;
    const meta = PITCH_ZONES_CATALOG[zoneId];
    const isActive = activeZone === zoneId;

    // Sombreado sutil para la zona activa
    ctx.fillStyle = isActive
      ? hexToRgba(meta.color, overRealVideo ? 0.14 : 0.12)
      : hexToRgba(meta.color, overRealVideo ? 0.03 : 0.02);
    ctx.fillRect(x, topMargin, thirdW, fieldH);

    // Línea divisoria vertical punteada entre tercios
    if (idx > 0) {
      ctx.beginPath();
      ctx.setLineDash([10, 8]);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 2;
      ctx.moveTo(x, topMargin);
      ctx.lineTo(x, topMargin + fieldH);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Etiqueta superior de la Zona
    const badgeW = 195;
    const badgeH = 26;
    const badgeX = x + thirdW / 2 - badgeW / 2;
    const badgeY = topMargin + 10;

    ctx.fillStyle = isActive ? 'rgba(2, 6, 23, 0.88)' : 'rgba(2, 6, 23, 0.58)';
    ctx.beginPath();
    ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 8);
    ctx.fill();

    ctx.strokeStyle = isActive ? meta.color : 'rgba(255, 255, 255, 0.18)';
    ctx.lineWidth = isActive ? 1.8 : 1;
    ctx.stroke();

    ctx.fillStyle = isActive ? meta.color : 'rgba(248, 250, 252, 0.82)';
    ctx.font = 'bold 12px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(meta.label.toUpperCase(), x + thirdW / 2, badgeY + badgeH / 2);
  });

  ctx.restore();
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

// Función auxiliar para renderizar el campo con perspectiva realista (Modo Demo)
function drawRealisticPitchBackground(ctx: CanvasRenderingContext2D, width: number, height: number) {
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#0a3820');
  grad.addColorStop(0.5, '#0e4a2b');
  grad.addColorStop(1, '#082f1b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  const stripes = 12;
  const stripeW = width / stripes;
  for (let i = 0; i < stripes; i += 2) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
    ctx.fillRect(i * stripeW, 0, stripeW, height);
  }

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(width * 0.05, height * 0.12, width * 0.9, height * 0.76);

  ctx.beginPath();
  ctx.moveTo(width * 0.5, height * 0.12);
  ctx.lineTo(width * 0.5, height * 0.88);
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(width * 0.5, height * 0.5, width * 0.08, height * 0.14, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeRect(width * 0.05, height * 0.28, width * 0.13, height * 0.44);
  ctx.strokeRect(width * 0.82, height * 0.28, width * 0.13, height * 0.44);
}
