import React, { useState } from 'react';
import {
  Sparkles,
  Radio,
  ScanSearch,
  Square,
  ArrowLeftRight,
  GraduationCap,
  UploadCloud,
  CheckCircle2,
  AlertCircle,
  Loader2,
  PlusCircle,
  Compass,
  Circle,
  Save,
  Cpu,
  ExternalLink,
  Wifi,
  FileJson,
} from 'lucide-react';
import {
  AttackDirection,
  CameraMode,
  CameraViewportEstimate,
  PitchZone,
  PITCH_ZONES_CATALOG,
  TACTICAL_ACTIONS_CATALOG,
  TacticalActionType,
} from '../../types/events';
import { MediaSourceMode } from '../VideoPlayer/VideoPlayer';
import { COLAB_NOTEBOOK_URL } from '../MatchSetup/MatchSetupModal';
import {
  checkGpuServerHealth,
  DriveVideoItem,
  GpuAnalysisResult,
  listDriveVideos,
  parseGpuAnalysisJson,
} from '../../engine/gpuAnalysisService';

interface AiVisionControlBarProps {
  mediaMode: MediaSourceMode;
  cameraMode: CameraMode;
  onToggleCameraMode: () => void;
  cameraViewport?: CameraViewportEstimate | null;
  attackDirection: AttackDirection;
  onToggleAttackDirection: () => void;
  isAnalyzingWindow: boolean;
  isScanningVideo: boolean;
  scanProgress: { current: number; total: number } | null;
  isLiveAutoActive: boolean;
  liveIntervalSeconds: number;
  activeZone: PitchZone | null;
  lastZoneReasoning: string;
  aiError: string | null;
  trainingCount: number;
  onAnalyzeCurrentWindow: () => void;
  onStartFullVideoScan: () => void;
  onStopFullVideoScan: () => void;
  onToggleLiveAuto: () => void;
  onOpenUploader: () => void;
  onOpenTrainerTab: () => void;
  onQuickTeachExample: (action: TacticalActionType, zone: PitchZone, note?: string) => void;
  // Grabación en vivo estilo Veo y guardado en Biblioteca
  isRecordingLive?: boolean;
  recordingSeconds?: number;
  onStartRecording?: () => void;
  onStopAndSaveRecording?: () => void;
  onSaveCurrentMatch?: () => void;
  saveStatusMessage?: string | null;
  // Motor GPU (Google Colab Gratis)
  isGpuAnalyzing?: boolean;
  gpuProgress?: number;
  gpuMessage?: string;
  onRunGpuAnalysis?: (gpuUrl: string, options?: { drivePath?: string; maxSeconds?: number }) => void;
  onImportGpuJson?: (result: GpuAnalysisResult) => void;
  onOpenMatchSetup?: () => void;
}

