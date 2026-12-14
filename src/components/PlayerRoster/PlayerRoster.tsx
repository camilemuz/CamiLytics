import React, { useState } from 'react';
import { PlayerStats, TeamStats } from '../../types/match';
import { Users, Activity, Zap, Flame, Swords } from 'lucide-react';

interface PlayerRosterProps {
  players: PlayerStats[];
  homeTeam: TeamStats;
  awayTeam: TeamStats;
  selectedPlayerId: string | null;
  onSelectPlayer: (id: string | null) => void;
  onOpenHeatmaps: () => void;
  onOpenComparison: () => void;
}

export const PlayerRoster: React.FC<PlayerRosterProps> = ({
  players,
  homeTeam,
  awayTeam,
  selectedPlayerId,
  onSelectPlayer,
  onOpenHeatmaps,
  onOpenComparison
}) => {
  const [activeTab, setActiveTab] = useState<'home' | 'away'>('home');

  const currentTeamPlayers = players.filter(p => p.team === activeTab);

  return (
    <div className="glass-card p-4 flex flex-col gap-3">
      {/* Header & Team Switcher */}
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-bold text-slate-100 uppercase tracking-wider flex items-center gap-1.5">
          <Users className="w-4 h-4 text-emerald-400" />
          Alineaciones & Rendimiento
        </h3>

        <div className="flex items-center gap-2">
          <button
            onClick={onOpenComparison}
            className="text-sm font-semibold text-cyan-400 hover:text-cyan-300 transition-colors flex items-center gap-1 px-2 py-1 rounded-lg bg-cyan-500/10 border border-cyan-500/20"
          >
            <Swords className="w-3.5 h-3.5" />
            <span>Comparar H2H</span>
          </button>

          <button
            onClick={onOpenHeatmaps}
            className="text-sm font-semibold text-emerald-400 hover:text-emerald-300 transition-colors flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20"
          >
            <Flame className="w-3.5 h-3.5" />
            <span>Heatmaps</span>
          </button>
        </div>
      </div>


      {/* Tabs */}
      <div className="grid grid-cols-2 gap-2 bg-slate-950/80 p-1 rounded-xl border border-slate-800">
        <button
          onClick={() => setActiveTab('home')}
          className={`py-1.5 rounded-lg text-sm font-bold transition-all ${
            activeTab === 'home'
              ? 'bg-emerald-500 text-slate-950 shadow-md'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          {homeTeam.name}
        </button>

        <button
          onClick={() => setActiveTab('away')}
          className={`py-1.5 rounded-lg text-sm font-bold transition-all ${
            activeTab === 'away'
              ? 'bg-rose-500 text-white shadow-md'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          {awayTeam.name}
        </button>
      </div>

      {/* Players List */}
      <div className="space-y-1.5 max-h-[480px] overflow-y-auto pr-1 custom-scrollbar">
        {currentTeamPlayers.map((player) => {
          const isSelected = player.id === selectedPlayerId;

          return (
            <div
              key={player.id}
              onClick={() => onSelectPlayer(isSelected ? null : player.id)}
              className={`p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                isSelected
                  ? 'bg-slate-800/90 border-emerald-500 ring-1 ring-emerald-500/50 shadow-md'
                  : 'bg-slate-950/40 border-slate-800/80 hover:bg-slate-800/40'
              }`}
            >
              {/* Player Info */}
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center font-mono font-bold text-sm text-emerald-400">
                  #{player.number}
                </span>
                <div>
                  <div className="text-sm font-bold text-slate-100 flex items-center gap-1.5">
                    <span>{player.name}</span>
                    <span className="text-xs px-1 py-0.2 rounded bg-slate-800 text-slate-400 font-mono">
                      {player.role}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 text-xs text-slate-400 font-mono mt-0.5">
                    <span className="flex items-center gap-0.5">
                      <Activity className="w-2.5 h-2.5 text-emerald-400" />
                      {player.totalDistanceKm}km
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-0.5">
                      <Zap className="w-2.5 h-2.5 text-yellow-400" />
                      {player.topSpeedKmh}km/h
                    </span>
                  </div>
                </div>
              </div>

              {/* Rating */}
              <div className="flex items-center gap-1.5">
                <div className="text-right">
                  <span className="text-sm font-bold font-mono text-emerald-400">
                    {player.rating.toFixed(1)}
                  </span>
                  <div className="text-xs text-slate-500 uppercase">Nota</div>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
