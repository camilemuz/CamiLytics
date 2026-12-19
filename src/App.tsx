import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Navbar, ActiveTab, ViewMode } from './components/Navbar/Navbar';
import { VideoPlayer, MediaSourceMode, LiveDetectionBanner } from './components/VideoPlayer/VideoPlayer';
import { TelestratorToolbar } from './components/Telestrator/TelestratorToolbar';
import { AiVisionControlBar } from './components/AiVisionBar/AiVisionControlBar';
import { AiTrainerStudio } from './components/AiTrainer/AiTrainerStudio';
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
import { MatchSetupModal, MatchSetupValues } from './components/MatchSetup/MatchSetupModal';
import { PlayerMomentsBar } from './components/PlayerMoments/PlayerMomentsBar';
import {
  GpuAnalysisResult,
  PlayerAppearanceSummary,
  runGpuDriveAnalysis,
  runGpuMatchAnalysis,
} from './engine/gpuAnalysisService';
import { MatchLibraryModal } from './components/MatchLibrary/MatchLibraryModal';
import { HalftimeExpressModal } from './components/HalftimeExpress/HalftimeExpressModal';
import { TouchlinePanel } from './components/TouchlineMode/TouchlinePanel';
import { ShortcutsModal } from './components/Shortcuts/ShortcutsModal';
import { PlaylistStudio } from './components/Playlists/PlaylistStudio';
import { TeamCloudModal, IncomingMagicInvite } from './components/TeamCloud/TeamCloudModal';
import { onAuthStateChanged, User } from 'firebase/auth';
import { auth } from './firebase';
import {
  CloudMatchDoc,
  CloudPlaylistDoc,
  CloudTeam,
  CloudUserProfile,
  MemberPosition,
  ensureUserProfile,
  loadTeamDetails,
} from './engine/cloudTeamService';
import { offlineDb, MatchRecord } from './db/offlineDb';
import { loadPlaylists, savePlaylists } from './engine/playlistStore';

import { demoMatch } from './data/demoMatchData';
import {
  CameraViewportEstimate,
  MatchEvent,
  MatchEventType,
  PitchZone,
  PITCH_ZONES_CATALOG,
  TACTICAL_ACTIONS_CATALOG,
  TacticalActionType,
  TacticalPlaylist,
  getActionLabel,
} from './types/events';
import { PlayerStats } from './types/match';
import { TelestratorElement, TelestratorTool } from './types/telestrator';
import { TrackingEngine } from './engine/trackingEngine';
import { HomographyEngine } from './engine/homographyEngine';
import { LiveVideoTracker } from './engine/liveVideoTracker';
import { MatchFrame } from './types/tracking';
import {
  AITrainingProfile,
  TrainingExample,
  loadTrainingProfile,
  saveTrainingProfile,
} from './engine/aiTrainingStore';
import {
  CapturedFrame,
  PreviousCameraContext,
  analyzeFrameSequenceWithAI,
  captureFrameFromSource,
  extractVideoWindowFrames,
} from './engine/aiVisionService';

function enrichDemoEventsWithZones(events: MatchEvent[]): MatchEvent[] {
  return events.map((evt) => ({
    ...evt,
    zone: evt.zone || HomographyEngine.getPitchZone(evt.pitchPos.x, 'left-to-right'),
    source: evt.source || 'demo',
  }));
}

