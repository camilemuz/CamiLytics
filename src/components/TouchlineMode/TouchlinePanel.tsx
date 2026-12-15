import React, { useState } from 'react';
import {
  MatchEvent,
  PITCH_ZONES_CATALOG,
  PitchZone,
  TACTICAL_ACTIONS_CATALOG,
  TacticalActionType,
} from '../../types/events';
import { PlayerStats } from '../../types/match';
import {
  Circle,
  Zap,
  Sparkles,
  Radio,
  ArrowLeft,
  CheckCircle2,
  UserCheck,
} from 'lucide-react';

interface TouchlinePanelProps {
  events: MatchEvent[];
  players: PlayerStats[];
  activeZone: PitchZone;
  onChangeZone: (z: PitchZone) => void;
  onQuickTagAction: (action: TacticalActionType, zone: PitchZone, player?: PlayerStats | null) => void;
  isRecordingLive: boolean;
  recordingSeconds: number;
  isLiveMode: boolean;
  isLiveAutoActive: boolean;
  onToggleLiveAuto: () => void;
  onStartRecording: () => void;
  onStopAndSaveRecording: () => void;
  onAnalyzeNow: () => void;
  isAnalyzingWindow: boolean;
  onOpenHalftime: () => void;
  onExitTouchlineMode: () => void;
}

