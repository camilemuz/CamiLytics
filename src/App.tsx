import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Navbar, ActiveTab } from './components/Navbar/Navbar';
import { VideoPlayer } from './components/VideoPlayer/VideoPlayer';
import { TelestratorToolbar } from './components/Telestrator/TelestratorToolbar';
import { PitchRadar } from './components/PitchRadar/PitchRadar';
import { Timeline } from './components/Timeline/Timeline';
import { EventClips } from './components/EventClips/EventClips';
import { StatsDashboard } from './components/StatsDashboard/StatsDashboard';
import { PlayerRoster } from './components/PlayerRoster/PlayerRoster';
import { HeatmapsModal } from './components/Heatmaps/HeatmapsModal';
import { TacticalAiAssistant } from './components/TacticalAiAssistant/TacticalAiAssistant';
import { AuditReportView } from './components/AuditReport/AuditReportView';
import { VideoUploader } from './components/VideoUploader/VideoUploader';
import { ExportModal } from './components/ExportModal/ExportModal';
import { PlayerComparisonModal } from './components/PlayerComparison/PlayerComparisonModal';
import { TeamSettingsModal } from './components/TeamSettings/TeamSettingsModal';

import { demoMatch } from './data/demoMatchData';
import { MatchEvent } from './types/events';
import { TelestratorElement, TelestratorTool } from './types/telestrator';
import { TrackingEngine } from './engine/trackingEngine';

