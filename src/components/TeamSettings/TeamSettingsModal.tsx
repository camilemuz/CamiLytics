import React, { useState, useEffect } from 'react';
import { MatchMetadata, TeamStats, PlayerStats } from '../../types/match';
import { Settings, X, Save, Users, Plus, Trash2 } from 'lucide-react';

interface TeamSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  match: MatchMetadata;
  onSave: (updatedMatch: MatchMetadata) => void;
}

export const TeamSettingsModal: React.FC<TeamSettingsModalProps> = ({
  isOpen,
  onClose,
  match,
  onSave
}) => {
  const [homeTeam, setHomeTeam] = useState<TeamStats>(match.homeTeam);
  const [awayTeam, setAwayTeam] = useState<TeamStats>(match.awayTeam);
  const [players, setPlayers] = useState<PlayerStats[]>(match.players);

  // Sync state if match prop changes while open
  useEffect(() => {
    setHomeTeam(match.homeTeam);
    setAwayTeam(match.awayTeam);
    setPlayers(match.players);
  }, [match]);

  if (!isOpen) return null;

  const handleSave = () => {
    onSave({
      ...match,
      homeTeam,
      awayTeam,
      players
    });
    onClose();
  };

  const handleRemovePlayer = (id: string) => {
    setPlayers(prev => prev.filter(p => p.id !== id));
  };

  // Add a simple dummy player for now
  const handleAddPlayer = (teamId: 'home' | 'away') => {
    const newPlayer: PlayerStats = {
      id: `p${Date.now()}`,
      number: Math.floor(Math.random() * 99) + 1,
      name: 'Nuevo Jugador',
      team: teamId,
      role: 'MID',
      totalDistanceKm: 0,
      topSpeedKmh: 0,
      sprintsCount: 0,
      passesCompleted: 0,
      passesAttempted: 0,
      turnovers: 0,
      interceptions: 0,
      foulsCommitted: 0,
      foulsDrawn: 0,
      shots: 0,
      goals: 0,
      rating: 6.0,
      heatPoints: []
    };
    setPlayers(prev => [...prev, newPlayer]);
  };

  return (
    <div role="dialog" aria-modal="true" className="fixed inset-0 z-[60] bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="glass-card rounded-3xl w-full max-w-4xl p-6 flex flex-col gap-6 relative shadow-2xl shadow-emerald-500/10 my-8">
        
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-slate-800 flex items-center justify-center text-emerald-400">
              <Settings className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-extrabold text-white">Configuración del Partido</h2>
              <p className="text-sm text-slate-400">Edita los nombres, colores y alineaciones de los equipos.</p>
            </div>
          </div>
          <button onClick={onClose} className="p-2 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition-colors">
            <X className="w-6 h-6" />
          </button>
        </div>

        {/* Form Body - Two Columns for Teams */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          
          {/* HOME TEAM */}
          <div className="flex flex-col gap-4">
            <h3 className="text-lg font-bold text-emerald-400 flex items-center gap-2">
              <Users className="w-5 h-5" /> Equipo Local
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-semibold text-slate-300 mb-1">Nombre Completo</label>
                <input 
                  type="text" 
                  value={homeTeam.name}
                  onChange={e => setHomeTeam({...homeTeam, name: e.target.value})}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-emerald-500 outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-semibold text-slate-300 mb-1">Abreviatura</label>
                  <input 
                    type="text" 
                    value={homeTeam.shortName}
                    maxLength={3}
                    onChange={e => setHomeTeam({...homeTeam, shortName: e.target.value})}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-emerald-500 outline-none uppercase"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-300 mb-1">Color Principal</label>
                  <input 
                    type="color" 
                    value={homeTeam.primaryColor}
                    onChange={e => setHomeTeam({...homeTeam, primaryColor: e.target.value})}
                    className="w-full h-[38px] bg-slate-900 border border-slate-700 rounded-lg cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Home Players */}
            <div className="mt-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-bold text-slate-400">Alineación Local</span>
                <button 
                  onClick={() => handleAddPlayer('home')}
                  className="text-xs bg-slate-800 hover:bg-slate-700 text-white px-2 py-1 rounded flex items-center gap-1 transition-colors"
                >
                  <Plus className="w-3 h-3" /> Añadir
                </button>
              </div>
              <div className="max-h-[300px] overflow-y-auto space-y-2 pr-2 custom-scrollbar">
                {players.filter(p => p.team === 'home').map(p => (
                  <div key={p.id} className="flex items-center gap-2 bg-slate-900/50 p-2 rounded-lg border border-slate-800">
                    <input 
                      type="number" 
                      value={p.number}
                      onChange={e => setPlayers(players.map(pl => pl.id === p.id ? {...pl, number: parseInt(e.target.value)||0} : pl))}
                      className="w-12 bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-sm text-white outline-none"
                    />
                    <input 
                      type="text" 
                      value={p.name}
                      onChange={e => setPlayers(players.map(pl => pl.id === p.id ? {...pl, name: e.target.value} : pl))}
                      className="flex-1 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-sm text-white outline-none"
                    />
                    <button onClick={() => handleRemovePlayer(p.id)} className="text-rose-400 hover:text-rose-300 p-1">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* AWAY TEAM */}
          <div className="flex flex-col gap-4">
            <h3 className="text-lg font-bold text-rose-400 flex items-center gap-2">
              <Users className="w-5 h-5" /> Equipo Visitante
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-semibold text-slate-300 mb-1">Nombre Completo</label>
                <input 
                  type="text" 
                  value={awayTeam.name}
                  onChange={e => setAwayTeam({...awayTeam, name: e.target.value})}
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-rose-500 outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-semibold text-slate-300 mb-1">Abreviatura</label>
                  <input 
                    type="text" 
                    value={awayTeam.shortName}
                    maxLength={3}
                    onChange={e => setAwayTeam({...awayTeam, shortName: e.target.value})}
                    className="w-full bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:border-rose-500 outline-none uppercase"
                  />
                </div>
                <div>
                  <label className="block text-sm font-semibold text-slate-300 mb-1">Color Principal</label>
                  <input 
                    type="color" 
                    value={awayTeam.primaryColor}
                    onChange={e => setAwayTeam({...awayTeam, primaryColor: e.target.value})}
                    className="w-full h-[38px] bg-slate-900 border border-slate-700 rounded-lg cursor-pointer"
                  />
                </div>
              </div>
            </div>

            {/* Away Players */}
            <div className="mt-4">
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-bold text-slate-400">Alineación Visitante</span>
                <button 
                  onClick={() => handleAddPlayer('away')}
                  className="text-xs bg-slate-800 hover:bg-slate-700 text-white px-2 py-1 rounded flex items-center gap-1 transition-colors"
                >
                  <Plus className="w-3 h-3" /> Añadir
                </button>
              </div>
              <div className="max-h-[300px] overflow-y-auto space-y-2 pr-2 custom-scrollbar">
                {players.filter(p => p.team === 'away').map(p => (
                  <div key={p.id} className="flex items-center gap-2 bg-slate-900/50 p-2 rounded-lg border border-slate-800">
                    <input 
                      type="number" 
                      value={p.number}
                      onChange={e => setPlayers(players.map(pl => pl.id === p.id ? {...pl, number: parseInt(e.target.value)||0} : pl))}
                      className="w-12 bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-sm text-white outline-none"
                    />
                    <input 
                      type="text" 
                      value={p.name}
                      onChange={e => setPlayers(players.map(pl => pl.id === p.id ? {...pl, name: e.target.value} : pl))}
                      className="flex-1 bg-slate-950 border border-slate-700 rounded px-2 py-1 text-sm text-white outline-none"
                    />
                    <button onClick={() => handleRemovePlayer(p.id)} className="text-rose-400 hover:text-rose-300 p-1">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>

        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 pt-6 border-t border-slate-800">
          <button 
            onClick={onClose}
            className="px-5 py-2.5 rounded-xl font-bold text-sm text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
          >
            Cancelar
          </button>
          <button 
            onClick={handleSave}
            className="px-5 py-2.5 rounded-xl font-bold text-sm bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/20 flex items-center gap-2 transition-all transform active:scale-95"
          >
            <Save className="w-4 h-4" />
            Guardar Cambios
          </button>
        </div>

      </div>
    </div>
  );
};
