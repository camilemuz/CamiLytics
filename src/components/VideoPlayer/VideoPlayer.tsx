import React, { useRef, useEffect, useState, useCallback } from 'react';
import { MatchFrame } from '../../types/tracking';
import { TelestratorElement, TelestratorTool, Point2D } from '../../types/telestrator';
import { TrackingEngine } from '../../engine/trackingEngine';
import { TelestratorEngine } from '../../engine/telestratorEngine';
import { HomographyEngine } from '../../engine/homographyEngine';
import { Maximize2, Minimize2, ZoomIn, ZoomOut, RotateCcw, Sparkles } from 'lucide-react';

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
  selectedPlayerId: string | null;
  onSelectPlayer: (id: string | null) => void;
  homeColor?: string;
  awayColor?: string;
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
  selectedPlayerId,
  onSelectPlayer,
  homeColor = '#00F5D4',
  awayColor = '#FF4B4B'
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Estados de Zoom y Paneo Virtual (Cámara Panorámica estilo Veo)
  const [zoomLevel, setZoomLevel] = useState<number>(1.0);
  const [panOffset, setPanOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const [startPan, setStartPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  // Estados de dibujo temporal
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [currentPoints, setCurrentPoints] = useState<Point2D[]>([]);

  // Render Loop Principal a 60 FPS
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

    // 1. Dibujar Fondo de Césped y Perspectiva de Emisión de TV / Cámara Veo
    drawRealisticPitchBackground(ctx, width, height);

    // 2. Dibujar Capa de Inteligencia Artificial (Tracking de Jugadores y Balón)
    if (currentFrame) {
      TrackingEngine.renderTrackingOverlay(ctx, currentFrame, width, height, {
        showBoxes: showAIBoxes,
        showNames: true,
        showSpeed: showSpeedTags,
        showBallTrail: true,
        selectedPlayerId,
        homeColor,
        awayColor
      });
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
        distanceMeters: activeTool === 'distance' && currentPoints.length >= 2
          ? calculateMetricDistance(currentPoints[0], currentPoints[currentPoints.length - 1])
          : undefined,
        spotlightRadius: 45
      };
      TelestratorEngine.renderElements(ctx, [tempElement], width, height);
    }

    ctx.restore();
  }, [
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
    selectedPlayerId,
    homeColor,
    awayColor,
    zoomLevel,
    panOffset
  ]);

  useEffect(() => {
    renderCanvas();
  }, [renderCanvas]);

  // Manejo de eventos de ratón para el Telestrator o Paneo
  const getNormalizedPos = (e: React.MouseEvent<HTMLCanvasElement>): Point2D => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    const rawX = e.clientX - rect.left;
    const rawY = e.clientY - rect.top;

    // Compensar zoom y pan
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;
    const unscaledX = (rawX - centerX) / zoomLevel + centerX - panOffset.x;
    const unscaledY = (rawY - centerY) / zoomLevel + centerY - panOffset.y;

    return {
      x: Math.max(0, Math.min(1, unscaledX / rect.width)),
      y: Math.max(0, Math.min(1, unscaledY / rect.height))
    };
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button === 1 || (e.button === 0 && e.shiftKey)) {
      // Paneo con botón central o Shift+Clic
      setIsPanning(true);
      setStartPan({ x: e.clientX - panOffset.x, y: e.clientY - panOffset.y });
      return;
    }

    if (activeTool === 'cursor') {
      // Selección de jugador al hacer clic en el vídeo
      const norm = getNormalizedPos(e);
      if (currentFrame) {
        const clicked = currentFrame.players.find(p => {
          return (
            norm.x >= p.bbox.x &&
            norm.x <= p.bbox.x + p.bbox.width &&
            norm.y >= p.bbox.y &&
            norm.y <= p.bbox.y + p.bbox.height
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
        y: e.clientY - startPan.y
      });
      return;
    }

    if (!isDrawing) return;

    const pos = getNormalizedPos(e);

    if (activeTool === 'freehand') {
      setCurrentPoints(prev => [...prev, pos]);
    } else {
      // Para flechas, distancias y rectángulos mantenemos el punto inicial y actualizamos el final
      setCurrentPoints(prev => [prev[0], pos]);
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
        distanceMeters: activeTool === 'distance' && currentPoints.length >= 2
          ? calculateMetricDistance(currentPoints[0], currentPoints[1])
          : undefined,
        spotlightRadius: 45
      };
      onAddTelestratorElement(newElem);
      setCurrentPoints([]);
    }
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

  return (
    <div
      ref={containerRef}
      className="relative w-full aspect-video glass-card overflow-hidden group flex items-center justify-center select-none shadow-2xl shadow-emerald-500/5 ring-1 ring-white/10"
    >
      {/* Canvas Principal con Renderizado de Video AI & Telestrator */}
      <canvas
        ref={canvasRef}
        aria-label="Reproductor de vídeo con análisis de IA"
        width={1280}
        height={720}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        className={`w-full h-full block ${
          activeTool === 'cursor' ? 'cursor-default' : 'cursor-crosshair'
        }`}
      />

      {/* Floating HUD: AI Status Badge */}
      <div className="absolute top-3 left-3 bg-slate-950/80 backdrop-blur-md px-3 py-1.5 rounded-xl border border-slate-800 flex items-center gap-2 text-xs font-semibold shadow-lg">
        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
        <span className="text-slate-200">AI Vision Engine 60 FPS</span>
        <span className="text-[10px] text-slate-400 border-l border-slate-700 pl-2">
          Tracking: 22 Jugadores + Balón
        </span>
      </div>

      {/* Floating Camera Controls: Zoom & Reset */}
      <div className="absolute top-3 right-3 flex items-center gap-1.5 bg-slate-950/80 backdrop-blur-md p-1 rounded-xl border border-slate-800 shadow-lg opacity-80 hover:opacity-100 transition-opacity">
        <button
          onClick={() => setZoomLevel(prev => Math.min(2.5, prev + 0.25))}
          className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-all"
          title="Acercar Zoom Virtual"
        >
          <ZoomIn className="w-4 h-4" />
        </button>

        <span className="text-[11px] font-mono text-emerald-400 font-bold px-1">
          {zoomLevel.toFixed(1)}x
        </span>

        <button
          onClick={() => setZoomLevel(prev => Math.max(1.0, prev - 0.25))}
          className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-all"
          title="Alejar Zoom Virtual"
        >
          <ZoomOut className="w-4 h-4" />
        </button>

        {zoomLevel > 1.0 && (
          <button
            onClick={() => {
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

      {/* Watermark Logo */}
      <div className="absolute bottom-3 right-3 pointer-events-none opacity-40 flex items-center gap-1 text-[11px] font-bold text-slate-400">
        <Sparkles className="w-3 h-3 text-emerald-400" />
        <span>CamiLytics AI</span>
      </div>
    </div>
  );
};

// Función auxiliar para renderizar el campo con perspectiva realista
function drawRealisticPitchBackground(ctx: CanvasRenderingContext2D, width: number, height: number) {
  // Gradiente de césped estilo transmisión de fútbol profesional
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#0a3820');
  grad.addColorStop(0.5, '#0e4a2b');
  grad.addColorStop(1, '#082f1b');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Franjas de corte de césped verticales
  const stripes = 12;
  const stripeW = width / stripes;
  for (let i = 0; i < stripes; i += 2) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
    ctx.fillRect(i * stripeW, 0, stripeW, height);
  }

  // Líneas del campo con perspectiva
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
  ctx.lineWidth = 2;

  // Líneas de banda y fondo
  ctx.strokeRect(width * 0.05, height * 0.12, width * 0.9, height * 0.76);

  // Línea de medio campo
  ctx.beginPath();
  ctx.moveTo(width * 0.5, height * 0.12);
  ctx.lineTo(width * 0.5, height * 0.88);
  ctx.stroke();

  // Círculo central
  ctx.beginPath();
  ctx.ellipse(width * 0.5, height * 0.5, width * 0.08, height * 0.14, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Áreas grandes
  // Izquierda
  ctx.strokeRect(width * 0.05, height * 0.28, width * 0.13, height * 0.44);
  // Derecha
  ctx.strokeRect(width * 0.82, height * 0.28, width * 0.13, height * 0.44);
}
