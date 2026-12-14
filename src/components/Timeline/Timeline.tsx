import React, { useRef, useState } from 'react';
import { 
  Play, 
  Pause, 
  SkipBack, 
  SkipForward, 
  RotateCcw, 
  Gauge, 
  Sparkles,
  } from 'lucide-react';
import { MatchEvent } from '../../types/events';

interface TimelineProps {
  currentTime: number;
  duration: number;
  isPlaying: boolean;
  onSeek: (time: number) => void;
  onTogglePlay: () => void;
  onStepFrame: (direction: 'prev' | 'next') => void;
  playbackRate: number;
  onChangePlaybackRate: (rate: number) => void;
  events: MatchEvent[];
  onSelectEvent: (event: MatchEvent) => void;
}

export const Timeline: React.FC<TimelineProps> = ({
  currentTime,
  duration,
  isPlaying,
  onSeek,
  onTogglePlay,
  onStepFrame,
  playbackRate,
  onChangePlaybackRate,
  events,
  onSelectEvent
}) => {
  const progressBarRef = useRef<HTMLDivElement | null>(null);
  const [hoverEvent, setHoverEvent] = useState<MatchEvent | null>(null);

  // Formato mm:ss.ms
  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    const ms = Math.floor((secs % 1) * 10);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}.${ms}`;
  };

  const handleProgressBarClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const bar = progressBarRef.current;
    if (!bar) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    onSeek(ratio * duration);
  };

  const progressPercent = (currentTime / (duration || 1)) * 100;

  return (
    <div className="glass-card p-3 flex flex-col gap-2.5">
      {/* Top Controls Bar */}
      <div className="flex items-center justify-between">
        {/* Left: Playback buttons & Frame Step */}
        <div className="flex items-center gap-2">
          {/* Frame Step Back */}
          <button
            onClick={() => onStepFrame('prev')}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-all"
            title="Fotograma Anterior (Flecha Izq)"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          {/* Main Play/Pause Button */}
          <button
            onClick={onTogglePlay}
            className="p-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 font-black shadow-lg shadow-emerald-500/25 transition-all transform active:scale-95"
            title="Reproducir / Pausar (Espacio)"
          >
            {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
          </button>

          {/* Frame Step Forward */}
          <button
            onClick={() => onStepFrame('next')}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-all"
            title="Fotograma Siguiente (Flecha Der)"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          {/* Restart */}
          <button
            onClick={() => onSeek(0)}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-all ml-1"
            title="Reiniciar vídeo (Inicio)"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Center: Timecode Counter */}
        <div className="flex items-center gap-2 bg-slate-950/80 px-3.5 py-1.5 rounded-xl border border-slate-800 font-mono text-sm tracking-wider">
          <span className="text-emerald-400 font-bold">{formatTime(currentTime)}</span>
          <span className="text-slate-600">/</span>
          <span className="text-slate-400">{formatTime(duration)}</span>
        </div>

        {/* Right: Playback Speed Selector */}
        <div className="flex items-center gap-1.5 bg-slate-950/60 px-2 py-1 rounded-xl border border-slate-800 text-sm">
          <Gauge className="w-3.5 h-3.5 text-emerald-400" />
          {[0.25, 0.5, 1.0, 1.5, 2.0].map((rate) => (
            <button
              key={rate}
              onClick={() => onChangePlaybackRate(rate)}
              className={`px-1.5 py-0.5 rounded font-mono text-xs font-semibold transition-all ${
                playbackRate === rate
                  ? 'bg-emerald-500 text-slate-950 font-bold'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {rate}x
            </button>
          ))}
        </div>
      </div>

      {/* Main Interactive Progress Bar with AI Event Markers */}
      <div className="relative pt-2 pb-1">
        <div
          ref={progressBarRef}
          onClick={handleProgressBarClick}
          role="slider"
          tabIndex={0}
          aria-label="Línea de tiempo del vídeo"
          aria-valuemin={0}
          aria-valuemax={duration}
          aria-valuenow={currentTime}
          className="relative h-6 bg-slate-950 rounded-xl cursor-pointer border border-slate-800/80 flex items-center group overflow-hidden"
        >
          {/* Progress Bar Fill */}
          <div
            className="h-full bg-gradient-to-r from-emerald-500/50 to-teal-400/80 transition-all duration-75 relative"
            style={{ width: `${progressPercent}%` }}
          >
            <div className="absolute right-0 top-0 bottom-0 w-1 bg-white shadow-md shadow-white/50" />
          </div>

          {/* AI Event Markers */}
          {events.map((evt) => {
            const leftPercent = (evt.timestamp / duration) * 100;
            let markerColor = '#3B82F6'; // Default Blue
            if (evt.type === 'GOAL') markerColor = '#10B981'; // Green
            if (evt.type === 'FOUL') markerColor = '#EF4444'; // Red
            if (evt.type === 'YELLOW_CARD') markerColor = '#EAB308'; // Yellow
            if (evt.type === 'SHOT_ON_TARGET') markerColor = '#00F5D4'; // Cyan
            if (evt.type === 'INTERCEPTION') markerColor = '#A855F7'; // Purple

            return (
              <div
                key={evt.id}
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectEvent(evt);
                  onSeek(evt.clipStart);
                }}
                onMouseEnter={() => setHoverEvent(evt)}
                onMouseLeave={() => setHoverEvent(null)}
                className="absolute top-0 bottom-0 w-2.5 -translate-x-1/2 flex items-center justify-center cursor-pointer group/marker z-10"
                style={{ left: `${leftPercent}%` }}
              >
                <div
                  className="w-1.5 h-4 rounded-full transition-transform group-hover/marker:scale-150 shadow-sm"
                  style={{ backgroundColor: markerColor }}
                />
              </div>
            );
          })}
        </div>

        {/* Tooltip on Hover of an Event Marker */}
        {hoverEvent && (
          <div
            className="absolute -top-12 z-20 -translate-x-1/2 bg-slate-950 text-slate-100 text-sm px-2.5 py-1.5 rounded-lg border border-slate-700 shadow-xl pointer-events-none whitespace-nowrap flex items-center gap-1.5"
            style={{ left: `${(hoverEvent.timestamp / duration) * 100}%` }}
          >
            <Sparkles className="w-3 h-3 text-emerald-400" />
            <span className="font-bold">{hoverEvent.title}</span>
            <span className="text-xs text-slate-400 font-mono">
              ({formatTime(hoverEvent.timestamp)})
            </span>
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="flex items-center justify-between text-xs text-slate-400 px-1">
        <div className="flex items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-400" /> Gol
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-rose-500" /> Falta
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-cyan-400" /> Tiro a Puerta
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-yellow-400" /> Tarjeta
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-purple-400" /> Recuperación
          </span>
        </div>
        <div className="flex items-center gap-1 text-emerald-400 font-semibold">
          <Sparkles className="w-3 h-3" />
          <span>{events.length} Eventos Detectados con IA</span>
        </div>
      </div>
    </div>
  );
};