export const TouchlinePanel: React.FC<TouchlinePanelProps> = ({
  events,
  players,
  activeZone,
  onChangeZone,
  onQuickTagAction,
  isRecordingLive,
  recordingSeconds,
  isLiveMode,
  isLiveAutoActive,
  onToggleLiveAuto,
  onStartRecording,
  onStopAndSaveRecording,
  onAnalyzeNow,
  isAnalyzingWindow,
  onOpenHalftime,
  onExitTouchlineMode,
}) => {
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>('');
  const [lastTagged, setLastTagged] = useState<string | null>(null);

  const homePlayers = players.filter((p) => p.team === 'home');
  const activeEvents = events.filter((e) => e.feedbackStatus !== 'rejected');

  const countByAction = (type: TacticalActionType) =>
    activeEvents.filter((e) => e.type === type).length;

  const handleTap = (action: TacticalActionType, label: string) => {
    const player = players.find((p) => p.id === selectedPlayerId) || null;
    onQuickTagAction(action, activeZone, player);
    setLastTagged(
      `${label} · ${PITCH_ZONES_CATALOG[activeZone].shortLabel}${player ? ` · #${player.number} ${player.name}` : ''}`
    );
    setTimeout(() => setLastTagged(null), 2600);
  };

  return (
    <div className="glass-card p-4 border-2 border-emerald-500/35 flex flex-col gap-4">
      {/* Top Bar: Modo Cancha limpio */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <button
            onClick={onExitTouchlineMode}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Modo Oficina</span>
          </button>
          <div>
            <h2 className="text-sm font-extrabold text-white">
              Modo Cancha (Banda / Tablet)
            </h2>
            <p className="text-[11px] text-slate-400">
              Botones grandes de 1 toque — marca jugadas y zonas en vivo sin distracciones.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isLiveMode && (
            <>
              <button
                onClick={onToggleLiveAuto}
                className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-extrabold border transition-all ${
                  isLiveAutoActive
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-slate-900 text-slate-300 border-slate-700'
                }`}
              >
                <Radio className={`w-4 h-4 ${isLiveAutoActive ? 'animate-pulse text-emerald-400' : ''}`} />
                <span>{isLiveAutoActive ? 'IA Auto ON' : 'IA Auto OFF'}</span>
              </button>

              {isRecordingLive ? (
                <button
                  onClick={onStopAndSaveRecording}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold shadow-lg shadow-rose-500/25"
                >
                  <Circle className="w-3.5 h-3.5 fill-white animate-pulse" />
                  <span>
                    REC {Math.floor(recordingSeconds / 60).toString().padStart(2, '0')}:
                    {(recordingSeconds % 60).toString().padStart(2, '0')} · Guardar
                  </span>
                </button>
              ) : (
                <button
                  onClick={onStartRecording}
                  className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/40 text-xs font-extrabold"
                >
                  <Circle className="w-3.5 h-3.5 fill-rose-500" />
                  <span>Grabar</span>
                </button>
              )}
            </>
          )}

          <button
            onClick={onAnalyzeNow}
            disabled={isAnalyzingWindow}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold"
          >
            <Sparkles className={`w-4 h-4 ${isAnalyzingWindow ? 'animate-spin' : ''}`} />
            <span>{isAnalyzingWindow ? 'Analizando...' : 'Analizar IA'}</span>
          </button>

          <button
            onClick={onOpenHalftime}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold shadow-md shadow-amber-500/20"
          >
            <Zap className="w-4 h-4 fill-current" />
            <span>Entretiempo</span>
          </button>
        </div>
      </div>

      {/* Selector Grande de Zona 1 / Zona 2 / Zona 3 */}
      <div className="grid grid-cols-3 gap-2">
        {(['ZONA_1', 'ZONA_2', 'ZONA_3'] as PitchZone[]).map((z, idx) => {
          const meta = PITCH_ZONES_CATALOG[z];
          const isAct = activeZone === z;
          return (
            <button
              key={z}
              onClick={() => onChangeZone(z)}
              className={`py-3 px-2 rounded-xl border-2 text-center transition-all ${
                isAct
                  ? `${meta.bgClass} scale-[1.01] shadow-lg`
                  : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              <div className="text-xs md:text-sm font-black">{meta.label}</div>
              <div className="text-[10px] opacity-80 mt-0.5">
                Tecla {idx === 0 ? 'Q' : idx === 1 ? 'W' : 'E'} · {meta.rangeMeters}
              </div>
            </button>
          );
        })}
      </div>

      {/* Selector Rápido de Jugador (Opcional 1 toque) */}
      {homePlayers.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
          <span className="text-[11px] font-bold text-slate-400 flex items-center gap-1 shrink-0 mr-1">
            <UserCheck className="w-3.5 h-3.5 text-cyan-400" />
            Dorsal:
          </span>
          <button
            onClick={() => setSelectedPlayerId('')}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold border shrink-0 transition-all ${
              selectedPlayerId === ''
                ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                : 'bg-slate-950 text-slate-400 border-slate-800'
            }`}
          >
            Sin dorsal
          </button>
          {homePlayers.map((p) => (
            <button
              key={p.id}
              onClick={() => setSelectedPlayerId(p.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold border shrink-0 transition-all ${
                selectedPlayerId === p.id
                  ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                  : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-600'
              }`}
            >
              #{p.number} {p.name.split(' ')[0]}
            </button>
          ))}
        </div>
      )}

      {/* Botonera Gigante de las 7 Acciones Tácticas (1 toque) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
        {TACTICAL_ACTIONS_CATALOG.map((action, idx) => (
          <button
            key={action.type}
            onClick={() => handleTap(action.type, action.label)}
            className={`p-3.5 rounded-2xl border-2 flex flex-col items-center justify-between gap-2 text-center active:scale-95 transition-all hover:brightness-110 ${action.badgeClass}`}
          >
            <span className="text-[10px] font-mono opacity-80 bg-black/30 px-1.5 py-0.5 rounded">
              Tecla {idx + 1}
            </span>
            <span className="text-xs md:text-sm font-black leading-tight">{action.label}</span>
            <span className="text-lg font-mono font-black">{countByAction(action.type)}</span>
          </button>
        ))}
      </div>

      {lastTagged && (
        <div className="bg-emerald-500/20 border border-emerald-500/40 text-emerald-200 px-3.5 py-2 rounded-xl text-xs font-bold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>Registrado en vivo y guardado en memoria IA: {lastTagged}</span>
        </div>
      )}
    </div>
  );
};
