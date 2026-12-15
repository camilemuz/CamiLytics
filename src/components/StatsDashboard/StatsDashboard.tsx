import React from 'react';
import { TeamStats } from '../../types/match';

interface StatsDashboardProps {
  homeTeam: TeamStats;
  awayTeam: TeamStats;
}

export const StatsDashboard: React.FC<StatsDashboardProps> = ({
  homeTeam,
  awayTeam
}) => {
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

      {/* Analítica Táctica Zonal (sn-spotting + FOOTPASS) */}
      <div className="mt-4 pt-3 border-t border-slate-800/80">
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-bold uppercase tracking-wider text-cyan-400">
            Analítica Zonal IA (3 Tercios)
          </span>
          <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/20">
            FOOTPASS + Zonal
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 text-center text-[11px]">
          <div className="bg-slate-900/80 border border-slate-800 rounded p-2">
            <div className="text-slate-400 font-semibold mb-1">Inicio</div>
            <div className="text-emerald-400 font-mono font-bold">3 Rec.</div>
            <div className="text-rose-400 font-mono text-[10px]">1 Pérd.</div>
          </div>
          <div className="bg-slate-900/80 border border-emerald-500/30 rounded p-2">
            <div className="text-slate-200 font-semibold mb-1">Zona Media</div>
            <div className="text-emerald-400 font-mono font-bold">8 Rec.</div>
            <div className="text-rose-400 font-mono text-[10px]">2 Pérd.</div>
          </div>
          <div className="bg-slate-900/80 border border-rose-500/30 rounded p-2">
            <div className="text-slate-200 font-semibold mb-1">Finalización</div>
            <div className="text-emerald-400 font-mono font-bold">2 Rec.</div>
            <div className="text-rose-400 font-mono text-[10px]">4 Pérd.</div>
          </div>
        </div>
      </div>
    </div>
  );
};
