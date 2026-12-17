import React, { useMemo, useState, useEffect } from 'react';
import { ChevronLeft, ChevronRight, Sparkles, UserCheck, X } from 'lucide-react';
import { MatchEvent } from '../../types/events';
import { PlayerStats } from '../../types/match';
import { MatchFrame } from '../../types/tracking';
import { PlayerAppearanceSummary } from '../../engine/gpuAnalysisService';

interface PlayerMomentsBarProps {
  players: PlayerStats[];
  events: MatchEvent[];
  frames: MatchFrame[];
  playerAppearances: PlayerAppearanceSummary[];
  homeTeamName: string;
  awayTeamName: string;
  homeColor: string;
  awayColor: string;
  selectedPlayerId: string | null;
  onSelectPlayer: (id: string | null) => void;
  onSeekToTime: (timeSeconds: number) => void;
  hasGpuTracking: boolean;
}

function formatDurationMMSS(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '00:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const PlayerMomentsBar: React.FC<PlayerMomentsBarProps> = ({
  players,
  events,
  frames,
  playerAppearances,
  homeTeamName,
  awayTeamName,
  homeColor,
  awayColor,
  selectedPlayerId,
  onSelectPlayer,
  onSeekToTime,
  hasGpuTracking,
}) => {
  const [teamFilter, setTeamFilter] = useState<'home' | 'away'>('home');
  const [momentIndex, setMomentIndex] = useState<number>(0);

  // Construir mapa unificado de momentos por jugador (GPU appearances + eventos + frames)
  const momentsByPlayer = useMemo(() => {
    const map = new Map<
      string,
      {
        playerId: string;
        number: number;
        name: string;
        team: 'home' | 'away';
        ocrVerified?: boolean;
        totalSeconds: number;
        moments: { start: number; end: number; label?: string }[];
        recMedia: number;
        lossFinal: number;
        totalRec: number;
        totalLoss: number;
        goals: number;
      }
    >();

    // 1. Sembrar desde playerAppearances (GPU real)
    for (const ap of playerAppearances) {
      map.set(ap.playerId, {
        playerId: ap.playerId,
        number: ap.number,
        name: ap.name,
        team: ap.team,
        ocrVerified: ap.ocrVerified,
        totalSeconds: ap.totalSeconds,
        moments: ap.moments.map((m) => ({ start: m.start, end: m.end })),
        recMedia: 0,
        lossFinal: 0,
        totalRec: 0,
        totalLoss: 0,
        goals: 0,
      });
    }

    // 2. Asegurar que todos los jugadores del roster aparezcan en la barra
    for (const p of players) {
      if (p.team !== 'home' && p.team !== 'away') continue;
      if (!map.has(p.id)) {
        map.set(p.id, {
          playerId: p.id,
          number: p.number,
          name: p.name,
          team: p.team,
          totalSeconds: 0,
          moments: [],
          recMedia: 0,
          lossFinal: 0,
          totalRec: 0,
          totalLoss: 0,
          goals: 0,
        });
      }
    }

    // 3. Si no hay playerAppearances de GPU, derivar segmentos desde frames (ej. demo)
    if (playerAppearances.length === 0 && frames.length > 0) {
      const tsByPid = new Map<string, number[]>();
      for (const f of frames) {
        for (const p of f.players) {
          if (p.team !== 'home' && p.team !== 'away') continue;
          const arr = tsByPid.get(p.id) || [];
          arr.push(f.timestamp);
          tsByPid.set(p.id, arr);
        }
      }
      tsByPid.forEach((tsList, pid) => {
        const entry = map.get(pid);
        if (!entry || tsList.length === 0) return;
        const sorted = [...tsList].sort((a, b) => a - b);
        const segs: { start: number; end: number }[] = [];
        let s = sorted[0];
        let e = sorted[0];
        for (let i = 1; i < sorted.length; i++) {
          if (sorted[i] - e <= 3.5) {
            e = sorted[i];
          } else {
            segs.push({ start: s, end: e });
            s = sorted[i];
            e = sorted[i];
          }
        }
        segs.push({ start: s, end: e });
        entry.moments = segs;
        entry.totalSeconds = segs.reduce((acc, seg) => acc + Math.max(1, seg.end - seg.start), 0);
      });
    }

    // 4. Sumar eventos (recuperaciones, pérdidas por zona, goles) y agregar momentos de eventos si faltan
    for (const ev of events) {
      if (ev.feedbackStatus === 'rejected') continue;
      const pid = ev.primaryPlayerId;
      if (!pid) continue;
      let entry = map.get(pid);
      if (!entry && ev.primaryPlayerNumber != null) {
        // Buscar por dorsal + equipo si el ID no coincide
        for (const candidate of map.values()) {
          if (candidate.team === ev.team && candidate.number === ev.primaryPlayerNumber) {
            entry = candidate;
            break;
          }
        }
      }
      if (!entry) {
        entry = {
          playerId: pid,
          number: ev.primaryPlayerNumber ?? 0,
          name: ev.primaryPlayerName || pid,
          team: ev.team,
          totalSeconds: 0,
          moments: [],
          recMedia: 0,
          lossFinal: 0,
          totalRec: 0,
          totalLoss: 0,
          goals: 0,
        };
        map.set(pid, entry);
      }

      if (ev.type === 'INTERCEPTION') {
        entry.totalRec += 1;
        if (ev.zone === 'ZONA_2') entry.recMedia += 1;
      } else if (ev.type === 'TURNOVER_LOST' || ev.type === 'BAD_PASS' || ev.type === 'BAD_CROSS') {
        entry.totalLoss += 1;
        if (ev.zone === 'ZONA_3') entry.lossFinal += 1;
      } else if (ev.type === 'GOAL') {
        entry.goals += 1;
      }

      const alreadyNear = entry.moments.some((m) => Math.abs(m.start - ev.clipStart) < 5);
      if (!alreadyNear) {
        entry.moments.push({ start: ev.clipStart, end: ev.clipEnd, label: ev.title });
      }
    }

    map.forEach((entry) => {
      entry.moments.sort((a, b) => a.start - b.start);
    });

    return map;
  }, [players, events, frames, playerAppearances]);

  const teamPlayers = useMemo(() => {
    return Array.from(momentsByPlayer.values())
      .filter((p) => p.team === teamFilter)
      .sort((a, b) => {
        if (Boolean(a.ocrVerified) !== Boolean(b.ocrVerified)) {
          return a.ocrVerified ? -1 : 1;
        }
        return a.number - b.number;
      });
  }, [momentsByPlayer, teamFilter]);

  const activePlayer = selectedPlayerId ? momentsByPlayer.get(selectedPlayerId) || null : null;

  useEffect(() => {
    setMomentIndex(0);
  }, [selectedPlayerId]);

  const jumpToMoment = (idx: number) => {
    if (!activePlayer || activePlayer.moments.length === 0) return;
    const clamped = ((idx % activePlayer.moments.length) + activePlayer.moments.length) % activePlayer.moments.length;
    setMomentIndex(clamped);
    onSeekToTime(activePlayer.moments[clamped].start);
  };

  const handleClickPlayerChip = (pid: string) => {
    if (selectedPlayerId === pid) {
      onSelectPlayer(null);
      return;
    }
    onSelectPlayer(pid);
    const info = momentsByPlayer.get(pid);
    if (info && info.moments.length > 0) {
      setMomentIndex(0);
      onSeekToTime(info.moments[0].start);
    }
  };

  const initials = (name: string, num: number) => {
    const clean = name.replace(/Jugador\s*#?\d*/i, '').trim();
    if (!clean) return `#${num}`;
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return clean.slice(0, 2).toUpperCase();
  };

  return (
    <div className="bg-[#111622] border border-white/10 rounded-xl p-2.5 sm:p-3 flex flex-col gap-2.5 shadow-lg">
      {/* Encabezado: Momentos por Jugador + Selector de Equipo */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <UserCheck className="w-3.5 h-3.5 text-cyan-400" />
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-zinc-200">
            Momentos del Jugador
          </span>
          {hasGpuTracking && (
            <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 border border-cyan-500/30 text-[10px] font-bold text-cyan-300 flex items-center gap-1">
              <Sparkles className="w-2.5 h-2.5" /> Tracking GPU
            </span>
          )}
        </div>

        <div className="flex items-center gap-1 bg-black/40 p-0.5 rounded-lg border border-white/10">
          <button
            type="button"
            onClick={() => setTeamFilter('home')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1.5 transition-all ${
              teamFilter === 'home' ? 'bg-white/15 text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: homeColor }} />
            <span className="max-w-[110px] truncate">{homeTeamName}</span>
          </button>
          <button
            type="button"
            onClick={() => setTeamFilter('away')}
            className={`px-2.5 py-1 rounded-md text-[11px] font-bold flex items-center gap-1.5 transition-all ${
              teamFilter === 'away' ? 'bg-white/15 text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: awayColor }} />
            <span className="max-w-[110px] truncate">{awayTeamName}</span>
          </button>
        </div>
      </div>

      {/* Navegador de Momentos del jugador seleccionado (estilo Veo) */}
      {activePlayer && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-cyan-500/10 border border-cyan-400/35 rounded-xl px-3 py-2">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-full bg-cyan-400 text-slate-950 font-extrabold text-sm flex items-center justify-center shadow">
              {activePlayer.number || '·'}
            </div>
            <div>
              <div className="text-xs font-extrabold text-white flex items-center gap-1.5">
                <span>
                  Momentos de {activePlayer.name} (#{activePlayer.number})
                </span>
                {activePlayer.ocrVerified && (
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    Dorsal IA
                  </span>
                )}
              </div>
              <div className="text-[11px] text-cyan-200/90 flex flex-wrap items-center gap-2 mt-0.5">
                <span>{formatDurationMMSS(activePlayer.totalSeconds)} detectado</span>
                <span>·</span>
                <span>Recup: <strong>{activePlayer.totalRec}</strong> ({activePlayer.recMedia} Z2)</span>
                <span>·</span>
                <span>Pérdidas: <strong>{activePlayer.totalLoss}</strong> ({activePlayer.lossFinal} Z3)</span>
                {activePlayer.goals > 0 && (
                  <>
                    <span>·</span>
                    <span className="text-emerald-300 font-bold">⚽ {activePlayer.goals} Gol(es)</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {activePlayer.moments.length > 0 ? (
              <>
                <button
                  type="button"
                  onClick={() => jumpToMoment(momentIndex - 1)}
                  aria-label="Momento anterior"
                  className="p-1.5 rounded-lg bg-black/40 hover:bg-black/60 border border-white/15 text-white"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-2.5 py-1 rounded-lg bg-black/50 border border-cyan-400/30 font-mono text-xs font-bold text-cyan-200 tabular-nums">
                  {momentIndex + 1} / {activePlayer.moments.length}
                </span>
                <button
                  type="button"
                  onClick={() => jumpToMoment(momentIndex + 1)}
                  aria-label="Siguiente momento"
                  className="p-1.5 rounded-lg bg-black/40 hover:bg-black/60 border border-white/15 text-white"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </>
            ) : (
              <span className="text-[11px] text-zinc-400">Sin apariciones registradas todavía</span>
            )}
            <button
              type="button"
              onClick={() => onSelectPlayer(null)}
              aria-label="Quitar selección de jugador"
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-zinc-300 hover:text-white ml-1"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Tira horizontal de dorsales clicables estilo Veo */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 custom-scrollbar">
        {teamPlayers.length === 0 ? (
          <span className="text-xs text-zinc-500 py-1">
            Analiza el vídeo con GPU (Google Colab) o asigna dorsales en los clips para ver aquí a cada jugador.
          </span>
        ) : (
          teamPlayers.map((p) => {
            const isSelected = selectedPlayerId === p.playerId;
            const teamTint = p.team === 'home' ? homeColor : awayColor;
            return (
              <button
                key={p.playerId}
                type="button"
                onClick={() => handleClickPlayerChip(p.playerId)}
                title={`${p.name} — ${p.moments.length} apariciones`}
                className={`shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border text-xs font-bold transition-all ${
                  isSelected
                    ? 'bg-cyan-400/20 border-cyan-400 text-white shadow-md shadow-cyan-500/20 scale-[1.03]'
                    : 'bg-[#0B0F17] border-white/10 text-zinc-300 hover:border-white/30 hover:text-white'
                }`}
              >
                <span
                  className="w-6 h-6 rounded-full text-[11px] font-extrabold flex items-center justify-center border border-white/30 text-white shadow-inner"
                  style={{ backgroundColor: isSelected ? '#00E5D1' : teamTint, color: isSelected ? '#090C12' : '#FFFFFF' }}
                >
                  {p.number || '?'}
                </span>
                <div className="text-left leading-tight">
                  <div className="text-[11px] font-bold">{initials(p.name, p.number)}</div>
                  <div className="text-[9px] text-zinc-400 font-mono">
                    {p.moments.length > 0 ? `${p.moments.length} mom` : `${p.totalRec + p.totalLoss} ev`}
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};
