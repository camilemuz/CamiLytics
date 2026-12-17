import React, { useRef, useEffect } from 'react';
import { MatchFrame, PlayerTrackFrame } from '../../types/tracking';
import {
  AttackDirection,
  CameraMode,
  CameraViewportEstimate,
  PitchZone,
  PITCH_ZONES_CATALOG,
} from '../../types/events';
import { HomographyEngine } from '../../engine/homographyEngine';
import { Crosshair, Shield, Zap, Compass } from 'lucide-react';

interface PitchRadarProps {
  currentFrame: MatchFrame | null;
  selectedPlayerId: string | null;
  onSelectPlayer: (id: string | null) => void;
  homeColor?: string;
  awayColor?: string;
  showZones?: boolean;
  cameraMode?: CameraMode;
  cameraViewport?: CameraViewportEstimate | null;
  attackDirection?: AttackDirection;
  activeZone?: PitchZone | null;
  aiBallPos?: { x: number; y: number } | null;
  isRealVideoMode?: boolean;
  transparentOverlay?: boolean;
}

export const PitchRadar: React.FC<PitchRadarProps> = ({
  currentFrame,
  selectedPlayerId,
  onSelectPlayer,
  homeColor = '#00F5D4',
  awayColor = '#FF4B4B',
  showZones = true,
  cameraMode = 'moving',
  cameraViewport = null,
  attackDirection = 'left-to-right',
  activeZone = null,
  aiBallPos = null,
  isRealVideoMode = false,
  transparentOverlay = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const effectiveActiveZone: PitchZone | null =
    activeZone ||
    (aiBallPos
      ? HomographyEngine.getPitchZone(aiBallPos.x, attackDirection)
      : currentFrame
      ? HomographyEngine.getPitchZone(currentFrame.ball.pitchPos.x, attackDirection)
      : null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    ctx.clearRect(0, 0, width, height);

    if (transparentOverlay) {
      ctx.fillStyle = 'rgba(8, 12, 18, 0.28)';
      ctx.fillRect(0, 0, width, height);
    } else {
      const pitchGrad = ctx.createLinearGradient(0, 0, width, height);
      pitchGrad.addColorStop(0, '#061a12');
      pitchGrad.addColorStop(1, '#020b08');
      ctx.fillStyle = pitchGrad;
      ctx.fillRect(0, 0, width, height);

      const stripes = 10;
      const stripeW = width / stripes;
      for (let s = 0; s < stripes; s += 2) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.015)';
        ctx.fillRect(s * stripeW, 0, stripeW, height);
      }
    }

    // Dibujar Zonas 1, 2 y 3 en el Radar 2D
    if (showZones) {
      const innerW = width - 8;
      const innerH = height - 8;
      const thirdW = innerW / 3;
      const orderedZones: PitchZone[] =
        attackDirection === 'left-to-right'
          ? ['ZONA_1', 'ZONA_2', 'ZONA_3']
          : ['ZONA_3', 'ZONA_2', 'ZONA_1'];

      orderedZones.forEach((zoneId, idx) => {
        const x = 4 + idx * thirdW;
        const meta = PITCH_ZONES_CATALOG[zoneId];
        const isActive = effectiveActiveZone === zoneId;

        ctx.fillStyle = isActive ? hexToRgba(meta.color, 0.18) : hexToRgba(meta.color, 0.04);
        ctx.fillRect(x, 4, thirdW, innerH);

        if (idx > 0) {
          ctx.save();
          ctx.setLineDash([4, 4]);
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x, 4);
          ctx.lineTo(x, height - 4);
          ctx.stroke();
          ctx.restore();
        }

        ctx.fillStyle = isActive ? meta.color : 'rgba(226, 232, 240, 0.55)';
        ctx.font = 'bold 10px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        ctx.fillText(meta.shortLabel.toUpperCase(), x + thirdW / 2, 10);
      });
    }

    // Líneas reglamentarias del campo
    ctx.strokeStyle = transparentOverlay ? 'rgba(255, 255, 255, 0.72)' : 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = transparentOverlay ? 1.4 : 1.5;
    ctx.strokeRect(4, 4, width - 8, height - 8);

    ctx.beginPath();
    ctx.moveTo(width / 2, 4);
    ctx.lineTo(width / 2, height - 4);
    ctx.stroke();

    const centerRadius = (9.15 / HomographyEngine.PITCH_LENGTH_METERS) * width;
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, centerRadius, 0, Math.PI * 2);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(width / 2, height / 2, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.fill();

    const boxDepth = (16.5 / HomographyEngine.PITCH_LENGTH_METERS) * width;
    const boxHeight = (40.32 / HomographyEngine.PITCH_WIDTH_METERS) * height;
    const boxTop = (height - boxHeight) / 2;
    ctx.strokeRect(4, boxTop, boxDepth, boxHeight);
    ctx.strokeRect(width - 4 - boxDepth, boxTop, boxDepth, boxHeight);

    const smallDepth = (5.5 / HomographyEngine.PITCH_LENGTH_METERS) * width;
    const smallHeight = (18.32 / HomographyEngine.PITCH_WIDTH_METERS) * height;
    const smallTop = (height - smallHeight) / 2;
    ctx.strokeRect(4, smallTop, smallDepth, smallHeight);
    ctx.strokeRect(width - 4 - smallDepth, smallTop, smallDepth, smallHeight);

    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    const goalHeight = (7.32 / HomographyEngine.PITCH_WIDTH_METERS) * height;
    const goalTop = (height - goalHeight) / 2;
    ctx.strokeRect(0, goalTop, 4, goalHeight);
    ctx.strokeRect(width - 4, goalTop, 4, goalHeight);

    // En modo vídeo real / en vivo, mostramos el cono de encuadre de la cámara móvil + el balón estimado por IA
    if (isRealVideoMode) {
      if (cameraMode === 'moving' && cameraViewport) {
        const startRatio = Math.max(0, Math.min(1, cameraViewport.xStartMeters / HomographyEngine.PITCH_LENGTH_METERS));
        const endRatio = Math.max(startRatio + 0.08, Math.min(1, cameraViewport.xEndMeters / HomographyEngine.PITCH_LENGTH_METERS));
        const x1 = 4 + startRatio * (width - 8);
        const x2 = 4 + endRatio * (width - 8);
        const midX = (x1 + x2) / 2;

        // Trapezoide (cono de cámara) desde la banda inferior hacia el sector enfocado
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x1, 4);
        ctx.lineTo(x2, 4);
        ctx.lineTo(Math.min(width - 4, midX + (x2 - x1) * 0.25), height - 4);
        ctx.lineTo(Math.max(4, midX - (x2 - x1) * 0.25), height - 4);
        ctx.closePath();
        ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.75)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 4]);
        ctx.stroke();
        ctx.setLineDash([]);

        // Etiqueta CÁMARA en la base del cono
        ctx.fillStyle = 'rgba(2, 6, 23, 0.88)';
        ctx.beginPath();
        ctx.roundRect(midX - 30, height - 20, 60, 14, 4);
        ctx.fill();
        ctx.fillStyle = '#38BDF8';
        ctx.font = 'bold 8px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('CÁMARA', midX, height - 13);
        ctx.restore();
      }

      if (aiBallPos) {
        const bNorm = HomographyEngine.pitchToNormalizedCanvas(aiBallPos);
        const bx = bNorm.x * width;
        const by = bNorm.y * height;

        ctx.beginPath();
        ctx.arc(bx, by, 14, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0, 245, 212, 0.22)';
        ctx.fill();

        ctx.beginPath();
        ctx.arc(bx, by, 5, 0, Math.PI * 2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fill();
        ctx.strokeStyle = '#00F5D4';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    if (!currentFrame) return;

    // Línea defensiva en modo demo
    const homeDefenders = currentFrame.players.filter((p) => p.team === 'home' && p.role === 'DEF');
    if (homeDefenders.length >= 2) {
      ctx.save();
      ctx.strokeStyle = `${homeColor}44`;
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.5;
      const sorted = [...homeDefenders].sort((a, b) => a.pitchPos.y - b.pitchPos.y);
      ctx.beginPath();
      const first = HomographyEngine.pitchToNormalizedCanvas(sorted[0].pitchPos);
      ctx.moveTo(first.x * width, first.y * height);
      for (let i = 1; i < sorted.length; i++) {
        const pt = HomographyEngine.pitchToNormalizedCanvas(sorted[i].pitchPos);
        ctx.lineTo(pt.x * width, pt.y * height);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Jugadores (Triángulos Home / Círculos Away estilo Veo + Halo SOLO en seleccionado)
    for (const p of currentFrame.players) {
      const norm = HomographyEngine.pitchToNormalizedCanvas(p.pitchPos);
      const px = norm.x * width;
      const py = norm.y * height;
      const isSelected = selectedPlayerId === p.id;
      const isHome = p.team === 'home';

      let color = isHome ? homeColor : awayColor;
      if (p.role === 'GK') color = '#10B981';
      if (p.team === 'referee') color = '#EAB308';

      if (isSelected) {
        ctx.save();
        ctx.shadowColor = '#00E5D1';
        ctx.shadowBlur = 12;
        ctx.beginPath();
        ctx.arc(px, py, 13, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0, 229, 209, 0.35)';
        ctx.fill();
        ctx.strokeStyle = '#00E5D1';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }

      if (p.team === 'referee') {
        ctx.beginPath();
        ctx.arc(px, py, 4.5, 0, Math.PI * 2);
        ctx.fillStyle = '#EAB308';
        ctx.fill();
        ctx.strokeStyle = '#111827';
        ctx.lineWidth = 1;
        ctx.stroke();
      } else if (isHome) {
        const r = isSelected ? 8.5 : 7.5;
        ctx.beginPath();
        ctx.moveTo(px, py - r);
        ctx.lineTo(px + r * 0.9, py + r * 0.75);
        ctx.lineTo(px - r * 0.9, py + r * 0.75);
        ctx.closePath();
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.3;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(px, py, isSelected ? 7.5 : 6.5, 0, Math.PI * 2);
        ctx.fillStyle = color;
        ctx.fill();
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }

      if ((!transparentOverlay || isSelected) && p.team !== 'referee') {
        ctx.fillStyle = '#FFFFFF';
        ctx.font = 'bold 8px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(p.number.toString(), px, isHome ? py + 2 : py);
      }
    }

    // Balón (cruz + punto amarillo brillante estilo Veo)
    const activeBall = currentFrame.ball?.isInPlay ? currentFrame.ball.pitchPos : aiBallPos;
    if (activeBall) {
      const bNorm = HomographyEngine.pitchToNormalizedCanvas(activeBall);
      const bx = bNorm.x * width;
      const by = bNorm.y * height;

      ctx.beginPath();
      ctx.arc(bx, by, 8, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
      ctx.fill();

      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(bx - 5, by);
      ctx.lineTo(bx + 5, by);
      ctx.moveTo(bx, by - 5);
      ctx.lineTo(bx, by + 5);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(bx, by, 3, 0, Math.PI * 2);
      ctx.fillStyle = '#FEF08A';
      ctx.fill();
    }
  }, [
    currentFrame,
    selectedPlayerId,
    homeColor,
    awayColor,
    showZones,
    cameraMode,
    cameraViewport,
    attackDirection,
    effectiveActiveZone,
    aiBallPos,
    isRealVideoMode,
    transparentOverlay,
  ]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || !currentFrame) return;
    const rect = canvas.getBoundingClientRect();
    const clickX = ((e.clientX - rect.left) / rect.width) * HomographyEngine.PITCH_LENGTH_METERS;
    const clickY = ((e.clientY - rect.top) / rect.height) * HomographyEngine.PITCH_WIDTH_METERS;

    let closest: PlayerTrackFrame | null = null;
    let minDist = 5.0;

    for (const p of currentFrame.players) {
      const dist = HomographyEngine.calculateDistanceMeters({ x: clickX, y: clickY }, p.pitchPos);
      if (dist < minDist) {
        minDist = dist;
        closest = p;
      }
    }

    onSelectPlayer(closest ? closest.id : null);
  };

  if (transparentOverlay) {
    return (
      <div className="relative rounded-xl overflow-hidden border border-white/30 aspect-[105/68] backdrop-blur-[1px] shadow-lg">
        <canvas
          ref={canvasRef}
          aria-label="Radar transparente estilo Veo"
          width={420}
          height={272}
          onClick={handleCanvasClick}
          className="w-full h-full cursor-crosshair block"
        />
      </div>
    );
  }

  return (
    <div className="glass-card p-3 flex flex-col gap-2">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <h3 className="text-sm font-bold text-slate-200 tracking-wide uppercase flex items-center gap-1.5">
            <Crosshair className="w-3.5 h-3.5 text-emerald-400" />
            Radar 2D · Zonas 1-2-3
          </h3>
        </div>
        {effectiveActiveZone ? (
          <span
            className={`text-[11px] font-bold px-2 py-0.5 rounded-md border ${PITCH_ZONES_CATALOG[effectiveActiveZone].bgClass}`}
          >
            {PITCH_ZONES_CATALOG[effectiveActiveZone].label}
          </span>
        ) : (
          <div className="flex items-center gap-3 text-xs font-semibold text-slate-400">
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" /> Local
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" /> Visitante
            </span>
          </div>
        )}
      </div>

      {/* Canvas Radar */}
      <div className="relative rounded-xl overflow-hidden border border-slate-800/80 bg-slate-950 aspect-[105/68]">
        <canvas
          ref={canvasRef}
          aria-label="Radar táctico 2D del campo de juego"
          width={420}
          height={272}
          onClick={handleCanvasClick}
          className="w-full h-full cursor-crosshair block"
        />
      </div>

      {/* Live Zone / Ball Metrics Footer */}
      {!isRealVideoMode && currentFrame ? (
        <div className="grid grid-cols-2 gap-2 pt-1">
          <div className="bg-slate-950/60 px-2.5 py-1.5 rounded-lg border border-slate-800 flex items-center justify-between text-sm">
            <span className="text-slate-400 text-xs flex items-center gap-1">
              <Zap className="w-3 h-3 text-yellow-400" /> Velocidad Balón:
            </span>
            <span className="font-mono font-bold text-slate-100">
              {currentFrame.ball.speedKmh.toFixed(0)} km/h
            </span>
          </div>

          <div className="bg-slate-950/60 px-2.5 py-1.5 rounded-lg border border-slate-800 flex items-center justify-between text-sm">
            <span className="text-slate-400 text-xs flex items-center gap-1">
              <Shield className="w-3 h-3 text-cyan-400" /> Peligro Jugada:
            </span>
            <span
              className={`font-mono font-bold ${
                currentFrame.dangerIndex > 75
                  ? 'text-rose-400'
                  : currentFrame.dangerIndex > 45
                  ? 'text-yellow-400'
                  : 'text-emerald-400'
              }`}
            >
              {currentFrame.dangerIndex}%
            </span>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-1.5 pt-1">
          <div className="grid grid-cols-3 gap-1.5 text-center text-[11px]">
            {(['ZONA_1', 'ZONA_2', 'ZONA_3'] as PitchZone[]).map((z) => {
              const meta = PITCH_ZONES_CATALOG[z];
              const isActive = effectiveActiveZone === z;
              return (
                <div
                  key={z}
                  className={`px-2 py-1 rounded-lg border font-semibold transition-all ${
                    isActive
                      ? meta.bgClass
                      : 'bg-slate-950/60 border-slate-800 text-slate-500'
                  }`}
                >
                  {meta.shortLabel}
                </div>
              );
            })}
          </div>
          {cameraMode === 'moving' && cameraViewport && (
            <div className="bg-slate-950/70 px-2.5 py-1.5 rounded-lg border border-slate-800 flex items-center justify-between gap-2 text-[11px]">
              <span className="text-cyan-300 flex items-center gap-1 truncate">
                <Compass className="w-3 h-3 shrink-0" />
                <span className="truncate">{cameraViewport.detectedLandmark}</span>
              </span>
              <span className="font-mono text-slate-400 shrink-0">
                {Math.round(cameraViewport.xStartMeters)}–{Math.round(cameraViewport.xEndMeters)}m
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}
