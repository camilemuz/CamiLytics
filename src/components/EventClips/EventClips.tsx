import React, { useState } from 'react';
import { MatchEvent, MatchEventType } from '../../types/events';
import { 
  Play, 
  Sparkles, 
  Search, 
  Download, 
  Flame, 
  AlertTriangle, 
  Target, 
  ShieldAlert,
  Flag
} from 'lucide-react';

interface EventClipsProps {
  events: MatchEvent[];
  onPlayClip: (event: MatchEvent) => void;
  onExportClip?: (event: MatchEvent) => void;
  activeEventId: string | null;
}

export const EventClips: React.FC<EventClipsProps> = ({
  events,
  onPlayClip,
  onExportClip,
  activeEventId
}) => {

  const [filterType, setFilterType] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const getEventIcon = (type: MatchEventType) => {
    switch (type) {
      case 'GOAL':
        return <Flame className="w-4 h-4 text-emerald-400" />;
      case 'FOUL':
      case 'YELLOW_CARD':
      case 'RED_CARD':
        return <AlertTriangle className="w-4 h-4 text-rose-400" />;
      case 'SHOT_ON_TARGET':
      case 'SHOT_OFF_TARGET':
        return <Target className="w-4 h-4 text-cyan-400" />;
      case 'TURNOVER_LOST':
      case 'INTERCEPTION':
        return <ShieldAlert className="w-4 h-4 text-purple-400" />;
      case 'OFFSIDE':
        return <Flag className="w-4 h-4 text-amber-400" />;
      default:
        return <Sparkles className="w-4 h-4 text-emerald-400" />;
    }
  };

  const filteredEvents = events.filter(evt => {
    // Filtro por categoría
    if (filterType === 'FOULS' && !['FOUL', 'YELLOW_CARD', 'RED_CARD'].includes(evt.type)) return false;
    if (filterType === 'GOALS' && !['GOAL', 'SHOT_ON_TARGET', 'SHOT_OFF_TARGET'].includes(evt.type)) return false;
    if (filterType === 'TURNOVERS' && !['TURNOVER_LOST', 'INTERCEPTION'].includes(evt.type)) return false;

    // Filtro por búsqueda
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return (
        evt.title.toLowerCase().includes(q) ||
        evt.description.toLowerCase().includes(q) ||
        evt.tags.some(t => t.toLowerCase().includes(q))
      );
    }
    return true;
  });

  return (
    <div className="glass-card p-4 flex flex-col h-full gap-3.5">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            Clips & Highlights Automáticos (IA)
          </h2>
          <p className="text-sm text-slate-400 mt-0.5">
            Detección cinemática automática de acciones clave y jugadas de peligro.
          </p>
        </div>
        <span className="text-sm font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          {filteredEvents.length} clips
        </span>
      </div>

      {/* Search & Category Filter Tabs */}
      <div className="flex flex-col gap-2">
        {/* Search */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            aria-label="Buscar clips y eventos"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar por jugador, gol, falta, tiro..."
            className="w-full bg-slate-950/80 border border-slate-800 rounded-xl pl-9 pr-3 py-1.5 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition-colors"
          />
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-sm scrollbar-none">
          <button
            onClick={() => setFilterType('ALL')}
            className={`px-3 py-1 rounded-lg font-semibold transition-all whitespace-nowrap ${
              filterType === 'ALL'
                ? 'bg-emerald-500 text-slate-950 shadow-md'
                : 'bg-slate-950/60 text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            Todos ({events.length})
          </button>

          <button
            onClick={() => setFilterType('GOALS')}
            className={`px-3 py-1 rounded-lg font-semibold transition-all whitespace-nowrap ${
              filterType === 'GOALS'
                ? 'bg-emerald-500 text-slate-950 shadow-md'
                : 'bg-slate-950/60 text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            ⚽ Goles & Tiros
          </button>

          <button
            onClick={() => setFilterType('FOULS')}
            className={`px-3 py-1 rounded-lg font-semibold transition-all whitespace-nowrap ${
              filterType === 'FOULS'
                ? 'bg-emerald-500 text-slate-950 shadow-md'
                : 'bg-slate-950/60 text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            ⚠️ Faltas & Tarjetas
          </button>

          <button
            onClick={() => setFilterType('TURNOVERS')}
            className={`px-3 py-1 rounded-lg font-semibold transition-all whitespace-nowrap ${
              filterType === 'TURNOVERS'
                ? 'bg-emerald-500 text-slate-950 shadow-md'
                : 'bg-slate-950/60 text-slate-400 hover:text-white border border-slate-800'
            }`}
          >
            🛡️ Pérdidas & Recuperaciones
          </button>
        </div>
      </div>

      {/* Clip Cards List */}
      <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar max-h-[550px]">
        {filteredEvents.map((evt) => {
          const isActive = activeEventId === evt.id;

          return (
            <div
              key={evt.id}
              onClick={() => onPlayClip(evt)}
              className={`p-3 rounded-xl border transition-all cursor-pointer group flex flex-col gap-2 ${
                isActive
                  ? 'bg-slate-800/90 border-emerald-500 ring-1 ring-emerald-500/50 shadow-lg shadow-emerald-500/10'
                  : 'bg-slate-950/60 border-slate-800 hover:border-slate-700 hover:bg-slate-800/40'
              }`}
            >
              {/* Card Header */}
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="p-1.5 rounded-lg bg-slate-900 border border-slate-800">
                    {getEventIcon(evt.type)}
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-slate-100 group-hover:text-emerald-400 transition-colors">
                      {evt.title}
                    </h3>
                    <span className="text-xs font-mono text-slate-400">
                      Minuto {formatTime(evt.timestamp)} • Duración: {evt.duration}s
                    </span>
                  </div>
                </div>

                {/* AI Confidence Badge */}
                <div className="flex items-center gap-1 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded text-xs font-mono font-bold text-emerald-400">
                  <Sparkles className="w-2.5 h-2.5" />
                  <span>{(evt.aiConfidence * 100).toFixed(0)}% IA</span>
                </div>
              </div>

              {/* Description */}
              <p className="text-sm text-slate-300 line-clamp-2 leading-relaxed">
                {evt.description}
              </p>

              {/* Tags & Action Footer */}
              <div className="flex items-center justify-between pt-1 border-t border-slate-800/60">
                <div className="flex items-center gap-1 flex-wrap">
                  {evt.tags.map((tag) => (
                    <span
                      key={tag}
                      className="text-xs px-1.5 py-0.5 rounded bg-slate-900 text-slate-400 border border-slate-800"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>

                <div className="flex items-center gap-1.5">
                  {onExportClip && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onExportClip(evt);
                      }}
                      className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-800 transition-all"
                      title="Exportar vídeo MP4 de esta jugada con dibujos para WhatsApp"
                    >
                      <Download className="w-3 h-3" />
                    </button>
                  )}

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onPlayClip(evt);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 text-emerald-400 hover:text-slate-950 text-sm font-bold transition-all"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Ver Clip</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}


        {filteredEvents.length === 0 && (
          <div className="p-8 text-center text-slate-500 text-sm">
            No se encontraron eventos con los filtros seleccionados.
          </div>
        )}
      </div>
    </div>
  );
};
