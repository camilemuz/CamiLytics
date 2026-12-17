import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Cpu,
  ExternalLink,
  FastForward,
  HardDrive,
  Pause,
  Play,
  Rewind,
  Sparkles,
  Volume2,
  VolumeX,
  Wifi,
  X,
} from 'lucide-react';
import { AttackDirection } from '../../types/events';
import { DriveVideoItem, listDriveVideos } from '../../engine/gpuAnalysisService';

export const COLAB_NOTEBOOK_URL =
  'https://colab.research.google.com/github/camilemuz/CamiLytics/blob/main/python_pipeline/CamiLytics_GPU_Colab.ipynb';

export interface MatchSetupValues {
  homeName: string;
  homeColor: string;
  awayName: string;
  awayColor: string;
  attackDirection: AttackDirection;
  gpuServerUrl?: string;
  driveVideoPath?: string;
  maxSeconds?: number;
  startGpuAnalysis?: boolean;
}

interface MatchSetupModalProps {
  isOpen: boolean;
  initial: MatchSetupValues;
  sourceLabel: string;
  videoUrl?: string | null;
  liveStream?: MediaStream | null;
  canRunGpu?: boolean;
  onConfirm: (values: MatchSetupValues) => void;
  onSkip: () => void;
}

const COLOR_PRESETS = [
  { name: 'Rojo', hex: '#DC2626' },
  { name: 'Azul', hex: '#2563EB' },
  { name: 'Celeste', hex: '#38BDF8' },
  { name: 'Blanco', hex: '#F8FAFC' },
  { name: 'Negro', hex: '#111827' },
  { name: 'Verde', hex: '#16A34A' },
  { name: 'Amarillo', hex: '#FACC15' },
  { name: 'Naranja', hex: '#EA580C' },
  { name: 'Rojinegro', hex: '#7F1D1D' },
  { name: 'Morado', hex: '#7C3AED' },
];

function formatPreviewTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const m = Math.floor(seconds / 60);
  const s = Math.floor(seconds % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function guessTeamsFromFilename(sourceLabel: string): { home?: string; away?: string } {
  const clean = sourceLabel
    .replace(/^vídeo\s*"?/i, '')
    .replace(/"$/g, '')
    .replace(/\.(mp4|mov|webm|mkv|avi)$/i, '')
    .replace(/\b20\d{2}[-_]\d{2}[-_]\d{2}\b/g, '')
    .replace(/[-_]+/g, ' ')
    .trim();

  const match = clean.match(/(.+?)\s+vs\.?\s+(.+)/i);
  if (!match) return {};

  const prettify = (raw: string) =>
    raw
      .replace(/^(primera\s+[a-z]|sub\s*\d+|division\s+\w+|partido)\s+/i, '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map((w) => (w.length <= 2 ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
      .join(' ');

  const home = prettify(match[1]);
  const away = prettify(match[2]);
  return {
    home: home.length >= 2 ? home : undefined,
    away: away.length >= 2 ? away : undefined,
  };
}

const ColorPicker: React.FC<{ value: string; onChange: (hex: string) => void; label: string }> = ({
  value,
  onChange,
  label,
}) => (
  <div>
    <span className="text-[11px] font-semibold text-zinc-400 block mb-1.5">{label}</span>
    <div className="flex flex-wrap items-center gap-1.5">
      {COLOR_PRESETS.map((c) => (
        <button
          key={c.hex}
          type="button"
          title={c.name}
          aria-label={`Color ${c.name}`}
          onClick={() => onChange(c.hex)}
          className={`w-7 h-7 rounded-full border-2 transition-transform hover:scale-110 ${
            value.toLowerCase() === c.hex.toLowerCase() ? 'border-white scale-110' : 'border-white/20'
          }`}
          style={{ backgroundColor: c.hex }}
        />
      ))}
      <label
        className="relative w-7 h-7 rounded-full border-2 border-dashed border-white/40 flex items-center justify-center text-[10px] text-zinc-300 cursor-pointer overflow-hidden"
        title="Otro color"
      >
        +
        <input
          type="color"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="absolute inset-0 opacity-0 cursor-pointer"
        />
      </label>
    </div>
  </div>
);

function getSavedGpuUrl(): string {
  const saved = (localStorage.getItem('camilytics_gpu_url') || '').trim();
  if (
    saved &&
    /^http:\/\/(localhost|127\.0\.0\.1)/i.test(saved) &&
    typeof window !== 'undefined' &&
    window.location.hostname !== 'localhost' &&
    window.location.hostname !== '127.0.0.1'
  ) {
    return '';
  }
  return saved;
}

export const MatchSetupModal: React.FC<MatchSetupModalProps> = ({
  isOpen,
  initial,
  sourceLabel,
  videoUrl,
  liveStream,
  canRunGpu = true,
  onConfirm,
  onSkip,
}) => {
  const [values, setValues] = useState<MatchSetupValues>(initial);
  const [gpuUrl, setGpuUrl] = useState<string>(() => getSavedGpuUrl());
  const [driveVideos, setDriveVideos] = useState<DriveVideoItem[]>([]);
  const [driveMounted, setDriveMounted] = useState<boolean>(false);
  const [driveLoading, setDriveLoading] = useState<boolean>(false);
  const [selectedDrivePath, setSelectedDrivePath] = useState<string>('');
  const [quickTestMode, setQuickTestMode] = useState<boolean>(false);
  const [gpuStatus, setGpuStatus] = useState<{
    state: 'idle' | 'checking' | 'ok' | 'error';
    text: string;
  }>({ state: 'idle', text: '' });

  // Mini reproductor de vista previa dentro del modal
  const previewVideoRef = useRef<HTMLVideoElement | null>(null);
  const [previewPlaying, setPreviewPlaying] = useState<boolean>(false);
  const [previewMuted, setPreviewMuted] = useState<boolean>(true);
  const [previewTime, setPreviewTime] = useState<number>(0);
  const [previewDuration, setPreviewDuration] = useState<number>(0);

  // Solo inicializar el formulario al ABRIR el modal (evita sobrescribir mientras el usuario escribe)
  const wasOpenRef = useRef<boolean>(false);
  useEffect(() => {
    if (isOpen && !wasOpenRef.current) {
      const guessed = guessTeamsFromFilename(sourceLabel);
      const isDefaultHome =
        !initial.homeName ||
        initial.homeName === 'Camilnet FC Pro' ||
        initial.homeName === 'Mi Equipo';
      const isDefaultAway =
        !initial.awayName ||
        initial.awayName === 'Red Star Analytics' ||
        initial.awayName === 'Equipo Rival';

      setValues({
        ...initial,
        homeName: isDefaultHome && guessed.home ? guessed.home : initial.homeName,
        awayName: isDefaultAway && guessed.away ? guessed.away : initial.awayName,
      });
      setGpuUrl(getSavedGpuUrl());
      setGpuStatus({ state: 'idle', text: '' });
      setPreviewPlaying(false);
      setPreviewTime(0);
    }
    wasOpenRef.current = isOpen;
  }, [isOpen, initial, sourceLabel]);

  // Conectar liveStream al preview si estamos en modo En Vivo
  useEffect(() => {
    const vid = previewVideoRef.current;
    if (!isOpen || !vid) return;
    if (liveStream && !videoUrl) {
      vid.srcObject = liveStream;
      vid.muted = true;
      vid.play().then(() => setPreviewPlaying(true)).catch(() => {});
      return () => {
        vid.srcObject = null;
      };
    }
  }, [isOpen, liveStream, videoUrl]);

  if (!isOpen) return null;

  const canConfirm = values.homeName.trim().length > 0 && values.awayName.trim().length > 0;

  const togglePreviewPlay = () => {
    const vid = previewVideoRef.current;
    if (!vid) return;
    if (vid.paused) {
      vid.play().then(() => setPreviewPlaying(true)).catch(() => {});
    } else {
      vid.pause();
      setPreviewPlaying(false);
    }
  };

  const jumpPreview = (deltaSeconds: number) => {
    const vid = previewVideoRef.current;
    if (!vid) return;
    const maxDur = Number.isFinite(vid.duration) ? vid.duration : previewDuration;
    const target = Math.max(0, Math.min(maxDur || 0, vid.currentTime + deltaSeconds));
    vid.currentTime = target;
    setPreviewTime(target);
  };

  const handleCheckGpu = async () => {
    const clean = gpuUrl.trim().replace(/\/+$/, '');
    if (!clean) {
      setGpuStatus({ state: 'error', text: 'Pega primero la URL de Google Colab (ej. https://xxxx.trycloudflare.com).' });
      return;
    }
    localStorage.setItem('camilytics_gpu_url', clean);
    setGpuStatus({ state: 'checking', text: 'Probando conexión con GPU...' });
    try {
      const res = await fetch(`${clean}/health`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const gpuLabel = data.gpuName || (data.gpu ? 'NVIDIA GPU activa' : 'CPU (sin CUDA)');
      const driveSuffix = data.driveMounted ? ' · 📂 Google Drive conectado' : '';
      setDriveMounted(Boolean(data.driveMounted));
      setGpuStatus({
        state: 'ok',
        text: `Conectado v${data.version || '2'}: ${gpuLabel}${data.vramGb ? ` (${data.vramGb} GB VRAM)` : ''}${driveSuffix}`,
      });
      if (data.driveMounted) {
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
      setGpuStatus({
        state: 'error',
        text: 'No responde todavía. Verifica que la Celda 4 de Google Colab diga "LISTO Y VERIFICADO".',
      });
      setDriveVideos([]);
    }
  };

  const submit = (startGpuAnalysis: boolean) => {
    const cleanGpu = gpuUrl.trim().replace(/\/+$/, '');
    if (cleanGpu) {
      localStorage.setItem('camilytics_gpu_url', cleanGpu);
    }
    onConfirm({
      ...values,
      homeName: values.homeName.trim(),
      awayName: values.awayName.trim(),
      gpuServerUrl: cleanGpu || undefined,
      driveVideoPath: selectedDrivePath || undefined,
      maxSeconds: quickTestMode ? 300 : undefined,
      startGpuAnalysis: startGpuAnalysis && Boolean(cleanGpu),
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Configurar equipos del partido"
      className="fixed inset-0 z-[60] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-3 sm:p-4"
    >
      <div className="w-full max-w-2xl bg-[#111622] border border-white/10 rounded-2xl p-4 sm:p-6 shadow-2xl max-h-[94vh] overflow-y-auto flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3 shrink-0">
          <div>
            <h2 className="text-lg font-extrabold text-white">Antes de analizar, cuéntame del partido</h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Mira el vídeo abajo para confirmar de qué lado empieza tu equipo y sus colores ({sourceLabel}).
            </p>
          </div>
          <button
            type="button"
            onClick={onSkip}
            aria-label="Omitir"
            className="p-1.5 rounded-lg bg-white/5 text-zinc-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Vista previa interactiva del vídeo para ver dónde empieza el equipo */}
        {(videoUrl || liveStream) && (
          <div className="shrink-0 rounded-xl border border-white/15 bg-black overflow-hidden shadow-lg">
            <div className="relative h-48 sm:h-60 w-full bg-black flex items-center justify-center">
              <video
                ref={previewVideoRef}
                src={videoUrl || undefined}
                muted={previewMuted}
                playsInline
                preload="auto"
                onLoadedMetadata={(e) => {
                  const vid = e.currentTarget;
                  if (Number.isFinite(vid.duration) && vid.duration > 0) {
                    setPreviewDuration(vid.duration);
                    const initialSeek = vid.duration > 120 ? 30 : Math.min(3, vid.duration * 0.1);
                    vid.currentTime = initialSeek;
                    setPreviewTime(initialSeek);
                  }
                }}
                onTimeUpdate={(e) => setPreviewTime(e.currentTarget.currentTime)}
                onPlay={() => setPreviewPlaying(true)}
                onPause={() => setPreviewPlaying(false)}
                className="w-full h-full object-contain bg-black"
              />
              {/* Indicadores Izquierda / Derecha sobre la vista previa */}
              <div className="pointer-events-none absolute top-2 left-2 px-2 py-0.5 rounded bg-black/75 border border-white/20 text-[10px] font-bold text-white">
                ← LADO IZQUIERDO
              </div>
              <div className="pointer-events-none absolute top-2 right-2 px-2 py-0.5 rounded bg-black/75 border border-white/20 text-[10px] font-bold text-white">
                LADO DERECHO →
              </div>
              <div className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 px-2.5 py-0.5 rounded-full bg-emerald-500/90 text-slate-950 text-[10px] font-extrabold shadow whitespace-nowrap">
                {values.attackDirection === 'left-to-right'
                  ? `${values.homeName || 'Mi equipo'} empieza a la IZQUIERDA y ataca →`
                  : `${values.homeName || 'Mi equipo'} empieza a la DERECHA y ataca ←`}
              </div>
            </div>

            {videoUrl && (
              <div className="px-3 py-2 bg-[#0B0F17] border-t border-white/10 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={togglePreviewPlay}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 text-xs font-bold flex items-center gap-1 hover:bg-emerald-500/30"
                >
                  {previewPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  {previewPlaying ? 'Pausar' : 'Ver'}
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMuted((m) => !m)}
                  title={previewMuted ? 'Activar sonido' : 'Silenciar'}
                  className="p-1.5 rounded-lg bg-white/5 border border-white/10 text-zinc-300 hover:text-white"
                >
                  {previewMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5 text-emerald-400" />}
                </button>
                <button
                  type="button"
                  onClick={() => jumpPreview(-30)}
                  className="px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-zinc-300 text-[11px] font-semibold hover:text-white flex items-center gap-1"
                >
                  <Rewind className="w-3 h-3" /> -30s
                </button>
                <button
                  type="button"
                  onClick={() => jumpPreview(30)}
                  className="px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-zinc-300 text-[11px] font-semibold hover:text-white flex items-center gap-1"
                >
                  +30s <FastForward className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => jumpPreview(120)}
                  className="px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-zinc-300 text-[11px] font-semibold hover:text-white"
                >
                  +2 min
                </button>
                <input
                  type="range"
                  min={0}
                  max={previewDuration || 1}
                  step={0.5}
                  value={Math.min(previewTime, previewDuration || 1)}
                  onChange={(e) => {
                    const next = Number(e.target.value);
                    if (previewVideoRef.current) previewVideoRef.current.currentTime = next;
                    setPreviewTime(next);
                  }}
                  aria-label="Adelantar vista previa del vídeo"
                  className="flex-1 min-w-[100px] accent-emerald-400 cursor-pointer"
                />
                <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                  {formatPreviewTime(previewTime)} / {formatPreviewTime(previewDuration)}
                </span>
              </div>
            )}
          </div>
        )}

        {/* Equipos y colores en 2 columnas en desktop */}
        <div className="shrink-0 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5 flex flex-col gap-3">
            <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">Mi equipo</span>
            <input
              type="text"
              value={values.homeName}
              onChange={(e) => setValues((v) => ({ ...v, homeName: e.target.value }))}
              placeholder="Ej. MC Emprender"
              aria-label="Nombre de mi equipo"
              className="w-full bg-[#0B0F17] border border-white/15 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-400"
            />
            <ColorPicker
              label="Color de camiseta de mi equipo"
              value={values.homeColor}
              onChange={(hex) => setValues((v) => ({ ...v, homeColor: hex }))}
            />
          </div>

          <div className="rounded-xl border border-rose-500/30 bg-rose-500/5 p-3.5 flex flex-col gap-3">
            <span className="text-xs font-bold uppercase tracking-wider text-rose-300">Equipo rival</span>
            <input
              type="text"
              value={values.awayName}
              onChange={(e) => setValues((v) => ({ ...v, awayName: e.target.value }))}
              placeholder="Ej. New Star"
              aria-label="Nombre del equipo rival"
              className="w-full bg-[#0B0F17] border border-white/15 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-rose-400"
            />
            <ColorPicker
              label="Color de camiseta del rival"
              value={values.awayColor}
              onChange={(hex) => setValues((v) => ({ ...v, awayColor: hex }))}
            />
          </div>
        </div>

        {/* Dirección de ataque */}
        <div className="shrink-0 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
          <div>
            <div className="text-xs font-bold text-white">¿Hacia dónde ataca mi equipo (1er tiempo)?</div>
            <div className="text-[11px] text-zinc-400">
              En el 2º tiempo la IA detecta automáticamente el cambio de lado.
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              setValues((v) => ({
                ...v,
                attackDirection: v.attackDirection === 'left-to-right' ? 'right-to-left' : 'left-to-right',
              }))
            }
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs font-bold whitespace-nowrap hover:bg-amber-500/25"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            {values.attackDirection === 'left-to-right' ? 'Izquierda → Derecha' : 'Derecha → Izquierda'}
          </button>
        </div>

        {/* Conexión directa con GPU Gratis (Google Colab) */}
        {canRunGpu && (
          <div className="shrink-0 rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-3.5 flex flex-col gap-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Cpu className="w-4 h-4 text-cyan-400 shrink-0" />
                <div>
                  <div className="text-xs font-bold text-white">
                    Motor GPU Gratis — Google Colab (Radar 2D + Jugadores + Dorsales + Goles)
                  </div>
                  <div className="text-[11px] text-zinc-400">
                    Abre Colab en 1 clic, dale a Ejecutar y pega aquí la URL que termina en <code className="text-cyan-300">.trycloudflare.com</code>.
                  </div>
                </div>
              </div>
              <a
                href={COLAB_NOTEBOOK_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-cyan-200 hover:bg-cyan-500/30 text-xs font-bold whitespace-nowrap"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Abrir Colab GPU Gratis
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="url"
                value={gpuUrl}
                onChange={(e) => {
                  setGpuUrl(e.target.value);
                  setGpuStatus({ state: 'idle', text: '' });
                }}
                placeholder="https://tu-tunel.trycloudflare.com (opcional)"
                aria-label="URL del servidor GPU de Google Colab"
                className="flex-1 bg-[#0B0F17] border border-white/15 rounded-lg px-3 py-2 text-xs text-white focus:outline-none focus:border-cyan-400"
              />
              <button
                type="button"
                onClick={handleCheckGpu}
                disabled={gpuStatus.state === 'checking'}
                className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white flex items-center justify-center gap-1.5 whitespace-nowrap"
              >
                <Wifi className="w-3.5 h-3.5 text-cyan-300" />
                {gpuStatus.state === 'checking' ? 'Probando...' : 'Probar GPU'}
              </button>
            </div>

            {gpuStatus.text && (
              <div
                className={`text-[11px] font-semibold px-2.5 py-1.5 rounded-lg ${
                  gpuStatus.state === 'ok'
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : gpuStatus.state === 'error'
                    ? 'bg-rose-500/15 text-rose-300 border border-rose-500/30'
                    : 'bg-cyan-500/10 text-cyan-200'
                }`}
              >
                {gpuStatus.state === 'ok' ? '🟢 ' : gpuStatus.state === 'error' ? '⚠️ ' : '⏳ '}
                {gpuStatus.text}
              </div>
            )}

            {/* Selector instantáneo desde Google Drive (SIEMPRE visible cuando Drive está conectado) */}
            {driveMounted && (
              <div className="rounded-lg bg-[#0B0F17] border border-emerald-500/35 p-2.5 flex flex-col gap-1.5">
                <label className="text-[11px] font-bold text-emerald-300 flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5">
                    <HardDrive className="w-3.5 h-3.5" />
                    Google Drive (Mi Unidad y Computadoras — 0 seg de subida):
                  </span>
                  <span className="text-[10px] font-mono text-emerald-200/80">
                    {driveLoading ? 'Buscando vídeos...' : `${driveVideos.length} encontrados`}
                  </span>
                </label>
                {driveVideos.length > 0 ? (
                  <select
                    value={selectedDrivePath}
                    onChange={(e) => setSelectedDrivePath(e.target.value)}
                    className="w-full bg-slate-900 border border-white/15 rounded-lg px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-emerald-400"
                  >
                    <option value="">Subir desde mi PC (en bloques de 18 MB)</option>
                    {driveVideos.map((v) => (
                      <option key={v.path} value={v.path}>
                        📂 {v.folder ? `${v.folder}/` : ''}{v.name} ({v.sizeMb} MB)
                      </option>
                    ))}
                  </select>
                ) : (
                  <p className="text-[11px] text-zinc-400">
                    {driveLoading
                      ? 'Escaneando carpetas de Mi Unidad y Computadoras...'
                      : 'No se encontraron archivos .mp4/.mov/.webm en Mi Unidad ni en Computadoras de este Google Drive.'}
                  </p>
                )}
              </div>
            )}

            {/* Opción de Prueba Rápida (5 min) vs Partido Completo */}
            <label className="flex items-center justify-between gap-2 text-[11px] text-zinc-300 cursor-pointer pt-0.5">
              <span>
                <strong>⚡ Prueba rápida (primeros 5 min):</strong> ideal para ver resultados en ~30 segundos antes de analizar el partido entero.
              </span>
              <input
                type="checkbox"
                checked={quickTestMode}
                onChange={(e) => setQuickTestMode(e.target.checked)}
                className="w-4 h-4 accent-cyan-400 shrink-0"
              />
            </label>
          </div>
        )}

        <div className="shrink-0 flex flex-col-reverse sm:flex-row gap-2 sm:justify-end pt-1">
          <button
            type="button"
            onClick={onSkip}
            className="px-4 py-2.5 rounded-lg text-sm font-semibold text-zinc-300 hover:text-white bg-white/5 border border-white/10"
          >
            Omitir por ahora
          </button>
          <button
            type="button"
            disabled={!canConfirm}
            onClick={() => submit(false)}
            className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-bold text-white bg-white/10 hover:bg-white/15 border border-white/15 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Check className="w-4 h-4 text-emerald-400" />
            Guardar configuración
          </button>
          {canRunGpu && gpuUrl.trim().length > 0 && (
            <button
              type="button"
              disabled={!canConfirm}
              onClick={() => submit(true)}
              className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold text-slate-950 bg-gradient-to-r from-cyan-400 to-emerald-400 hover:from-cyan-300 hover:to-emerald-300 disabled:opacity-40 disabled:cursor-not-allowed shadow-lg shadow-emerald-500/20"
            >
              <Cpu className="w-4 h-4" />
              Guardar y Analizar en GPU
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
