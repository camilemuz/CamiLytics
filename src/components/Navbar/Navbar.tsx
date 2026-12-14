import React, { useState, useEffect } from 'react';
import { 
  PlaySquare, 
  Film, 
  Activity, 
  Bot, 
  UploadCloud, 
  Download, 
  ShieldCheck, 
  Layers,
  Wifi,
  WifiOff,
  RefreshCw,
  Settings
} from 'lucide-react';
import { SyncManager, NetworkStatus } from '../../db/syncManager';

export type ActiveTab = 'analyzer' | 'clips' | 'tactics' | 'ai-coach' | 'audit';

interface NavbarProps {
  activeTab: ActiveTab;
  setActiveTab: (tab: ActiveTab) => void;
  onOpenUpload: () => void;
  onOpenExport: () => void;
  onOpenTeamSettings: () => void;
  matchTitle: string;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  onOpenUpload,
  onOpenExport,
  onOpenTeamSettings,
  matchTitle
}) => {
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

  return (
    <header className="h-16 bg-slate-900/90 backdrop-blur-md border-b border-slate-800 px-4 md:px-6 flex items-center justify-between z-30 sticky top-0">
      {/* Brand & Logo */}
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 via-teal-500 to-cyan-600 flex items-center justify-center shadow-lg shadow-emerald-500/20 ring-1 ring-emerald-400/40">
          <Layers className="w-5 h-5 text-slate-950 font-black" />
        </div>
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-extrabold text-lg tracking-tight text-white flex items-center gap-1.5">
              Cami<span className="text-emerald-400">Lytics</span>
              <span className="text-xs uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                AI Pro
              </span>
            </h1>
          </div>
          <p className="text-sm text-slate-400 font-medium truncate max-w-[200px] md:max-w-xs">
            {matchTitle}
          </p>
        </div>
      </div>

      {/* Navigation Tabs */}
      <nav className="hidden lg:flex items-center gap-1 bg-slate-950/60 p-1 rounded-xl border border-slate-800/80">
        <button
          onClick={() => setActiveTab('analyzer')}
          aria-current={activeTab === 'analyzer' ? 'page' : undefined}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-all ${
            activeTab === 'analyzer'
              ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/25'
              : 'text-slate-300 hover:text-white hover:bg-slate-800/50'
          }`}
        >
          <PlaySquare className="w-4 h-4" />
          <span>Videoanálisis & IA</span>
        </button>

        <button
          onClick={() => setActiveTab('clips')}
          aria-current={activeTab === 'clips' ? 'page' : undefined}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-all ${
            activeTab === 'clips'
              ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/25'
              : 'text-slate-300 hover:text-white hover:bg-slate-800/50'
          }`}
        >
          <Film className="w-4 h-4" />
          <span>Clips & Highlights</span>
        </button>

        <button
          onClick={() => setActiveTab('tactics')}
          aria-current={activeTab === 'tactics' ? 'page' : undefined}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-all ${
            activeTab === 'tactics'
              ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/25'
              : 'text-slate-300 hover:text-white hover:bg-slate-800/50'
          }`}
        >
          <Activity className="w-4 h-4" />
          <span>Radar 2D & Heatmaps</span>
        </button>

        <button
          onClick={() => setActiveTab('ai-coach')}
          aria-current={activeTab === 'ai-coach' ? 'page' : undefined}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-all ${
            activeTab === 'ai-coach'
              ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/25'
              : 'text-slate-300 hover:text-white hover:bg-slate-800/50'
          }`}
        >
          <Bot className="w-4 h-4 text-cyan-400" />
          <span>Asistente Táctico IA</span>
        </button>

        <button
          onClick={() => setActiveTab('audit')}
          aria-current={activeTab === 'audit' ? 'page' : undefined}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-sm font-semibold transition-all ${
            activeTab === 'audit'
              ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/25'
              : 'text-slate-300 hover:text-white hover:bg-slate-800/50'
          }`}
        >
          <ShieldCheck className="w-4 h-4 text-emerald-400" />
          <span>Auditoría & Calidad</span>
        </button>
      </nav>

      {/* Action Buttons & Hybrid Sync Status */}
      <div className="flex items-center gap-2.5">
        {/* Network & Cloud Sync Status Badge */}
        <button
          onClick={() => SyncManager.triggerSync()}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm font-semibold border transition-all ${
            networkStatus === 'syncing'
              ? 'bg-cyan-500/10 text-cyan-400 border-cyan-500/30 animate-pulse'
              : networkStatus === 'online'
              ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
              : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
          }`}
          title={
            networkStatus === 'syncing'
              ? 'Sincronizando con la nube...'
              : networkStatus === 'online'
              ? 'Conectado a la Nube (Sincronizado)'
              : 'Modo Offline: Los datos se guardan en la base de datos local de tu dispositivo'
          }
        >
          {networkStatus === 'syncing' && <RefreshCw className="w-4 h-4 animate-spin text-cyan-400" />}
          {networkStatus === 'online' && <Wifi className="w-4 h-4 text-emerald-400" />}
          {networkStatus === 'offline' && <WifiOff className="w-4 h-4 text-amber-400" />}
          <span className="hidden xl:inline">
            {networkStatus === 'syncing' ? 'Sincronizando...' : networkStatus === 'online' ? 'Nube Sincronizada' : 'Modo Offline'}
          </span>
          {pendingCount > 0 && (
            <span className="px-1.5 py-0.5 rounded-full bg-amber-500 text-slate-950 text-xs font-bold">
              {pendingCount}
            </span>
          )}
        </button>

        <button
          onClick={onOpenTeamSettings}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold border border-slate-700 transition-all hover:border-slate-600 shadow-sm"
          title="Ajustes de Equipo"
        >
          <Settings className="w-4 h-4 text-slate-400" />
          <span className="hidden sm:inline">Ajustes</span>
        </button>

        <button
          onClick={onOpenUpload}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-sm font-semibold border border-slate-700 transition-all hover:border-slate-600 shadow-sm"
          title="Cargar nuevo vídeo de partido"
        >
          <UploadCloud className="w-4 h-4 text-emerald-400" />
          <span className="hidden sm:inline">Subir Partido</span>
        </button>

        <button
          onClick={onOpenExport}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 text-sm font-bold shadow-md shadow-emerald-500/20 transition-all"
          title="Exportar informe del partido"
        >
          <Download className="w-4 h-4" />
          <span className="hidden sm:inline">Exportar Informe</span>
        </button>
      </div>
    </header>
  );
};

