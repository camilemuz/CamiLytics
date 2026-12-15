import React, { useState, useEffect } from 'react';
import {
  PlaySquare,
  Film,
  Activity,
  Bot,
  Brain,
  UploadCloud,
  Download,
  ShieldCheck,
  Layers,
  Wifi,
  WifiOff,
  RefreshCw,
  Settings,
  Library,
  Zap,
  Tablet,
  Cloud,
} from 'lucide-react';
import { SyncManager, NetworkStatus } from '../../db/syncManager';

export type ActiveTab = 'analyzer' | 'ai-trainer' | 'clips' | 'tactics' | 'ai-coach' | 'audit';

interface NavbarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  onOpenUpload: () => void;
  onOpenExport: () => void;
  onOpenTeamSettings: () => void;
  onOpenLibrary?: () => void;
  savedMatchesCount?: number;
  onOpenHalftime?: () => void;
  isTouchlineMode?: boolean;
  onToggleTouchlineMode?: () => void;
  onOpenCloudTeam?: () => void;
  cloudUserEmail?: string | null;
  cloudTeamName?: string | null;
  matchTitle: string;
  trainingCount?: number;
  viewMode?: ViewMode;
  onChangeViewMode?: (mode: ViewMode) => void;
}

export type ViewMode = 'coach' | 'player';

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  onOpenUpload,
  onOpenExport,
  onOpenTeamSettings,
  onOpenLibrary,
  savedMatchesCount = 0,
  onOpenHalftime,
  isTouchlineMode = false,
  onToggleTouchlineMode,
  onOpenCloudTeam,
  cloudUserEmail = null,
  cloudTeamName = null,
  matchTitle,
  trainingCount = 0,
  viewMode = 'coach',
  onChangeViewMode,
}) => {
  const isPlayer = viewMode === 'player';
  const [networkStatus, setNetworkStatus] = useState<NetworkStatus>('online');
  const [pendingCount, setPendingCount] = useState<number>(0);

  useEffect(() => {
    SyncManager.init();
    const unsubscribe = SyncManager.subscribe((status, count) => {
      setNetworkStatus(status);
      setPendingCount(count);
    });
    return unsubscribe;
  }, []);

  const navBtnClass = (tab: ActiveTab) =>
    `flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs xl:text-sm font-semibold transition-all whitespace-nowrap ${
      activeTab === tab
        ? isPlayer
          ? 'bg-cyan-400 text-slate-950 shadow-md shadow-cyan-400/25'
          : 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/25'
        : 'text-slate-300 hover:text-white hover:bg-slate-800/50'
    }`;

  const roleSwitcher = onChangeViewMode && (
    <div
      role="group"
      aria-label="Cambiar vista entre Entrenador y Jugador"
      className="flex items-center rounded-xl border border-slate-700 bg-slate-950/70 p-0.5 shrink-0"
    >
      <button
        onClick={() => onChangeViewMode('coach')}
        aria-pressed={!isPlayer}
        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
          !isPlayer ? 'bg-emerald-500 text-slate-950' : 'text-slate-400 hover:text-white'
        }`}
      >
        🧑‍🏫 Entrenador
      </button>
      <button
        onClick={() => onChangeViewMode('player')}
        aria-pressed={isPlayer}
        className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-all ${
          isPlayer ? 'bg-cyan-400 text-slate-950' : 'text-slate-400 hover:text-white'
        }`}
      >
        ⚽ Jugador
      </button>
    </div>
  );

  return (
    <header className="bg-slate-900/90 backdrop-blur-md border-b border-slate-800 px-2.5 sm:px-4 md:px-6 z-30 sticky top-0">
      <div className="h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-3">
        {/* Brand & Logo */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0">
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-br from-emerald-400 via-teal-500 to-cyan-600 flex items-center justify-center shadow-lg shadow-emerald-500/20 ring-1 ring-emerald-400/40 shrink-0">
            <Layers className="w-4 h-4 sm:w-5 sm:h-5 text-slate-950 font-black" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="font-extrabold text-sm sm:text-lg tracking-tight text-white flex items-center gap-1">
                Cami<span className="text-emerald-400">Lytics</span>
                <span className="hidden sm:inline text-xs uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  AI Pro
                </span>
              </h1>
            </div>
            <p className="text-[11px] sm:text-xs text-slate-400 font-medium truncate max-w-[115px] sm:max-w-[180px] md:max-w-xs">
              {matchTitle}
            </p>
          </div>
        </div>

        {/* Navigation Tabs (Desktop) */}
        <nav className="hidden lg:flex items-center gap-1 bg-slate-950/60 p-1 rounded-xl border border-slate-800/80">
          <button
            onClick={() => setActiveTab('analyzer')}
            aria-current={activeTab === 'analyzer' ? 'page' : undefined}
            className={navBtnClass('analyzer')}
          >
            <PlaySquare className="w-4 h-4" />
            <span>Video & En Vivo</span>
          </button>

          {!isPlayer && (
          <button
            onClick={() => setActiveTab('ai-trainer')}
            aria-current={activeTab === 'ai-trainer' ? 'page' : undefined}
            className={navBtnClass('ai-trainer')}
          >
            <Brain className="w-4 h-4" />
            <span>Entrenar IA</span>
            {trainingCount > 0 && (
              <span
                className={`text-[10px] font-mono font-bold px-1.5 py-0.2 rounded-full ${
                  activeTab === 'ai-trainer'
                    ? 'bg-slate-950/25 text-slate-950'
                    : 'bg-emerald-500/20 text-emerald-300'
                }`}
              >
                {trainingCount}
              </span>
            )}
          </button>
          )}

          <button
            onClick={() => setActiveTab('clips')}
            aria-current={activeTab === 'clips' ? 'page' : undefined}
            className={navBtnClass('clips')}
          >
            <Film className="w-4 h-4" />
            <span>{isPlayer ? 'Mis Jugadas' : 'Clips'}</span>
          </button>

          <button
            onClick={() => setActiveTab('tactics')}
            aria-current={activeTab === 'tactics' ? 'page' : undefined}
            className={navBtnClass('tactics')}
          >
            <Activity className="w-4 h-4" />
            <span>{isPlayer ? 'Mi Posición' : 'Radar & Zonas'}</span>
          </button>

          <button
            onClick={() => setActiveTab('ai-coach')}
            aria-current={activeTab === 'ai-coach' ? 'page' : undefined}
            className={navBtnClass('ai-coach')}
          >
            <Bot className="w-4 h-4" />
            <span>{isPlayer ? 'Pregunta a la IA' : 'Coach IA'}</span>
          </button>

          {!isPlayer && (
          <button
            onClick={() => setActiveTab('audit')}
            aria-current={activeTab === 'audit' ? 'page' : undefined}
            className={navBtnClass('audit')}
          >
            <ShieldCheck className="w-4 h-4" />
            <span>Auditoría</span>
          </button>
          )}
        </nav>

        {/* Action Buttons & Hybrid Sync Status */}
        <div className="flex items-center gap-2 shrink-0">
          {roleSwitcher}
          <button
            onClick={() => SyncManager.triggerSync()}
            className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
              networkStatus === 'syncing'
                ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30 animate-pulse'
                : networkStatus === 'online'
                ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
            }`}
            title={
              networkStatus === 'syncing'
                ? 'Sincronizando...'
                : networkStatus === 'online'
                ? 'Conectado'
                : 'Modo Offline'
            }
          >
            {networkStatus === 'syncing' && <RefreshCw className="w-3.5 h-3.5 animate-spin text-cyan-400" />}
            {networkStatus === 'online' && <Wifi className="w-3.5 h-3.5 text-emerald-400" />}
            {networkStatus === 'offline' && <WifiOff className="w-3.5 h-3.5 text-amber-400" />}
            {pendingCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 text-[10px] font-bold">
                {pendingCount}
              </span>
            )}
          </button>

          <button
            onClick={onOpenTeamSettings}
            className={`${isPlayer ? 'hidden' : 'flex'} items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition-all`}
            title="Ajustes de Equipo"
          >
            <Settings className="w-4 h-4 text-slate-400" />
            <span className="hidden xl:inline">Ajustes</span>
          </button>

          {onOpenCloudTeam && (
            <button
              onClick={onOpenCloudTeam}
              className={`flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-extrabold border transition-all ${
                cloudTeamName
                  ? 'bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border-cyan-500/40'
                  : 'bg-slate-800 hover:bg-slate-700 text-cyan-300 border-cyan-500/30'
              }`}
              title={
                cloudTeamName
                  ? `Equipo en la Nube: ${cloudTeamName}`
                  : cloudUserEmail
                  ? `Conectado como ${cloudUserEmail} — Crear o unirse a un equipo`
                  : 'Iniciar sesión con Google y sincronizar equipo en la nube'
              }
            >
              <Cloud className="w-4 h-4 text-cyan-400 shrink-0" />
              <span className="hidden md:inline max-w-[110px] truncate">
                {cloudTeamName || (cloudUserEmail ? 'Mi Equipo' : 'Nube')}
              </span>
              {cloudUserEmail && (
                <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
              )}
            </button>
          )}

          {onToggleTouchlineMode && (
            <button
              onClick={onToggleTouchlineMode}
              className={`flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                isTouchlineMode
                  ? 'bg-emerald-500 text-slate-950 border-emerald-400 shadow-md shadow-emerald-500/20'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
              }`}
              title="Alternar entre Modo Cancha (botones grandes en banda) y Modo Oficina"
            >
              <Tablet className="w-4 h-4" />
              <span className="hidden xl:inline">{isTouchlineMode ? 'Modo Cancha' : 'Cancha'}</span>
            </button>
          )}

          {onOpenHalftime && (
            <button
              onClick={onOpenHalftime}
              className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-xs font-extrabold border border-amber-500/35 transition-all"
              title="Entretiempo Express: 3 alertas críticas + ajustes + clips clave (Tecla H)"
            >
              <Zap className="w-4 h-4 fill-current" />
              <span className="hidden md:inline">Entretiempo</span>
            </button>
          )}

          {onOpenLibrary && (
            <button
              onClick={onOpenLibrary}
              className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition-all"
              title="Biblioteca de Partidos Grabados y Guardados"
            >
              <Library className="w-4 h-4 text-cyan-400" />
              <span className="hidden lg:inline">Mis Partidos</span>
              {savedMatchesCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-cyan-500/20 text-cyan-300 text-[10px] font-mono font-bold">
                  {savedMatchesCount}
                </span>
              )}
            </button>
          )}

          <button
            onClick={onOpenUpload}
            className={`${isPlayer ? 'hidden' : 'flex'} items-center gap-1.5 px-2 sm:px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold border border-slate-700 transition-all`}
            title="Cargar vídeo de partido o iniciar cámara en vivo"
          >
            <UploadCloud className="w-4 h-4 text-emerald-400" />
            <span className="hidden sm:inline">Vídeo / En Vivo</span>
          </button>

          <button
            onClick={onOpenExport}
            className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 text-xs font-bold shadow-md shadow-emerald-500/20 transition-all"
            title="Exportar informe del partido"
          >
            <Download className="w-4 h-4" />
            <span className="hidden md:inline">Exportar</span>
          </button>
        </div>
      </div>

      {/* Mobile / Tablet Navigation Bar (all tabs accessible cleanly) */}
      <nav className="flex lg:hidden items-center gap-1 overflow-x-auto pb-2 scrollbar-none">
        <button onClick={() => setActiveTab('analyzer')} className={navBtnClass('analyzer')}>
          <PlaySquare className="w-3.5 h-3.5" />
          <span>Video & En Vivo</span>
        </button>
        {!isPlayer && (
        <button onClick={() => setActiveTab('ai-trainer')} className={navBtnClass('ai-trainer')}>
          <Brain className="w-3.5 h-3.5" />
          <span>Entrenar IA ({trainingCount})</span>
        </button>
        )}
        <button onClick={() => setActiveTab('clips')} className={navBtnClass('clips')}>
          <Film className="w-3.5 h-3.5" />
          <span>{isPlayer ? 'Mis Jugadas' : 'Clips & Charlas'}</span>
        </button>
        <button onClick={() => setActiveTab('tactics')} className={navBtnClass('tactics')}>
          <Activity className="w-3.5 h-3.5" />
          <span>{isPlayer ? 'Mi Posición' : 'Radar'}</span>
        </button>
        <button onClick={() => setActiveTab('ai-coach')} className={navBtnClass('ai-coach')}>
          <Bot className="w-3.5 h-3.5" />
          <span>{isPlayer ? 'Pregunta a la IA' : 'Coach IA'}</span>
        </button>
        {!isPlayer && (
        <button onClick={() => setActiveTab('audit')} className={navBtnClass('audit')}>
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Auditoría</span>
        </button>
        )}
      </nav>

      {/* Franja de rol: deja clarísimo en qué vista estás */}
      <div
        className={`flex items-center gap-2 px-3 py-1.5 mb-1 rounded-lg text-xs sm:text-sm font-semibold border ${
          isPlayer
            ? 'bg-cyan-400/10 border-cyan-400/40 text-cyan-200'
            : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
        }`}
        role="status"
      >
        <span className="text-base">{isPlayer ? '⚽' : '🧑‍🏫'}</span>
        <span>
          {isPlayer
            ? 'Vista Jugador: revisa tus jugadas, tu posición y pregunta a la IA. (Solo lectura)'
            : 'Vista Entrenador: analiza, etiqueta eventos, entrena la IA y audita el partido.'}
        </span>
      </div>
    </header>
  );
};
