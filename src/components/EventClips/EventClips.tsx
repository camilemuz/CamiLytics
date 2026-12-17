import React, { useState } from 'react';
import {
  MatchEvent,
  MatchEventType,
  PitchZone,
  PITCH_ZONES_CATALOG,
  TACTICAL_ACTIONS_CATALOG,
} from '../../types/events';
import { PlayerStats } from '../../types/match';
import {
  Play,
  Sparkles,
  Search,
  Download,
  Flame,
  AlertTriangle,
  Target,
  ShieldAlert,
  Flag,
  CheckCircle2,
  XCircle,
  Edit3,
  Send,
  Crosshair,
  PenTool,
  UserCheck,
  ListPlus,
} from 'lucide-react';

interface EventClipsProps {
  events: MatchEvent[];
  players?: PlayerStats[];
  onPlayClip: (event: MatchEvent) => void;
  onExportClip?: (event: MatchEvent) => void;
  activeEventId: string | null;
  onConfirmEvent?: (event: MatchEvent) => void;
  onCorrectEvent?: (
    event: MatchEvent,
    correctType: MatchEventType,
    correctZone: PitchZone,
    note?: string
  ) => void;
  onRejectEvent?: (event: MatchEvent) => void;
  onAssignPlayer?: (eventId: string, player: PlayerStats | null) => void;
  onAddClipToPlaylist?: (event: MatchEvent) => void;
}

