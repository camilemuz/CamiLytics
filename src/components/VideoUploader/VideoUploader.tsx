import React, { useState, useEffect, useCallback } from 'react';
import {
  UploadCloud,
  Radio,
  X,
  FileVideo,
  Video,
  Camera,
  MonitorPlay,
  AlertTriangle,
  Sparkles,
  RotateCcw,
  RefreshCw,
  Circle,
  Cpu,
  Loader2,
} from 'lucide-react';
import { MatchEvent, MatchEventType, PitchZone } from '../../types/events';

interface VideoUploaderProps {
  isOpen: boolean;
  onClose: () => void;
  onVideoFileSelected: (file: File, objectUrl: string) => void;
  onGpuAnalysisComplete?: (events: MatchEvent[], warnings?: string[]) => void;
  onLiveStreamConnected: (
    stream: MediaStream,
    label: string,
    options?: { autoRecord?: boolean }
  ) => void;
  onRestoreDemo?: () => void;
}

function mapGpuEventType(raw: string): MatchEventType {
  const t = String(raw || '').toUpperCase();
  if (t === 'RECOVERY') return 'INTERCEPTION';
  if (t === 'TURNOVER') return 'TURNOVER_LOST';
  if (t === 'CORNER') return 'CORNER_KICK';
  if (t === 'PASS' || t === 'CROSS') return 'GOOD_CROSS';
  const valid: MatchEventType[] = [
    'BAD_PASS',
    'TURNOVER_LOST',
    'BAD_CROSS',
    'BAD_HEADER',
    'LONG_PASS',
    'GOOD_THROUGH_BALL',
    'GOOD_CROSS',
    'FOUL',
    'YELLOW_CARD',
    'RED_CARD',
    'GOAL',
    'SHOT_ON_TARGET',
    'SHOT_OFF_TARGET',
    'CORNER_KICK',
    'OFFSIDE',
    'INTERCEPTION',
    'KEY_PASS',
    'TACTICAL_GAP',
  ];
  return (valid.includes(t as MatchEventType) ? t : 'TACTICAL_GAP') as MatchEventType;
}

function mapGpuZone(raw?: string): PitchZone | undefined {
  if (!raw) return undefined;
  const z = raw.toLowerCase();
  if (z === 'inicio' || z === 'zona_1') return 'ZONA_1';
  if (z === 'media' || z === 'zona_2') return 'ZONA_2';
  if (z === 'finalizacion' || z === 'zona_3') return 'ZONA_3';
  return undefined;
}

function mapGpuEventsToMatchEvents(rawEvents: any[]): MatchEvent[] {
  return (rawEvents || []).map((ev, idx) => {
    const ts = Number(ev.timestamp || 0);
    const clipStart = ev.clipStart != null ? Number(ev.clipStart) : Math.max(0, ts - 3);
    const clipEnd = ev.clipEnd != null ? Number(ev.clipEnd) : ts + 5;
    const type = mapGpuEventType(ev.type);
    return {
      id: String(ev.id || `gpu_${Date.now()}_${idx}`),
      type,
      title: String(ev.title || `Evento IA (${type})`),
      description: String(ev.description || `Detectado por Servidor GPU (${ev.source || 'YOLO + Zonas'})`),
      timestamp: ts,
      duration: Math.max(4, Math.round(clipEnd - clipStart)),
      clipStart,
      clipEnd,
      team: ev.team === 'away' ? 'away' : 'home',
      primaryPlayerId: String(ev.primaryPlayerId || 'H1'),
      secondaryPlayerId: ev.secondaryPlayerId ? String(ev.secondaryPlayerId) : undefined,
      pitchPos: {
        x: Number(ev.pitchX ?? ev.pitchPos?.x ?? 52.5),
        y: Number(ev.pitchY ?? ev.pitchPos?.y ?? 34),
      },
      zone: mapGpuZone(ev.zone),
      severity: type === 'GOAL' || type === 'RED_CARD' ? 'critical' : type === 'TURNOVER_LOST' || type === 'FOUL' ? 'high' : 'medium',
      tags: ['GPU-IA', ev.zone ? String(ev.zone) : 'tactical'],
      aiConfidence: Number(ev.aiConfidence ?? 0.85),
      feedbackStatus: 'pending',
      source: 'video-ai',
    };
  });
}

type VideoQuality = '720p' | '1080p';

