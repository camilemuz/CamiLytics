import React, { useState, useEffect, useRef } from 'react';
import {
  PlaySquare,
  Film,
  Activity,
  Bot,
  Brain,
  UploadCloud,
  Download,
  ShieldCheck,
  Wifi,
  WifiOff,
  RefreshCw,
  Settings,
  Library,
  Zap,
  Tablet,
  Cloud,
  MoreHorizontal,
} from 'lucide-react';
import { SyncManager, NetworkStatus } from '../../db/syncManager';

export type ActiveTab = 'analyzer' | 'ai-trainer' | 'clips' | 'tactics' | 'ai-coach' | 'audit';
export type ViewMode = 'coach' | 'player';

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
  const [isMoreOpen, setIsMoreOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    SyncManager.init();
    const unsubscribe = SyncManager.subscribe((status, count) => {
      setNetworkStatus(status);
      setPendingCount(count);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    if (!isMoreOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsMoreOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [isMoreOpen]);

  const navBtnClass = (tab: ActiveTab) =>
    `flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium transition-colors whitespace-nowrap border ${
      activeTab === tab
        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30 shadow-sm'
        : 'border-transparent text-zinc-400 hover:text-zinc-100 hover:bg-white/5'
    }`;

  const menuItemClass =
    'w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg text-xs font-medium text-zinc-200 hover:bg-white/10 hover:text-white text-left transition-colors';

  return (
    <header className="bg-[#0D111A]/95 backdrop-blur-md border-b border-white/10 px-3 sm:px-5 z-30 sticky top-0">
      <div className="h-14 flex items-center justify-between gap-3">
        {/* Left: Brand Logo & Match Title */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 shrink-0">
            <div className="bg-white/95 px-2 py-0.5 rounded-lg shadow-sm ring-1 ring-white/20 shrink-0 flex items-center">
              <img
                src="/camilnet-logo.png"
                alt="Camilnet"
                className="h-7 w-auto object-contain"
              />
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-bold text-base sm:text-lg tracking-tight text-white">
                CamiLytics
              </span>
              <span className="w-2 h-2 rounded-full bg-[#22C55E]" aria-hidden="true" />
            </div>
          </div>
          <span className="hidden sm:inline text-zinc-600">/</span>
          <p className="hidden sm:block text-xs text-zinc-400 font-medium truncate max-w-[160px] md:max-w-[240px]">
            {matchTitle}
          </p>
        </div>

        {/* Center: 4 Primary Tabs (Desktop) */}
        <nav className="hidden lg:flex items-center gap-1">
          <button
            onClick={() => setActiveTab('analyzer')}
            aria-current={activeTab === 'analyzer' ? 'page' : undefined}
            className={navBtnClass('analyzer')}
          >
            <PlaySquare className="w-4 h-4" />
            <span>Partido</span>
          </button>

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
            <span>{isPlayer ? 'Mi Posición' : 'Estadísticas'}</span>
          </button>

          <button
            onClick={() => setActiveTab('ai-coach')}
            aria-current={activeTab === 'ai-coach' ? 'page' : undefined}
            className={navBtnClass('ai-coach')}
          >
            <Bot className="w-4 h-4" />
            <span>Asistente</span>
          </button>
        </nav>

        {/* Right: Role Switcher, Sync Status, Primary Upload & More Menu */}
        <div className="flex items-center gap-2 shrink-0">
          {onChangeViewMode && (
            <div
              role="group"
              aria-label="Cambiar vista entre Entrenador y Jugador"
              className="flex items-center rounded-lg border border-[#232830] bg-[#0B0D10] p-0.5"
            >
              <button
                onClick={() => onChangeViewMode('coach')}
                aria-pressed={!isPlayer}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  !isPlayer ? 'bg-[#232830] text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Entrenador
              </button>
              <button
                onClick={() => onChangeViewMode('player')}
                aria-pressed={isPlayer}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                  isPlayer ? 'bg-[#232830] text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Jugador
              </button>
            </div>
          )}

          {/* Subtle Sync Status Indicator */}
          <button
            onClick={() => SyncManager.triggerSync()}
            className="hidden sm:flex items-center gap-1.5 p-2 rounded-lg text-zinc-400 hover:text-white hover:bg-[#1A1E25] transition-colors"
            title={
              networkStatus === 'syncing'
                ? 'Sincronizando...'
                : networkStatus === 'online'
                ? 'Conectado'
                : 'Modo sin conexión'
            }
          >
            {networkStatus === 'syncing' && <RefreshCw className="w-3.5 h-3.5 animate-spin text-zinc-300" />}
            {networkStatus === 'online' && <Wifi className="w-3.5 h-3.5 text-[#22C55E]" />}
            {networkStatus === 'offline' && <WifiOff className="w-3.5 h-3.5 text-amber-400" />}
            {pendingCount > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-amber-500 text-black text-[10px] font-bold">
                {pendingCount}
              </span>
            )}
          </button>

          {!isPlayer && (
            <button
              onClick={onOpenUpload}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-emerald-500 to-green-500 hover:from-emerald-400 hover:to-green-400 text-slate-950 text-xs font-bold shadow-md shadow-emerald-500/20 transition-all"
              title="Subir vídeo de partido o conectar cámara"
            >
              <UploadCloud className="w-4 h-4" />
              <span className="hidden sm:inline">Subir vídeo</span>
            </button>
          )}

          {/* Clean "Más" Dropdown Menu */}
          <div className="relative" ref={menuRef}>
            <button
              onClick={() => setIsMoreOpen((prev) => !prev)}
              aria-expanded={isMoreOpen}
              aria-label="Más opciones"
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#1A1E25] hover:bg-[#232830] text-zinc-200 text-xs font-medium border border-[#232830] transition-colors"
            >
              <MoreHorizontal className="w-4 h-4" />
              <span className="hidden md:inline">Más</span>
            </button>

            {isMoreOpen && (
              <div className="absolute right-0 mt-2 w-60 rounded-xl bg-[#14171C] border border-[#232830] shadow-xl p-1.5 z-50 flex flex-col gap-0.5">
                {onOpenLibrary && (
                  <button
                    onClick={() => {
                      setIsMoreOpen(false);
                      onOpenLibrary();
                    }}
                    className={menuItemClass}
                  >
                    <span className="flex items-center gap-2">
                      <Library className="w-4 h-4 text-zinc-400" />
                      Mis Partidos
                    </span>
                    {savedMatchesCount > 0 && (
                      <span className="text-[11px] font-mono text-zinc-400">{savedMatchesCount}</span>
                    )}
                  </button>
                )}

                {!isPlayer && onOpenHalftime && (
                  <button
                    onClick={() => {
                      setIsMoreOpen(false);
                      onOpenHalftime();
                    }}
                    className={menuItemClass}
                  >
                    <span className="flex items-center gap-2">
                      <Zap className="w-4 h-4 text-zinc-400" />
                      Entretiempo
                    </span>
                  </button>
                )}

                {!isPlayer && onToggleTouchlineMode && (
                  <button
                    onClick={() => {
                      setIsMoreOpen(false);
                      onToggleTouchlineMode();
                    }}
                    className={menuItemClass}
                  >
                    <span className="flex items-center gap-2">
                      <Tablet className="w-4 h-4 text-zinc-400" />
                      {isTouchlineMode ? 'Salir de Modo Cancha' : 'Modo Cancha'}
                    </span>
                  </button>
                )}

                {!isPlayer && (
                  <button
                    onClick={() => {
                      setIsMoreOpen(false);
                      setActiveTab('ai-trainer');
                    }}
                    className={menuItemClass}
                  >
                    <span className="flex items-center gap-2">
                      <Brain className="w-4 h-4 text-zinc-400" />
                      Entrenar IA
                    </span>
                    {trainingCount > 0 && (
                      <span className="text-[11px] font-mono text-zinc-400">{trainingCount}</span>
                    )}
                  </button>
                )}

                {!isPlayer && (
                  <button
                    onClick={() => {
                      setIsMoreOpen(false);
                      setActiveTab('audit');
                    }}
                    className={menuItemClass}
                  >
                    <span className="flex items-center gap-2">
                      <ShieldCheck className="w-4 h-4 text-zinc-400" />
                      Auditoría
                    </span>
                  </button>
                )}

                <div className="my-1 border-t border-[#232830]" />

                {onOpenCloudTeam && (
                  <button
                    onClick={() => {
                      setIsMoreOpen(false);
                      onOpenCloudTeam();
                    }}
                    className={menuItemClass}
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Cloud className="w-4 h-4 text-zinc-400 shrink-0" />
                      <span className="truncate">
                        {cloudTeamName || (cloudUserEmail ? 'Equipo en la Nube' : 'Conectar Nube')}
                      </span>
                    </span>
                    {cloudUserEmail && <span className="w-2 h-2 rounded-full bg-[#22C55E] shrink-0" />}
                  </button>
                )}

                {!isPlayer && (
                  <button
                    onClick={() => {
                      setIsMoreOpen(false);
                      onOpenTeamSettings();
                    }}
                    className={menuItemClass}
                  >
                    <span className="flex items-center gap-2">
                      <Settings className="w-4 h-4 text-zinc-400" />
                      Ajustes del equipo
                    </span>
                  </button>
                )}

                <button
                  onClick={() => {
                    setIsMoreOpen(false);
                    onOpenExport();
                  }}
                  className={menuItemClass}
                >
                  <span className="flex items-center gap-2">
                    <Download className="w-4 h-4 text-zinc-400" />
                    Exportar clip / datos
                  </span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Mobile / Tablet Primary Tabs */}
      <nav className="flex lg:hidden items-center gap-1 overflow-x-auto pb-2 scrollbar-none">
        <button onClick={() => setActiveTab('analyzer')} className={navBtnClass('analyzer')}>
          <PlaySquare className="w-3.5 h-3.5" />
          <span>Partido</span>
        </button>
        <button onClick={() => setActiveTab('clips')} className={navBtnClass('clips')}>
          <Film className="w-3.5 h-3.5" />
          <span>{isPlayer ? 'Mis Jugadas' : 'Clips'}</span>
        </button>
        <button onClick={() => setActiveTab('tactics')} className={navBtnClass('tactics')}>
          <Activity className="w-3.5 h-3.5" />
          <span>{isPlayer ? 'Mi Posición' : 'Estadísticas'}</span>
        </button>
        <button onClick={() => setActiveTab('ai-coach')} className={navBtnClass('ai-coach')}>
          <Bot className="w-3.5 h-3.5" />
          <span>Asistente</span>
        </button>
      </nav>
    </header>
  );
};
