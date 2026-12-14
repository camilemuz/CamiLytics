import React, { useRef, useEffect, useState } from 'react';
import { PlayerStats, TeamStats } from '../../types/match';
import { HeatmapEngine } from '../../engine/heatmapEngine';
import { HomographyEngine } from '../../engine/homographyEngine';
import { Activity, Flame, Zap, Shield, X } from 'lucide-react';

interface HeatmapsModalProps {
  isOpen: boolean;
  onClose: () => void;
  players: PlayerStats[];
  homeTeam: TeamStats;
  awayTeam: TeamStats;
}

export const HeatmapsModal: React.FC<HeatmapsModalProps> = ({
  isOpen,
  onClose,
  players,
  homeTeam,
  awayTeam
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>(players[9]?.id || players[0]?.id || 'H10');
  const [teamFilter, setTeamFilter] = useState<'home' | 'away'>('home');

  const selectedPlayer = players.find(p => p.id === selectedPlayerId) || players[0];

  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas || !selectedPlayer) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    // 1. Dibujar Césped Táctico Oscuro
    ctx.clearRect(0, 0, width, height);
    ctx.fillStyle = '#03140c';
    ctx.fillRect(0, 0, width, height);

    // Franjas de corte
    for (let s = 0; s < 10; s += 2) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.015)';
      ctx.fillRect((s * width) / 10, 0, width / 10, height);
    }

    // Líneas del campo
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(4, 4, width - 8, height - 8);
    ctx.beginPath();
    ctx.moveTo(width / 2, 4);
    ctx.lineTo(width / 2, height - 4);
    ctx.stroke();

    // Círculo central
    const centerRadius = (9.15 / HomographyEngine.PITCH_LENGTH_METERS) * width;
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, centerRadius, 0, Math.PI * 2);
    ctx.stroke();

    // Áreas Grandes
    const boxDepth = (16.5 / HomographyEngine.PITCH_LENGTH_METERS) * width;
    const boxHeight = (40.32 / HomographyEngine.PITCH_WIDTH_METERS) * height;
    const boxTop = (height - boxHeight) / 2;
    ctx.strokeRect(4, boxTop, boxDepth, boxHeight);
    ctx.strokeRect(width - 4 - boxDepth, boxTop, boxDepth, boxHeight);

    // 2. Renderizar Heatmap Gaussiano con la paleta de calor
    if (selectedPlayer.heatPoints && selectedPlayer.heatPoints.length > 0) {
      // Generar puntos adicionales interpolados alrededor del punto base para mayor riqueza visual
      const enrichedPoints = [...selectedPlayer.heatPoints];
      selectedPlayer.heatPoints.forEach(pt => {
        for (let i = 0; i < 8; i++) {
          enrichedPoints.push({
            x: pt.x + (Math.sin(i * 1.2) * 12),
            y: pt.y + (Math.cos(i * 1.5) * 10),
            intensity: pt.intensity * 0.65
          });
        }
      });

      HeatmapEngine.renderHeatmap(ctx, enrichedPoints, width, height, {
        radius: 42,
        opacity: 0.8
      });
    }
  }, [isOpen, selectedPlayer]);

  if (!isOpen) return null;

  const teamPlayers = players.filter(p => p.team === teamFilter);

  return (
    <div role="dialog" aria-modal="true" aria-label="Modal de Mapas de Calor" className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-5xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-500 flex items-center justify-center text-slate-950 font-bold">
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">
                Mapas de Calor Tácticos & Rendimiento Físico
              </h2>
              <p className="text-xs text-slate-400">
                Distribución de ocupación posicional e intensidad física individual.
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition-all"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 grid grid-cols-1 lg:grid-cols-3 gap-6 overflow-y-auto">
          {/* Left: Player Selector & Teams */}
          <div className="flex flex-col gap-3">
            {/* Team Switcher */}
            <div className="grid grid-cols-2 gap-2 bg-slate-950/80 p-1 rounded-xl border border-slate-800">
              <button
                onClick={() => setTeamFilter('home')}
                className={`py-2 rounded-lg text-xs font-bold transition-all ${
                  teamFilter === 'home'
                    ? 'bg-emerald-500 text-slate-950 shadow-md'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {homeTeam.name}
              </button>

              <button
                onClick={() => setTeamFilter('away')}
                className={`py-2 rounded-lg text-xs font-bold transition-all ${
                  teamFilter === 'away'
                    ? 'bg-rose-500 text-white shadow-md'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {awayTeam.name}
              </button>
            </div>

            {/* Players List */}
            <div className="space-y-1.5 max-h-[360px] overflow-y-auto pr-1 custom-scrollbar">
              {teamPlayers.map((p) => {
                const isSelected = p.id === selectedPlayerId;
                return (
                  <button
                    key={p.id}
                    onClick={() => setSelectedPlayerId(p.id)}
                    className={`w-full p-2.5 rounded-xl border flex items-center justify-between text-left transition-all ${
                      isSelected
                        ? 'bg-slate-800/90 border-emerald-500 ring-1 ring-emerald-500/50'
                        : 'bg-slate-950/40 border-slate-800 hover:bg-slate-800/40'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="w-7 h-7 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center font-mono font-bold text-xs text-emerald-400">
                        #{p.number}
                      </span>
                      <div>
                        <div className="text-xs font-bold text-slate-100">{p.name}</div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          {p.role} • {p.totalDistanceKm} km
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-xs font-bold text-emerald-400 font-mono">
                        {p.rating.toFixed(1)}
                      </span>
                      <div className="text-[9px] text-slate-500 uppercase">Rating</div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Center & Right: 2D Heatmap Pitch & Detailed Physical Metrics */}
          <div className="lg:col-span-2 flex flex-col gap-4">
            {/* Heatmap Canvas */}
            <div className="relative rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 aspect-[105/68] shadow-inner">
              <canvas
                ref={canvasRef}
                width={700}
                height={453}
                className="w-full h-full block"
              />
              <div className="absolute top-3 left-3 bg-slate-950/80 px-2.5 py-1 rounded-lg border border-slate-800 text-[11px] font-bold text-emerald-400">
                Mapa de Calor: #{selectedPlayer?.number} {selectedPlayer?.name}
              </div>
            </div>

            {/* Physical & Tactical Stats Cards */}
            {selectedPlayer && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800 flex flex-col">
                  <span className="text-[11px] text-slate-400 flex items-center gap-1">
                    <Activity className="w-3.5 h-3.5 text-emerald-400" /> Distancia Total
                  </span>
                  <span className="text-lg font-mono font-black text-white mt-1">
                    {selectedPlayer.totalDistanceKm} <span className="text-xs text-slate-400 font-normal">km</span>
                  </span>
                </div>

                <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800 flex flex-col">
                  <span className="text-[11px] text-slate-400 flex items-center gap-1">
                    <Zap className="w-3.5 h-3.5 text-yellow-400" /> Velocidad Máx
                  </span>
                  <span className="text-lg font-mono font-black text-yellow-400 mt-1">
                    {selectedPlayer.topSpeedKmh} <span className="text-xs text-slate-400 font-normal">km/h</span>
                  </span>
                </div>

                <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800 flex flex-col">
                  <span className="text-[11px] text-slate-400 flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5 text-rose-400" /> Sprints (&gt;24km/h)
                  </span>
                  <span className="text-lg font-mono font-black text-rose-400 mt-1">
                    {selectedPlayer.sprintsCount} <span className="text-xs text-slate-400 font-normal">sprints</span>
                  </span>
                </div>

                <div className="bg-slate-950/60 p-3 rounded-xl border border-slate-800 flex flex-col">
                  <span className="text-[11px] text-slate-400 flex items-center gap-1">
                    <Shield className="w-3.5 h-3.5 text-cyan-400" /> Pases Completados
                  </span>
                  <span className="text-lg font-mono font-black text-cyan-400 mt-1">
                    {selectedPlayer.passesCompleted}/{selectedPlayer.passesAttempted}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