export const App: React.FC = () => {
  // Perfil de aprendizaje IA persistente del entrenador
  const [trainingProfile, setTrainingProfile] = useState<AITrainingProfile>(() =>
    loadTrainingProfile()
  );

  // Estado principal del partido
  const [match, setMatch] = useState(() => ({
    ...demoMatch,
    events: enrichDemoEventsWithZones(demoMatch.events),
  }));
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const [volume, setVolume] = useState<number>(() => {
    const saved = Number(localStorage.getItem('camilytics_volume'));
    return Number.isFinite(saved) && saved >= 0 && saved <= 1 ? saved : 1.0;
  });
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const handleChangeVolume = useCallback((nextVol: number) => {
    const clamped = Math.max(0, Math.min(1, nextVol));
    setVolume(clamped);
    setIsMuted(clamped === 0);
    localStorage.setItem('camilytics_volume', String(clamped));
  }, []);
  const handleToggleMute = useCallback(() => {
    setIsMuted((prev) => !prev);
  }, []);
  const [activeTab, setActiveTab] = useState<ActiveTab>('analyzer');
  const [showTelestratorPanel, setShowTelestratorPanel] = useState<boolean>(false);
  const [showAiVisionPanel, setShowAiVisionPanel] = useState<boolean>(false);
  const [showFloatingRadar, setShowFloatingRadar] = useState<boolean>(true);
  const [liveTrackedFrame, setLiveTrackedFrame] = useState<MatchFrame | null>(null);
  const liveTrackerRef = useRef<LiveVideoTracker | null>(null);
  const [hasGpuTracking, setHasGpuTracking] = useState<boolean>(false);
  const [playerAppearances, setPlayerAppearances] = useState<PlayerAppearanceSummary[]>([]);
  const [gpuJob, setGpuJob] = useState<{
    active: boolean;
    progress: number;
    message: string;
    error: string | null;
  }>({ active: false, progress: 0, message: '', error: null });
  const [rightSidebarTab, setRightSidebarTab] = useState<'clips' | 'ai' | 'radar'>('clips');
  const [viewMode, setViewMode] = useState<ViewMode>(
    () => (localStorage.getItem('camilytics_view_mode') === 'player' ? 'player' : 'coach')
  );
  const handleChangeViewMode = useCallback((mode: ViewMode) => {
    setViewMode(mode);
    localStorage.setItem('camilytics_view_mode', mode);
    if (mode === 'player') {
      setActiveTab((tab) => (tab === 'ai-trainer' || tab === 'audit' ? 'analyzer' : tab));
    }
  }, []);

  // Fuente multimedia real (Demo vs Vídeo Subido vs Cámara/Stream En Vivo)
  const [mediaMode, setMediaMode] = useState<MediaSourceMode>('demo');
  const [uploadedVideoUrl, setUploadedVideoUrl] = useState<string | null>(null);
  const [liveStream, setLiveStream] = useState<MediaStream | null>(null);
  const videoElementRef = useRef<HTMLVideoElement | null>(null);

  // Estado de Reconocimiento IA (Vídeo y En Vivo)
  const [showZones, setShowZones] = useState<boolean>(true);
  const [activeZone, setActiveZone] = useState<PitchZone | null>(null);
  const [aiBallPos, setAiBallPos] = useState<{ x: number; y: number } | null>(null);
  const [cameraViewport, setCameraViewport] = useState<CameraViewportEstimate | null>(null);
  const [lastZoneReasoning, setLastZoneReasoning] = useState<string>('');
  const [aiError, setAiError] = useState<string | null>(null);
  const [isAnalyzingWindow, setIsAnalyzingWindow] = useState<boolean>(false);
  const [isScanningVideo, setIsScanningVideo] = useState<boolean>(false);
  const [scanProgress, setScanProgress] = useState<{ current: number; total: number } | null>(null);
  const [isLiveAutoActive, setIsLiveAutoActive] = useState<boolean>(false);
  const [liveBanner, setLiveBanner] = useState<LiveDetectionBanner | null>(null);

  const scanAbortRef = useRef<boolean>(false);
  const liveBufferRef = useRef<CapturedFrame[]>([]);
  const liveElapsedRef = useRef<number>(0);
  const liveBusyRef = useRef<boolean>(false);
  const previousContextRef = useRef<(PreviousCameraContext & { lastTimestamp: number }) | null>(null);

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

  // Modales y Modos Pro (Entretiempo Express, Modo Cancha, Atajos, Playlists)
  const [isHeatmapsOpen, setIsHeatmapsOpen] = useState<boolean>(false);
  const [isComparisonOpen, setIsComparisonOpen] = useState<boolean>(false);
  const [isUploadOpen, setIsUploadOpen] = useState<boolean>(false);
  const [isExportOpen, setIsExportOpen] = useState<boolean>(false);
  const [isTeamSettingsOpen, setIsTeamSettingsOpen] = useState<boolean>(false);
  const [isSetupOpen, setIsSetupOpen] = useState<boolean>(false);
  const [setupSourceLabel, setSetupSourceLabel] = useState<string>('');
  const [isLibraryOpen, setIsLibraryOpen] = useState<boolean>(false);
  const [isHalftimeOpen, setIsHalftimeOpen] = useState<boolean>(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState<boolean>(false);
  const [isCloudTeamOpen, setIsCloudTeamOpen] = useState<boolean>(false);
  const [isTouchlineMode, setIsTouchlineMode] = useState<boolean>(false);
  const [savedMatchesCount, setSavedMatchesCount] = useState<number>(0);

  // Estado de Autenticación y Equipo en la Nube (Firebase)
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [cloudProfile, setCloudProfile] = useState<CloudUserProfile | null>(null);
  const [activeCloudTeam, setActiveCloudTeam] = useState<CloudTeam | null>(null);
  const [incomingInvite, setIncomingInvite] = useState<IncomingMagicInvite | null>(null);

  // Playlists de Charla Técnica + Pausa Automática Telestrator (3s)
  const [playlists, setPlaylists] = useState<TacticalPlaylist[]>(() => loadPlaylists());
  const [activePlaylistId, setActivePlaylistId] = useState<string | null>(null);
  const [activePlaylistClipIndex, setActivePlaylistClipIndex] = useState<number>(0);
  const [isFreezeFrameActive, setIsFreezeFrameActive] = useState<boolean>(false);
  const [freezeCountdown, setFreezeCountdown] = useState<number>(0);
  const [anchoredToast, setAnchoredToast] = useState<string | null>(null);
  const [shortcutToast, setShortcutToast] = useState<string | null>(null);
  const triggeredFreezeKeyRef = useRef<string | null>(null);

  // Grabación de partidos en vivo (Estilo Veo local con MediaRecorder)
  const [isRecordingLive, setIsRecordingLive] = useState<boolean>(false);
  const [recordingSeconds, setRecordingSeconds] = useState<number>(0);
  const [saveStatusMessage, setSaveStatusMessage] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const currentVideoBlobRef = useRef<Blob | null>(null);
  const currentVideoFileNameRef = useRef<string>('partido.webm');

  const refreshSavedMatchesCount = useCallback(async () => {
    try {
      const list = await offlineDb.getAllMatches();
      setSavedMatchesCount(list.length);
    } catch {
      // Ignorar si IndexedDB no está disponible
    }
  }, []);

  useEffect(() => {
    refreshSavedMatchesCount();
  }, [refreshSavedMatchesCount]);

  // Puerta de Autenticación Firebase (Auth Readiness Gate)
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setAuthUser(u);
      setAuthReady(true);
      if (!u) {
        setCloudProfile(null);
        setActiveCloudTeam(null);
        return;
      }
      try {
        const profile = await ensureUserProfile(u);
        setCloudProfile(profile);
        if (profile.activeTeamId) {
          const teamData = await loadTeamDetails(profile.activeTeamId, u.uid);
          setActiveCloudTeam(teamData.team);
        }
      } catch (err) {
        console.warn('[CamiLytics Cloud] Error cargando perfil/equipo:', err);
      }
    });
    return unsubscribe;
  }, []);

  // Detectar enlace mágico de invitación (?invite=CODIGO&jersey=10&pos=FWD&name=...)
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const rawCode = params.get('invite')?.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
      if (rawCode && rawCode.length >= 6) {
        const jerseyParam = Number(params.get('jersey'));
        const posParam = params.get('pos')?.toUpperCase() as MemberPosition | undefined;
        const validPos: MemberPosition | undefined =
          posParam && ['GK', 'DEF', 'MID', 'FWD', 'STAFF'].includes(posParam)
            ? posParam
            : undefined;
        const nameParam = params.get('name')?.trim() || undefined;
        const roleParam = params.get('role') === 'coach' ? 'coach' : 'player';
        setIncomingInvite({
          code: rawCode,
          jersey: Number.isFinite(jerseyParam) && jerseyParam > 0 && jerseyParam <= 99 ? jerseyParam : undefined,
          position: validPos,
          playerName: nameParam,
          intendedRole: roleParam,
        });
        setIsCloudTeamOpen(true);
      }
    } catch {
      // Ignorar errores de URL
    }
  }, []);

  // Cronómetro de grabación en vivo
  useEffect(() => {
    if (!isRecordingLive) return;
    const timer = window.setInterval(() => {
      setRecordingSeconds((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isRecordingLive]);

  // Persistir perfil de entrenamiento al cambiar
  const updateTrainingProfile = useCallback(
    (updater: AITrainingProfile | ((prev: AITrainingProfile) => AITrainingProfile)) => {
      setTrainingProfile((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        saveTrainingProfile(next);
        return next;
      });
    },
    []
  );

  // Limpiar MediaStream y ObjectURL al desmontar
  useEffect(() => {
    return () => {
      if (liveStream) {
        liveStream.getTracks().forEach((t) => t.stop());
      }
      if (uploadedVideoUrl) {
        URL.revokeObjectURL(uploadedVideoUrl);
      }
    };
  }, [liveStream, uploadedVideoUrl]);

  // Loop de reproducción sincronizado (solo para modo Demo; el vídeo real usa onTimeUpdate)
  const lastTimeRef = useRef<number>(performance.now());

  useEffect(() => {
    if (mediaMode !== 'demo') return;
    let animationFrameId: number;

    const loop = (now: number) => {
      const delta = (now - lastTimeRef.current) / 1000;
      lastTimeRef.current = now;

      if (isPlaying) {
        setCurrentTime((prev) => {
          const next = prev + delta * playbackRate;
          if (next >= match.durationSeconds) {
            return 0;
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
  }, [isPlaying, playbackRate, match.durationSeconds, mediaMode]);

  // Persistir Playlists al cambiar
  const updatePlaylists = useCallback(
    (updater: TacticalPlaylist[] | ((prev: TacticalPlaylist[]) => TacticalPlaylist[])) => {
      setPlaylists((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        savePlaylists(next);
        return next;
      });
    },
    []
  );

  // Obtener el clip activo y la playlist activa
  const activeClip = useMemo(
    () => match.events.find((e) => e.id === activeEventId) || null,
    [match.events, activeEventId]
  );

  const activePlaylist = useMemo(
    () => playlists.find((p) => p.id === activePlaylistId) || null,
    [playlists, activePlaylistId]
  );

  const activePlaylistClips = useMemo(() => {
    if (!activePlaylist) return [];
    return activePlaylist.clipIds
      .map((id) => match.events.find((e) => e.id === id && e.feedbackStatus !== 'rejected'))
      .filter((e): e is MatchEvent => Boolean(e));
  }, [activePlaylist, match.events]);

  // Pausa automática TV (3 segundos) cuando un clip llega a su fotograma con Telestrator anclado
  useEffect(() => {
    if (!isPlaying || isFreezeFrameActive || !activeClip) return;
    if (!activeClip.telestratorDrawings || activeClip.telestratorDrawings.length === 0) return;
    if (activeClip.freezeFrameAt === undefined) return;

    const freezeKey = `${activeClip.id}@${activeClip.freezeFrameAt.toFixed(1)}`;
    if (triggeredFreezeKeyRef.current === freezeKey) return;

    if (Math.abs(currentTime - activeClip.freezeFrameAt) <= 0.35) {
      triggeredFreezeKeyRef.current = freezeKey;
      setTelestratorElements(activeClip.telestratorDrawings);
      setIsPlaying(false);
      setIsFreezeFrameActive(true);
      setFreezeCountdown(3);

      const t1 = window.setTimeout(() => setFreezeCountdown(2), 1000);
      const t2 = window.setTimeout(() => setFreezeCountdown(1), 2000);
      const t3 = window.setTimeout(() => {
        setIsFreezeFrameActive(false);
        setFreezeCountdown(0);
        setIsPlaying(true);
      }, 3000);

      return () => {
        window.clearTimeout(t1);
        window.clearTimeout(t2);
        window.clearTimeout(t3);
      };
    }
  }, [currentTime, isPlaying, isFreezeFrameActive, activeClip]);

  // Avance secuencial automático cuando una Playlist de Charla Técnica está reproduciéndose
  useEffect(() => {
    if (!activePlaylist || activePlaylistClips.length === 0 || isFreezeFrameActive || !isPlaying) {
      return;
    }
    const currentPlClip = activePlaylistClips[activePlaylistClipIndex];
    if (!currentPlClip) return;

    if (currentTime >= currentPlClip.clipEnd) {
      const nextIdx = activePlaylistClipIndex + 1;
      if (nextIdx < activePlaylistClips.length) {
        const nextClip = activePlaylistClips[nextIdx];
        setActivePlaylistClipIndex(nextIdx);
        setActiveEventId(nextClip.id);
        triggeredFreezeKeyRef.current = null;
        setTelestratorElements(nextClip.telestratorDrawings || []);
        setCurrentTime(nextClip.clipStart);
      } else {
        setActivePlaylistId(null);
        setActivePlaylistClipIndex(0);
        setIsPlaying(false);
      }
    }
  }, [activePlaylist, activePlaylistClips, activePlaylistClipIndex, currentTime, isFreezeFrameActive, isPlaying]);

  // Tracker visual en tiempo real (CV navegador) solo cuando NO hay tracking real de GPU ni modo demo
  useEffect(() => {
    if (mediaMode === 'demo' || hasGpuTracking) {
      setLiveTrackedFrame(null);
      liveTrackerRef.current?.reset();
      return;
    }
    if (!liveTrackerRef.current) {
      liveTrackerRef.current = new LiveVideoTracker();
    }
    const tick = () => {
      const vid = videoElementRef.current;
      if (!vid || vid.videoWidth === 0 || !liveTrackerRef.current) return;
      const frame = liveTrackerRef.current.processVideoFrame(vid, {
        timestamp: vid.currentTime,
        homeColor: match.homeTeam.primaryColor,
        awayColor: match.awayTeam.primaryColor,
        cameraViewport,
        aiBallPos,
      });
      if (frame) setLiveTrackedFrame(frame);
    };
    tick();
    const id = window.setInterval(tick, 220);
    return () => window.clearInterval(id);
  }, [mediaMode, hasGpuTracking, match.homeTeam.primaryColor, match.awayTeam.primaryColor, cameraViewport, aiBallPos]);

  // Obtener el fotograma actual (Tracking GPU interpolado a 60 FPS > Demo > CV navegador)
  const currentFrame = useMemo(() => {
    if (mediaMode === 'demo' || hasGpuTracking) {
      return TrackingEngine.getFrameAtTime(match.frames, currentTime);
    }
    return liveTrackedFrame;
  }, [match.frames, currentTime, mediaMode, hasGpuTracking, liveTrackedFrame]);

  // Mostrar alerta visual temporal sobre el vídeo cuando la IA detecta una acción
  const triggerLiveBanner = useCallback((evt: MatchEvent) => {
    const meta = TACTICAL_ACTIONS_CATALOG.find((a) => a.type === evt.type);
    setLiveBanner({
      title: evt.title,
      zone: evt.zone || 'ZONA_2',
      confidence: evt.aiConfidence,
      polarity: meta?.polarity || (evt.type === 'GOAL' ? 'positive' : 'neutral'),
      coachTip: evt.coachTip,
    });
    setTimeout(() => {
      setLiveBanner((prev) => (prev?.title === evt.title ? null : prev));
    }, 4500);
  }, []);

  // Fusionar eventos nuevos evitando duplicados cercanos
  const mergeDetectedEvents = useCallback(
    (incoming: MatchEvent[]) => {
      if (incoming.length === 0) return;
      setMatch((prev) => {
        const merged = [...prev.events];
        for (const evt of incoming) {
          const isDup = merged.some(
            (e) =>
              e.type === evt.type &&
              e.zone === evt.zone &&
              Math.abs(e.timestamp - evt.timestamp) < 4
          );
          if (!isDup) {
            merged.push(evt);
          }
        }
        merged.sort((a, b) => a.timestamp - b.timestamp);
        return { ...prev, events: merged };
      });
      triggerLiveBanner(incoming[0]);
    },
    [triggerLiveBanner]
  );

  // Ejecutar análisis IA sobre una ráfaga de fotogramas (con memoria temporal para cámara móvil)
  const runSequenceAnalysis = useCallback(
    async (frames: CapturedFrame[], mode: 'video' | 'live') => {
      const latestFrameTs = frames[frames.length - 1]?.timestamp ?? 0;
      const prevCtx = previousContextRef.current;
      const deltaSeconds = prevCtx ? Math.abs(latestFrameTs - prevCtx.lastTimestamp) : 999;

      // Solo pasamos continuidad temporal si la ventana anterior fue reciente (<= 20s)
      const continuityPayload: PreviousCameraContext | null =
        prevCtx && deltaSeconds <= 20
          ? {
              lastZone: prevCtx.lastZone,
              lastBallX: prevCtx.lastBallX,
              lastLandmark: prevCtx.lastLandmark,
              secondsSinceLast: Math.max(1, Math.round(deltaSeconds)),
            }
          : null;

      const result = await analyzeFrameSequenceWithAI({
        frames,
        mode,
        trainingProfile,
        previousContext: continuityPayload,
        teamContext: {
          homeName: match.homeTeam.name,
          homeColor: match.homeTeam.primaryColor,
          awayName: match.awayTeam.name,
          awayColor: match.awayTeam.primaryColor,
        },
      });

      setActiveZone(result.currentZone);
      setLastZoneReasoning(result.zoneReasoning);
      setAiBallPos({ x: result.ballPitchX, y: result.ballPitchY });
      setCameraViewport(result.cameraViewport);

      previousContextRef.current = {
        lastZone: result.currentZone,
        lastBallX: result.ballPitchX,
        lastLandmark: result.cameraViewport.detectedLandmark,
        secondsSinceLast: 0,
        lastTimestamp: latestFrameTs,
      };

      const autoSwitch =
        result.halftimeSideSwitch &&
        result.detectedAttackDirection &&
        result.detectedAttackDirection !== trainingProfile.attackDirection;

      updateTrainingProfile((prev) => ({
        ...prev,
        totalAnalyzedWindows: prev.totalAnalyzedWindows + 1,
        ...(autoSwitch && result.detectedAttackDirection
          ? { attackDirection: result.detectedAttackDirection }
          : {}),
      }));

      if (autoSwitch && result.detectedAttackDirection) {
        setSaveStatusMessage(
          `🔄 Cambio de lado detectado automáticamente (2º Tiempo): tu equipo ahora ataca ${
            result.detectedAttackDirection === 'left-to-right' ? 'hacia la Derecha →' : '← hacia la Izquierda'
          }.`
        );
        window.setTimeout(() => setSaveStatusMessage(null), 6000);
      }

      if (result.events.length > 0) {
        mergeDetectedEvents(result.events);
        const newHomeGoals = result.events.filter((e) => e.type === 'GOAL' && e.team === 'home').length;
        const newAwayGoals = result.events.filter((e) => e.type === 'GOAL' && e.team === 'away').length;
        if (newHomeGoals > 0 || newAwayGoals > 0) {
          setMatch((prev) => ({
            ...prev,
            homeTeam: { ...prev.homeTeam, score: prev.homeTeam.score + newHomeGoals },
            awayTeam: { ...prev.awayTeam, score: prev.awayTeam.score + newAwayGoals },
          }));
        }
      }

      return result;
    },
    [
      trainingProfile,
      match.homeTeam.name,
      match.homeTeam.primaryColor,
      match.awayTeam.name,
      match.awayTeam.primaryColor,
      updateTrainingProfile,
      mergeDetectedEvents,
    ]
  );

  // Buffer temporal continuo en Modo En Vivo (1 fotograma por segundo, últimos 4 frames)
  useEffect(() => {
    if (mediaMode !== 'live' || !liveStream) return;

    liveBufferRef.current = [];
    liveElapsedRef.current = 0;

    const captureTimer = window.setInterval(() => {
      const vid = videoElementRef.current;
      if (!vid || vid.readyState < 2) return;
      liveElapsedRef.current += 1;
      setCurrentTime(liveElapsedRef.current);
      setMatch((prev) => ({
        ...prev,
        durationSeconds: Math.max(prev.durationSeconds, liveElapsedRef.current + 10),
      }));
      const frame = captureFrameFromSource(vid, liveElapsedRef.current, 640, 0.7);
      if (frame) {
        liveBufferRef.current = [...liveBufferRef.current.slice(-3), frame];
      }
    }, 1000);

    return () => window.clearInterval(captureTimer);
  }, [mediaMode, liveStream]);

  // Reconocimiento Automático En Vivo cada N segundos
  useEffect(() => {
    if (mediaMode !== 'live' || !liveStream || !isLiveAutoActive) return;

    const intervalMs = Math.max(3, trainingProfile.liveIntervalSeconds) * 1000;
    const aiTimer = window.setInterval(async () => {
      if (liveBusyRef.current) return;
      const frames = liveBufferRef.current;
      if (frames.length < 2) return;

      liveBusyRef.current = true;
      setIsAnalyzingWindow(true);
      setAiError(null);
      try {
        await runSequenceAnalysis(frames, 'live');
      } catch (err) {
        setAiError(err instanceof Error ? err.message : 'Error en análisis en vivo.');
      } finally {
        liveBusyRef.current = false;
        setIsAnalyzingWindow(false);
      }
    }, intervalMs);

    return () => window.clearInterval(aiTimer);
  }, [
    mediaMode,
    liveStream,
    isLiveAutoActive,
    trainingProfile.liveIntervalSeconds,
    runSequenceAnalysis,
  ]);

  // Analizar escena actual (5 segundos) en Vídeo, En Vivo o Demo
  const handleAnalyzeCurrentWindow = useCallback(async () => {
    if (isAnalyzingWindow) return;
    setAiError(null);
    setIsAnalyzingWindow(true);

    try {
      let frames: CapturedFrame[] = [];

      if (mediaMode === 'video' && uploadedVideoUrl) {
        const start = Math.max(0, currentTime - 3);
        const end = Math.min(match.durationSeconds || currentTime + 2, currentTime + 2);
        frames = await extractVideoWindowFrames(uploadedVideoUrl, start, end, 4);
      } else if (mediaMode === 'live') {
        if (liveBufferRef.current.length >= 2) {
          frames = [...liveBufferRef.current];
        } else if (videoElementRef.current) {
          const snap = captureFrameFromSource(
            videoElementRef.current,
            liveElapsedRef.current,
            640,
            0.75
          );
          if (snap) frames = [snap];
        }
      } else {
        // Modo Demo: capturar el canvas actual
        const canvas = document.querySelector('canvas');
        if (canvas) {
          const snap = captureFrameFromSource(canvas, currentTime, 640, 0.75);
          if (snap) frames = [snap];
        }
      }

      if (frames.length === 0) {
        throw new Error('No hay fotogramas disponibles todavía. Espera 1 segundo e intenta de nuevo.');
      }

      await runSequenceAnalysis(frames, mediaMode === 'live' ? 'live' : 'video');
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Error al analizar la escena con IA.');
    } finally {
      setIsAnalyzingWindow(false);
    }
  }, [
    isAnalyzingWindow,
    mediaMode,
    uploadedVideoUrl,
    currentTime,
    match.durationSeconds,
    runSequenceAnalysis,
  ]);

  // Escanear Vídeo Completo ventana por ventana
  const handleStartFullVideoScan = useCallback(async () => {
    if (mediaMode !== 'video' || !uploadedVideoUrl || isScanningVideo) return;
    const totalDur = match.durationSeconds;
    if (!totalDur || totalDur < 1) {
      setAiError('Espera a que cargue la duración del vídeo para iniciar el escaneo completo.');
      return;
    }

    scanAbortRef.current = false;
    setIsScanningVideo(true);
    setAiError(null);

    // Cobertura REAL del partido: ventanas de 6s cada ~20s (hasta 320 ventanas) para no perder goles ni jugadas
    const maxWindows = 320;
    const windowSize = 6;
    const step = Math.max(windowSize + 4, Math.ceil(totalDur / maxWindows));
    const starts: number[] = [];
    for (let t = 0; t < totalDur; t += step) {
      starts.push(t);
    }

    setScanProgress({ current: 0, total: starts.length });

    try {
      for (let i = 0; i < starts.length; i++) {
        if (scanAbortRef.current) break;
        const start = starts[i];
        const end = Math.min(totalDur, start + windowSize);
        setScanProgress({ current: i + 1, total: starts.length });

        const frames = await extractVideoWindowFrames(uploadedVideoUrl, start, end, 4);
        if (scanAbortRef.current) break;
        if (frames.length > 0) {
          try {
            await runSequenceAnalysis(frames, 'video');
          } catch (winErr) {
            setAiError(winErr instanceof Error ? winErr.message : 'Ventana omitida por saturación temporal; continuando...');
            await new Promise((r) => setTimeout(r, 3000));
          }
          await new Promise((r) => setTimeout(r, 1200));
        }
      }
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Error durante el escaneo del vídeo.');
    } finally {
      setIsScanningVideo(false);
      setScanProgress(null);
    }
  }, [mediaMode, uploadedVideoUrl, isScanningVideo, match.durationSeconds, runSequenceAnalysis]);

  const handleStopFullVideoScan = useCallback(() => {
    scanAbortRef.current = true;
    setIsScanningVideo(false);
  }, []);

  // Capturar snapshot del fotograma activo (para Enseñar Jugada / Captura HD)
  const isPlayerView = viewMode === 'player';

  // En vista Jugador no existe el Modo Cancha (es una herramienta de edición del entrenador)
  useEffect(() => {
    if (isPlayerView) setIsTouchlineMode(false);
  }, [isPlayerView]);

  const lastSnapshotRef = useRef<{ imageBase64: string; timestamp: number } | undefined>(undefined);

  // Guardar continuamente el último fotograma del video para que el Coach IA pueda "ver" la jugada actual
  useEffect(() => {
    if (activeTab === 'ai-coach') return;
    const grab = () => {
      const vid = videoElementRef.current;
      if (vid && vid.videoWidth > 0) {
        const cap = captureFrameFromSource(vid, vid.currentTime, 960, 0.8);
        if (cap) lastSnapshotRef.current = { imageBase64: cap.imageBase64, timestamp: vid.currentTime };
      }
    };
    grab();
    const id = window.setInterval(grab, 1000);
    return () => {
      grab();
      window.clearInterval(id);
    };
  }, [activeTab]);

  const captureCurrentThumbnail = useCallback((): string | undefined => {
    if ((mediaMode === 'video' || mediaMode === 'live') && videoElementRef.current) {
      const cap = captureFrameFromSource(videoElementRef.current, currentTime, 480, 0.7);
      return cap?.imageBase64;
    }
    const canvas = document.querySelector('canvas');
    if (canvas) {
      const cap = captureFrameFromSource(canvas, currentTime, 480, 0.7);
      return cap?.imageBase64;
    }
    return undefined;
  }, [mediaMode, currentTime]);

  // Enseñar manualmente una jugada a la IA en 1 clic (con jugador opcional para Modo Cancha / Atajos)
  const handleQuickTeachExample = useCallback(
    (action: TacticalActionType, zone: PitchZone, note?: string, player?: PlayerStats | null) => {
      const thumb = captureCurrentThumbnail();
      const zoneMeta = PITCH_ZONES_CATALOG[zone];
      const actionLabel = getActionLabel(action);

      const newExample: TrainingExample = {
        id: `ex-manual-${Date.now()}`,
        label: action,
        zone,
        feedbackType: 'manual',
        coachNote: note,
        imageBase64: thumb,
        timestampSeconds: currentTime,
        sourceMode: mediaMode,
        createdAt: new Date().toISOString(),
      };

      updateTrainingProfile((prev) => ({
        ...prev,
        examples: [newExample, ...prev.examples],
      }));

      // También lo registramos como clip/evento confirmado en la línea de tiempo
      const xCenter = zone === 'ZONA_1' ? 18 : zone === 'ZONA_2' ? 52.5 : 88;
      const pitchX =
        trainingProfile.attackDirection === 'left-to-right' ? xCenter : 105 - xCenter;

      const manualEvent: MatchEvent = {
        id: `manual-${Date.now()}`,
        type: action,
        title: player
          ? `${actionLabel} (#${player.number} ${player.name})`
          : `${actionLabel} (${zoneMeta.shortLabel})`,
        description:
          note || `Ejemplo de referencia guardado en ${zoneMeta.label} para entrenar a la IA.`,
        timestamp: currentTime,
        duration: 8,
        clipStart: Math.max(0, currentTime - 3),
        clipEnd: currentTime + 5,
        team: player?.team === 'away' ? 'away' : 'home',
        primaryPlayerId: player?.id || '',
        primaryPlayerName: player?.name,
        primaryPlayerNumber: player?.number,
        pitchPos: { x: pitchX, y: 34 },
        zone,
        severity: ['TURNOVER_LOST', 'BAD_PASS'].includes(action) && zone === 'ZONA_1' ? 'critical' : 'medium',
        tags: [actionLabel, zoneMeta.shortLabel, 'Entrenamiento IA'],
        aiConfidence: 1.0,
        videoThumbnail: thumb,
        feedbackStatus: 'confirmed',
        coachNote: note,
        source: 'manual',
      };

      setMatch((prev) => ({
        ...prev,
        events: [...prev.events, manualEvent].sort((a, b) => a.timestamp - b.timestamp),
      }));
      setActiveEventId(manualEvent.id);
    },
    [
      captureCurrentThumbnail,
      currentTime,
      mediaMode,
      trainingProfile.attackDirection,
      updateTrainingProfile,
    ]
  );

  // Atajos de teclado profesionales para analistas (Espacio, Flechas, 1-7 acciones, Q/W/E zonas, V/A/S/D/P/Z pizarra, H entretiempo, ? ayuda)
  useEffect(() => {
    const showQuickToast = (msg: string) => {
      setShortcutToast(msg);
      window.setTimeout(() => {
        setShortcutToast((prev) => (prev === msg ? null : prev));
      }, 2200);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        setTelestratorElements((prev) => prev.slice(0, -1));
        return;
      }

      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((prev) => !prev);
      } else if (e.code === 'ArrowLeft') {
        e.preventDefault();
        setCurrentTime((prev) => Math.max(0, prev - (e.shiftKey ? 5 : 0.2)));
      } else if (e.code === 'ArrowRight') {
        e.preventDefault();
        setCurrentTime((prev) =>
          Math.min(match.durationSeconds, prev + (e.shiftKey ? 5 : 0.2))
        );
      } else if (e.key === '?' || (e.shiftKey && e.key === '/')) {
        e.preventDefault();
        setIsShortcutsOpen((prev) => !prev);
      } else if (e.key.toLowerCase() === 'h') {
        e.preventDefault();
        setIsHalftimeOpen((prev) => !prev);
      } else if (e.key.toLowerCase() === 'm') {
        e.preventDefault();
        setIsMuted((prev) => !prev);
      } else if (e.key.toLowerCase() === 'q') {
        setActiveZone('ZONA_1');
        showQuickToast('Zona activa: Zona 1 (Inicial)');
      } else if (e.key.toLowerCase() === 'w') {
        setActiveZone('ZONA_2');
        showQuickToast('Zona activa: Zona 2 (Creación)');
      } else if (e.key.toLowerCase() === 'e') {
        setActiveZone('ZONA_3');
        showQuickToast('Zona activa: Zona 3 (Finalización)');
      } else if (e.key.toLowerCase() === 'v') {
        setActiveTool('cursor');
      } else if (e.key.toLowerCase() === 'a') {
        setActiveTool('arrow');
      } else if (e.key.toLowerCase() === 's') {
        setActiveTool('spotlight');
      } else if (e.key.toLowerCase() === 'd') {
        setActiveTool('distance');
      } else if (e.key.toLowerCase() === 'p') {
        setActiveTool('freehand');
      } else if (e.key.toLowerCase() === 'z') {
        setActiveTool('zone_rect');
      } else if (/^[1-7]$/.test(e.key)) {
        const idx = parseInt(e.key, 10) - 1;
        const actionMeta = TACTICAL_ACTIONS_CATALOG[idx];
        if (actionMeta) {
          const z = activeZone || 'ZONA_2';
          handleQuickTeachExample(actionMeta.type, z);
          showQuickToast(`Clip #${e.key}: ${actionMeta.label} en ${PITCH_ZONES_CATALOG[z].shortLabel}`);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [match.durationSeconds, activeZone, handleQuickTeachExample]);

  // Confirmar acierto de IA -> guarda ejemplo positivo en memoria Few-Shot
  const handleConfirmEvent = useCallback(
    (evt: MatchEvent) => {
      const zone = evt.zone || HomographyEngine.getPitchZone(evt.pitchPos.x, trainingProfile.attackDirection);
      const example: TrainingExample = {
        id: `ex-confirm-${Date.now()}`,
        label: evt.type,
        zone,
        feedbackType: 'confirmed',
        coachNote: evt.coachNote || evt.description,
        imageBase64: evt.videoThumbnail,
        timestampSeconds: evt.timestamp,
        sourceMode: mediaMode,
        createdAt: new Date().toISOString(),
      };

      updateTrainingProfile((prev) => ({
        ...prev,
        examples: [example, ...prev.examples],
      }));

      setMatch((prev) => ({
        ...prev,
        events: prev.events.map((e) =>
          e.id === evt.id ? { ...e, feedbackStatus: 'confirmed', zone } : e
        ),
      }));
    },
    [mediaMode, trainingProfile.attackDirection, updateTrainingProfile]
  );

  // Corregir detección de IA -> guarda corrección en memoria Few-Shot y actualiza el clip
  const handleCorrectEvent = useCallback(
    (evt: MatchEvent, correctType: MatchEventType, correctZone: PitchZone, note?: string) => {
      const example: TrainingExample = {
        id: `ex-correct-${Date.now()}`,
        label: correctType,
        zone: correctZone,
        feedbackType: 'corrected',
        originalPrediction: evt.type,
        coachNote: note,
        imageBase64: evt.videoThumbnail,
        timestampSeconds: evt.timestamp,
        sourceMode: mediaMode,
        createdAt: new Date().toISOString(),
      };

      updateTrainingProfile((prev) => ({
        ...prev,
        examples: [example, ...prev.examples],
      }));

      const zoneMeta = PITCH_ZONES_CATALOG[correctZone];
      const actionLabel = getActionLabel(correctType);

      setMatch((prev) => ({
        ...prev,
        events: prev.events.map((e) =>
          e.id === evt.id
            ? {
                ...e,
                type: correctType,
                zone: correctZone,
                title: `${actionLabel} en ${zoneMeta.label}`,
                feedbackStatus: 'corrected',
                coachNote: note,
                tags: Array.from(new Set([actionLabel, zoneMeta.shortLabel, 'Corregido'])),
              }
            : e
        ),
      }));
    },
    [mediaMode, updateTrainingProfile]
  );

  // Rechazar falso positivo -> enseña a la IA a no repetirlo
  const handleRejectEvent = useCallback(
    (evt: MatchEvent, note?: string) => {
      const zone = evt.zone || 'ZONA_2';
      const example: TrainingExample = {
        id: `ex-reject-${Date.now()}`,
        label: evt.type,
        zone,
        feedbackType: 'rejected',
        originalPrediction: evt.type,
        coachNote: note || 'Falso positivo descartado por el entrenador',
        timestampSeconds: evt.timestamp,
        sourceMode: mediaMode,
        createdAt: new Date().toISOString(),
      };

      updateTrainingProfile((prev) => ({
        ...prev,
        examples: [example, ...prev.examples],
      }));

      setMatch((prev) => ({
        ...prev,
        events: prev.events.map((e) =>
          e.id === evt.id ? { ...e, feedbackStatus: 'rejected' } : e
        ),
      }));
    },
    [mediaMode, updateTrainingProfile]
  );

  const handleDeleteTrainingExample = useCallback(
    (exampleId: string) => {
      updateTrainingProfile((prev) => ({
        ...prev,
        examples: prev.examples.filter((ex) => ex.id !== exampleId),
      }));
    },
    [updateTrainingProfile]
  );

  // Iniciar grabación local del stream en vivo (Estilo Veo)
  const startStreamRecording = useCallback((stream: MediaStream) => {
    if (typeof MediaRecorder === 'undefined') return;
    try {
      const preferredTypes = [
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm',
        'video/mp4',
      ];
      const supportedType = preferredTypes.find((t) => MediaRecorder.isTypeSupported(t)) || '';
      const recorder = supportedType
        ? new MediaRecorder(stream, { mimeType: supportedType, videoBitsPerSecond: 2_500_000 })
        : new MediaRecorder(stream);

      recordedChunksRef.current = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          recordedChunksRef.current.push(e.data);
        }
      };

      recorder.start(1000);
      mediaRecorderRef.current = recorder;
      setRecordingSeconds(0);
      setIsRecordingLive(true);
    } catch (err) {
      console.warn('[CamiLytics REC] No se pudo iniciar MediaRecorder:', err);
    }
  }, []);

  const handleStartLiveRecording = useCallback(() => {
    if (liveStream && !isRecordingLive) {
      startStreamRecording(liveStream);
    }
  }, [liveStream, isRecordingLive, startStreamRecording]);

  // Detener grabación en vivo, guardar vídeo completo + clips IA en IndexedDB y pasar a reproducción instantánea
  const handleStopAndSaveRecording = useCallback(async () => {
    const recorder = mediaRecorderRef.current;
    if (!recorder || recorder.state === 'inactive') return;

    const matchSnapshot = {
      ...match,
      id: `rec-${Date.now()}`,
      durationSeconds: Math.max(recordingSeconds, liveElapsedRef.current, 1),
      date: new Date().toISOString().slice(0, 10),
    };

    const recordedBlob: Blob = await new Promise((resolve) => {
      recorder.onstop = () => {
        const mime = recorder.mimeType || 'video/webm';
        resolve(new Blob(recordedChunksRef.current, { type: mime }));
      };
      recorder.stop();
    });

    setIsRecordingLive(false);
    setIsLiveAutoActive(false);
    mediaRecorderRef.current = null;

    if (liveStream) {
      liveStream.getTracks().forEach((t) => t.stop());
      setLiveStream(null);
    }

    const fileName = `CamiLytics_${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.webm`;
    currentVideoBlobRef.current = recordedBlob;
    currentVideoFileNameRef.current = fileName;

    try {
      await offlineDb.saveMatchWithVideo(matchSnapshot, recordedBlob, fileName);
      await refreshSavedMatchesCount();
      setSaveStatusMessage(
        `Partido grabado y guardado en tu Biblioteca (${(recordedBlob.size / (1024 * 1024)).toFixed(1)} MB) con ${matchSnapshot.events.length} clips IA.`
      );
      setTimeout(() => setSaveStatusMessage(null), 6000);
    } catch (err) {
      setAiError(
        err instanceof Error ? `Grabación completada, pero falló el guardado local: ${err.message}` : 'Error al guardar en biblioteca.'
      );
    }

    // Pasar inmediatamente al reproductor para revisar los clips sin esperas
    if (uploadedVideoUrl) URL.revokeObjectURL(uploadedVideoUrl);
    const playbackUrl = URL.createObjectURL(recordedBlob);
    setUploadedVideoUrl(playbackUrl);
    setMediaMode('video');
    setCurrentTime(0);
    setIsPlaying(false);
    setMatch({ ...matchSnapshot, videoUrl: playbackUrl });
  }, [match, recordingSeconds, liveStream, uploadedVideoUrl, refreshSavedMatchesCount]);

  // Guardar partido subido + clips en Biblioteca local
  const handleSaveCurrentMatch = useCallback(async () => {
    const toSave = {
      ...match,
      id: match.id === 'demo-match-01' ? `match-${Date.now()}` : match.id,
      date: new Date().toISOString().slice(0, 10),
    };
    try {
      await offlineDb.saveMatchWithVideo(
        toSave,
        currentVideoBlobRef.current,
        currentVideoFileNameRef.current
      );
      setMatch(toSave);
      await refreshSavedMatchesCount();
      setSaveStatusMessage(
        `Partido guardado en "Mis Partidos" con ${toSave.events.length} clips IA.`
      );
      setTimeout(() => setSaveStatusMessage(null), 4500);
    } catch (err) {
      setAiError(
        err instanceof Error ? `No se pudo guardar en biblioteca: ${err.message}` : 'Error al guardar.'
      );
    }
  }, [match, refreshSavedMatchesCount]);

  // Abrir un partido guardado desde la Biblioteca (Estilo Veo)
  const handleOpenSavedMatch = useCallback(
    (record: MatchRecord, videoBlob: Blob | null) => {
      if (liveStream) {
        liveStream.getTracks().forEach((t) => t.stop());
        setLiveStream(null);
      }
      if (uploadedVideoUrl) {
        URL.revokeObjectURL(uploadedVideoUrl);
      }
      setIsLiveAutoActive(false);
      setIsRecordingLive(false);
      previousContextRef.current = null;
      setCameraViewport(null);
      setActiveZone(null);
      setAiError(null);

      if (videoBlob) {
        const url = URL.createObjectURL(videoBlob);
        currentVideoBlobRef.current = videoBlob;
        setUploadedVideoUrl(url);
        setMediaMode('video');
        setCurrentTime(0);
        setIsPlaying(false);
        setMatch({ ...record, videoUrl: url });
      } else {
        setUploadedVideoUrl(null);
        setMediaMode('demo');
        setCurrentTime(0);
        setIsPlaying(false);
        setMatch({ ...demoMatch, ...record, frames: demoMatch.frames });
      }
      setActiveTab('analyzer');
    },
    [liveStream, uploadedVideoUrl]
  );

  // Carga de vídeo real
  const handleVideoFileSelected = useCallback(
    (file: File, objectUrl: string) => {
      if (liveStream) {
        liveStream.getTracks().forEach((t) => t.stop());
        setLiveStream(null);
      }
      if (uploadedVideoUrl) {
        URL.revokeObjectURL(uploadedVideoUrl);
      }
      setIsLiveAutoActive(false);
      setIsRecordingLive(false);
      currentVideoBlobRef.current = file;
      currentVideoFileNameRef.current = file.name;
      setUploadedVideoUrl(objectUrl);
      setMediaMode('video');
      setCurrentTime(0);
      setIsPlaying(true);
      setActiveZone(null);
      setCameraViewport(null);
      previousContextRef.current = null;
      setLastZoneReasoning('');
      setAiError(null);
      setHasGpuTracking(false);
      setPlayerAppearances([]);
      setSelectedPlayerId(null);
      setMatch((prev) => ({
        ...prev,
        id: `vid-${Date.now()}`,
        title: `Análisis IA: ${file.name}`,
        videoUrl: objectUrl,
        events: [],
        frames: [],
        homeTeam: {
          ...prev.homeTeam,
          score: 0,
          possessionPercent: 50,
          expectedGoalsXG: 0,
          totalShots: 0,
          shotsOnTarget: 0,
          fouls: 0,
          yellowCards: 0,
          redCards: 0,
          corners: 0,
          offsides: 0,
        },
        awayTeam: {
          ...prev.awayTeam,
          score: 0,
          possessionPercent: 50,
          expectedGoalsXG: 0,
          totalShots: 0,
          shotsOnTarget: 0,
          fouls: 0,
          yellowCards: 0,
          redCards: 0,
          corners: 0,
          offsides: 0,
        },
      }));
      setSetupSourceLabel(`vídeo "${file.name}"`);
      setIsSetupOpen(true);
    },
    [liveStream, uploadedVideoUrl]
  );

  const handleGpuAnalysisComplete = useCallback((result: GpuAnalysisResult) => {
    const hasFrames = result.frames && result.frames.length > 0;
    setHasGpuTracking(hasFrames);
    setPlayerAppearances(result.playerAppearances || []);
    setMatch((prev) => {
      const mergedEvents = [...prev.events, ...(result.events || [])].sort(
        (a, b) => a.timestamp - b.timestamp
      );
      return {
        ...prev,
        title: result.matchTitle || prev.title,
        durationSeconds: Math.max(prev.durationSeconds || 0, result.durationSeconds || 0),
        events: mergedEvents,
        frames: hasFrames ? result.frames : prev.frames,
        players: result.players && result.players.length > 0 ? result.players : prev.players,
        homeTeam: {
          ...prev.homeTeam,
          name: result.teamStats?.home?.name || prev.homeTeam.name,
          primaryColor: result.teamStats?.home?.primaryColor || prev.homeTeam.primaryColor,
          score: result.teamStats?.home?.score ?? prev.homeTeam.score,
          possessionPercent:
            result.teamStats?.home?.possessionPercent ?? prev.homeTeam.possessionPercent,
          expectedGoalsXG:
            result.teamStats?.home?.expectedGoalsXG ?? prev.homeTeam.expectedGoalsXG,
          totalShots: result.teamStats?.home?.totalShots ?? prev.homeTeam.totalShots,
          shotsOnTarget: result.teamStats?.home?.shotsOnTarget ?? prev.homeTeam.shotsOnTarget,
          fouls: result.teamStats?.home?.fouls ?? prev.homeTeam.fouls,
        },
        awayTeam: {
          ...prev.awayTeam,
          name: result.teamStats?.away?.name || prev.awayTeam.name,
          primaryColor: result.teamStats?.away?.primaryColor || prev.awayTeam.primaryColor,
          score: result.teamStats?.away?.score ?? prev.awayTeam.score,
          possessionPercent:
            result.teamStats?.away?.possessionPercent ?? prev.awayTeam.possessionPercent,
          expectedGoalsXG:
            result.teamStats?.away?.expectedGoalsXG ?? prev.awayTeam.expectedGoalsXG,
          totalShots: result.teamStats?.away?.totalShots ?? prev.awayTeam.totalShots,
          shotsOnTarget: result.teamStats?.away?.shotsOnTarget ?? prev.awayTeam.shotsOnTarget,
          fouls: result.teamStats?.away?.fouls ?? prev.awayTeam.fouls,
        },
      };
    });

    const gpuLabel = result.meta?.gpuName ? ` (${result.meta.gpuName})` : '';
    const ocrNote =
      result.meta?.ocrDetectedPlayers && result.meta.ocrDetectedPlayers > 0
        ? ` · ${result.meta.ocrDetectedPlayers} dorsales leídos`
        : '';
    setSaveStatusMessage(
      `✅ Análisis GPU completado${gpuLabel}: ${result.events.length} eventos · ${result.frames.length} cuadros de radar 2D${ocrNote}.`
    );
    window.setTimeout(() => setSaveStatusMessage(null), 8000);
    if (result.warnings && result.warnings.length > 0) {
      setLastZoneReasoning(result.warnings[0]);
    }
  }, []);

  const handleStartGpuAnalysis = useCallback(
    async (
      gpuUrl: string,
      overrideSetup?: MatchSetupValues,
      extra?: { drivePath?: string; maxSeconds?: number }
    ) => {
      const drivePath = extra?.drivePath || overrideSetup?.driveVideoPath;
      const maxSeconds = extra?.maxSeconds ?? overrideSetup?.maxSeconds;
      const blob = currentVideoBlobRef.current;
      if (!drivePath && !blob) {
        setAiError('Primero sube un archivo de vídeo o elige uno de Google Drive para enviarlo a la GPU.');
        return;
      }
      const cleanUrl = gpuUrl.trim().replace(/\/+$/, '');
      if (!cleanUrl) return;

      localStorage.setItem('camilytics_gpu_url', cleanUrl);
      setAiError(null);
      setGpuJob({
        active: true,
        progress: 2,
        message: drivePath
          ? 'Abriendo vídeo desde Google Drive en Tesla T4 (0s de subida)...'
          : 'Conectando con Google Colab GPU...',
        error: null,
      });

      try {
        const common = {
          baseUrl: cleanUrl,
          apiToken: localStorage.getItem('camilytics_gpu_token') || undefined,
          homeName: overrideSetup?.homeName || match.homeTeam.name,
          awayName: overrideSetup?.awayName || match.awayTeam.name,
          homeColor: overrideSetup?.homeColor || match.homeTeam.primaryColor,
          awayColor: overrideSetup?.awayColor || match.awayTeam.primaryColor,
          attackDirection: overrideSetup?.attackDirection || trainingProfile.attackDirection,
          maxSeconds,
          onProgress: (percent: number, message: string) => {
            setGpuJob({ active: true, progress: percent, message, error: null });
          },
        };

        const result = drivePath
          ? await runGpuDriveAnalysis({ ...common, drivePath })
          : await runGpuMatchAnalysis({
              ...common,
              file: blob!,
              fileName: currentVideoFileNameRef.current || 'partido.mp4',
            });

        handleGpuAnalysisComplete(result);
        setGpuJob({ active: false, progress: 100, message: 'Completado', error: null });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error al ejecutar análisis GPU.';
        setGpuJob({ active: false, progress: 0, message: '', error: msg });
        setAiError(`GPU Colab: ${msg}`);
      }
    },
    [
      match.homeTeam.name,
      match.homeTeam.primaryColor,
      match.awayTeam.name,
      match.awayTeam.primaryColor,
      trainingProfile.attackDirection,
      handleGpuAnalysisComplete,
    ]
  );

  // Adjuntar archivo de vídeo al partido ya cargado (conservando los clips etiquetados de la nube)
  const handleAttachVideoForCurrentMatch = useCallback(
    (file: File) => {
      if (liveStream) {
        liveStream.getTracks().forEach((t) => t.stop());
        setLiveStream(null);
      }
      if (uploadedVideoUrl && uploadedVideoUrl.startsWith('blob:')) {
        URL.revokeObjectURL(uploadedVideoUrl);
      }
      const objectUrl = URL.createObjectURL(file);
      currentVideoBlobRef.current = file;
      currentVideoFileNameRef.current = file.name;
      setUploadedVideoUrl(objectUrl);
      setMediaMode('video');
      setMatch((prev) => ({
        ...prev,
        videoUrl: objectUrl,
      }));
    },
    [liveStream, uploadedVideoUrl]
  );

  // Conexión de cámara / pantalla en vivo real
  const handleLiveStreamConnected = useCallback(
    (stream: MediaStream, label: string, options?: { autoRecord?: boolean }) => {
      if (liveStream) {
        liveStream.getTracks().forEach((t) => t.stop());
      }
      setLiveStream(stream);
      setMediaMode('live');
      setCurrentTime(0);
      setIsPlaying(true);
      setIsLiveAutoActive(true);
      setActiveZone(null);
      setCameraViewport(null);
      previousContextRef.current = null;
      setLastZoneReasoning('');
      setAiError(null);
      setMatch((prev) => ({
        ...prev,
        id: `live-${Date.now()}`,
        title: label,
        durationSeconds: 60,
        events: [],
        frames: [],
        homeTeam: { ...prev.homeTeam, score: 0, possessionPercent: 50, expectedGoalsXG: 0, totalShots: 0, shotsOnTarget: 0, fouls: 0 },
        awayTeam: { ...prev.awayTeam, score: 0, possessionPercent: 50, expectedGoalsXG: 0, totalShots: 0, shotsOnTarget: 0, fouls: 0 },
      }));
      setSetupSourceLabel('transmisión en vivo');
      setIsSetupOpen(true);

      if (options?.autoRecord !== false) {
        startStreamRecording(stream);
      }

      const [videoTrack] = stream.getVideoTracks();
      if (videoTrack) {
        videoTrack.onended = () => {
          setIsLiveAutoActive(false);
          setLiveStream(null);
          setMediaMode('demo');
        };
      }
    },
    [liveStream, startStreamRecording]
  );

  // Volver a Partido Demo
  const handleRestoreDemo = useCallback(() => {
    if (liveStream) {
      liveStream.getTracks().forEach((t) => t.stop());
      setLiveStream(null);
    }
    setIsLiveAutoActive(false);
    setMediaMode('demo');
    setCurrentTime(0);
    setIsPlaying(true);
    setActiveZone(null);
    setAiBallPos(null);
    setCameraViewport(null);
    previousContextRef.current = null;
    setLastZoneReasoning('');
    setAiError(null);
    setHasGpuTracking(false);
    setPlayerAppearances([]);
    setSelectedPlayerId(null);
    setMatch({
      ...demoMatch,
      events: enrichDemoEventsWithZones(demoMatch.events),
    });
  }, [liveStream]);

  // Manejo de Clips (carga automáticamente los dibujos Telestrator anclados si existen)
  const handlePlayClip = useCallback((event: MatchEvent) => {
    setActivePlaylistId(null);
    setActiveEventId(event.id);
    triggeredFreezeKeyRef.current = null;
    setIsFreezeFrameActive(false);
    setTelestratorElements(event.telestratorDrawings || []);
    setCurrentTime(event.clipStart);
    setIsPlaying(true);
    setActiveTab((prev) => (prev === 'clips' ? 'clips' : 'analyzer'));
  }, []);

  // Anclar los dibujos del Telestrator al clip activo (o crear un clip táctico en este segundo) con pausa TV de 3s
  const handleAnchorDrawingsToClip = useCallback(() => {
    if (telestratorElements.length === 0) return;

    const drawingsCopy = telestratorElements.map((d) => ({ ...d }));
    const freezeTime = currentTime;

    if (activeEventId && match.events.some((e) => e.id === activeEventId)) {
      setMatch((prev) => ({
        ...prev,
        events: prev.events.map((e) =>
          e.id === activeEventId
            ? {
                ...e,
                telestratorDrawings: drawingsCopy,
                freezeFrameAt: freezeTime,
              }
            : e
        ),
      }));
      setAnchoredToast('Anclado ✓ (Pausa 3s)');
    } else {
      const z: PitchZone = activeZone || 'ZONA_2';
      const zoneMeta = PITCH_ZONES_CATALOG[z];
      const thumb = captureCurrentThumbnail();
      const newAnnotatedClip: MatchEvent = {
        id: `tel-clip-${Date.now()}`,
        type: 'TACTICAL_GAP',
        title: `Pizarra Táctica (${zoneMeta.shortLabel})`,
        description: `Secuencia comentada con ${drawingsCopy.length} trazo(s) del Telestrator y pausa automática de 3s.`,
        timestamp: freezeTime,
        duration: 8,
        clipStart: Math.max(0, freezeTime - 3),
        clipEnd: freezeTime + 5,
        team: 'home',
        primaryPlayerId: '',
        pitchPos: { x: z === 'ZONA_1' ? 18 : z === 'ZONA_2' ? 52.5 : 88, y: 34 },
        zone: z,
        severity: 'medium',
        tags: ['Pizarra Táctica', zoneMeta.shortLabel],
        aiConfidence: 1.0,
        videoThumbnail: thumb,
        feedbackStatus: 'confirmed',
        source: 'manual',
        telestratorDrawings: drawingsCopy,
        freezeFrameAt: freezeTime,
      };
      setMatch((prev) => ({
        ...prev,
        events: [...prev.events, newAnnotatedClip].sort((a, b) => a.timestamp - b.timestamp),
      }));
      setActiveEventId(newAnnotatedClip.id);
      setAnchoredToast('Clip con Pizarra creado ✓');
    }

    window.setTimeout(() => setAnchoredToast(null), 3000);
  }, [telestratorElements, currentTime, activeEventId, match.events, activeZone, captureCurrentThumbnail]);

  // Asignación rápida de jugador en 1 clic
  const handleAssignPlayer = useCallback((eventId: string, player: PlayerStats | null) => {
    setMatch((prev) => ({
      ...prev,
      events: prev.events.map((e) =>
        e.id === eventId
          ? {
              ...e,
              primaryPlayerId: player?.id || '',
              primaryPlayerName: player?.name,
              primaryPlayerNumber: player?.number,
              team: player?.team === 'away' ? 'away' : player ? 'home' : e.team,
            }
          : e
      ),
    }));
  }, []);

  // Gestión de Playlists de Charla Técnica
  const handleCreatePlaylist = useCallback(
    (name: string, description: string, clipIds: string[]) => {
      const newPl: TacticalPlaylist = {
        id: `pl-${Date.now()}`,
        name,
        description,
        matchId: match.id,
        clipIds,
        createdAt: new Date().toISOString(),
      };
      updatePlaylists((prev) => [newPl, ...prev]);
    },
    [match.id, updatePlaylists]
  );

  const handleDeletePlaylist = useCallback(
    (playlistId: string) => {
      if (activePlaylistId === playlistId) {
        setActivePlaylistId(null);
      }
      updatePlaylists((prev) => prev.filter((p) => p.id !== playlistId));
    },
    [activePlaylistId, updatePlaylists]
  );

  const handleRemoveClipFromPlaylist = useCallback(
    (playlistId: string, clipId: string) => {
      updatePlaylists((prev) =>
        prev.map((p) =>
          p.id === playlistId ? { ...p, clipIds: p.clipIds.filter((id) => id !== clipId) } : p
        )
      );
    },
    [updatePlaylists]
  );

  const handleAddClipToPlaylist = useCallback(
    (evt: MatchEvent) => {
      updatePlaylists((prev) => {
        const target = prev.find((p) => p.matchId === match.id) || prev[0];
        if (!target) {
          const created: TacticalPlaylist = {
            id: `pl-${Date.now()}`,
            name: 'Charla Técnica del Partido',
            description: 'Clips seleccionados para revisar con el equipo.',
            matchId: match.id,
            clipIds: [evt.id],
            createdAt: new Date().toISOString(),
          };
          return [created, ...prev];
        }
        if (target.clipIds.includes(evt.id)) return prev;
        return prev.map((p) =>
          p.id === target.id ? { ...p, clipIds: [...p.clipIds, evt.id] } : p
        );
      });
      setSaveStatusMessage(`Clip "${evt.title}" añadido a tu Playlist de Charla Técnica.`);
      window.setTimeout(() => setSaveStatusMessage(null), 3000);
    },
    [match.id, updatePlaylists]
  );

  const handleStartPlaylistPlayback = useCallback(
    (playlist: TacticalPlaylist) => {
      const clips = playlist.clipIds
        .map((id) => match.events.find((e) => e.id === id && e.feedbackStatus !== 'rejected'))
        .filter((e): e is MatchEvent => Boolean(e));
      if (clips.length === 0) return;
      const first = clips[0];
      setActivePlaylistId(playlist.id);
      setActivePlaylistClipIndex(0);
      setActiveEventId(first.id);
      triggeredFreezeKeyRef.current = null;
      setIsFreezeFrameActive(false);
      setTelestratorElements(first.telestratorDrawings || []);
      setCurrentTime(first.clipStart);
      setIsPlaying(true);
    },
    [match.events]
  );

  const handleStopPlaylistPlayback = useCallback(() => {
    setActivePlaylistId(null);
    setActivePlaylistClipIndex(0);
    setIsPlaying(false);
  }, []);

  // Manejo de Telestrator
  const handleAddTelestratorElement = useCallback((elem: TelestratorElement) => {
    setTelestratorElements((prev) => [...prev, elem]);
  }, []);

  const handleUndoTelestrator = useCallback(() => {
    setTelestratorElements((prev) => prev.slice(0, -1));
  }, []);

  const handleClearTelestrator = useCallback(() => {
    setTelestratorElements([]);
  }, []);

  const handleSnapshot = useCallback(() => {
    const thumb = captureCurrentThumbnail();
    if (thumb) {
      const a = document.createElement('a');
      a.href = thumb;
      a.download = `camilytics-snapshot-${currentTime.toFixed(1)}s.jpg`;
      a.click();
    }
  }, [captureCurrentThumbnail, currentTime]);

  const handleToggleAttackDirection = useCallback(() => {
    previousContextRef.current = null;
    updateTrainingProfile((prev) => ({
      ...prev,
      attackDirection:
        prev.attackDirection === 'left-to-right' ? 'right-to-left' : 'left-to-right',
    }));
  }, [updateTrainingProfile]);

  const handleToggleCameraMode = useCallback(() => {
    previousContextRef.current = null;
    updateTrainingProfile((prev) => ({
      ...prev,
      cameraMode: prev.cameraMode === 'moving' ? 'fixed' : 'moving',
    }));
  }, [updateTrainingProfile]);

  return (
    <div className="min-h-screen bg-[#090C12] text-zinc-100 flex flex-col font-sans">
      {/* Navbar Superior */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenUpload={() => setIsUploadOpen(true)}
        onOpenExport={() => setIsExportOpen(true)}
        onOpenTeamSettings={() => setIsTeamSettingsOpen(true)}
        onOpenLibrary={() => setIsLibraryOpen(true)}
        savedMatchesCount={savedMatchesCount}
        onOpenHalftime={() => setIsHalftimeOpen(true)}
        isTouchlineMode={isTouchlineMode}
        onToggleTouchlineMode={
          isPlayerView
            ? undefined
            : () => {
                setIsTouchlineMode((prev) => !prev);
                setActiveTab('analyzer');
              }
        }
        onOpenCloudTeam={() => setIsCloudTeamOpen(true)}
        cloudUserEmail={authUser?.email || null}
        cloudTeamName={activeCloudTeam?.name || null}
        matchTitle={match.title}
        trainingCount={trainingProfile.examples.length}
        viewMode={viewMode}
        onChangeViewMode={handleChangeViewMode}
      />

      {/* Toast flotante para atajos de teclado 1-7 / Q-W-E */}
      {shortcutToast && (
        <div className="fixed bottom-4 right-4 z-50 bg-slate-900/95 border border-emerald-500/50 text-emerald-200 px-3.5 py-2 rounded-xl shadow-2xl text-xs font-extrabold backdrop-blur-md">
          ⚡ {shortcutToast}
        </div>
      )}

      {/* Main Content Area */}
      <main
        aria-label="Panel principal de videoanálisis"
        className="flex-1 p-2 sm:p-3 md:p-5 flex flex-col gap-3 sm:gap-4 max-w-[1800px] w-full mx-auto"
      >
        {/* Tab 1: Videoanálisis & Reconocimiento En Vivo (Modo Oficina vs Modo Cancha) */}
        {activeTab === 'analyzer' && (
          isTouchlineMode ? (
            <div className="flex flex-col gap-4 flex-1 max-w-6xl w-full mx-auto">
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
                showZones={showZones}
                cameraMode={trainingProfile.cameraMode}
                cameraViewport={cameraViewport}
                attackDirection={trainingProfile.attackDirection}
                activeZone={activeZone}
                selectedPlayerId={selectedPlayerId}
                onSelectPlayer={setSelectedPlayerId}
                homeColor={match.homeTeam.primaryColor}
                awayColor={match.awayTeam.primaryColor}
                mediaMode={mediaMode}
                videoUrl={uploadedVideoUrl}
                liveStream={liveStream}
                isPlaying={isPlaying && !isSetupOpen}
                playbackRate={playbackRate}
                volume={volume}
                isMuted={isMuted}
                onVideoDurationChange={(dur) =>
                  setMatch((prev) => ({ ...prev, durationSeconds: dur }))
                }
                onVideoTimeUpdate={(t) => setCurrentTime(t)}
                videoElementRef={videoElementRef}
                isAIAnalyzing={isAnalyzingWindow || isScanningVideo}
                liveBanner={liveBanner}
                aiBallPos={aiBallPos}
                isFreezeFrameActive={isFreezeFrameActive}
                freezeCountdown={freezeCountdown}
                activePlaylistBanner={
                  activePlaylist && activePlaylistClips[activePlaylistClipIndex]
                    ? {
                        playlistName: activePlaylist.name,
                        currentIndex: activePlaylistClipIndex,
                        total: activePlaylistClips.length,
                        clipTitle: activePlaylistClips[activePlaylistClipIndex].title,
                      }
                    : null
                }
              />

              <TouchlinePanel
                events={match.events}
                players={match.players}
                activeZone={activeZone || 'ZONA_2'}
                onChangeZone={(z) => setActiveZone(z)}
                onQuickTagAction={(action, zone, player) =>
                  handleQuickTeachExample(action, zone, undefined, player)
                }
                isRecordingLive={isRecordingLive}
                recordingSeconds={recordingSeconds}
                isLiveMode={mediaMode === 'live'}
                isLiveAutoActive={isLiveAutoActive}
                onToggleLiveAuto={() => setIsLiveAutoActive((prev) => !prev)}
                onStartRecording={handleStartLiveRecording}
                onStopAndSaveRecording={handleStopAndSaveRecording}
                onAnalyzeNow={handleAnalyzeCurrentWindow}
                isAnalyzingWindow={isAnalyzingWindow}
                onOpenHalftime={() => setIsHalftimeOpen(true)}
                onExitTouchlineMode={() => setIsTouchlineMode(false)}
              />
            </div>
          ) : (
            <div className="flex flex-col gap-3 flex-1">
              {/* Banner superior súper visible del estado de GPU (subida por bloques + progreso IA) */}
              {gpuJob.active && (
                <div className="bg-gradient-to-r from-cyan-950/90 to-emerald-950/80 border border-cyan-400/50 rounded-xl px-4 py-3 flex flex-col gap-2 shadow-xl">
                  <div className="flex items-center justify-between gap-3 text-xs sm:text-sm font-extrabold text-cyan-100">
                    <span className="flex items-center gap-2">
                      <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-ping shrink-0" />
                      <span>⚡ {gpuJob.message || 'Procesando partido en GPU (Google Colab)...'}</span>
                    </span>
                    <span className="font-mono text-cyan-300 text-sm">{gpuJob.progress}%</span>
                  </div>
                  <div className="h-2.5 bg-slate-950/90 rounded-full overflow-hidden border border-white/10">
                    <div
                      className="h-full bg-gradient-to-r from-cyan-400 via-emerald-400 to-teal-300 transition-all duration-300"
                      style={{ width: `${gpuJob.progress}%` }}
                    />
                  </div>
                </div>
              )}

              {gpuJob.error && !gpuJob.active && (
                <div className="bg-rose-950/75 border border-rose-500/45 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-rose-200">
                  <span>⚠️ <strong>GPU Colab:</strong> {gpuJob.error}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setGpuJob((g) => ({ ...g, error: null }));
                      setShowAiVisionPanel(true);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-100 font-bold"
                  >
                    Configurar GPU
                  </button>
                </div>
              )}

              {/* Broadcast Match Strip (Marcador + Posesión + xG + Eventos) */}
              <div className="bg-[#111622] border border-white/10 rounded-xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 shadow-lg">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: match.homeTeam.primaryColor }}
                    />
                    <span className="text-xs sm:text-sm font-bold text-white truncate max-w-[130px] sm:max-w-[180px]">
                      {match.homeTeam.name}
                    </span>
                  </div>
                  <div className="px-2.5 py-0.5 rounded-md bg-black/50 border border-white/10 font-mono text-sm font-extrabold text-white tabular-nums tracking-wider">
                    {match.homeTeam.score} - {match.awayTeam.score}
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs sm:text-sm font-bold text-zinc-200 truncate max-w-[130px] sm:max-w-[180px]">
                      {match.awayTeam.name}
                    </span>
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: match.awayTeam.primaryColor }}
                    />
                  </div>
                </div>

                {/* Live Possession Mini-Bar */}
                <div className="hidden md:flex items-center gap-2.5 flex-1 max-w-xs">
                  <span className="text-[11px] font-mono font-bold text-emerald-400 tabular-nums">
                    {match.homeTeam.possessionPercent}%
                  </span>
                  <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden flex">
                    <div
                      className="h-full transition-all duration-300"
                      style={{
                        width: `${match.homeTeam.possessionPercent}%`,
                        backgroundColor: match.homeTeam.primaryColor,
                      }}
                    />
                    <div
                      className="h-full transition-all duration-300"
                      style={{
                        width: `${match.awayTeam.possessionPercent}%`,
                        backgroundColor: match.awayTeam.primaryColor,
                      }}
                    />
                  </div>
                  <span className="text-[11px] font-mono font-bold text-rose-400 tabular-nums">
                    {match.awayTeam.possessionPercent}%
                  </span>
                </div>

                {/* Quick KPI Pills */}
                <div className="flex items-center gap-2 text-xs">
                  <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 font-mono text-zinc-200 tabular-nums">
                    xG <strong className="text-white">{match.homeTeam.expectedGoalsXG}</strong> –{' '}
                    <strong className="text-white">{match.awayTeam.expectedGoalsXG}</strong>
                  </span>
                  <span className="px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 font-semibold flex items-center gap-1.5 tabular-nums">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    {match.events.length} Eventos IA
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 flex-1">
              {/* Left / Central Column: Video-First Layout (8 Cols) */}
              <div className="xl:col-span-8 flex flex-col gap-3">
                {/* Reproductor de Vídeo Real / En Vivo / Demo + Mini Radar Transparente opcional estilo Veo */}
                <div className="relative">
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
                    showZones={showZones}
                    cameraMode={trainingProfile.cameraMode}
                    cameraViewport={cameraViewport}
                    attackDirection={trainingProfile.attackDirection}
                    activeZone={activeZone}
                    selectedPlayerId={selectedPlayerId}
                    onSelectPlayer={setSelectedPlayerId}
                    homeColor={match.homeTeam.primaryColor}
                    awayColor={match.awayTeam.primaryColor}
                    mediaMode={mediaMode}
                    videoUrl={uploadedVideoUrl}
                    liveStream={liveStream}
                    isPlaying={isPlaying && !isSetupOpen}
                    playbackRate={playbackRate}
                    volume={volume}
                    isMuted={isMuted}
                    onVideoDurationChange={(dur) =>
                      setMatch((prev) => ({ ...prev, durationSeconds: dur }))
                    }
                    onVideoTimeUpdate={(t) => setCurrentTime(t)}
                    videoElementRef={videoElementRef}
                    isAIAnalyzing={isAnalyzingWindow || isScanningVideo || gpuJob.active}
                    liveBanner={liveBanner}
                    aiBallPos={aiBallPos}
                    isFreezeFrameActive={isFreezeFrameActive}
                    freezeCountdown={freezeCountdown}
                    activePlaylistBanner={
                      activePlaylist && activePlaylistClips[activePlaylistClipIndex]
                        ? {
                            playlistName: activePlaylist.name,
                            currentIndex: activePlaylistClipIndex,
                            total: activePlaylistClips.length,
                            clipTitle: activePlaylistClips[activePlaylistClipIndex].title,
                          }
                        : null
                    }
                  />

                  {showFloatingRadar && (
                    <div className="hidden sm:block absolute top-3 right-3 z-20 w-52 sm:w-64 md:w-72">
                      <PitchRadar
                        currentFrame={currentFrame}
                        selectedPlayerId={selectedPlayerId}
                        onSelectPlayer={setSelectedPlayerId}
                        homeColor={match.homeTeam.primaryColor}
                        awayColor={match.awayTeam.primaryColor}
                        showZones={false}
                        cameraMode={trainingProfile.cameraMode}
                        cameraViewport={cameraViewport}
                        attackDirection={trainingProfile.attackDirection}
                        activeZone={activeZone}
                        aiBallPos={aiBallPos}
                        isRealVideoMode={mediaMode !== 'demo' && !hasGpuTracking}
                        transparentOverlay
                      />
                    </div>
                  )}
                </div>

                {/* Banner de progreso en vivo del Servidor GPU (Google Colab) */}
                {gpuJob.active && (
                  <div className="bg-cyan-500/10 border border-cyan-400/35 rounded-xl px-3.5 py-2.5 flex flex-col gap-1.5 shadow-md">
                    <div className="flex items-center justify-between text-xs font-bold text-cyan-200">
                      <span>⚡ {gpuJob.message || 'Procesando partido en GPU (Google Colab)...'}</span>
                      <span className="font-mono text-cyan-300">{gpuJob.progress}%</span>
                    </div>
                    <div className="h-2 bg-slate-950 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-300"
                        style={{ width: `${gpuJob.progress}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Timeline Interactivo */}
                <Timeline
                  currentTime={currentTime}
                  duration={match.durationSeconds}
                  isPlaying={isPlaying}
                  onSeek={setCurrentTime}
                  onTogglePlay={() => setIsPlaying((prev) => !prev)}
                  onStepFrame={(dir) => {
                    setIsPlaying(false);
                    setCurrentTime((prev) =>
                      dir === 'prev'
                        ? Math.max(0, prev - 0.2)
                        : Math.min(match.durationSeconds, prev + 0.2)
                    );
                  }}
                  playbackRate={playbackRate}
                  onChangePlaybackRate={setPlaybackRate}
                  volume={volume}
                  isMuted={isMuted}
                  onChangeVolume={handleChangeVolume}
                  onToggleMute={handleToggleMute}
                  events={match.events}
                  onSelectEvent={handlePlayClip}
                />

                {/* Barra de Momentos por Jugador estilo Veo (clic en dorsal -> brilla y recorre sus apariciones) */}
                <PlayerMomentsBar
                  players={match.players}
                  events={match.events}
                  frames={match.frames}
                  playerAppearances={playerAppearances}
                  homeTeamName={match.homeTeam.name}
                  awayTeamName={match.awayTeam.name}
                  homeColor={match.homeTeam.primaryColor}
                  awayColor={match.awayTeam.primaryColor}
                  selectedPlayerId={selectedPlayerId}
                  onSelectPlayer={setSelectedPlayerId}
                  onSeekToTime={(t) => {
                    setCurrentTime(t);
                    setIsPlaying(true);
                  }}
                  hasGpuTracking={hasGpuTracking}
                />

                {/* Barra compacta de herramientas opcionales */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {!isPlayerView && (
                    <>
                      <button
                        onClick={() => setShowTelestratorPanel((v) => !v)}
                        aria-expanded={showTelestratorPanel}
                        className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                          showTelestratorPanel
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 shadow-sm'
                            : 'bg-[#111622] border-white/10 text-zinc-300 hover:text-white hover:border-white/25'
                        }`}
                      >
                        <span className="w-2 h-2 rounded-full bg-cyan-400" />
                        Herramientas de dibujo
                      </button>
                      <button
                        onClick={() => setShowAiVisionPanel((v) => !v)}
                        aria-expanded={showAiVisionPanel}
                        className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                          showAiVisionPanel
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 shadow-sm'
                            : 'bg-[#111622] border-white/10 text-zinc-300 hover:text-white hover:border-white/25'
                        }`}
                      >
                        <span className="w-2 h-2 rounded-full bg-emerald-400" />
                        Análisis IA
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => setShowFloatingRadar((v) => !v)}
                    aria-expanded={showFloatingRadar}
                    className={`hidden sm:flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold border transition-all ${
                      showFloatingRadar
                        ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300 shadow-sm'
                        : 'bg-[#111622] border-white/10 text-zinc-300 hover:text-white hover:border-white/25'
                    }`}
                  >
                    <span className="w-2 h-2 rounded-full bg-cyan-400 opacity-70" />
                    Radar transparente
                  </button>
                </div>

                {!isPlayerView && showTelestratorPanel && (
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
                    showZones={showZones}
                    setShowZones={setShowZones}
                    drawingsCount={telestratorElements.length}
                    activeClipTitle={activeClip?.title || null}
                    onAnchorDrawingsToClip={handleAnchorDrawingsToClip}
                    anchoredToast={anchoredToast}
                    onOpenShortcuts={() => setIsShortcutsOpen(true)}
                  />
                )}

                {!isPlayerView && showAiVisionPanel && (
                  <AiVisionControlBar
                    mediaMode={mediaMode}
                    cameraMode={trainingProfile.cameraMode}
                    onToggleCameraMode={handleToggleCameraMode}
                    cameraViewport={cameraViewport}
                    attackDirection={trainingProfile.attackDirection}
                    onToggleAttackDirection={handleToggleAttackDirection}
                    isAnalyzingWindow={isAnalyzingWindow}
                    isScanningVideo={isScanningVideo}
                    scanProgress={scanProgress}
                    isLiveAutoActive={isLiveAutoActive}
                    liveIntervalSeconds={trainingProfile.liveIntervalSeconds}
                    activeZone={activeZone}
                    lastZoneReasoning={lastZoneReasoning}
                    aiError={aiError}
                    trainingCount={trainingProfile.examples.length}
                    onAnalyzeCurrentWindow={handleAnalyzeCurrentWindow}
                    onStartFullVideoScan={handleStartFullVideoScan}
                    onStopFullVideoScan={handleStopFullVideoScan}
                    onToggleLiveAuto={() => setIsLiveAutoActive((prev) => !prev)}
                    onOpenUploader={() => setIsUploadOpen(true)}
                    onOpenTrainerTab={() => setActiveTab('ai-trainer')}
                    onQuickTeachExample={(action, zone, note) =>
                      handleQuickTeachExample(action, zone, note)
                    }
                    isRecordingLive={isRecordingLive}
                    recordingSeconds={recordingSeconds}
                    onStartRecording={handleStartLiveRecording}
                    onStopAndSaveRecording={handleStopAndSaveRecording}
                    onSaveCurrentMatch={handleSaveCurrentMatch}
                    saveStatusMessage={saveStatusMessage}
                    isGpuAnalyzing={gpuJob.active}
                    gpuProgress={gpuJob.progress}
                    gpuMessage={gpuJob.message}
                    onRunGpuAnalysis={(url, opts) => handleStartGpuAnalysis(url, undefined, opts)}
                    onImportGpuJson={handleGpuAnalysisComplete}
                    onOpenMatchSetup={() => setIsSetupOpen(true)}
                  />
                )}
              </div>

              {/* Right Column: Clean 3-Tab Switcher (Clips | Coach IA | Radar 2D) (4 Cols) */}
              <div className="xl:col-span-4 flex flex-col gap-3">
                <div
                  role="tablist"
                  aria-label="Panel lateral del partido"
                  className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[#111622] border border-white/10"
                >
                  <button
                    role="tab"
                    aria-selected={rightSidebarTab === 'clips'}
                    onClick={() => setRightSidebarTab('clips')}
                    className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      rightSidebarTab === 'clips'
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {isPlayerView ? 'Mis Jugadas' : 'Clips'} ({match.events.length})
                  </button>
                  <button
                    role="tab"
                    aria-selected={rightSidebarTab === 'ai'}
                    onClick={() => setRightSidebarTab('ai')}
                    className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      rightSidebarTab === 'ai'
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Coach IA
                  </button>
                  <button
                    role="tab"
                    aria-selected={rightSidebarTab === 'radar'}
                    onClick={() => setRightSidebarTab('radar')}
                    className={`py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                      rightSidebarTab === 'radar'
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    Radar 2D
                  </button>
                </div>

                {rightSidebarTab === 'clips' ? (
                  <div className="flex-1 min-h-[460px]">
                    <EventClips
                      events={match.events}
                      players={match.players}
                      onPlayClip={handlePlayClip}
                      onExportClip={(evt) => {
                        handlePlayClip(evt);
                        setIsExportOpen(true);
                      }}
                      activeEventId={activeEventId}
                      onConfirmEvent={isPlayerView ? undefined : handleConfirmEvent}
                      onCorrectEvent={isPlayerView ? undefined : handleCorrectEvent}
                      onRejectEvent={isPlayerView ? undefined : handleRejectEvent}
                      onAssignPlayer={isPlayerView ? undefined : handleAssignPlayer}
                      onAddClipToPlaylist={handleAddClipToPlaylist}
                    />
                  </div>
                ) : rightSidebarTab === 'ai' ? (
                  <TacticalAiAssistant
                    match={match}
                    trainingProfile={trainingProfile}
                    currentTime={currentTime}
                    viewMode={viewMode}
                    compact
                    getFrameSnapshot={() => {
                      const vid = videoElementRef.current;
                      if (vid && vid.videoWidth > 0) {
                        const cap = captureFrameFromSource(vid, vid.currentTime, 960, 0.8);
                        if (cap) return { imageBase64: cap.imageBase64, timestamp: vid.currentTime };
                      }
                      return lastSnapshotRef.current;
                    }}
                  />
                ) : (
                  <PitchRadar
                    currentFrame={currentFrame}
                    selectedPlayerId={selectedPlayerId}
                    onSelectPlayer={setSelectedPlayerId}
                    homeColor={match.homeTeam.primaryColor}
                    awayColor={match.awayTeam.primaryColor}
                    showZones={showZones}
                    cameraMode={trainingProfile.cameraMode}
                    cameraViewport={cameraViewport}
                    attackDirection={trainingProfile.attackDirection}
                    activeZone={activeZone}
                    aiBallPos={aiBallPos}
                    isRealVideoMode={mediaMode !== 'demo' && !hasGpuTracking}
                  />
                )}
              </div>
            </div>
          </div>
          )
        )}

        {/* Tab 2: Laboratorio de Entrenamiento IA */}
        {activeTab === 'ai-trainer' && (
          <AiTrainerStudio
            profile={trainingProfile}
            onUpdateProfile={(next) => updateTrainingProfile(next)}
            events={match.events}
            onConfirmEvent={handleConfirmEvent}
            onCorrectEvent={handleCorrectEvent}
            onRejectEvent={handleRejectEvent}
            onDeleteTrainingExample={handleDeleteTrainingExample}
            onPlayEvent={handlePlayClip}
          />
        )}

        {/* Tab 3: Clips Studio + Playlists de Charla Técnica */}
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
                showZones={showZones}
                cameraMode={trainingProfile.cameraMode}
                cameraViewport={cameraViewport}
                attackDirection={trainingProfile.attackDirection}
                activeZone={activeZone}
                selectedPlayerId={selectedPlayerId}
                onSelectPlayer={setSelectedPlayerId}
                homeColor={match.homeTeam.primaryColor}
                awayColor={match.awayTeam.primaryColor}
                mediaMode={mediaMode}
                videoUrl={uploadedVideoUrl}
                liveStream={liveStream}
                isPlaying={isPlaying && !isSetupOpen}
                playbackRate={playbackRate}
                volume={volume}
                isMuted={isMuted}
                onVideoDurationChange={(dur) =>
                  setMatch((prev) => ({ ...prev, durationSeconds: dur }))
                }
                onVideoTimeUpdate={(t) => setCurrentTime(t)}
                aiBallPos={aiBallPos}
                isFreezeFrameActive={isFreezeFrameActive}
                freezeCountdown={freezeCountdown}
                activePlaylistBanner={
                  activePlaylist && activePlaylistClips[activePlaylistClipIndex]
                    ? {
                        playlistName: activePlaylist.name,
                        currentIndex: activePlaylistClipIndex,
                        total: activePlaylistClips.length,
                        clipTitle: activePlaylistClips[activePlaylistClipIndex].title,
                      }
                    : null
                }
              />
              <Timeline
                currentTime={currentTime}
                duration={match.durationSeconds}
                isPlaying={isPlaying}
                onSeek={setCurrentTime}
                onTogglePlay={() => setIsPlaying((prev) => !prev)}
                onStepFrame={(dir) => {
                  setIsPlaying(false);
                  setCurrentTime((prev) =>
                    dir === 'prev'
                      ? Math.max(0, prev - 0.2)
                      : Math.min(match.durationSeconds, prev + 0.2)
                  );
                }}
                playbackRate={playbackRate}
                onChangePlaybackRate={setPlaybackRate}
                volume={volume}
                isMuted={isMuted}
                onChangeVolume={handleChangeVolume}
                onToggleMute={handleToggleMute}
                events={match.events}
                onSelectEvent={handlePlayClip}
              />

              {!isPlayerView && (
              <PlaylistStudio
                matchId={match.id}
                matchTitle={match.title}
                events={match.events}
                playlists={playlists}
                activePlaylistId={activePlaylistId}
                activePlaylistClipIndex={activePlaylistClipIndex}
                onCreatePlaylist={handleCreatePlaylist}
                onDeletePlaylist={handleDeletePlaylist}
                onRemoveClipFromPlaylist={handleRemoveClipFromPlaylist}
                onStartPlaylistPlayback={handleStartPlaylistPlayback}
                onStopPlaylistPlayback={handleStopPlaylistPlayback}
                onPlaySingleClip={handlePlayClip}
              />
              )}
            </div>
            <div className="lg:col-span-5">
              <EventClips
                events={match.events}
                players={match.players}
                onPlayClip={handlePlayClip}
                onExportClip={(evt) => {
                  handlePlayClip(evt);
                  setIsExportOpen(true);
                }}
                activeEventId={activeEventId}
                onConfirmEvent={isPlayerView ? undefined : handleConfirmEvent}
                onCorrectEvent={isPlayerView ? undefined : handleCorrectEvent}
                onRejectEvent={isPlayerView ? undefined : handleRejectEvent}
                onAssignPlayer={isPlayerView ? undefined : handleAssignPlayer}
                onAddClipToPlaylist={handleAddClipToPlaylist}
              />
            </div>
          </div>
        )}

        {/* Tab 4: Radar & Heatmaps & Stats */}
        {activeTab === 'tactics' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6 flex flex-col gap-4">
              <PitchRadar
                currentFrame={currentFrame}
                selectedPlayerId={selectedPlayerId}
                onSelectPlayer={setSelectedPlayerId}
                homeColor={match.homeTeam.primaryColor}
                awayColor={match.awayTeam.primaryColor}
                showZones={showZones}
                cameraMode={trainingProfile.cameraMode}
                cameraViewport={cameraViewport}
                attackDirection={trainingProfile.attackDirection}
                activeZone={activeZone}
                aiBallPos={aiBallPos}
                isRealVideoMode={mediaMode !== 'demo' && !hasGpuTracking}
              />
              <StatsDashboard
                homeTeam={match.homeTeam}
                awayTeam={match.awayTeam}
                events={match.events}
                players={match.players}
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

        {/* Tab 5: AI Coach Assistant */}
        {activeTab === 'ai-coach' && (
          <TacticalAiAssistant
            match={match}
            trainingProfile={trainingProfile}
            currentTime={currentTime}
            viewMode={viewMode}
            getFrameSnapshot={() => lastSnapshotRef.current}
          />
        )}

        {/* Tab 6: Audit & Quality Report */}
        {activeTab === 'audit' && <AuditReportView />}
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
        onVideoFileSelected={handleVideoFileSelected}
        onGpuAnalysisComplete={handleGpuAnalysisComplete}
        onLiveStreamConnected={handleLiveStreamConnected}
        onRestoreDemo={handleRestoreDemo}
      />

      <ExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
        match={match}
        currentTime={currentTime}
        telestratorElements={telestratorElements}
        videoUrl={uploadedVideoUrl}
      />

      <MatchSetupModal
        isOpen={isSetupOpen}
        sourceLabel={setupSourceLabel}
        videoUrl={uploadedVideoUrl}
        liveStream={liveStream}
        canRunGpu={mediaMode === 'video'}
        initial={{
          homeName: match.homeTeam.name,
          homeColor: match.homeTeam.primaryColor,
          awayName: match.awayTeam.name,
          awayColor: match.awayTeam.primaryColor,
          attackDirection: trainingProfile.attackDirection,
        }}
        onSkip={() => setIsSetupOpen(false)}
        onConfirm={(v) => {
          setMatch((prev) => ({
            ...prev,
            title: `${v.homeName} vs ${v.awayName}`,
            homeTeam: { ...prev.homeTeam, name: v.homeName, primaryColor: v.homeColor },
            awayTeam: { ...prev.awayTeam, name: v.awayName, primaryColor: v.awayColor },
          }));
          updateTrainingProfile((prev) => ({ ...prev, attackDirection: v.attackDirection }));
          liveTrackerRef.current?.reset();
          setIsSetupOpen(false);
          if (v.startGpuAnalysis && v.gpuServerUrl) {
            handleStartGpuAnalysis(v.gpuServerUrl, v);
          } else {
            setSaveStatusMessage(`✅ Equipos configurados: ${v.homeName} vs ${v.awayName}.`);
            window.setTimeout(() => setSaveStatusMessage(null), 5000);
          }
        }}
      />

      <TeamSettingsModal
        isOpen={isTeamSettingsOpen}
        onClose={() => setIsTeamSettingsOpen(false)}
        match={match}
        onSave={setMatch}
      />

      <MatchLibraryModal
        isOpen={isLibraryOpen}
        onClose={() => setIsLibraryOpen(false)}
        onOpenSavedMatch={handleOpenSavedMatch}
        currentMatchId={match.id}
      />

      <HalftimeExpressModal
        isOpen={isHalftimeOpen}
        onClose={() => setIsHalftimeOpen(false)}
        match={match}
        onPlayClip={handlePlayClip}
      />

      <ShortcutsModal
        isOpen={isShortcutsOpen}
        onClose={() => setIsShortcutsOpen(false)}
      />

      <TeamCloudModal
        isOpen={isCloudTeamOpen}
        onClose={() => setIsCloudTeamOpen(false)}
        user={authUser}
        authReady={authReady}
        userProfile={cloudProfile}
        activeTeam={activeCloudTeam}
        onTeamChanged={setActiveCloudTeam}
        currentMatch={match}
        localPlaylists={playlists}
        videoUrl={uploadedVideoUrl}
        onPlayClip={handlePlayClip}
        onLoadVideoFile={handleAttachVideoForCurrentMatch}
        incomingInvite={incomingInvite}
        onClearIncomingInvite={() => {
          setIncomingInvite(null);
          try {
            const cleanUrl = `${window.location.origin}${window.location.pathname}`;
            window.history.replaceState({}, document.title, cleanUrl);
          } catch {
            // Ignorar si el historial no permite replaceState
          }
        }}
        onOpenCloudMatch={(cm: CloudMatchDoc) => {
          const restoredEvents: MatchEvent[] = cm.clips.map((c) => ({
            id: c.id,
            type: c.type,
            title: c.title,
            description: c.description,
            timestamp: c.timestamp,
            duration: Math.max(4, c.clipEnd - c.clipStart),
            clipStart: c.clipStart,
            clipEnd: c.clipEnd,
            team: c.team,
            primaryPlayerId: c.primaryPlayerId || '',
            primaryPlayerName: c.primaryPlayerName,
            primaryPlayerNumber: c.primaryPlayerNumber,
            pitchPos: {
              x: c.zone === 'ZONA_1' ? 18 : c.zone === 'ZONA_2' ? 52.5 : 88,
              y: 34,
            },
            zone: c.zone,
            severity: c.severity,
            tags: [PITCH_ZONES_CATALOG[c.zone]?.shortLabel || c.zone, 'Nube'],
            aiConfidence: c.aiConfidence,
            coachTip: c.coachTip,
            freezeFrameAt: c.freezeFrameAt,
            telestratorDrawings: c.telestratorDrawings,
            feedbackStatus: 'confirmed',
            source: 'video-ai',
          }));
          if (cm.videoExternalUrl && /\.(mp4|webm|ogg)(\?|$)/i.test(cm.videoExternalUrl)) {
            setUploadedVideoUrl(cm.videoExternalUrl);
            setMediaMode('video');
          }
          setMatch((prev) => ({
            ...prev,
            id: cm.id,
            title: cm.title,
            competition: cm.competition || prev.competition,
            date: cm.date,
            durationSeconds: cm.durationSeconds || prev.durationSeconds,
            homeTeam: {
              ...prev.homeTeam,
              name: cm.homeTeamName,
              primaryColor: cm.homeColor || prev.homeTeam.primaryColor,
              score: cm.homeScore ?? prev.homeTeam.score,
            },
            awayTeam: {
              ...prev.awayTeam,
              name: cm.awayTeamName,
              primaryColor: cm.awayColor || prev.awayTeam.primaryColor,
              score: cm.awayScore ?? prev.awayTeam.score,
            },
            events: restoredEvents,
          }));
          setActiveTab('clips');
          setSaveStatusMessage(`Partido "${cm.title}" cargado desde la nube (${restoredEvents.length} clips).`);
          window.setTimeout(() => setSaveStatusMessage(null), 4000);
        }}
        onImportCloudPlaylists={(cloudPls: CloudPlaylistDoc[]) => {
          updatePlaylists((prev) => {
            const merged = [...prev];
            for (const cp of cloudPls) {
              if (!merged.some((p) => p.id === cp.id)) {
                merged.unshift({
                  id: cp.id,
                  name: cp.name,
                  description: cp.description || 'Playlist compartida por el entrenador',
                  matchId: cp.matchId,
                  clipIds: cp.clipIds,
                  createdAt: new Date().toISOString(),
                });
              }
            }
            return merged;
          });
        }}
      />

      {/* Footer de Marca & Desarrollo Camilnet */}
      <footer className="mt-auto border-t border-white/10 bg-[#0B0F17]/90 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
        <div className="flex items-center gap-2">
          <img
            src="/camilytics-logo.jpg"
            alt="CamiLytics"
            className="w-5 h-5 rounded object-cover"
          />
          <span className="font-semibold text-zinc-200">CamiLytics AI</span>
          <span className="text-zinc-600">·</span>
          <span>Videoanálisis Táctico Deportivo</span>
        </div>
        <div className="flex items-center gap-2">
          <span>Desarrollado por</span>
          <span className="inline-flex items-center bg-white/95 px-2 py-0.5 rounded-md shadow-xs">
            <img
              src="/camilnet-logo.png"
              alt="Camilnet — Software Developer"
              className="h-5 w-auto object-contain"
            />
          </span>
        </div>
      </footer>
    </div>
  );
};
