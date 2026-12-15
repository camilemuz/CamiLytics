import React, { useEffect, useMemo, useState } from 'react';
import {
  HalftimeReportData,
  MatchEvent,
  PITCH_ZONES_CATALOG,
  PitchZone,
  getActionLabel,
} from '../../types/events';
import { MatchMetadata } from '../../types/match';
import {
  X,
  Zap,
  AlertTriangle,
  CheckCircle2,
  Play,
  Loader2,
  RefreshCw,
  Copy,
  Check,
  ShieldAlert,
  TrendingUp,
  Sparkles,
} from 'lucide-react';

interface HalftimeExpressModalProps {
  isOpen: boolean;
  onClose: () => void;
  match: MatchMetadata;
  onPlayClip: (event: MatchEvent) => void;
}

const ERROR_TYPES = new Set(['BAD_PASS', 'TURNOVER_LOST', 'BAD_CROSS', 'BAD_HEADER']);
const POSITIVE_TYPES = new Set(['LONG_PASS', 'GOOD_THROUGH_BALL', 'GOOD_CROSS', 'GOAL', 'KEY_PASS']);

function buildLocalFallbackReport(events: MatchEvent[]): HalftimeReportData {
  const active = events.filter((e) => e.feedbackStatus !== 'rejected');
  const byZone: Record<PitchZone, { errors: MatchEvent[]; positives: MatchEvent[] }> = {
    ZONA_1: { errors: [], positives: [] },
    ZONA_2: { errors: [], positives: [] },
    ZONA_3: { errors: [], positives: [] },
  };

  for (const e of active) {
    const z: PitchZone = e.zone || 'ZONA_2';
    if (ERROR_TYPES.has(e.type)) byZone[z].errors.push(e);
    if (POSITIVE_TYPES.has(e.type)) byZone[z].positives.push(e);
  }

  const alerts: HalftimeReportData['criticalAlerts'] = [];

  if (byZone.ZONA_1.errors.length > 0) {
    alerts.push({
      title: `${byZone.ZONA_1.errors.length} error(es) de salida en Zona 1 (Inicial)`,
      zone: 'ZONA_1',
      detail: 'Riesgo alto de transición rival cerca de portería propia. Evitar pases divididos por carril central.',
      severity: 'critical',
    });
  }
  if (byZone.ZONA_2.errors.length > 0) {
    alerts.push({
      title: `${byZone.ZONA_2.errors.length} pérdida(s) o imprecisión en Zona 2 (Creación)`,
      zone: 'ZONA_2',
      detail: 'Falta línea de pase interior y perfil orientado al recibir de espaldas en mediocampo.',
      severity: 'high',
    });
  }
  if (byZone.ZONA_3.errors.length > 0) {
    alerts.push({
      title: `${byZone.ZONA_3.errors.length} centro(s)/remate(s) impreciso(s) en Zona 3`,
      zone: 'ZONA_3',
      detail: 'Mejorar timing de llegada al primer/segundo palo antes de lanzar el centro desde banda.',
      severity: 'high',
    });
  }

  if (alerts.length === 0) {
    alerts.push({
      title: 'Sin alertas críticas graves registradas aún',
      zone: 'ZONA_2',
      detail: 'Sigue escaneando el partido o etiqueta jugadas con los atajos 1-7 para enriquecer el informe.',
      severity: 'high',
    });
  }

  const totalPos = byZone.ZONA_1.positives.length + byZone.ZONA_2.positives.length + byZone.ZONA_3.positives.length;
  const recommendedClipIds = [
    ...byZone.ZONA_1.errors.slice(0, 2),
    ...byZone.ZONA_3.errors.slice(0, 1),
    ...byZone.ZONA_3.positives.slice(0, 1),
  ]
    .slice(0, 4)
    .map((e) => e.id);

  return {
    headline:
      byZone.ZONA_1.errors.length >= 2
        ? 'Prioridad vestuario: asegurar salida limpia en Zona 1 y castigar espacios en Zona 3.'
        : 'Control competitivo: ajustar precisión en último pase y aprovechar ventajas por banda.',
    criticalAlerts: alerts.slice(0, 3),
    adjustments: [
      {
        title: 'Salida con tercer hombre en Zona 1',
        action: 'Descender un pivote entre centrales para ofrecer ángulo limpio y evitar pérdidas bajo presión.',
      },
      {
        title: 'Velocidad de circulación en Zona 2',
        action: 'Máximo 2 toques en zona de creación para atraer presión y lanzar pase largo al lado débil.',
      },
      {
        title: 'Ocupación de área en Zona 3',
        action: 'Garantizar 3 rematadores (primer palo, punto penal y rechazo) antes de ejecutar centros.',
      },
    ],
    strengths:
      totalPos > 0
        ? [
            `${totalPos} acción(es) ofensiva(s) positiva(s) registrada(s) entre habilitaciones, centros buenos y pases largos.`,
            'Capacidad real de progresar hacia Zona 3 cuando el equipo supera la primera línea.',
          ]
        : ['Orden estructural base listo para ajustar en el segundo tiempo según los clips seleccionados.'],
    recommendedClipIds:
      recommendedClipIds.length > 0 ? recommendedClipIds : active.slice(0, 4).map((e) => e.id),
    generatedAt: new Date().toISOString(),
    source: 'local',
  };
}