export const AiVisionControlBar: React.FC<AiVisionControlBarProps> = ({
  mediaMode,
  cameraMode,
  onToggleCameraMode,
  cameraViewport = null,
  attackDirection,
  onToggleAttackDirection,
  isAnalyzingWindow,
  isScanningVideo,
  scanProgress,
  isLiveAutoActive,
  liveIntervalSeconds,
  activeZone,
  lastZoneReasoning,
  aiError,
  trainingCount,
  onAnalyzeCurrentWindow,
  onStartFullVideoScan,
  onStopFullVideoScan,
  onToggleLiveAuto,
  onOpenUploader,
  onOpenTrainerTab,
  onQuickTeachExample,
  isRecordingLive = false,
  recordingSeconds = 0,
  onStartRecording,
  onStopAndSaveRecording,
  onSaveCurrentMatch,
  saveStatusMessage = null,
  isGpuAnalyzing = false,
  gpuProgress = 0,
  gpuMessage = '',
  onRunGpuAnalysis,
  onImportGpuJson,
  onOpenMatchSetup,
}) => {
  const [showQuickTeach, setShowQuickTeach] = useState(false);
  const [showGpuDrawer, setShowGpuDrawer] = useState(false);
  const [gpuUrlInput, setGpuUrlInput] = useState<string>(() => {
    const saved = (localStorage.getItem('camilytics_gpu_url') || '').trim();
    if (/^http:\/\/(localhost|127\.0\.0\.1)/i.test(saved) && window.location.hostname !== 'localhost') {
      return '';
    }
    return saved;
  });
  const [gpuHealthMsg, setGpuHealthMsg] = useState<string | null>(null);
  const [driveVideos, setDriveVideos] = useState<DriveVideoItem[]>([]);
  const [driveMounted, setDriveMounted] = useState<boolean>(false);
  const [driveLoading, setDriveLoading] = useState<boolean>(false);
  const [selectedDrivePath, setSelectedDrivePath] = useState<string>('');
  const [quickTestMode, setQuickTestMode] = useState<boolean>(false);
  const [selectedZone, setSelectedZone] = useState<PitchZone>(activeZone || 'ZONA_2');
  const [teachNote, setTeachNote] = useState('');
  const [teachToast, setTeachToast] = useState<string | null>(null);

  const handleTestGpu = async () => {
    const clean = gpuUrlInput.trim().replace(/\/+$/, '');
    if (!clean) {
      setGpuHealthMsg('⚠️ Pega primero la URL que te dio Google Colab.');
      return;
    }
    localStorage.setItem('camilytics_gpu_url', clean);
    setGpuHealthMsg('⏳ Verificando GPU...');
    try {
      const info = await checkGpuServerHealth(clean);
      const driveTxt = info.driveMounted ? ' · 📂 Google Drive conectado' : '';
      setDriveMounted(Boolean(info.driveMounted));
      setGpuHealthMsg(
        `🟢 GPU v${info.version || '2'} lista: ${info.gpuName || (info.gpu ? 'NVIDIA CUDA' : 'CPU')}${info.vramGb ? ` (${info.vramGb} GB)` : ''}${driveTxt}`
      );
      if (info.driveMounted) {
        setDriveLoading(true);
        listDriveVideos(clean)
          .then((d) => setDriveVideos(d.videos))
          .catch(() => setDriveVideos([]))
          .finally(() => setDriveLoading(false));
      } else {
        setDriveVideos([]);
      }
    } catch {
      setDriveMounted(false);
      setGpuHealthMsg('⚠️ No responde. Revisa que la Celda 4 de Google Colab diga "LISTO Y VERIFICADO".');
      setDriveVideos([]);
    }
  };

  const handleTeach = (actionType: TacticalActionType) => {
    const zoneToUse = selectedZone;
    onQuickTeachExample(actionType, zoneToUse, teachNote.trim() || undefined);
    const label = TACTICAL_ACTIONS_CATALOG.find((a) => a.type === actionType)?.label || actionType;
    setTeachNote('');
    setTeachToast(`Aprendido: ${label} en ${PITCH_ZONES_CATALOG[zoneToUse].shortLabel}`);
    setTimeout(() => setTeachToast(null), 3000);
  };

  return (
    <div className="glass-card p-3 flex flex-col gap-2.5 border border-emerald-500/20">
      {/* Row 1: Main AI Vision Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          {/* Fuente de Vídeo / En Vivo */}
          <button
            onClick={onOpenUploader}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 text-xs font-bold border border-slate-700 transition-all"
          >
            <UploadCloud className="w-3.5 h-3.5 text-emerald-400" />
            <span>
              {mediaMode === 'live'
                ? 'Cambiar Cámara / Stream'
                : mediaMode === 'video'
                ? 'Cambiar Vídeo'
                : 'Cargar Vídeo o En Vivo'}
            </span>
          </button>

          {/* Analizar Escena Actual (5s) */}
          <button
            onClick={onAnalyzeCurrentWindow}
            disabled={isAnalyzingWindow || isScanningVideo}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold shadow-md shadow-emerald-500/20 transition-all"
          >
            {isAnalyzingWindow ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            <span>
              {isAnalyzingWindow
                ? 'Reconociendo jugada...'
                : mediaMode === 'live'
                ? 'Analizar Ahora (En Vivo)'
                : 'Analizar Escena IA (5s)'}
            </span>
          </button>

          {/* Escanear Vídeo Completo (solo en modo vídeo real) */}
          {mediaMode === 'video' && (
            !isScanningVideo ? (
              <button
                onClick={onStartFullVideoScan}
                disabled={isAnalyzingWindow}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 text-xs font-bold transition-all disabled:opacity-50"
              >
                <ScanSearch className="w-3.5 h-3.5" />
                <span>Escanear Vídeo Completo</span>
              </button>
            ) : (
              <button
                onClick={onStopFullVideoScan}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 border border-rose-500/40 text-xs font-bold transition-all"
              >
                <Square className="w-3 h-3 fill-current" />
                <span>
                  Detener Escaneo ({scanProgress ? `${scanProgress.current}/${scanProgress.total}` : '...'})
                </span>
              </button>
            )
          )}

          {/* Auto-Reconocimiento En Vivo + Grabación Estilo Veo (solo en modo live) */}
          {mediaMode === 'live' && (
            <>
              <button
                onClick={onToggleLiveAuto}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-all ${
                  isLiveAutoActive
                    ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                    : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border-slate-700'
                }`}
              >
                <Radio className={`w-3.5 h-3.5 ${isLiveAutoActive ? 'text-emerald-400 animate-pulse' : ''}`} />
                <span>
                  {isLiveAutoActive
                    ? `IA En Vivo (${liveIntervalSeconds}s)`
                    : `Activar IA (${liveIntervalSeconds}s)`}
                </span>
              </button>

              {isRecordingLive ? (
                <button
                  onClick={onStopAndSaveRecording}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs font-extrabold shadow-lg shadow-rose-500/25 transition-all"
                  title="Detener grabación y guardar vídeo completo + clips IA en tu Biblioteca"
                >
                  <Circle className="w-3 h-3 fill-white animate-pulse" />
                  <span>
                    REC {Math.floor(recordingSeconds / 60).toString().padStart(2, '0')}:
                    {(recordingSeconds % 60).toString().padStart(2, '0')} · Detener y Guardar
                  </span>
                </button>
              ) : (
                onStartRecording && (
                  <button
                    onClick={onStartRecording}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/40 text-xs font-bold transition-all"
                  >
                    <Circle className="w-3 h-3 fill-rose-500" />
                    <span>Grabar Partido</span>
                  </button>
                )
              )}
            </>
          )}

          {/* Motor GPU Gratis (Google Colab) - solo en modo vídeo */}
          {mediaMode === 'video' && onRunGpuAnalysis && (
            <button
              onClick={() => setShowGpuDrawer((prev) => !prev)}
              disabled={isGpuAnalyzing}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold border transition-all ${
                showGpuDrawer || isGpuAnalyzing
                  ? 'bg-cyan-400 text-slate-950 border-cyan-300 shadow-md shadow-cyan-500/20'
                  : 'bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-200 border-cyan-400/40'
              }`}
            >
              {isGpuAnalyzing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Cpu className="w-3.5 h-3.5" />}
              <span>{isGpuAnalyzing ? `GPU ${gpuProgress}%` : 'Analizar en GPU (Colab Gratis)'}</span>
            </button>
          )}

          {/* Importar archivo JSON generado directamente en Colab (Celda 5 sin túnel) */}
          {onImportGpuJson && (
            <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 border border-emerald-400/40 text-xs font-bold transition-all cursor-pointer">
              <FileJson className="w-3.5 h-3.5 text-emerald-400" />
              <span>Importar JSON Colab</span>
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = '';
                  if (!file) return;
                  try {
                    const txt = await file.text();
                    const parsed = parseGpuAnalysisJson(JSON.parse(txt));
                    onImportGpuJson(parsed);
                    setGpuHealthMsg(
                      `🟢 JSON importado: ${parsed.events.length} eventos y ${parsed.frames.length} cuadros de Radar 2D.`
                    );
                  } catch {
                    setGpuHealthMsg('⚠️ Archivo JSON inválido. Usa el camilytics_analisis.json descargado de Colab.');
                  }
                }}
              />
            </label>
          )}

          {/* Cambiar equipos / colores / dirección */}
          {mediaMode !== 'demo' && onOpenMatchSetup && (
            <button
              onClick={onOpenMatchSetup}
              className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-zinc-200 border border-white/10 text-xs font-bold transition-all"
            >
              <span>Equipos y Colores</span>
            </button>
          )}

          {/* Guardar vídeo subido + análisis en Biblioteca (modo vídeo real) */}
          {mediaMode === 'video' && onSaveCurrentMatch && (
            <button
              onClick={onSaveCurrentMatch}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-300 border border-emerald-500/30 text-xs font-bold transition-all"
              title="Guardar este partido (vídeo + clips IA) en tu Biblioteca local"
            >
              <Save className="w-3.5 h-3.5" />
              <span>Guardar en Biblioteca</span>
            </button>
          )}
        </div>

        {/* Right: Modo Cámara + Dirección de Ataque + Enseñar a la IA */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onToggleCameraMode}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all ${
              cameraMode === 'moving'
                ? 'bg-cyan-500/15 text-cyan-300 border-cyan-500/40'
                : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
            }`}
            title="Cámara Móvil detecta zonas leyendo líneas/áreas/porterías + continuidad temporal; Cámara Fija divide la pantalla en 3 tercios"
          >
            <Compass className="w-3.5 h-3.5" />
            <span>
              {cameraMode === 'moving' ? 'Cámara: Móvil (Paneo)' : 'Cámara: Fija (Completa)'}
            </span>
          </button>

          <button
            onClick={onToggleAttackDirection}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-semibold border border-amber-500/35 transition-all"
            title="Indica en qué lado arranca tu equipo en el 1er tiempo. La IA detecta automáticamente el cambio de lado en el 2º tiempo."
          >
            <ArrowLeftRight className="w-3.5 h-3.5 text-amber-400" />
            <span>
              {attackDirection === 'left-to-right'
                ? 'Mi equipo: Izq → Der (Ataca →)'
                : 'Mi equipo: Der → Izq (Ataca ←)'}
            </span>
          </button>

          <button
            onClick={() => {
              if (activeZone) setSelectedZone(activeZone);
              setShowQuickTeach((prev) => !prev);
            }}
            className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all ${
              showQuickTeach
                ? 'bg-amber-500 text-slate-950 border-amber-400'
                : 'bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border-amber-500/30'
            }`}
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>Enseñar Jugada</span>
          </button>

          <button
            onClick={onOpenTrainerTab}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-emerald-400 text-xs font-bold border border-emerald-500/30 transition-all"
            title="Abrir Laboratorio de Entrenamiento IA"
          >
            <GraduationCap className="w-3.5 h-3.5" />
            <span>Memoria IA ({trainingCount})</span>
          </button>
        </div>
      </div>

      {/* Progress bar when scanning full video */}
      {isScanningVideo && scanProgress && (
        <div className="flex items-center gap-3 bg-slate-950/70 px-3 py-2 rounded-xl border border-slate-800">
          <Loader2 className="w-4 h-4 text-cyan-400 animate-spin shrink-0" />
          <div className="flex-1">
            <div className="flex justify-between text-[11px] font-semibold text-slate-300 mb-1">
              <span>Escaneando ventanas de vídeo con IA (7 acciones + Zonas 1, 2 y 3)...</span>
              <span className="font-mono text-cyan-400">
                {Math.round((scanProgress.current / Math.max(1, scanProgress.total)) * 100)}%
              </span>
            </div>
            <div className="h-1.5 bg-slate-900 rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-300"
                style={{
                  width: `${Math.round((scanProgress.current / Math.max(1, scanProgress.total)) * 100)}%`,
                }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Last Zone Reasoning / Error / Teach Toast */}
      {aiError && (
        <div className="bg-rose-500/10 border border-rose-500/30 text-rose-300 px-3 py-2 rounded-xl text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{aiError}</span>
        </div>
      )}

      {teachToast && (
        <div className="bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{teachToast} — Guardado en la memoria de aprendizaje de la IA.</span>
        </div>
      )}

      {saveStatusMessage && (
        <div className="bg-cyan-500/15 border border-cyan-500/30 text-cyan-200 px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-cyan-400 shrink-0" />
          <span>{saveStatusMessage}</span>
        </div>
      )}

      {lastZoneReasoning && !aiError && (
        <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-950/60 px-3 py-1.5 rounded-xl border border-slate-800/80 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            {activeZone && (
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded border shrink-0 ${PITCH_ZONES_CATALOG[activeZone].bgClass}`}
              >
                {PITCH_ZONES_CATALOG[activeZone].label}
              </span>
            )}
            {cameraViewport && cameraMode === 'moving' && (
              <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 shrink-0">
                Ref: {cameraViewport.detectedLandmark}
              </span>
            )}
            <span className="text-slate-300 truncate">{lastZoneReasoning}</span>
          </div>
        </div>
      )}

      {/* Cajón de conexión directa a Google Colab GPU Gratis */}
      {showGpuDrawer && mediaMode === 'video' && onRunGpuAnalysis && (
        <div className="bg-slate-950/90 border border-cyan-500/35 rounded-xl p-3 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-bold text-cyan-200">
              <Cpu className="w-4 h-4 text-cyan-400" />
              <span>Servidor GPU Gratis (Google Colab T4) — Radar 2D + Jugadores + Dorsales + Goles</span>
            </div>
            <a
              href={COLAB_NOTEBOOK_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 text-[11px] font-bold"
            >
              Abrir Google Colab
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={gpuUrlInput}
              onChange={(e) => setGpuUrlInput(e.target.value)}
              placeholder="Pega aquí la URL de Colab (https://xxxx.trycloudflare.com)"
              className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-400"
            />
            <button
              type="button"
              onClick={handleTestGpu}
              className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-600 text-xs font-bold text-white flex items-center justify-center gap-1.5"
            >
              <Wifi className="w-3.5 h-3.5 text-cyan-300" />
              Probar
            </button>
            <button
              type="button"
              disabled={isGpuAnalyzing || !gpuUrlInput.trim()}
              onClick={() => {
                const clean = gpuUrlInput.trim().replace(/\/+$/, '');
                localStorage.setItem('camilytics_gpu_url', clean);
                onRunGpuAnalysis(clean, {
                  drivePath: selectedDrivePath || undefined,
                  maxSeconds: quickTestMode ? 300 : undefined,
                });
              }}
              className="px-4 py-1.5 rounded-lg bg-gradient-to-r from-cyan-400 to-emerald-400 hover:from-cyan-300 hover:to-emerald-300 disabled:opacity-40 text-slate-950 text-xs font-extrabold flex items-center justify-center gap-1.5"
            >
              <Cpu className="w-3.5 h-3.5" />
              Iniciar Análisis GPU
            </button>
          </div>

          {driveMounted && (
            <div className="flex flex-col sm:flex-row sm:items-center gap-2 bg-slate-900/90 border border-emerald-500/35 rounded-lg px-2.5 py-2">
              <span className="text-[11px] font-bold text-emerald-300 whitespace-nowrap">
                📂 Google Drive (Mi Unidad y Computadoras):
              </span>
              {driveVideos.length > 0 ? (
                <select
                  value={selectedDrivePath}
                  onChange={(e) => setSelectedDrivePath(e.target.value)}
                  className="flex-1 bg-slate-950 border border-white/15 rounded-md px-2 py-1 text-xs text-white focus:outline-none focus:border-emerald-400"
                >
                  <option value="">Subir desde mi PC (bloques de 18 MB)</option>
                  {driveVideos.map((v) => (
                    <option key={v.path} value={v.path}>
                      {v.folder ? `${v.folder}/` : ''}{v.name} ({v.sizeMb} MB)
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-[11px] text-slate-400">
                  {driveLoading ? 'Buscando vídeos en Drive...' : '0 archivos .mp4/.mov/.webm encontrados.'}
                </span>
              )}
            </div>
          )}

          <label className="flex items-center justify-between gap-2 text-[11px] text-slate-300 cursor-pointer">
            <span>
              <strong>⚡ Prueba rápida (primeros 5 min):</strong> analiza en ~30s para comprobar precisión primero.
            </span>
            <input
              type="checkbox"
              checked={quickTestMode}
              onChange={(e) => setQuickTestMode(e.target.checked)}
              className="w-4 h-4 accent-cyan-400 shrink-0"
            />
          </label>

          {gpuHealthMsg && <div className="text-[11px] text-cyan-200 font-semibold">{gpuHealthMsg}</div>}
          {isGpuAnalyzing && (
            <div className="text-[11px] text-emerald-300 font-semibold">
              ⏳ {gpuMessage} ({gpuProgress}%)
            </div>
          )}
        </div>
      )}

      {/* Quick Teach Drawer: Etiquetar fotograma actual en 1 clic */}
      {showQuickTeach && (
        <div className="bg-slate-950/85 border border-amber-500/30 rounded-xl p-3 flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-amber-300 flex items-center gap-1.5">
              <GraduationCap className="w-4 h-4" />
              Etiquetado Rápido — Captura este instante para enseñarle a la IA:
            </span>
            <div className="flex items-center gap-1">
              {(['ZONA_1', 'ZONA_2', 'ZONA_3'] as PitchZone[]).map((z) => {
                const meta = PITCH_ZONES_CATALOG[z];
                return (
                  <button
                    key={z}
                    onClick={() => setSelectedZone(z)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-bold border transition-all ${
                      selectedZone === z
                        ? meta.bgClass
                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                    }`}
                  >
                    {meta.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          <input
            type="text"
            value={teachNote}
            onChange={(e) => setTeachNote(e.target.value)}
            placeholder="Nota táctica opcional (ej: 'Pase atrás muy corto que regala contraataque')..."
            className="w-full bg-slate-900 border border-slate-800 rounded-lg px-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-amber-400"
          />

          <div className="flex flex-wrap gap-1.5">
            {TACTICAL_ACTIONS_CATALOG.map((action) => (
              <button
                key={action.type}
                onClick={() => handleTeach(action.type)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all hover:scale-[1.02] ${action.badgeClass}`}
              >
                + {action.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
