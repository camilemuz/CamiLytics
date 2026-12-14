import React, { useRef, useEffect, useState } from 'react';
import { PlayerStats } from '../../types/match';
import { Swords, X } from 'lucide-react';

interface PlayerComparisonModalProps {
  isOpen: boolean;
  onClose: () => void;
  players: PlayerStats[];
}

export const PlayerComparisonModal: React.FC<PlayerComparisonModalProps> = ({
  isOpen,
  onClose,
  players
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [player1Id, setPlayer1Id] = useState<string>(players[9]?.id || 'H10'); // Vinicius Jr.
  const [player2Id, setPlayer2Id] = useState<string>(players[21]?.id || 'A11'); // Mbappé

  const p1 = players.find(p => p.id === player1Id) || players[0];
  const p2 = players.find(p => p.id === player2Id) || players[1];

  // Métricas para el gráfico de radar / telaraña (normalizadas de 0 a 100)
  const metrics = [
    { label: 'Velocidad Punta', v1: Math.min(100, (p1.topSpeedKmh / 37.5) * 100), v2: Math.min(100, (p2.topSpeedKmh / 37.5) * 100) },
    { label: 'Resistencia (km)', v1: Math.min(100, (p1.totalDistanceKm / 13.0) * 100), v2: Math.min(100, (p2.totalDistanceKm / 13.0) * 100) },
    { label: 'Sprints (>24km/h)', v1: Math.min(100, (p1.sprintsCount / 35.0) * 100), v2: Math.min(100, (p2.sprintsCount / 35.0) * 100) },
    { label: 'Pases y Precisión', v1: Math.min(100, (p1.passesCompleted / (p1.passesAttempted || 1)) * 100), v2: Math.min(100, (p2.passesCompleted / (p2.passesAttempted || 1)) * 100) },
    { label: 'Recuperaciones', v1: Math.min(100, (p1.interceptions / 14.0) * 100), v2: Math.min(100, (p2.interceptions / 14.0) * 100) },
    { label: 'Efectividad / Rating', v1: (p1.rating / 10.0) * 100, v2: (p2.rating / 10.0) * 100 }
  ];

  useEffect(() => {
    if (!isOpen) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const cx = width / 2;
    const cy = height / 2;
    const radius = Math.min(cx, cy) - 45;

    ctx.clearRect(0, 0, width, height);

    const totalAxes = metrics.length;
    const angleStep = (Math.PI * 2) / totalAxes;

    // 1. Dibujar círculos concéntricos de la telaraña
    const levels = 5;
    for (let l = 1; l <= levels; l++) {
      const r = (radius / levels) * l;
      ctx.beginPath();
      for (let i = 0; i < totalAxes; i++) {
        const angle = i * angleStep - Math.PI / 2;
        const x = cx + r * Math.cos(angle);
        const y = cy + r * Math.sin(angle);
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // 2. Dibujar ejes radiales y etiquetas de texto
    for (let i = 0; i < totalAxes; i++) {
      const angle = i * angleStep - Math.PI / 2;
      const x = cx + radius * Math.cos(angle);
      const y = cy + radius * Math.sin(angle);

      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(x, y);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
      ctx.stroke();

      // Etiquetas
      const labelX = cx + (radius + 22) * Math.cos(angle);
      const labelY = cy + (radius + 22) * Math.sin(angle);
      ctx.fillStyle = '#94A3B8';
      ctx.font = 'bold 10px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(metrics[i].label, labelX, labelY);
    }

    // 3. Dibujar Polígono del Jugador 1 (Cyan)
    ctx.beginPath();
    for (let i = 0; i < totalAxes; i++) {
      const angle = i * angleStep - Math.PI / 2;
      const r = (radius * (metrics[i].v1 / 100));
      const x = cx + r * Math.cos(angle);
      const y = cy + r * Math.sin(angle);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(0, 245, 212, 0.3)';
    ctx.fill();
    ctx.strokeStyle = '#00F5D4';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // 4. Dibujar Polígono del Jugador 2 (Rojo Neón)
    ctx.beginPath();
    for (let i = 0; i < totalAxes; i++) {
      const angle = i * angleStep - Math.PI / 2;
      const r = (radius * (metrics[i].v2 / 100));
      const x = cx + r * Math.cos(angle);
      const y = cy + r * Math.sin(angle);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 75, 75, 0.25)';
    ctx.fill();
    ctx.strokeStyle = '#FF4B4B';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  }, [isOpen, p1, p2]);

  if (!isOpen) return null;

  return (
    <div role="dialog" aria-modal="true" aria-label="Modal de Comparativa de Jugadores" className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-950/50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-400 to-rose-500 flex items-center justify-center text-slate-950 font-bold">
              <Swords className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">
                Comparativa Cara a Cara de Jugadores (Head-to-Head)
              </h2>
              <p className="text-xs text-slate-400">
                Análisis multidimensional de atributos físicos y tácticos mediante gráfico de radar.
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
        <div className="p-6 grid grid-cols-1 md:grid-cols-12 gap-6 overflow-y-auto items-center">
          {/* Left: Player 1 Card & Selector */}
          <div className="md:col-span-3 bg-slate-950/60 p-4 rounded-2xl border border-emerald-500/30 flex flex-col gap-3">
            <label className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider">
              Jugador 1 (Cyan)
            </label>
            <select
              value={player1Id}
              onChange={(e) => setPlayer1Id(e.target.value)}
              className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-emerald-400 font-bold"
            >
              {players.map(p => (
                <option key={p.id} value={p.id}>
                  #{p.number} {p.name} ({p.role})
                </option>
              ))}
            </select>

            <div className="pt-2 border-t border-slate-800 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Distancia:</span>
                <span className="font-mono font-bold text-emerald-400">{p1.totalDistanceKm} km</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Vel. Máx:</span>
                <span className="font-mono font-bold text-emerald-400">{p1.topSpeedKmh} km/h</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Sprints:</span>
                <span className="font-mono font-bold text-emerald-400">{p1.sprintsCount}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Nota:</span>
                <span className="font-mono font-bold text-emerald-400">{p1.rating.toFixed(1)}</span>
              </div>
            </div>
          </div>

          {/* Center: Radar Chart Canvas */}
          <div className="md:col-span-6 flex flex-col items-center justify-center">
            <canvas
              ref={canvasRef}
              width={380}
              height={340}
              className="max-w-full block"
            />
            <div className="flex items-center gap-6 mt-2 text-xs font-bold">
              <span className="flex items-center gap-1.5 text-emerald-400">
                <span className="w-3 h-3 rounded-full bg-emerald-400 inline-block" />
                {p1.name}
              </span>
              <span className="flex items-center gap-1.5 text-rose-400">
                <span className="w-3 h-3 rounded-full bg-rose-500 inline-block" />
                {p2.name}
              </span>
            </div>
          </div>

          {/* Right: Player 2 Card & Selector */}
          <div className="md:col-span-3 bg-slate-950/60 p-4 rounded-2xl border border-rose-500/30 flex flex-col gap-3">
            <label className="text-[11px] font-bold text-rose-400 uppercase tracking-wider">
              Jugador 2 (Rojo)
            </label>
            <select
              value={player2Id}
              onChange={(e) => setPlayer2Id(e.target.value)}
              className="bg-slate-900 border border-slate-800 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-rose-400 font-bold"
            >
              {players.map(p => (
                <option key={p.id} value={p.id}>
                  #{p.number} {p.name} ({p.role})
                </option>
              ))}
            </select>

            <div className="pt-2 border-t border-slate-800 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Distancia:</span>
                <span className="font-mono font-bold text-rose-400">{p2.totalDistanceKm} km</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Vel. Máx:</span>
                <span className="font-mono font-bold text-rose-400">{p2.topSpeedKmh} km/h</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Sprints:</span>
                <span className="font-mono font-bold text-rose-400">{p2.sprintsCount}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Nota:</span>
                <span className="font-mono font-bold text-rose-400">{p2.rating.toFixed(1)}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