export const EventClips: React.FC<EventClipsProps> = ({
  events,
  players = [],
  onPlayClip,
  onExportClip,
  activeEventId,
  onConfirmEvent,
  onCorrectEvent,
  onRejectEvent,
  onAssignPlayer,
  onAddClipToPlaylist,
}) => {
  const [filterType, setFilterType] = useState<string>('ALL');
  const [filterPlayer, setFilterPlayer] = useState<string>('ALL');
  const [filterZone, setFilterZone] = useState<'ALL' | PitchZone>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editType, setEditType] = useState<MatchEventType>('BAD_PASS');
  const [editZone, setEditZone] = useState<PitchZone>('ZONA_2');
  const [editNote, setEditNote] = useState<string>('');

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const getEventIcon = (type: MatchEventType) => {
    switch (type) {
      case 'GOAL':
        return <Flame className="w-4 h-4 text-emerald-400" />;
      case 'BAD_PASS':
      case 'BAD_CROSS':
      case 'BAD_HEADER':
        return <AlertTriangle className="w-4 h-4 text-orange-400" />;
      case 'TURNOVER_LOST':
        return <ShieldAlert className="w-4 h-4 text-rose-400" />;
      case 'LONG_PASS':
        return <Send className="w-4 h-4 text-sky-400" />;
      case 'GOOD_THROUGH_BALL':
      case 'GOOD_CROSS':
        return <Crosshair className="w-4 h-4 text-emerald-400" />;
      case 'FOUL':
      case 'YELLOW_CARD':
      case 'RED_CARD':
        return <AlertTriangle className="w-4 h-4 text-rose-400" />;
      case 'SHOT_ON_TARGET':
      case 'SHOT_OFF_TARGET':
        return <Target className="w-4 h-4 text-cyan-400" />;
      case 'INTERCEPTION':
        return <ShieldAlert className="w-4 h-4 text-purple-400" />;
      case 'OFFSIDE':
        return <Flag className="w-4 h-4 text-amber-400" />;
      default:
        return <Sparkles className="w-4 h-4 text-emerald-400" />;
    }
  };

  const visibleEvents = events.filter((e) => e.feedbackStatus !== 'rejected');
  const doubtfulCount = visibleEvents.filter(
    (e) => e.aiConfidence < 0.78 && e.feedbackStatus !== 'confirmed' && e.feedbackStatus !== 'corrected'
  ).length;
  const annotatedCount = visibleEvents.filter(
    (e) => e.telestratorDrawings && e.telestratorDrawings.length > 0
  ).length;

  const filteredEvents = visibleEvents.filter((evt) => {
    const isOpponentGoal = evt.type === 'GOAL' && evt.team === 'away';
    const isOwnGoalForUs = evt.type === 'GOAL' && evt.team === 'home';
    if (
      filterType === 'ERRORS' &&
      !isOpponentGoal &&
      ![
        'BAD_PASS',
        'TURNOVER_LOST',
        'BAD_CROSS',
        'BAD_HEADER',
        'FOUL',
        'YELLOW_CARD',
        'RED_CARD',
        'OFFSIDE',
        'TACTICAL_GAP',
        'SHOT_OFF_TARGET',
      ].includes(evt.type)
    ) {
      return false;
    }
    if (
      filterType === 'POSITIVE' &&
      !isOwnGoalForUs &&
      ![
        'LONG_PASS',
        'GOOD_THROUGH_BALL',
        'GOOD_CROSS',
        'SHOT_ON_TARGET',
        'INTERCEPTION',
        'KEY_PASS',
        'CORNER_KICK',
      ].includes(evt.type)
    ) {
      return false;
    }
    if (filterType === 'DOUBTFUL') {
      if (evt.aiConfidence >= 0.78 || evt.feedbackStatus === 'confirmed' || evt.feedbackStatus === 'corrected') {
        return false;
      }
    }
    if (filterType === 'ANNOTATED') {
      if (!evt.telestratorDrawings || evt.telestratorDrawings.length === 0) {
        return false;
      }
    }
    if (filterType === 'GOALS' && !['GOAL', 'SHOT_ON_TARGET', 'SHOT_OFF_TARGET'].includes(evt.type)) {
      return false;
    }

    if (filterZone !== 'ALL' && evt.zone !== filterZone) {
      return false;
    }

    if (filterPlayer !== 'ALL') {
      const num = evt.primaryPlayerNumber != null ? `num:${evt.primaryPlayerNumber}` : '';
      if (evt.primaryPlayerId !== filterPlayer && num !== filterPlayer) {
        return false;
      }
    }

    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return (
        evt.title.toLowerCase().includes(q) ||
        evt.description.toLowerCase().includes(q) ||
        (evt.primaryPlayerName || '').toLowerCase().includes(q) ||
        evt.tags.some((t) => t.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const playerFilterOptions = (() => {
    const map = new Map<string, string>();
    for (const p of players) {
      map.set(p.id, `#${p.number} ${p.name}`);
    }
    for (const e of visibleEvents) {
      if (e.primaryPlayerNumber != null) {
        const key = `num:${e.primaryPlayerNumber}`;
        if (!map.has(key) && !(e.primaryPlayerId && map.has(e.primaryPlayerId))) {
          map.set(key, e.primaryPlayerName || `Jugador #${e.primaryPlayerNumber}`);
        }
      }
    }
    return Array.from(map.entries());
  })();

  const openEditor = (evt: MatchEvent, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingId(evt.id);
    setEditType(evt.type);
    setEditZone(evt.zone || 'ZONA_2');
    setEditNote(evt.coachNote || '');
  };

  const saveEdit = (evt: MatchEvent, e: React.MouseEvent) => {
    e.stopPropagation();
    if (onCorrectEvent) {
      onCorrectEvent(evt, editType, editZone, editNote.trim() || undefined);
    }
    setEditingId(null);
  };

  return (
    <div className="glass-card p-4 flex flex-col h-full gap-3">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-base font-bold text-slate-100 flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-emerald-400" />
            Acciones Detectadas (IA & Zonas)
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Asigna dorsal, ancla pizarra o valida clips para entrenar la IA.
          </p>
        </div>
        <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
          {filteredEvents.length} clips
        </span>
      </div>

      {/* Search & Filter Controls */}
      <div className="flex flex-col gap-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            aria-label="Buscar clips y eventos"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar mal pase, centro, jugador, zona..."
            className="w-full bg-slate-950/80 border border-slate-800 rounded-xl pl-9 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition-colors"
          />
        </div>

        {/* Selector de jugador: muestra TODAS sus apariciones */}
        <div className="flex items-center gap-2">
          <select
            aria-label="Filtrar clips por jugador"
            value={filterPlayer}
            onChange={(e) => setFilterPlayer(e.target.value)}
            className="flex-1 bg-slate-950/80 border border-slate-800 rounded-xl px-3 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-500"
          >
            <option value="ALL">Todos los jugadores</option>
            {playerFilterOptions.map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
          {filterPlayer !== 'ALL' && (
            <span className="text-[11px] font-mono font-bold px-2 py-1 rounded-lg bg-cyan-500/10 text-cyan-300 border border-cyan-500/25 whitespace-nowrap">
              {filteredEvents.length} apariciones
            </span>
          )}
        </div>

        {/* Category Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 text-xs scrollbar-none">
          {[
            { id: 'ALL', label: `Todos (${visibleEvents.length})` },
            { id: 'ERRORS', label: 'Errores' },
            { id: 'POSITIVE', label: 'Positivas +' },
            { id: 'ANNOTATED', label: `Pizarra (${annotatedCount})` },
            { id: 'DOUBTFUL', label: `Dudosas IA (${doubtfulCount})` },
            { id: 'GOALS', label: 'Goles/Tiros' },
          ].map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilterType(tab.id)}
              className={`px-2.5 py-1 rounded-lg font-semibold transition-all whitespace-nowrap ${
                filterType === tab.id
                  ? 'bg-emerald-500 text-slate-950 shadow-md'
                  : 'bg-slate-950/60 text-slate-400 hover:text-white border border-slate-800'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Zone Filter Bar */}
        <div className="grid grid-cols-4 gap-1 text-[11px]">
          <button
            onClick={() => setFilterZone('ALL')}
            className={`py-1 rounded-lg font-bold border transition-all ${
              filterZone === 'ALL'
                ? 'bg-slate-700 text-white border-slate-600'
                : 'bg-slate-950/60 text-slate-400 border-slate-800 hover:text-white'
            }`}
          >
            Todas Zonas
          </button>
          {(['ZONA_1', 'ZONA_2', 'ZONA_3'] as PitchZone[]).map((z) => {
            const meta = PITCH_ZONES_CATALOG[z];
            return (
              <button
                key={z}
                onClick={() => setFilterZone(z)}
                className={`py-1 rounded-lg font-bold border transition-all truncate px-1 ${
                  filterZone === z
                    ? meta.bgClass
                    : 'bg-slate-950/60 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                {meta.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Clip Cards List */}
      <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar max-h-[540px]">
        {filteredEvents.map((evt) => {
          const isActive = activeEventId === evt.id;
          const zoneMeta = evt.zone ? PITCH_ZONES_CATALOG[evt.zone] : null;
          const isEditing = editingId === evt.id;
          const drawingsCount = evt.telestratorDrawings?.length || 0;
          const assignedPlayer = players.find((p) => p.id === evt.primaryPlayerId);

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
                <div className="flex items-start gap-2 min-w-0">
                  {evt.videoThumbnail ? (
                    <img
                      src={evt.videoThumbnail}
                      alt={evt.title}
                      className="w-16 h-10 rounded-lg object-cover border border-slate-700 shrink-0"
                    />
                  ) : (
                    <div className="p-1.5 rounded-lg bg-slate-900 border border-slate-800 shrink-0">
                      {getEventIcon(evt.type)}
                    </div>
                  )}
                  <div className="min-w-0">
                    <h3 className="text-xs font-bold text-slate-100 group-hover:text-emerald-400 transition-colors leading-snug">
                      {evt.title}
                    </h3>
                    <div className="flex items-center gap-1.5 flex-wrap mt-0.5">
                      <span className="text-[11px] font-mono text-slate-400">
                        {formatTime(evt.timestamp)}
                      </span>
                      {zoneMeta && (
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.2 rounded border ${zoneMeta.bgClass}`}
                        >
                          {zoneMeta.shortLabel}
                        </span>
                      )}
                      {drawingsCount > 0 && (
                        <span
                          className="inline-flex items-center gap-1 text-[10px] font-bold px-1.5 py-0.2 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30"
                          title="Este clip tiene dibujos del Telestrator anclados (pausa automática 3s)"
                        >
                          <PenTool className="w-2.5 h-2.5" />
                          {drawingsCount}
                        </span>
                      )}
                      {evt.feedbackStatus === 'confirmed' && (
                        <span className="text-[10px] font-bold text-emerald-400">✓ Validado</span>
                      )}
                      {evt.feedbackStatus === 'corrected' && (
                        <span className="text-[10px] font-bold text-amber-400">✎ Corregido</span>
                      )}
                    </div>
                  </div>
                </div>

                {/* AI Confidence Badge */}
                <div
                  className={`flex items-center gap-1 border px-1.5 py-0.5 rounded text-[11px] font-mono font-bold shrink-0 ${
                    evt.aiConfidence < 0.78
                      ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                      : 'bg-emerald-500/10 border-emerald-500/20 text-emerald-400'
                  }`}
                  title={
                    evt.aiConfidence < 0.78
                      ? 'Confianza media/baja: recomendada revisión del entrenador'
                      : 'Alta confianza IA'
                  }
                >
                  <Sparkles className="w-2.5 h-2.5" />
                  <span>{(evt.aiConfidence * 100).toFixed(0)}%</span>
                </div>
              </div>

              {/* Description */}
              <p className="text-xs text-slate-300 line-clamp-2 leading-relaxed">
                {evt.description}
              </p>

              {/* Quick 1-Click Player Assignment Row */}
              {onAssignPlayer && players.length > 0 && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="flex items-center gap-1.5 bg-slate-900/70 px-2 py-1 rounded-lg border border-slate-800/80"
                >
                  <UserCheck className="w-3 h-3 text-cyan-400 shrink-0" />
                  <select
                    aria-label="Asignar jugador al clip"
                    value={evt.primaryPlayerId || ''}
                    onChange={(e) => {
                      const found = players.find((p) => p.id === e.target.value) || null;
                      onAssignPlayer(evt.id, found);
                    }}
                    className="flex-1 bg-transparent text-[11px] font-semibold text-slate-200 focus:outline-none cursor-pointer"
                  >
                    <option value="" className="bg-slate-950 text-slate-400">
                      + Asignar jugador / dorsal...
                    </option>
                    {players.map((p) => (
                      <option key={p.id} value={p.id} className="bg-slate-950 text-slate-100">
                        #{p.number} {p.name} ({p.team === 'home' ? 'Local' : 'Rival'})
                      </option>
                    ))}
                  </select>
                  {assignedPlayer && (
                    <span className="text-[10px] font-mono font-bold text-cyan-300 shrink-0">
                      #{assignedPlayer.number}
                    </span>
                  )}
                </div>
              )}

              {/* Inline Correction Form */}
              {isEditing && (
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="bg-slate-900/95 border border-amber-500/30 rounded-lg p-2.5 flex flex-col gap-2"
                >
                  <div className="grid grid-cols-2 gap-1.5">
                    <select
                      value={editType}
                      onChange={(e) => setEditType(e.target.value as MatchEventType)}
                      className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100"
                    >
                      {TACTICAL_ACTIONS_CATALOG.map((a) => (
                        <option key={a.type} value={a.type}>
                          {a.label}
                        </option>
                      ))}
                      <option value="GOAL">Gol</option>
                      <option value="SHOT_ON_TARGET">Tiro a Puerta</option>
                      <option value="FOUL">Falta</option>
                    </select>
                    <select
                      value={editZone}
                      onChange={(e) => setEditZone(e.target.value as PitchZone)}
                      className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-100"
                    >
                      <option value="ZONA_1">Zona 1 (Inicial)</option>
                      <option value="ZONA_2">Zona 2 (Creación)</option>
                      <option value="ZONA_3">Zona 3 (Finalización)</option>
                    </select>
                  </div>
                  <input
                    type="text"
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                    placeholder="Nota para que la IA aprenda..."
                    className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-xs text-slate-200"
                  />
                  <div className="flex justify-end gap-1.5">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingId(null);
                      }}
                      className="px-2 py-1 rounded bg-slate-800 text-slate-300 text-[11px] font-semibold"
                    >
                      Cancelar
                    </button>
                    <button
                      onClick={(e) => saveEdit(evt, e)}
                      className="px-2.5 py-1 rounded bg-amber-500 text-slate-950 text-[11px] font-bold"
                    >
                      Enseñar Corrección
                    </button>
                  </div>
                </div>
              )}

              {/* Footer: Coach Training Feedback + Playlist + Play/Export */}
              <div className="flex items-center justify-between pt-1.5 border-t border-slate-800/60 gap-1">
                <div className="flex items-center gap-1">
                  {onConfirmEvent && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onConfirmEvent(evt);
                      }}
                      className="p-1 rounded-md bg-emerald-500/10 hover:bg-emerald-500/25 text-emerald-400 border border-emerald-500/20 transition-all"
                      title="Confirmar acierto (entrena a la IA)"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {onCorrectEvent && (
                    <button
                      onClick={(e) => openEditor(evt, e)}
                      className="p-1 rounded-md bg-amber-500/10 hover:bg-amber-500/25 text-amber-400 border border-amber-500/20 transition-all"
                      title="Corregir acción o zona (entrena a la IA)"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {onRejectEvent && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onRejectEvent(evt);
                      }}
                      className="p-1 rounded-md bg-rose-500/10 hover:bg-rose-500/25 text-rose-400 border border-rose-500/20 transition-all"
                      title="Marcar como falso positivo"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                    </button>
                  )}
                  {onAddClipToPlaylist && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onAddClipToPlaylist(evt);
                      }}
                      className="p-1 rounded-md bg-cyan-500/10 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/20 transition-all"
                      title="Añadir clip a Playlist de Charla Técnica"
                    >
                      <ListPlus className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  {onExportClip && (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onExportClip(evt);
                      }}
                      className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white border border-slate-800 transition-all"
                      title="Exportar clip"
                    >
                      <Download className="w-3 h-3" />
                    </button>
                  )}

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onPlayClip(evt);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500 text-emerald-400 hover:text-slate-950 text-xs font-bold transition-all"
                  >
                    <Play className="w-3 h-3 fill-current" />
                    <span>Ver</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}

        {filteredEvents.length === 0 && (
          <div className="p-8 text-center text-slate-500 text-xs">
            No se encontraron eventos con los filtros seleccionados.
          </div>
        )}
      </div>
    </div>
  );
};
