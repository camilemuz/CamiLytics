import React, { useState } from 'react';
import {
  MatchEvent,
  PITCH_ZONES_CATALOG,
  TacticalPlaylist,
} from '../../types/events';
import {
  ListVideo,
  Plus,
  Play,
  Square,
  Trash2,
  Share2,
  Check,
  Sparkles,
  PenTool,
  X,
} from 'lucide-react';

interface PlaylistStudioProps {
  matchId: string;
  matchTitle: string;
  events: MatchEvent[];
  playlists: TacticalPlaylist[];
  activePlaylistId: string | null;
  activePlaylistClipIndex: number;
  onCreatePlaylist: (name: string, description: string, clipIds: string[]) => void;
  onDeletePlaylist: (playlistId: string) => void;
  onRemoveClipFromPlaylist: (playlistId: string, clipId: string) => void;
  onStartPlaylistPlayback: (playlist: TacticalPlaylist) => void;
  onStopPlaylistPlayback: () => void;
  onPlaySingleClip: (event: MatchEvent) => void;
}

export const PlaylistStudio: React.FC<PlaylistStudioProps> = ({
  matchId,
  matchTitle,
  events,
  playlists,
  activePlaylistId,
  activePlaylistClipIndex,
  onCreatePlaylist,
  onDeletePlaylist,
  onRemoveClipFromPlaylist,
  onStartPlaylistPlayback,
  onStopPlaylistPlayback,
  onPlaySingleClip,
}) => {
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);

  const visibleEvents = events.filter((e) => e.feedbackStatus !== 'rejected');
  const matchPlaylists = playlists.filter((p) => p.matchId === matchId || p.clipIds.some((id) => visibleEvents.some((e) => e.id === id)));

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleCreateCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    onCreatePlaylist(newName.trim(), newDesc.trim() || 'Playlist personalizada para charla técnica', []);
    setNewName('');
    setNewDesc('');
    setShowCreateForm(false);
  };

  const createSmartPlaylist = (kind: 'z1-errors' | 'z3-attack' | 'annotated') => {
    if (kind === 'z1-errors') {
      const ids = visibleEvents
        .filter(
          (e) =>
            e.zone === 'ZONA_1' &&
            ['BAD_PASS', 'TURNOVER_LOST', 'BAD_HEADER'].includes(e.type)
        )
        .map((e) => e.id);
      onCreatePlaylist(
        'Errores Críticos en Zona 1',
        'Pérdidas y malos pases en salida de balón para corregir en vestuario.',
        ids
      );
    } else if (kind === 'z3-attack') {
      const ids = visibleEvents
        .filter(
          (e) =>
            e.zone === 'ZONA_3' ||
            ['GOOD_CROSS', 'BAD_CROSS', 'GOOD_THROUGH_BALL', 'GOAL', 'SHOT_ON_TARGET'].includes(e.type)
        )
        .map((e) => e.id);
      onCreatePlaylist(
        'Ataque, Centros y Zona 3',
        'Secuencia completa de habilitaciones, centros y finalización.',
        ids
      );
    } else {
      const ids = visibleEvents
        .filter((e) => e.telestratorDrawings && e.telestratorDrawings.length > 0)
        .map((e) => e.id);
      onCreatePlaylist(
        'Charla con Pizarra Táctica',
        'Clips con dibujos del Telestrator y pausa automática de 3s.',
        ids
      );
    }
  };

  const handleCopyShareSummary = (pl: TacticalPlaylist) => {
    const plClips = pl.clipIds
      .map((id) => visibleEvents.find((e) => e.id === id))
      .filter((e): e is MatchEvent => Boolean(e));

    const lines = [
      `⚽ CHARLA TÉCNICA: ${pl.name}`,
      `Partido: ${matchTitle}`,
      pl.description ? `Foco: ${pl.description}` : '',
      '',
      ...plClips.map((c, idx) => {
        const z = c.zone ? PITCH_ZONES_CATALOG[c.zone].shortLabel : '';
        const playerStr = c.primaryPlayerName
          ? ` | Jugador: #${c.primaryPlayerNumber ?? ''} ${c.primaryPlayerName}`
          : '';
        const tipStr = c.coachTip ? `\n   💡 Ajuste: ${c.coachTip}` : '';
        return `${idx + 1}. [${formatTime(c.timestamp)}] ${c.title} (${z})${playerStr}${tipStr}`;
      }),
      '',
      'Generado con CamiLytics AI Pro',
    ].filter(Boolean);

    navigator.clipboard?.writeText(lines.join('\n')).catch(() => {});
    setCopiedId(pl.id);
    setTimeout(() => setCopiedId(null), 2500);
  };

  return (
    <div className="glass-card p-4 flex flex-col gap-3 border border-cyan-500/20">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-extrabold text-white flex items-center gap-2">
            <ListVideo className="w-4 h-4 text-cyan-400" />
            Playlists de Charla Técnica
          </h3>
          <p className="text-[11px] text-slate-400 mt-0.5">
            Agrupa clips, reprodúcelos en secuencia con pizarra y comparte el resumen por WhatsApp.
          </p>
        </div>

        <button
          onClick={() => setShowCreateForm((prev) => !prev)}
          className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-extrabold transition-all shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Nueva</span>
        </button>
      </div>

      {/* 1-Click Smart Playlists */}
      <div className="flex flex-wrap gap-1.5">
        <button
          onClick={() => createSmartPlaylist('z1-errors')}
          className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/25 text-[11px] font-bold transition-all"
        >
          <Sparkles className="w-3 h-3" />
          <span>Auto: Errores Zona 1</span>
        </button>
        <button
          onClick={() => createSmartPlaylist('z3-attack')}
          className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-300 border border-emerald-500/25 text-[11px] font-bold transition-all"
        >
          <Sparkles className="w-3 h-3" />
          <span>Auto: Centros y Zona 3</span>
        </button>
        <button
          onClick={() => createSmartPlaylist('annotated')}
          className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/25 text-[11px] font-bold transition-all"
        >
          <PenTool className="w-3 h-3" />
          <span>Auto: Con Pizarra</span>
        </button>
      </div>

      {/* Create Form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateCustom}
          className="bg-slate-950/80 border border-slate-800 rounded-xl p-3 flex flex-col gap-2"
        >
          <input
            type="text"
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="Nombre (ej: Salida de balón vs presión alta)"
            className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-400"
          />
          <input
            type="text"
            value={newDesc}
            onChange={(e) => setNewDesc(e.target.value)}
            placeholder="Objetivo táctico para el jugador (opcional)"
            className="bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-cyan-400"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 text-xs font-semibold"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-3 py-1 rounded-lg bg-cyan-500 text-slate-950 text-xs font-extrabold"
            >
              Crear Playlist
            </button>
          </div>
        </form>
      )}

      {/* Playlists List */}
      <div className="space-y-2 max-h-[260px] overflow-y-auto custom-scrollbar pr-1">
        {matchPlaylists.length === 0 ? (
          <div className="text-center py-5 text-xs text-slate-500 bg-slate-950/40 rounded-xl border border-dashed border-slate-800">
            Usa los botones <strong>Auto</strong> arriba o pulsa el ícono <strong>+Playlist</strong> en cualquier clip para armar tu charla técnica.
          </div>
        ) : (
          matchPlaylists.map((pl) => {
            const isPlayingThis = activePlaylistId === pl.id;
            const resolvedClips = pl.clipIds
              .map((id) => visibleEvents.find((e) => e.id === id))
              .filter((e): e is MatchEvent => Boolean(e));

            return (
              <div
                key={pl.id}
                className={`p-3 rounded-xl border transition-all flex flex-col gap-2 ${
                  isPlayingThis
                    ? 'bg-emerald-950/40 border-emerald-500/60 shadow-lg shadow-emerald-500/10'
                    : 'bg-slate-950/70 border-slate-800'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <h4 className="text-xs font-extrabold text-white truncate">{pl.name}</h4>
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800 text-cyan-300 font-bold shrink-0">
                        {resolvedClips.length} clips
                      </span>
                    </div>
                    {pl.description && (
                      <p className="text-[11px] text-slate-400 truncate mt-0.5">{pl.description}</p>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {isPlayingThis ? (
                      <button
                        onClick={onStopPlaylistPlayback}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500 text-white text-[11px] font-bold"
                      >
                        <Square className="w-3 h-3 fill-current" />
                        <span>Parar</span>
                      </button>
                    ) : (
                      <button
                        onClick={() => onStartPlaylistPlayback(pl)}
                        disabled={resolvedClips.length === 0}
                        className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-[11px] font-extrabold"
                      >
                        <Play className="w-3 h-3 fill-current" />
                        <span>Presentar</span>
                      </button>
                    )}

                    <button
                      onClick={() => handleCopyShareSummary(pl)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-slate-700"
                      title="Copiar guion de charla para WhatsApp / Jugadores"
                    >
                      {copiedId === pl.id ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Share2 className="w-3.5 h-3.5" />
                      )}
                    </button>

                    <button
                      onClick={() => onDeletePlaylist(pl.id)}
                      className="p-1.5 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 border border-slate-700"
                      title="Eliminar playlist"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Clip chips inside playlist */}
                {resolvedClips.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {resolvedClips.map((clip, idx) => (
                      <div
                        key={clip.id}
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-semibold border cursor-pointer ${
                          isPlayingThis && activePlaylistClipIndex === idx
                            ? 'bg-emerald-500 text-slate-950 border-emerald-400 font-extrabold'
                            : 'bg-slate-900 text-slate-300 border-slate-800 hover:border-slate-600'
                        }`}
                        onClick={() => onPlaySingleClip(clip)}
                      >
                        <span className="font-mono">{formatTime(clip.timestamp)}</span>
                        <span className="truncate max-w-[110px]">{clip.title}</span>
                        {clip.telestratorDrawings && clip.telestratorDrawings.length > 0 && (
                          <PenTool className="w-2.5 h-2.5 shrink-0" />
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveClipFromPlaylist(pl.id, clip.id);
                          }}
                          className="opacity-60 hover:opacity-100 ml-0.5"
                          title="Quitar de la playlist"
                        >
                          <X className="w-2.5 h-2.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