export const App: React.FC = () => {
  // Estado principal del partido
  const [match, setMatch] = useState(demoMatch);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const [activeTab, setActiveTab] = useState<ActiveTab>('analyzer');

  // Selección de jugador y evento activo
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [activeEventId, setActiveEventId] = useState<string | null>(null);

  // Estados del Telestrator (Pizarra táctica)
  const [activeTool, setActiveTool] = useState<TelestratorTool>('cursor');
  const [currentColor, setCurrentColor] = useState<string>('#00F5D4');
  const [strokeWidth, setStrokeWidth] = useState<number>(3);
  const [telestratorElements, setTelestratorElements] = useState<TelestratorElement[]>([]);

  // Toggles de Capas de IA
  const [showAIBoxes, setShowAIBoxes] = useState<boolean>(true);
  const [showSpeedTags, setShowSpeedTags] = useState<boolean>(true);

  // Modales
  const [isHeatmapsOpen, setIsHeatmapsOpen] = useState<boolean>(false);
  const [isComparisonOpen, setIsComparisonOpen] = useState<boolean>(false);
  const [isUploadOpen, setIsUploadOpen] = useState<boolean>(false);
  const [isExportOpen, setIsExportOpen] = useState<boolean>(false);
  const [isTeamSettingsOpen, setIsTeamSettingsOpen] = useState<boolean>(false);


  // Loop de reproducción sincronizado
  const lastTimeRef = useRef<number>(performance.now());

  useEffect(() => {
    let animationFrameId: number;

    const loop = (now: number) => {
      const delta = (now - lastTimeRef.current) / 1000;
      lastTimeRef.current = now;

      if (isPlaying) {
        setCurrentTime(prev => {
          const next = prev + delta * playbackRate;
          if (next >= match.durationSeconds) {
            return 0; // Reiniciar en bucle
          }
          return next;
        });
        animationFrameId = requestAnimationFrame(loop);
      }
    };

    if (isPlaying) {
      lastTimeRef.current = performance.now();
      animationFrameId = requestAnimationFrame(loop);
    }

    return () => cancelAnimationFrame(animationFrameId);
  }, [isPlaying, playbackRate, match.durationSeconds]);

  // Atajos de teclado para analistas (Espacio = Play/Pause, Flechas = Seek)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;

      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying(prev => !prev);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        setCurrentTime(prev => Math.max(0, prev - (e.shiftKey ? 5 : 0.2)));
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        setCurrentTime(prev => Math.min(match.durationSeconds, prev + (e.shiftKey ? 5 : 0.2)));
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [match.durationSeconds]);

  // Obtener el fotograma actual según el tiempo
  const currentFrame = useMemo(() => {
    return TrackingEngine.getFrameAtTime(match.frames, currentTime);
  }, [match.frames, currentTime]);

  // Manejo de Clips
  const handlePlayClip = useCallback((event: MatchEvent) => {
    setActiveEventId(event.id);
    setCurrentTime(event.clipStart);
    setIsPlaying(true);
  }, []);

  // Manejo de Telestrator
  const handleAddTelestratorElement = useCallback((elem: TelestratorElement) => {
    setTelestratorElements(prev => [...prev, elem]);
  }, []);

  const handleUndoTelestrator = useCallback(() => {
    setTelestratorElements(prev => prev.slice(0, -1));
  }, []);

  const handleClearTelestrator = useCallback(() => {
    setTelestratorElements([]);
  }, []);

  const handleSnapshot = useCallback(() => {
    /**
     * @description Captura el contenido del canvas y desencadena su descarga
     */
    const canvas = document.querySelector('canvas');
    if (canvas) {
      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `tactical-snapshot-${currentTime.toFixed(1)}s.png`;
      a.click();
    }
  }, [currentTime]);

  const handleVideoLoaded = useCallback((videoName: string) => {
    setMatch(prev => ({
      ...prev,
      title: `Análisis IA: ${videoName}`
    }));
  }, []);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans">
      {/* Navbar Superior */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenUpload={() => setIsUploadOpen(true)}
        onOpenExport={() => setIsExportOpen(true)}
        onOpenTeamSettings={() => setIsTeamSettingsOpen(true)}
        matchTitle={match.title}
      />

      {/* Main Content Area */}
      <main aria-label="Panel principal de videoanálisis" className="flex-1 p-3 md:p-5 flex flex-col gap-4 max-w-[1800px] w-full mx-auto">
        {activeTab === 'analyzer' && (
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 flex-1">
            {/* Left / Central Column: Video Player, Telestrator Toolbar & Timeline (8 Cols) */}
            <div className="xl:col-span-8 flex flex-col gap-3">
              {/* Toolbar de Dibujo Táctico */}
              <TelestratorToolbar
                currentTool={activeTool}
                setCurrentTool={setActiveTool}
                currentColor={currentColor}
                setCurrentColor={setCurrentColor}
                strokeWidth={strokeWidth}
                setStrokeWidth={setStrokeWidth}
                onUndo={handleUndoTelestrator}
                onClear={handleClearTelestrator}
                onSnapshot={handleSnapshot}
                showAIBoxes={showAIBoxes}
                setShowAIBoxes={setShowAIBoxes}
                showSpeedTags={showSpeedTags}
                setShowSpeedTags={setShowSpeedTags}
              />

              {/* Reproductor de Vídeo con IA */}
              <VideoPlayer
                currentFrame={currentFrame}
                currentTime={currentTime}
                telestratorElements={telestratorElements}
                onAddTelestratorElement={handleAddTelestratorElement}
                activeTool={activeTool}
                currentColor={currentColor}
                strokeWidth={strokeWidth}
                showAIBoxes={showAIBoxes}
                showSpeedTags={showSpeedTags}
                selectedPlayerId={selectedPlayerId}
                onSelectPlayer={setSelectedPlayerId}
                homeColor={match.homeTeam.primaryColor}
                awayColor={match.awayTeam.primaryColor}
              />

              {/* Timeline Interactivo */}
              <Timeline
                currentTime={currentTime}
                duration={match.durationSeconds}
                isPlaying={isPlaying}
                onSeek={setCurrentTime}
                onTogglePlay={() => setIsPlaying(prev => !prev)}
                onStepFrame={(dir) => {
                  setIsPlaying(false);
                  setCurrentTime(prev => (dir === 'prev' ? Math.max(0, prev - 0.2) : Math.min(match.durationSeconds, prev + 0.2)));
                }}
                playbackRate={playbackRate}
                onChangePlaybackRate={setPlaybackRate}
                events={match.events}
                onSelectEvent={handlePlayClip}
              />
            </div>

            {/* Right Column: Radar 2D, Clips & Live Stats (4 Cols) */}
            <div className="xl:col-span-4 flex flex-col gap-4">
              {/* Radar 2D Táctico */}
              <PitchRadar
                currentFrame={currentFrame}
                selectedPlayerId={selectedPlayerId}
                onSelectPlayer={setSelectedPlayerId}
                homeColor={match.homeTeam.primaryColor}
                awayColor={match.awayTeam.primaryColor}
              />

              {/* Clips & Highlights Automáticos */}
              <div className="flex-1 min-h-[380px]">
                <EventClips
                  events={match.events}
                  onPlayClip={handlePlayClip}
                  onExportClip={(evt) => {
                    handlePlayClip(evt);
                    setIsExportOpen(true);
                  }}
                  activeEventId={activeEventId}
                />
              </div>
            </div>
          </div>
        )}

        {/* Tab 2: Clips Studio */}
        {activeTab === 'clips' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 flex flex-col gap-3">
              <VideoPlayer
                currentFrame={currentFrame}
                currentTime={currentTime}
                telestratorElements={telestratorElements}
                onAddTelestratorElement={handleAddTelestratorElement}
                activeTool={activeTool}
                currentColor={currentColor}
                strokeWidth={strokeWidth}
                showAIBoxes={showAIBoxes}
                showSpeedTags={showSpeedTags}
                selectedPlayerId={selectedPlayerId}
                onSelectPlayer={setSelectedPlayerId}
                homeColor={match.homeTeam.primaryColor}
                awayColor={match.awayTeam.primaryColor}
              />
              <Timeline
                currentTime={currentTime}
                duration={match.durationSeconds}
                isPlaying={isPlaying}
                onSeek={setCurrentTime}
                onTogglePlay={() => setIsPlaying(prev => !prev)}
                onStepFrame={(dir) => {
                  setIsPlaying(false);
                  setCurrentTime(prev => (dir === 'prev' ? Math.max(0, prev - 0.2) : Math.min(match.durationSeconds, prev + 0.2)));
                }}
                playbackRate={playbackRate}
                onChangePlaybackRate={setPlaybackRate}
                events={match.events}
                onSelectEvent={handlePlayClip}
              />
            </div>
            <div className="lg:col-span-5">
              <EventClips
                events={match.events}
                onPlayClip={handlePlayClip}
                onExportClip={(evt) => {
                  handlePlayClip(evt);
                  setIsExportOpen(true);
                }}
                activeEventId={activeEventId}
              />
            </div>
          </div>
        )}


        {/* Tab 3: Radar & Heatmaps & Stats */}
        {activeTab === 'tactics' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 flex flex-col gap-4">
              <PitchRadar
                currentFrame={currentFrame}
                selectedPlayerId={selectedPlayerId}
                onSelectPlayer={setSelectedPlayerId}
                homeColor={match.homeTeam.primaryColor}
                awayColor={match.awayTeam.primaryColor}
              />
              <StatsDashboard
                homeTeam={match.homeTeam}
                awayTeam={match.awayTeam}
              />
            </div>
            <div className="lg:col-span-6">
              <PlayerRoster
                players={match.players}
                homeTeam={match.homeTeam}
                awayTeam={match.awayTeam}
                selectedPlayerId={selectedPlayerId}
                onSelectPlayer={setSelectedPlayerId}
                onOpenHeatmaps={() => setIsHeatmapsOpen(true)}
                onOpenComparison={() => setIsComparisonOpen(true)}
              />
            </div>
          </div>
        )}

        {/* Tab 4: AI Coach Assistant */}
        {activeTab === 'ai-coach' && (
          <TacticalAiAssistant match={match} />
        )}

        {/* Tab 5: Audit & Quality Report */}
        {activeTab === 'audit' && (
          <AuditReportView />
        )}
      </main>

      {/* Modales */}
      <HeatmapsModal
        isOpen={isHeatmapsOpen}
        onClose={() => setIsHeatmapsOpen(false)}
        players={match.players}
        homeTeam={match.homeTeam}
        awayTeam={match.awayTeam}
      />

      <PlayerComparisonModal
        isOpen={isComparisonOpen}
        onClose={() => setIsComparisonOpen(false)}
        players={match.players}
      />

      <VideoUploader
        isOpen={isUploadOpen}
        onClose={() => setIsUploadOpen(false)}
        onVideoLoaded={handleVideoLoaded}
      />

      <ExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        match={match}
        currentTime={currentTime}
        telestratorElements={telestratorElements}
      />

      <TeamSettingsModal
        isOpen={isTeamSettingsOpen}
        onClose={() => setIsTeamSettingsOpen(false)}
        match={match}
        onSave={setMatch}
      />
    </div>
  );
};


