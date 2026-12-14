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
    </div>
  );
};
