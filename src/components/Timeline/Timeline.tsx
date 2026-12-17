import React, { useRef, useState } from 'react';
import { 
  Play, 
  Pause, 
  SkipBack, 
  SkipForward, 
  RotateCcw, 
  Gauge, 
  Sparkles,
  Volume2,
  Volume1,
  VolumeX,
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
  volume?: number;
  isMuted?: boolean;
  onChangeVolume?: (volume: number) => void;
  onToggleMute?: () => void;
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
  volume = 1,
  isMuted = false,
  onChangeVolume,
  onToggleMute,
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

  const handleSeekClientX = (clientX: number) => {
    const bar = progressBarRef.current;
    if (!bar) return;
    const rect = bar.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onSeek(ratio * duration);
  };

  const handleProgressBarClick = (e: React.MouseEvent<HTMLDivElement>) => {
    handleSeekClientX(e.clientX);
  };

  const handleProgressBarTouch = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length > 0) {
      handleSeekClientX(e.touches[0].clientX);
    }
  };

  const progressPercent = (currentTime / (duration || 1)) * 100;

  return (
    <div className="glass-card p-2.5 sm:p-3 flex flex-col gap-2.5">
      {/* Top Controls Bar (Responsive wrap on phones) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Left: Playback buttons & Frame Step */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Frame Step Back */}
          <button
            onClick={() => onStepFrame('prev')}
            className="p-2 sm:p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-all"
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
            className="p-2 sm:p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-all"
            title="Fotograma Siguiente (Flecha Der)"
          >
            <SkipForward className="w-4 h-4" />
          </button>

          {/* Restart */}
          <button
            onClick={() => onSeek(0)}
            className="p-2 sm:p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white transition-all"
            title="Reiniciar vídeo (Inicio)"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Center: Timecode Counter */}
        <div className="flex items-center gap-1.5 sm:gap-2 bg-slate-950/80 px-2.5 sm:px-3.5 py-1.5 rounded-xl border border-slate-800 font-mono text-xs sm:text-sm tracking-wider">
          <span className="text-emerald-400 font-bold">{formatTime(currentTime)}</span>
          <span className="text-slate-600">/</span>
          <span className="text-slate-400">{formatTime(duration)}</span>
        </div>

        {/* Right: Volume Control + Playback Speed Selector */}
        <div className="flex flex-wrap items-center gap-2">
          {onChangeVolume && onToggleMute && (
            <div className="flex items-center gap-1.5 bg-slate-950/60 px-2.5 py-1 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={onToggleMute}
                aria-label={isMuted || volume === 0 ? 'Activar sonido' : 'Silenciar vídeo'}
                title={isMuted || volume === 0 ? 'Activar sonido (M)' : 'Silenciar (M)'}
                className="text-slate-300 hover:text-emerald-400 transition-colors"
              >
                {isMuted || volume === 0 ? (
                  <VolumeX className="w-4 h-4 text-rose-400" />
                ) : volume < 0.5 ? (
                  <Volume1 className="w-4 h-4 text-emerald-400" />
                ) : (
                  <Volume2 className="w-4 h-4 text-emerald-400" />
                )}
              </button>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={isMuted ? 0 : volume}
                onChange={(e) => onChangeVolume(Number(e.target.value))}
                aria-label="Volumen del vídeo"
                className="w-16 sm:w-20 accent-emerald-400 cursor-pointer"
              />
              <span className="text-[10px] font-mono text-slate-400 w-7 text-right tabular-nums">
                {Math.round((isMuted ? 0 : volume) * 100)}%
              </span>
            </div>
          )}

          <div className="flex items-center gap-1 bg-slate-950/60 px-2 py-1 rounded-xl border border-slate-800 text-xs sm:text-sm overflow-x-auto max-w-full scrollbar-none">
            <Gauge className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
            {[0.25, 0.5, 1.0, 1.5, 2.0].map((rate) => (
              <button
                key={rate}
                onClick={() => onChangePlaybackRate(rate)}
                className={`px-1.5 py-0.5 rounded font-mono text-[11px] sm:text-xs font-semibold transition-all shrink-0 ${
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
      </div>

      {/* Main Interactive Progress Bar with AI Event Markers (Touch Friendly) */}
      <div className="relative pt-2 pb-1">
        <div
          ref={progressBarRef}
          onClick={handleProgressBarClick}
          onTouchStart={handleProgressBarTouch}
          onTouchMove={handleProgressBarTouch}
          role="slider"
          tabIndex={0}
          aria-label="Línea de tiempo del vídeo"
          aria-valuemin={0}
          aria-valuemax={duration}
          aria-valuenow={currentTime}
          className="relative h-8 sm:h-6 bg-slate-950 rounded-xl cursor-pointer border border-slate-800/80 flex items-center group overflow-hidden touch-none"
        >
          {/* Progress Bar Fill */}
          <div
            className="h-full bg-gradient-to-r from-emerald-500/50 to-teal-400/80 transition-all duration-75 relative"
            style={{ width: `${progressPercent}%` }}
          >
            <div className="absolute right-0 top-0 bottom-0 w-1 bg-white shadow-md shadow-white/50" />
          </div>

          {/* AI Event Markers */}
          {events
            .filter((e) => e.feedbackStatus !== 'rejected')
            .map((evt) => {
              const leftPercent = Math.max(0, Math.min(100, (evt.timestamp / (duration || 1)) * 100));
              let markerColor = '#3B82F6';
              if (evt.type === 'GOAL' || evt.type === 'GOOD_CROSS' || evt.type === 'GOOD_THROUGH_BALL') markerColor = '#10B981';
              if (evt.type === 'FOUL' || evt.type === 'TURNOVER_LOST' || evt.type === 'BAD_CROSS') markerColor = '#EF4444';
              if (evt.type === 'BAD_PASS') markerColor = '#F97316';
              if (evt.type === 'YELLOW_CARD' || evt.type === 'BAD_HEADER') markerColor = '#EAB308';
              if (evt.type === 'SHOT_ON_TARGET' || evt.type === 'LONG_PASS') markerColor = '#38BDF8';
              if (evt.type === 'INTERCEPTION') markerColor = '#A855F7';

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
            className="absolute -top-12 z-20 -translate-x-1/2 bg-slate-950 text-slate-100 text-xs px-2.5 py-1.5 rounded-lg border border-slate-700 shadow-xl pointer-events-none whitespace-nowrap flex items-center gap-1.5"
            style={{ left: `${Math.max(12, Math.min(88, (hoverEvent.timestamp / (duration || 1)) * 100))}%` }}
          >
            <Sparkles className="w-3 h-3 text-emerald-400" />
            <span className="font-bold">{hoverEvent.title}</span>
            {hoverEvent.zone && (
              <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-slate-800 text-amber-300">
                {hoverEvent.zone.replace('_', ' ')}
              </span>
            )}
            <span className="text-[11px] text-slate-400 font-mono">
              ({formatTime(hoverEvent.timestamp)})
            </span>
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 px-1">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-orange-500" /> Mal Pase
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-rose-500" /> Pérdida / Mal Centro
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-yellow-400" /> Mal Cabeceo
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-sky-400" /> Pase Largo
          </span>
          <span className="flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-emerald-400" /> Habilitación / Buen Centro / Gol
          </span>
        </div>
        <div className="flex items-center gap-1 text-emerald-400 font-semibold">
          <Sparkles className="w-3 h-3" />
          <span>{events.filter((e) => e.feedbackStatus !== 'rejected').length} Eventos IA</span>
        </div>
      </div>
    </div>
  );
};
