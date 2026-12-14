import React, { useRef, useEffect } from 'react';
import { MatchFrame, PlayerTrackFrame } from '../../types/tracking';
import { HomographyEngine } from '../../engine/homographyEngine';
import { Crosshair, Shield, Zap } from 'lucide-react';

interface PitchRadarProps {
  currentFrame: MatchFrame | null;
  selectedPlayerId: string | null;
  onSelectPlayer: (id: string | null) => void;
  homeColor?: string;
  awayColor?: string;
}

export const PitchRadar: React.FC<PitchRadarProps> = ({
  currentFrame,
  selectedPlayerId,
  onSelectPlayer,
  homeColor = '#00F5D4',
  awayColor = '#FF4B4B'
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    // 1. Limpiar y dibujar césped táctico oscuro
    ctx.clearRect(0, 0, width, height);

    // Fondo del campo con gradiente verde oscuro táctico
    const pitchGrad = ctx.createLinearGradient(0, 0, width, height);
    pitchGrad.addColorStop(0, '#061a12');
    pitchGrad.addColorStop(1, '#020b08');
    ctx.fillStyle = pitchGrad;
    ctx.fillRect(0, 0, width, height);

    // Franjas de corte de césped sutiles
    const stripes = 10;
    const stripeW = width / stripes;
    for (let s = 0; s < stripes; s += 2) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.015)';
      ctx.fillRect(s * stripeW, 0, stripeW, height);
    }

    // 2. Líneas reglamentarias del campo (Blanco traslúcido)
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1.5;

    // Perímetro
    ctx.strokeRect(4, 4, width - 8, height - 8);

    // Línea de medio campo
    ctx.beginPath();
    ctx.moveTo(width / 2, 4);
    ctx.lineTo(width / 2, height - 4);
    ctx.stroke();

    // Círculo central
    const centerRadius = (9.15 / HomographyEngine.PITCH_LENGTH_METERS) * width;
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, centerRadius, 0, Math.PI * 2);
    ctx.stroke();

    // Punto central
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, 2.5, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.fill();

    // Áreas Grandes (16.5m de fondo, 40.32m de ancho)
    const boxDepth = (16.5 / HomographyEngine.PITCH_LENGTH_METERS) * width;
    const boxHeight = (40.32 / HomographyEngine.PITCH_WIDTH_METERS) * height;
    const boxTop = (height - boxHeight) / 2;

    // Área izquierda (Home)
    ctx.strokeRect(4, boxTop, boxDepth, boxHeight);
    // Área derecha (Away)
    ctx.strokeRect(width - 4 - boxDepth, boxTop, boxDepth, boxHeight);

    // Áreas Pequeñas (5.5m)
    const smallDepth = (5.5 / HomographyEngine.PITCH_LENGTH_METERS) * width;
    const smallHeight = (18.32 / HomographyEngine.PITCH_WIDTH_METERS) * height;
    const smallTop = (height - smallHeight) / 2;
    ctx.strokeRect(4, smallTop, smallDepth, smallHeight);
    ctx.strokeRect(width - 4 - smallDepth, smallTop, smallDepth, smallHeight);

    // Porterías exteriores
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    const goalHeight = (7.32 / HomographyEngine.PITCH_WIDTH_METERS) * height;
    const goalTop = (height - goalHeight) / 2;
    ctx.strokeRect(0, goalTop, 4, goalHeight);
    ctx.strokeRect(width - 4, goalTop, 4, goalHeight);

    if (!currentFrame) return;

    // 3. Dibujar Línea Defensiva de cada equipo (Conectando a los 4 defensas)
    const homeDefenders = currentFrame.players.filter(p => p.team === 'home' && p.role === 'DEF');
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

    // 4. Dibujar Jugadores (22 Nodos Tácticos)
    for (const p of currentFrame.players) {
      const norm = HomographyEngine.pitchToNormalizedCanvas(p.pitchPos);
      const px = norm.x * width;
      const py = norm.y * height;
      const isSelected = selectedPlayerId === p.id;

      let color = p.team === 'home' ? homeColor : awayColor;
      if (p.role === 'GK') color = '#10B981';

      // Aura de selección
      if (isSelected) {
        ctx.beginPath();
        ctx.arc(px, py, 13, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(0, 245, 212, 0.35)';
        ctx.fill();
        ctx.strokeStyle = '#00F5D4';
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      // Nodo del jugador
      ctx.beginPath();
      ctx.arc(px, py, isSelected ? 8 : 7, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Dorsal dentro o arriba del punto
      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 9px "JetBrains Mono", monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.number.toString(), px, py);
    }

    // 5. Balón de Fútbol
    if (currentFrame.ball && currentFrame.ball.isInPlay) {
      const bNorm = HomographyEngine.pitchToNormalizedCanvas(currentFrame.ball.pitchPos);
      const bx = bNorm.x * width;
      const by = bNorm.y * height;

      // Halo amarillo del balón
      ctx.beginPath();
      ctx.arc(bx, by, 7, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 230, 0, 0.35)';
      ctx.fill();

      // Balón
      ctx.beginPath();
      ctx.arc(bx, by, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }, [currentFrame, selectedPlayerId, homeColor, awayColor]);

  // Manejar clic en el radar para seleccionar jugador
  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas || !currentFrame) return;
    const rect = canvas.getBoundingClientRect();
    const clickX = ((e.clientX - rect.left) / rect.width) * HomographyEngine.PITCH_LENGTH_METERS;
    const clickY = ((e.clientY - rect.top) / rect.height) * HomographyEngine.PITCH_WIDTH_METERS;

    // Buscar jugador más cercano a menos de 5 metros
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

  return (
    <div className="glass-card p-3 flex flex-col gap-2">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <h3 className="text-sm font-bold text-slate-200 tracking-wide uppercase flex items-center gap-1.5">
            <Crosshair className="w-3.5 h-3.5 text-emerald-400" />
            Radar Táctico 2D (Homografía)
          </h3>
        </div>
        <div className="flex items-center gap-3 text-xs font-semibold text-slate-400">
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-400 inline-block" /> Local
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" /> Visitante
          </span>
        </div>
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

      {/* Live Ball & Danger Metrics Footer */}
      {currentFrame && (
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
            <span className={`font-mono font-bold ${
              currentFrame.dangerIndex > 75 ? 'text-rose-400' : currentFrame.dangerIndex > 45 ? 'text-yellow-400' : 'text-emerald-400'
            }`}>
              {currentFrame.dangerIndex}%
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
