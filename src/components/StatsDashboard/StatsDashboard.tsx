import React, { useMemo, useState } from 'react';
import { TeamStats, PlayerStats } from '../../types/match';
import { MatchEvent } from '../../types/events';

interface StatsDashboardProps {
  homeTeam: TeamStats;
  awayTeam: TeamStats;
  events?: MatchEvent[];
  players?: PlayerStats[];
}

export const StatsDashboard: React.FC<StatsDashboardProps> = ({
  homeTeam,
  awayTeam,
  events = [],
  players = [],
}) => {
  const [selectedFilter, setSelectedFilter] = useState<string>('ALL');

  const playerOptions = useMemo(() => {
    const map = new Map<string, { key: string; label: string; number?: number }>();
    for (const p of players) {
      map.set(p.id, { key: p.id, label: `#${p.number} ${p.name}`, number: p.number });
    }
    for (const ev of events) {
      if (ev.feedbackStatus === 'rejected') continue;
      if (ev.primaryPlayerId && map.has(ev.primaryPlayerId)) continue;
      if (ev.primaryPlayerNumber != null) {
        const key = `num:${ev.primaryPlayerNumber}`;
        if (!map.has(key)) {
          map.set(key, {
            key,
            label: ev.primaryPlayerName || `Jugador #${ev.primaryPlayerNumber}`,
            number: ev.primaryPlayerNumber,
          });
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => (a.number ?? 999) - (b.number ?? 999));
  }, [players, events]);

  const zonalCounts = useMemo(() => {
    const empty = () => ({ rec: 0, loss: 0 });
    const result = { ZONA_1: empty(), ZONA_2: empty(), ZONA_3: empty() };
    const selectedOpt = playerOptions.find((o) => o.key === selectedFilter);

    for (const ev of events) {
      if (ev.feedbackStatus === 'rejected') continue;
      if (selectedFilter !== 'ALL') {
        const matchesId = ev.primaryPlayerId && ev.primaryPlayerId === selectedFilter;
        const matchesNum =
          selectedOpt?.number != null && ev.primaryPlayerNumber === selectedOpt.number;
        if (!matchesId && !matchesNum) continue;
      }
      const zone =
        ev.zone === 'ZONA_1' || ev.zone === 'ZONA_2' || ev.zone === 'ZONA_3'
          ? ev.zone
          : 'ZONA_2';
      if (ev.type === 'INTERCEPTION') {
        result[zone].rec += 1;
      } else if (
        ev.type === 'TURNOVER_LOST' ||
        ev.type === 'BAD_PASS' ||
        ev.type === 'BAD_CROSS' ||
        ev.type === 'BAD_HEADER'
      ) {
        result[zone].loss += 1;
      }
    }
    return result;
  }, [events, selectedFilter, playerOptions]);
  const scoutingTotals = useMemo(() => {
    const t = {
      longPass: 0,
      goodThrough: 0,
      shotsOn: 0,
      goalsFor: 0,
      goodCross: 0,
      badPass: 0,
      badCross: 0,
      badHeader: 0,
      fouls: 0,
      goalsAgainst: 0,
    };
    const selectedOpt = playerOptions.find((o) => o.key === selectedFilter);
    for (const ev of events) {
      if (ev.feedbackStatus === 'rejected') continue;
      if (selectedFilter !== 'ALL') {
        const matchesId = ev.primaryPlayerId && ev.primaryPlayerId === selectedFilter;
        const matchesNum =
          selectedOpt?.number != null && ev.primaryPlayerNumber === selectedOpt.number;
        if (!matchesId && !matchesNum) continue;
      }
      if (ev.type === 'LONG_PASS') t.longPass += 1;
      else if (ev.type === 'GOOD_THROUGH_BALL') t.goodThrough += 1;
      else if (ev.type === 'SHOT_ON_TARGET') t.shotsOn += 1;
      else if (ev.type === 'GOAL' && ev.team === 'home') t.goalsFor += 1;
      else if (ev.type === 'GOAL' && ev.team === 'away') t.goalsAgainst += 1;
      else if (ev.type === 'GOOD_CROSS') t.goodCross += 1;
      else if (ev.type === 'BAD_PASS') t.badPass += 1;
      else if (ev.type === 'BAD_CROSS') t.badCross += 1;
      else if (ev.type === 'BAD_HEADER') t.badHeader += 1;
      else if (ev.type === 'FOUL') t.fouls += 1;
    }
    return t;
  }, [events, selectedFilter, playerOptions]);

  const StatBar = ({
    label,
    homeVal,
    awayVal,
    unit = ''
  }: {
    label: string;
    homeVal: number;
    awayVal: number;
    unit?: string;
    higherIsBetter?: boolean;
  }) => {
    const total = homeVal + awayVal || 1;
    const homePercent = (homeVal / total) * 100;
    const awayPercent = (awayVal / total) * 100;

    return (
      <div className="flex flex-col gap-1.5 py-2 border-b border-slate-800/60 last:border-0">
        <div className="flex items-center justify-between text-sm font-semibold">
          <span className="font-mono text-emerald-400 font-bold">
            {homeVal}
            {unit}
          </span>
          <span className="text-slate-400 text-xs uppercase tracking-wider">{label}</span>
          <span className="font-mono text-rose-400 font-bold">
            {awayVal}
            {unit}
          </span>
        </div>

        <div className="h-2 bg-slate-950 rounded-full overflow-hidden flex gap-0.5">
          <div
            className="h-full bg-emerald-500 rounded-l-full transition-all duration-500"
            style={{ width: `${homePercent}%` }}
          />
          <div
            className="h-full bg-rose-500 rounded-r-full transition-all duration-500"
            style={{ width: `${awayPercent}%` }}
          />
        </div>
      </div>
    );
  };

  return (
    <div className="glass-card p-4 flex flex-col gap-4">
      {/* Header & Scoreboard */}
      <div className="flex items-center justify-between bg-slate-950/80 p-3 rounded-xl border border-slate-800">
        {/* Home */}
        <div className="flex items-center gap-2">
          <div className="w-3 h-3 rounded-full bg-emerald-400" />
          <span className="text-sm font-black text-white">{homeTeam.shortName}</span>
        </div>

        {/* Score */}
        <div className="flex items-center gap-3 font-mono font-black text-xl">
          <span className="text-emerald-400">{homeTeam.score}</span>
          <span className="text-slate-600">-</span>
          <span className="text-rose-400">{awayTeam.score}</span>
        </div>

        {/* Away */}
        <div className="flex items-center gap-2">
          <span className="text-sm font-black text-white">{awayTeam.shortName}</span>
          <div className="w-3 h-3 rounded-full bg-rose-500" />
        </div>
      </div>

      {/* Main Metrics Breakdown */}
      <div className="flex flex-col">
        <StatBar
          label="Posesión de Balón"
          homeVal={homeTeam.possessionPercent}
          awayVal={awayTeam.possessionPercent}
          unit="%"
        />
        <StatBar
          label="Goles Esperados (xG)"
          homeVal={homeTeam.expectedGoalsXG}
          awayVal={awayTeam.expectedGoalsXG}
        />
        <StatBar
          label="Tiros a Puerta"
          homeVal={homeTeam.shotsOnTarget}
          awayVal={awayTeam.shotsOnTarget}
        />
        <StatBar
          label="Tiros Totales"
          homeVal={homeTeam.totalShots}
          awayVal={awayTeam.totalShots}
        />
        <StatBar
          label="Precisión de Pases"
          homeVal={homeTeam.passAccuracyPercent}
          awayVal={awayTeam.passAccuracyPercent}
          unit="%"
        />
        <StatBar
          label="Faltas Cometidas"
          homeVal={homeTeam.fouls}
          awayVal={awayTeam.fouls}
          higherIsBetter={false}
        />
        <StatBar
          label="Altura Línea Defensiva"
          homeVal={homeTeam.defensiveLineHeightMeters}
          awayVal={awayTeam.defensiveLineHeightMeters}
          unit="m"
        />
        <StatBar
          label="Saques de Esquina"
          homeVal={homeTeam.corners}
          awayVal={awayTeam.corners}
        />
      </div>

      {/* Analítica Táctica Zonal en Vivo por Jugador */}
      <div className="mt-4 pt-3 border-t border-white/10">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
            Analítica Zonal IA (3 Tercios)
          </span>
          <select
            aria-label="Filtrar analítica zonal por jugador"
            value={selectedFilter}
            onChange={(e) => setSelectedFilter(e.target.value)}
            className="bg-[#0B0F17] border border-white/15 rounded-lg px-2 py-1 text-xs text-zinc-200 focus:outline-none focus:border-emerald-400"
          >
            <option value="ALL">Todos los jugadores</option>
            {playerOptions.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="grid grid-cols-3 gap-1.5 text-center text-[11px]">
          <div className="bg-[#0B0F17] border border-white/10 rounded-lg p-2">
            <div className="text-zinc-400 font-semibold mb-1">Inicio</div>
            <div className="text-emerald-400 font-mono font-bold">{zonalCounts.ZONA_1.rec} Rec.</div>
            <div className="text-rose-400 font-mono text-[10px]">{zonalCounts.ZONA_1.loss} Pérd.</div>
          </div>
          <div className="bg-[#0B0F17] border border-emerald-500/30 rounded-lg p-2">
            <div className="text-zinc-200 font-semibold mb-1">Zona Media</div>
            <div className="text-emerald-400 font-mono font-bold">{zonalCounts.ZONA_2.rec} Rec.</div>
            <div className="text-rose-400 font-mono text-[10px]">{zonalCounts.ZONA_2.loss} Pérd.</div>
          </div>
          <div className="bg-[#0B0F17] border border-rose-500/30 rounded-lg p-2">
            <div className="text-zinc-200 font-semibold mb-1">Finalización</div>
            <div className="text-emerald-400 font-mono font-bold">{zonalCounts.ZONA_3.rec} Rec.</div>
            <div className="text-rose-400 font-mono text-[10px]">{zonalCounts.ZONA_3.loss} Pérd.</div>
          </div>
        </div>

        {/* Resumen Scouting: Positivas vs Negativas (incluye Centros Buenos/Malos y Goles en Contra) */}
        <div className="grid grid-cols-2 gap-2 mt-2.5 text-[11px]">
          <div className="bg-emerald-500/5 border border-emerald-500/20 rounded-lg p-2 space-y-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
              Acciones Positivas
            </div>
            <div className="flex justify-between text-zinc-300"><span>Pases Largos</span><strong className="font-mono text-white">{scoutingTotals.longPass}</strong></div>
            <div className="flex justify-between text-zinc-300"><span>Habilit. Correctas</span><strong className="font-mono text-white">{scoutingTotals.goodThrough}</strong></div>
            <div className="flex justify-between text-zinc-300"><span>Remates al Arco</span><strong className="font-mono text-white">{scoutingTotals.shotsOn}</strong></div>
            <div className="flex justify-between text-zinc-300"><span>Centros Buenos</span><strong className="font-mono text-white">{scoutingTotals.goodCross}</strong></div>
            <div className="flex justify-between text-zinc-300"><span>Goles a Favor</span><strong className="font-mono text-emerald-400">{scoutingTotals.goalsFor}</strong></div>
          </div>

          <div className="bg-rose-500/5 border border-rose-500/20 rounded-lg p-2 space-y-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-rose-400">
              Acciones Negativas
            </div>
            <div className="flex justify-between text-zinc-300"><span>Pases Incorr.</span><strong className="font-mono text-white">{scoutingTotals.badPass}</strong></div>
            <div className="flex justify-between text-zinc-300"><span>Centros Malos</span><strong className="font-mono text-white">{scoutingTotals.badCross}</strong></div>
            <div className="flex justify-between text-zinc-300"><span>Mal Cabeceo</span><strong className="font-mono text-white">{scoutingTotals.badHeader}</strong></div>
            <div className="flex justify-between text-zinc-300"><span>Faltas Comet.</span><strong className="font-mono text-white">{scoutingTotals.fouls}</strong></div>
            <div className="flex justify-between text-zinc-300"><span>Goles en Contra</span><strong className="font-mono text-rose-400">{scoutingTotals.goalsAgainst}</strong></div>
          </div>
        </div>
      </div>
    </div>
  );
};