export const HalftimeExpressModal: React.FC<HalftimeExpressModalProps> = ({
  isOpen,
  onClose,
  match,
  onPlayClip,
}) => {
  const [report, setReport] = useState<HalftimeReportData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  const activeEvents = useMemo(
    () => match.events.filter((e) => e.feedbackStatus !== 'rejected'),
    [match.events]
  );

  const zoneStats = useMemo(() => {
    const zones: PitchZone[] = ['ZONA_1', 'ZONA_2', 'ZONA_3'];
    return zones.map((z) => {
      const list = activeEvents.filter((e) => (e.zone || 'ZONA_2') === z);
      const errors = list.filter((e) => ERROR_TYPES.has(e.type)).length;
      const positives = list.filter((e) => POSITIVE_TYPES.has(e.type)).length;
      return { zone: z, total: list.length, errors, positives };
    });
  }, [activeEvents]);

  const generateReport = async () => {
    setIsLoading(true);
    try {
      const backendUrl = import.meta.env.VITE_BACKEND_URL || 'https://camilytics.onrender.com';
      const response = await fetch(`${backendUrl}/api/ai/halftime-report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          matchTitle: match.title,
          homeTeam: match.homeTeam.name,
          awayTeam: match.awayTeam.name,
          events: activeEvents.map((e) => ({
            id: e.id,
            type: e.type,
            title: e.title,
            zone: e.zone || 'ZONA_2',
            timestamp: e.timestamp,
            description: e.description,
            primaryPlayerName: e.primaryPlayerName,
            primaryPlayerNumber: e.primaryPlayerNumber,
          })),
        }),
      });
      if (!response.ok) throw new Error('Error generando reporte IA');
      const data: HalftimeReportData = await response.json();
      setReport(data);
    } catch {
      setReport(buildLocalFallbackReport(activeEvents));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      generateReport();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const recommendedClips = (report?.recommendedClipIds || [])
    .map((id) => activeEvents.find((e) => e.id === id))
    .filter((e): e is MatchEvent => Boolean(e));

  const clipsToShow =
    recommendedClips.length > 0 ? recommendedClips : activeEvents.slice(0, 4);

  const formatTime = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  };

  const handleCopyBrief = () => {
    if (!report) return;
    const text = [
      `⚡ ENTRETIEMPO EXPRESS — ${match.title}`,
      `${report.headline}`,
      '',
      '🚨 ALERTAS CRÍTICAS:',
      ...report.criticalAlerts.map(
        (a, i) => `${i + 1}. [${PITCH_ZONES_CATALOG[a.zone].shortLabel}] ${a.title}: ${a.detail}`
      ),
      '',
      '🎯 AJUSTES PARA EL 2DO TIEMPO:',
      ...report.adjustments.map((adj, i) => `${i + 1}. ${adj.title}: ${adj.action}`),
      '',
      '✅ FORTALEZAS:',
      ...report.strengths.map((s) => `• ${s}`),
    ].join('\n');

    navigator.clipboard?.writeText(text).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-3 md:p-6">
      <div className="bg-slate-900 border border-amber-500/35 rounded-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl shadow-amber-500/10">
        {/* Header Vestuario */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800 bg-gradient-to-r from-amber-500/10 via-slate-900 to-emerald-500/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-slate-950 flex items-center justify-center shadow-lg shadow-amber-500/25">
              <Zap className="w-5 h-5 fill-current" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-extrabold text-white">
                  Entretiempo Express · Charla de Vestuario
                </h2>
                {report && (
                  <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                    {report.source === 'ai' ? 'Generado con IA' : 'Análisis Instantáneo Offline'}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-400">
                {match.title} · {activeEvents.length} acciones analizadas en Zona 1, Zona 2 y Zona 3
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyBrief}
              disabled={!report}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold border border-slate-700 transition-all"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copiado' : 'Copiar Charla'}</span>
            </button>
            <button
              onClick={generateReport}
              disabled={isLoading}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 text-xs font-bold border border-amber-500/30 transition-all"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Actualizar</span>
            </button>
            <button
              onClick={onClose}
              className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 custom-scrollbar">
          {/* Balance por Zonas 1 / 2 / 3 */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {zoneStats.map((zs) => {
              const meta = PITCH_ZONES_CATALOG[zs.zone];
              return (
                <div
                  key={zs.zone}
                  className="bg-slate-950/75 border border-slate-800 rounded-xl p-3.5 flex flex-col gap-2"
                >
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-extrabold px-2 py-0.5 rounded border ${meta.bgClass}`}>
                      {meta.label}
                    </span>
                    <span className="text-xs font-mono text-slate-400">{zs.total} jugadas</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-center">
                    <div className="bg-rose-500/10 border border-rose-500/20 rounded-lg py-1.5">
                      <div className="text-xl font-black text-rose-400 font-mono">{zs.errors}</div>
                      <div className="text-[10px] uppercase font-bold text-rose-300/80">Errores</div>
                    </div>
                    <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-lg py-1.5">
                      <div className="text-xl font-black text-emerald-400 font-mono">{zs.positives}</div>
                      <div className="text-[10px] uppercase font-bold text-emerald-300/80">Positivas</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {isLoading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-300">
              <Loader2 className="w-8 h-8 text-amber-400 animate-spin" />
              <p className="text-sm font-bold">
                Sintetizando alertas críticas, ajustes y clips clave para el vestuario...
              </p>
            </div>
          ) : (
            report && (
              <>
                {/* Titular Ejecutivo */}
                <div className="bg-gradient-to-r from-amber-500/15 via-slate-950 to-cyan-500/10 border border-amber-500/30 rounded-xl p-4 flex items-start gap-3">
                  <Sparkles className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                  <div>
                    <div className="text-[11px] uppercase tracking-wider font-extrabold text-amber-400">
                      Mensaje Principal del Entretiempo
                    </div>
                    <p className="text-base font-extrabold text-white mt-0.5">{report.headline}</p>
                  </div>
                </div>

                {/* Alertas + Ajustes */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                  {/* 3 Alertas Críticas */}
                  <div className="bg-slate-950/70 border border-rose-500/25 rounded-xl p-4 flex flex-col gap-3">
                    <h3 className="text-xs uppercase tracking-wider font-extrabold text-rose-400 flex items-center gap-1.5">
                      <ShieldAlert className="w-4 h-4" />
                      3 Alertas Críticas del 1er Tiempo
                    </h3>
                    <div className="space-y-2.5">
                      {report.criticalAlerts.map((alert, idx) => (
                        <div
                          key={idx}
                          className="p-3 rounded-xl bg-rose-950/30 border border-rose-500/20 flex flex-col gap-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-rose-100 flex items-center gap-1.5">
                              <AlertTriangle className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                              {alert.title}
                            </span>
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${
                                PITCH_ZONES_CATALOG[alert.zone]?.bgClass ||
                                PITCH_ZONES_CATALOG.ZONA_2.bgClass
                              }`}
                            >
                              {PITCH_ZONES_CATALOG[alert.zone]?.shortLabel || alert.zone}
                            </span>
                          </div>
                          <p className="text-xs text-slate-300 leading-relaxed">{alert.detail}</p>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* 3 Ajustes + Fortalezas */}
                  <div className="flex flex-col gap-4">
                    <div className="bg-slate-950/70 border border-emerald-500/25 rounded-xl p-4 flex flex-col gap-3">
                      <h3 className="text-xs uppercase tracking-wider font-extrabold text-emerald-400 flex items-center gap-1.5">
                        <TrendingUp className="w-4 h-4" />
                        Ajustes Tácticos para el 2do Tiempo
                      </h3>
                      <div className="space-y-2.5">
                        {report.adjustments.map((adj, idx) => (
                          <div
                            key={idx}
                            className="p-3 rounded-xl bg-emerald-950/25 border border-emerald-500/20"
                          >
                            <div className="text-xs font-extrabold text-emerald-200">
                              {idx + 1}. {adj.title}
                            </div>
                            <p className="text-xs text-slate-300 mt-1 leading-relaxed">{adj.action}</p>
                          </div>
                        ))}
                      </div>
                    </div>

                    {report.strengths.length > 0 && (
                      <div className="bg-slate-950/70 border border-cyan-500/20 rounded-xl p-4 flex flex-col gap-2">
                        <h3 className="text-xs uppercase tracking-wider font-extrabold text-cyan-400 flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4" />
                          Lo que SÍ está funcionando
                        </h3>
                        <ul className="space-y-1.5">
                          {report.strengths.map((st, idx) => (
                            <li key={idx} className="text-xs text-slate-200 flex items-start gap-2">
                              <span className="text-cyan-400 font-bold">•</span>
                              <span>{st}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                </div>

                {/* Clips Clave para Mostrar en el Vestuario */}
                <div className="bg-slate-950/70 border border-slate-800 rounded-xl p-4 flex flex-col gap-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs uppercase tracking-wider font-extrabold text-slate-200">
                      Clips Clave para Proyectar en el Vestuario (1 clic)
                    </h3>
                    <span className="text-[11px] text-slate-400">
                      Haz clic para saltar directo a la jugada con sus dibujos
                    </span>
                  </div>

                  {clipsToShow.length === 0 ? (
                    <p className="text-xs text-slate-500 py-3">
                      Todavía no hay clips detectados. Usa el escáner IA o etiqueta jugadas con 1-7.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      {clipsToShow.map((clip) => (
                        <button
                          key={clip.id}
                          onClick={() => {
                            onPlayClip(clip);
                            onClose();
                          }}
                          className="text-left p-3 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700/80 hover:border-emerald-500 transition-all flex flex-col gap-2 group"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-mono font-bold text-amber-400">
                              {formatTime(clip.timestamp)}
                            </span>
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold group-hover:bg-emerald-500 group-hover:text-slate-950 transition-all">
                              <Play className="w-2.5 h-2.5 fill-current" />
                              Mostrar
                            </span>
                          </div>
                          <div className="text-xs font-extrabold text-white line-clamp-2">
                            {clip.title || getActionLabel(clip.type)}
                          </div>
                          {clip.zone && (
                            <span
                              className={`text-[10px] font-bold px-1.5 py-0.5 rounded border w-fit ${
                                PITCH_ZONES_CATALOG[clip.zone].bgClass
                              }`}
                            >
                              {PITCH_ZONES_CATALOG[clip.zone].shortLabel}
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )
          )}
        </div>
      </div>
    </div>
  );
};