export const VideoUploader: React.FC<VideoUploaderProps> = ({
  isOpen,
  onClose,
  onVideoFileSelected,
  onGpuAnalysisComplete,
  onLiveStreamConnected,
  onRestoreDemo,
}) => {
  const [activeTab, setActiveTab] = useState<'upload' | 'live'>('upload');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);

  // Configuración opcional de análisis real en Servidor GPU (python_pipeline/api_server.py)
  const [enableGpuAnalysis, setEnableGpuAnalysis] = useState(false);
  const [gpuServerUrl, setGpuServerUrl] = useState<string>(
    () => localStorage.getItem('camilytics_gpu_url') || 'http://localhost:8000'
  );
  const [gpuApiToken, setGpuApiToken] = useState<string>(
    () => localStorage.getItem('camilytics_gpu_token') || ''
  );
  const [isAnalyzingGpu, setIsAnalyzingGpu] = useState(false);
  const [gpuProgress, setGpuProgress] = useState(0);
  const [gpuJobStatus, setGpuJobStatus] = useState<string | null>(null);

  // Selector de cámara real (celular trasera/frontal, USB, capturadora HDMI, DroidCam, OBS)
  const [cameras, setCameras] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('auto-rear');
  const [videoQuality, setVideoQuality] = useState<VideoQuality>('720p');
  const [autoRecord, setAutoRecord] = useState<boolean>(true);
  const [isRefreshingDevices, setIsRefreshingDevices] = useState<boolean>(false);

  const loadCameraDevices = useCallback(async (requestPermissionIfNeeded = false) => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    setIsRefreshingDevices(true);
    try {
      let devices = await navigator.mediaDevices.enumerateDevices();
      let videoInputs = devices.filter((d) => d.kind === 'videoinput');

      // Si los navegadores ocultan nombres de cámaras antes de dar permiso, pedimos permiso breve y cerramos
      const hasHiddenLabels = videoInputs.length > 0 && videoInputs.every((d) => !d.label);
      if (requestPermissionIfNeeded && hasHiddenLabels) {
        const tempStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        tempStream.getTracks().forEach((t) => t.stop());
        devices = await navigator.mediaDevices.enumerateDevices();
        videoInputs = devices.filter((d) => d.kind === 'videoinput');
      }

      setCameras(videoInputs);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudieron listar las cámaras.';
      setErrorMsg(msg);
    } finally {
      setIsRefreshingDevices(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && activeTab === 'live') {
      loadCameraDevices(false);
    }
  }, [isOpen, activeTab, loadCameraDevices]);

  if (!isOpen) return null;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isValidExtension = /\.(mp4|mov|webm|mkv|avi)$/i.test(file.name);
    if (!file.type.startsWith('video/') && !isValidExtension) {
      setErrorMsg(
        'Formato no soportado. Selecciona un archivo de vídeo válido (MP4, MOV, WebM).'
      );
      return;
    }

    setErrorMsg(null);
    const objectUrl = URL.createObjectURL(file);
    onVideoFileSelected(file, objectUrl);

    if (!enableGpuAnalysis) {
      onClose();
      return;
    }

    const baseUrl = gpuServerUrl.trim().replace(/\/+$/, '');
    if (!baseUrl) {
      setErrorMsg('Introduce la URL del servidor GPU (ej. http://localhost:8000). El vídeo ya quedó cargado en el reproductor.');
      return;
    }

    localStorage.setItem('camilytics_gpu_url', baseUrl);
    if (gpuApiToken.trim()) {
      localStorage.setItem('camilytics_gpu_token', gpuApiToken.trim());
    } else {
      localStorage.removeItem('camilytics_gpu_token');
    }

    setIsAnalyzingGpu(true);
    setGpuProgress(5);
    setGpuJobStatus('Subiendo vídeo al servidor GPU...');

    try {
      const formData = new FormData();
      formData.append('file', file);
      const headers: Record<string, string> = {};
      if (gpuApiToken.trim()) headers['X-API-Key'] = gpuApiToken.trim();

      const startRes = await fetch(`${baseUrl}/api/analyze`, {
        method: 'POST',
        headers,
        body: formData,
      });
      const startData = await startRes.json().catch(() => ({}));
      if (!startRes.ok || !startData.jobId) {
        throw new Error(startData.detail || `Error HTTP ${startRes.status} al iniciar análisis GPU.`);
      }

      const jobId = startData.jobId as string;
      let done = false;
      while (!done) {
        await new Promise((r) => setTimeout(r, 2000));
        const pollRes = await fetch(`${baseUrl}/api/jobs/${jobId}`, { headers });
        const job = await pollRes.json().catch(() => ({}));
        if (!pollRes.ok) {
          throw new Error(job.detail || `Error HTTP ${pollRes.status} consultando el estado.`);
        }
        setGpuProgress(Math.max(5, Math.min(100, Math.round((job.progress || 0) * 100))));
        setGpuJobStatus(job.message || 'Procesando en GPU...');

        if (job.status === 'done') {
          done = true;
          const mapped = mapGpuEventsToMatchEvents(job.result?.events || []);
          onGpuAnalysisComplete?.(mapped, job.result?.warnings);
          setIsAnalyzingGpu(false);
          onClose();
        } else if (job.status === 'error') {
          throw new Error(job.error || 'El motor GPU devolvió un error al procesar el vídeo.');
        }
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo conectar con el servidor GPU.';
      setErrorMsg(
        `No se pudo completar el análisis GPU (${msg}). El vídeo ya está cargado: puedes analizarlo manualmente o cerrar este modal.`
      );
      setIsAnalyzingGpu(false);
    }
  };

  const handleStartCamera = async () => {
    setErrorMsg(null);
    setIsConnecting(true);
    try {
      const resConstraints =
        videoQuality === '1080p'
          ? { width: { ideal: 1920 }, height: { ideal: 1080 } }
          : { width: { ideal: 1280 }, height: { ideal: 720 } };

      let videoConstraint: MediaTrackConstraints = { ...resConstraints };

      if (selectedDeviceId === 'auto-rear') {
        videoConstraint.facingMode = { ideal: 'environment' };
      } else if (selectedDeviceId === 'auto-front') {
        videoConstraint.facingMode = { ideal: 'user' };
      } else {
        videoConstraint.deviceId = { exact: selectedDeviceId };
      }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraint,
        audio: false,
      });

      const activeTrack = stream.getVideoTracks()[0];
      const camName = activeTrack?.label || 'Cámara en Vivo';

      onLiveStreamConnected(stream, `En Vivo: ${camName}`, { autoRecord });
      onClose();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No se pudo acceder a la cámara. Verifica los permisos del navegador.';
      setErrorMsg(`No se pudo iniciar la cámara: ${msg}`);
    } finally {
      setIsConnecting(false);
    }
  };

  const handleStartScreenCapture = async () => {
    setErrorMsg(null);
    setIsConnecting(true);
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30 } },
        audio: false,
      });
      onLiveStreamConnected(stream, 'En Vivo: Captura de Pantalla / Stream', { autoRecord });
      onClose();
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Captura cancelada por el usuario.';
      setErrorMsg(`No se pudo iniciar la captura de pantalla: ${msg}`);
    } finally {
      setIsConnecting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Modal de Subida de Vídeo y En Vivo"
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="glass-card rounded-3xl w-full max-w-2xl p-6 flex flex-col gap-5 relative overflow-hidden shadow-2xl max-h-[92vh] overflow-y-auto custom-scrollbar">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/camilytics-logo.jpg"
              alt="CamiLytics"
              className="w-10 h-10 rounded-xl object-cover ring-1 ring-cyan-400/35 shadow-md shrink-0"
            />
            <div>
              <h2 className="text-base font-extrabold text-white">
                Ingesta Real de Vídeo, Cámara & Celular En Vivo
              </h2>
              <p className="text-xs text-slate-400">
                Sube un partido o conecta tu celular / cámara HDMI / OBS y graba el partido automáticamente en tu biblioteca.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="grid grid-cols-2 gap-2 bg-slate-950/80 p-1 rounded-xl border border-slate-800">
          <button
            onClick={() => {
              setActiveTab('upload');
              setErrorMsg(null);
            }}
            className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all ${
              activeTab === 'upload'
                ? 'bg-emerald-500 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <UploadCloud className="w-4 h-4" />
            <span>Subir Vídeo de Partido</span>
          </button>

          <button
            onClick={() => {
              setActiveTab('live');
              setErrorMsg(null);
            }}
            className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all ${
              activeTab === 'live'
                ? 'bg-emerald-500 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Radio className="w-4 h-4 text-rose-500 animate-pulse" />
            <span>Cámara / Celular En Vivo</span>
          </button>
        </div>

        {errorMsg && (
          <div className="bg-rose-500/10 border border-rose-500/20 text-rose-300 p-3 rounded-xl text-xs flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <p>{errorMsg}</p>
          </div>
        )}

        {/* Tab 1: Archivo de Vídeo Real */}
        {activeTab === 'upload' && (
          <div className="flex flex-col gap-3">
            <label className="relative overflow-hidden border-2 border-dashed border-slate-700 hover:border-emerald-400 bg-slate-950/60 rounded-2xl p-9 flex flex-col items-center justify-center gap-4 cursor-pointer transition-all hover:bg-slate-900/40 group">
              <img
                src="/camilytics-logo.jpg"
                alt=""
                aria-hidden="true"
                className="absolute right-4 bottom-3 w-16 h-16 rounded-2xl object-cover opacity-15 pointer-events-none select-none"
              />
              <input
                type="file"
                accept="video/mp4,video/webm,video/quicktime,video/*"
                className="hidden"
                disabled={isAnalyzingGpu}
                onChange={handleFileUpload}
              />
              <div className="w-16 h-16 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-emerald-400 group-hover:scale-110 transition-transform shadow-lg group-hover:shadow-emerald-500/20 group-hover:border-emerald-500/30">
                <FileVideo className="w-8 h-8" />
              </div>
              <div className="text-center">
                <span className="text-sm font-bold text-slate-200 group-hover:text-emerald-400 transition-colors block mb-1.5">
                  Haz clic para cargar tu vídeo real (MP4, MOV, WebM)
                </span>
                <p className="text-xs text-slate-400 max-w-md mx-auto leading-relaxed">
                  Se carga al instante en el reproductor. Podrás escanear jugadas, guardar el partido completo en tu Biblioteca y entrenar la IA con tus correcciones.
                </p>
              </div>
            </label>

            {/* Pipeline IA Real en Servidor GPU (YOLO + ByteTrack + Zonas) */}
            <div className="bg-slate-950/75 border border-slate-800 rounded-2xl p-3.5 flex flex-col gap-2.5">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div className="flex items-center gap-2">
                  <Cpu className="w-4 h-4 text-cyan-400 shrink-0" />
                  <div>
                    <div className="text-xs font-bold text-slate-100">
                      ⚡ Analizar automáticamente en Servidor GPU (YOLO + Zonas)
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Envía el vídeo a tu servidor Python (`api_server.py`) para detectar jugadores, faltas, goles y pérdidas por zona.
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={enableGpuAnalysis}
                  disabled={isAnalyzingGpu}
                  onChange={(e) => setEnableGpuAnalysis(e.target.checked)}
                  className="w-4 h-4 accent-cyan-400 rounded"
                />
              </label>

              {enableGpuAnalysis && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-slate-800/80">
                  <div className="sm:col-span-2">
                    <label className="text-[11px] text-slate-400 font-semibold block mb-1">
                      URL del Servidor GPU
                    </label>
                    <input
                      type="text"
                      value={gpuServerUrl}
                      disabled={isAnalyzingGpu}
                      onChange={(e) => setGpuServerUrl(e.target.value)}
                      placeholder="http://localhost:8000"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-slate-400 font-semibold block mb-1">
                      API Key (opcional)
                    </label>
                    <input
                      type="password"
                      value={gpuApiToken}
                      disabled={isAnalyzingGpu}
                      onChange={(e) => setGpuApiToken(e.target.value)}
                      placeholder="X-API-Key"
                      className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-cyan-400"
                    />
                  </div>
                </div>
              )}

              {isAnalyzingGpu && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between text-xs text-cyan-300 font-semibold">
                    <span className="flex items-center gap-1.5">
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      {gpuJobStatus || 'Procesando...'}
                    </span>
                    <span className="font-mono">{gpuProgress}%</span>
                  </div>
                  <div className="h-2 bg-slate-900 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400 transition-all duration-300"
                      style={{ width: `${gpuProgress}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Tab 2: Selector de Cámara + Grabación Estilo Veo */}
        {activeTab === 'live' && (
          <div className="flex flex-col gap-4">
            {/* Selector de Cámara y Calidad */}
            <div className="bg-slate-950/75 border border-slate-800 rounded-2xl p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                  <Camera className="w-4 h-4 text-emerald-400" />
                  Configuración de Cámara / Celular
                </span>
                <button
                  type="button"
                  onClick={() => loadCameraDevices(true)}
                  disabled={isRefreshingDevices}
                  className="flex items-center gap-1 text-[11px] font-semibold text-cyan-400 hover:text-cyan-300"
                >
                  <RefreshCw className={`w-3 h-3 ${isRefreshingDevices ? 'animate-spin' : ''}`} />
                  Detectar cámaras conectadas
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="text-[11px] text-slate-400 font-semibold block mb-1">
                    Dispositivo de Vídeo (Celular, USB, Capturadora HDMI, OBS)
                  </label>
                  <select
                    value={selectedDeviceId}
                    onChange={(e) => setSelectedDeviceId(e.target.value)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-400"
                  >
                    <option value="auto-rear">Automático — Cámara Trasera (Celular / Campo)</option>
                    <option value="auto-front">Automático — Cámara Frontal / Webcam</option>
                    {cameras.map((cam, idx) => (
                      <option key={cam.deviceId} value={cam.deviceId}>
                        {cam.label || `Cámara conectada #${idx + 1}`}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="text-[11px] text-slate-400 font-semibold block mb-1">
                    Calidad de Vídeo
                  </label>
                  <select
                    value={videoQuality}
                    onChange={(e) => setVideoQuality(e.target.value as VideoQuality)}
                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-emerald-400"
                  >
                    <option value="720p">720p HD (Más fluido)</option>
                    <option value="1080p">1080p Full HD (Detalle)</option>
                  </select>
                </div>
              </div>

              {/* Opción de Grabación Automática Estilo Veo */}
              <label className="flex items-center justify-between gap-3 bg-slate-900/70 border border-slate-800 rounded-xl px-3 py-2.5 cursor-pointer">
                <div className="flex items-center gap-2">
                  <Circle className={`w-3.5 h-3.5 ${autoRecord ? 'text-rose-500 fill-rose-500 animate-pulse' : 'text-slate-500'}`} />
                  <div>
                    <div className="text-xs font-bold text-slate-100">
                      Grabar partido automáticamente (Estilo Veo)
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Guarda el vídeo completo junto a todos los clips IA en tu Biblioteca al finalizar.
                    </div>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={autoRecord}
                  onChange={(e) => setAutoRecord(e.target.checked)}
                  className="w-4 h-4 accent-emerald-500 rounded"
                />
              </label>
            </div>

            {/* Botones de Conexión */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                onClick={handleStartCamera}
                disabled={isConnecting}
                className="bg-slate-950/70 hover:bg-slate-900 border border-emerald-500/40 hover:border-emerald-400 rounded-2xl p-4 flex flex-col items-start gap-2.5 text-left transition-all group"
              >
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400 group-hover:scale-105 transition-transform">
                  <Camera className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white mb-0.5">
                    Iniciar Cámara Seleccionada
                  </h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Celular directo, DroidCam/Iriun, capturadora HDMI-USB o OBS Virtual Camera.
                  </p>
                </div>
                <span className="text-xs font-bold text-emerald-400 flex items-center gap-1 mt-auto">
                  <Sparkles className="w-3.5 h-3.5" /> Conectar Ahora →
                </span>
              </button>

              <button
                onClick={handleStartScreenCapture}
                disabled={isConnecting}
                className="bg-slate-950/70 hover:bg-slate-900 border border-slate-800 hover:border-cyan-500/50 rounded-2xl p-4 flex flex-col items-start gap-2.5 text-left transition-all group"
              >
                <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400 group-hover:scale-105 transition-transform">
                  <MonitorPlay className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white mb-0.5">
                    Capturar Transmisión / Pantalla
                  </h3>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Graba y analiza en vivo cualquier partido desde YouTube, TV o pestaña web.
                  </p>
                </div>
                <span className="text-xs font-bold text-cyan-400 flex items-center gap-1 mt-auto">
                  <Sparkles className="w-3.5 h-3.5" /> Capturar Pantalla →
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Footer */}
        {onRestoreDemo && (
          <div className="flex items-center justify-between pt-3 border-t border-slate-800 text-xs text-slate-400">
            <span>¿Solo quieres probar la interfaz con datos de ejemplo?</span>
            <button
              onClick={() => {
                onRestoreDemo();
                onClose();
              }}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold border border-slate-700"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Volver a Partido Demo
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
