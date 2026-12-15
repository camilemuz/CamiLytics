import React, { useState } from 'react';
import { MatchMetadata } from '../../types/match';
import { PITCH_ZONES_CATALOG, TACTICAL_ACTIONS_CATALOG, getActionLabel } from '../../types/events';
import { AITrainingProfile, computeTrainingMetrics } from '../../engine/aiTrainingStore';
import {
  Bot,
  Sparkles,
  AlertCircle,
  CheckCircle2,
  Lightbulb,
  Send,
  Loader2,
} from 'lucide-react';

interface TacticalAiAssistantProps {
  match: MatchMetadata;
  trainingProfile?: AITrainingProfile;
}

export const TacticalAiAssistant: React.FC<TacticalAiAssistantProps> = ({
  match,
  trainingProfile,
}) => {
  const validEvents = match.events.filter((e) => e.feedbackStatus !== 'rejected');

  const zoneCounts = {
    ZONA_1: validEvents.filter((e) => e.zone === 'ZONA_1').length,
    ZONA_2: validEvents.filter((e) => e.zone === 'ZONA_2').length,
    ZONA_3: validEvents.filter((e) => e.zone === 'ZONA_3').length,
  };

  const actionCounts: Record<string, number> = {};
  for (const a of TACTICAL_ACTIONS_CATALOG) {
    actionCounts[a.label] = validEvents.filter((e) => e.type === a.type).length;
  }

  const [messages, setMessages] = useState<{ role: 'ai' | 'user'; text: string; time: string }[]>([
    {
      role: 'ai',
      text: `¡Hola, Míster! Estoy conectado al análisis real de **${match.title}**. Actualmente registro ${validEvents.length} eventos (Zona 1 Inicial: ${zoneCounts.ZONA_1}, Zona 2 Creación: ${zoneCounts.ZONA_2}, Zona 3 Finalización: ${zoneCounts.ZONA_3}). Pregúntame sobre pérdidas en Zona 1, efectividad de centros, habilitaciones o ajustes tácticos para el siguiente tiempo.`,
      time: new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }),
    },
  ]);
  const [inputQuery, setInputQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSendMessage = async () => {
    const trimmed = inputQuery.trim();
    if (!trimmed || isLoading) return;

    const nowTime = new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
    const newMsg = { role: 'user' as const, text: trimmed, time: nowTime };
    const nextHistory = [...messages, newMsg];
    setMessages(nextHistory);
    setInputQuery('');
    setIsLoading(true);

    try {
      const trainingStats = trainingProfile ? computeTrainingMetrics(trainingProfile) : undefined;
      const response = await fetch('/api/ai/coach-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: trimmed,
          history: messages,
          matchSummary: {
            title: match.title,
            homeTeam: {
              name: match.homeTeam.name,
              score: match.homeTeam.score,
              possessionPercent: match.homeTeam.possessionPercent,
              xG: match.homeTeam.expectedGoalsXG,
            },
            awayTeam: {
              name: match.awayTeam.name,
              score: match.awayTeam.score,
              possessionPercent: match.awayTeam.possessionPercent,
              xG: match.awayTeam.expectedGoalsXG,
            },
            eventsByZone: zoneCounts,
            tacticalActionsCount: actionCounts,
            recentEvents: validEvents.slice(-15).map((e) => ({
              timeSec: Math.round(e.timestamp),
              action: getActionLabel(e.type),
              zone: e.zone ? PITCH_ZONES_CATALOG[e.zone].label : 'Sin zona',
              title: e.title,
              description: e.description,
            })),
          },
          trainingStats,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Error al consultar al Asistente IA.');
      }

      setMessages((prev) => [
        ...prev,
        {
          role: 'ai',
          text: data.reply,
          time: new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Error de conexión con el servidor IA.';
      setMessages((prev) => [
        ...prev,
        {
          role: 'ai',
          text: `No se pudo obtener respuesta del servidor IA: ${errMsg}`,
          time: new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }),
        },
      ]);
    } finally {
      setIsLoading(false);
    }
  };

  const errorsCount =
    (actionCounts['Mal Pase'] || 0) +
    (actionCounts['Pérdida de Balón'] || 0) +
    (actionCounts['Mal Centro'] || 0) +
    (actionCounts['Mal Cabeceo'] || 0);

  const positivesCount =
    (actionCounts['Buena Habilitación'] || 0) +
    (actionCounts['Buen Centro'] || 0) +
    (actionCounts['Pase Largo'] || 0);

  return (
    <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-5 shadow-2xl flex flex-col gap-5">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-cyan-400 to-emerald-500 flex items-center justify-center text-slate-950 font-black shadow-lg shadow-emerald-500/20">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-white flex items-center gap-2">
              Asistente Táctico IA & Informes por Zonas
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                IA REAL ACTIVA
              </span>
            </h2>
            <p className="text-xs text-slate-400">
              Análisis basado en las 7 acciones técnicas detectadas y distribución en Zona 1 (Inicial), Zona 2 (Creación) y Zona 3 (Finalización).
            </p>
          </div>
        </div>
      </div>

      {/* Dynamic Insights Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-wider">
            <CheckCircle2 className="w-4 h-4" />
            <span>Acciones Positivas ({positivesCount})</span>
          </div>
          <ul className="text-xs text-slate-300 space-y-1.5 list-disc list-inside">
            <li>Buenas Habilitaciones: <strong>{actionCounts['Buena Habilitación'] || 0}</strong></li>
            <li>Buenos Centros: <strong>{actionCounts['Buen Centro'] || 0}</strong></li>
            <li>Pases Largos / Cambios de orientación: <strong>{actionCounts['Pase Largo'] || 0}</strong></li>
          </ul>
        </div>

        <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-rose-400 text-xs font-bold uppercase tracking-wider">
            <AlertCircle className="w-4 h-4" />
            <span>Errores Técnicos ({errorsCount})</span>
          </div>
          <ul className="text-xs text-slate-300 space-y-1.5 list-disc list-inside">
            <li>Malos Pases: <strong>{actionCounts['Mal Pase'] || 0}</strong> · Pérdidas: <strong>{actionCounts['Pérdida de Balón'] || 0}</strong></li>
            <li>Malos Centros: <strong>{actionCounts['Mal Centro'] || 0}</strong></li>
            <li>Malos Cabeceos: <strong>{actionCounts['Mal Cabeceo'] || 0}</strong></li>
          </ul>
        </div>

        <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-amber-400 text-xs font-bold uppercase tracking-wider">
            <Lightbulb className="w-4 h-4" />
            <span>Actividad por Zonas del Campo</span>
          </div>
          <ul className="text-xs text-slate-300 space-y-1.5 list-disc list-inside">
            <li><span className="text-sky-400 font-semibold">Zona 1 (Inicial):</span> {zoneCounts.ZONA_1} acciones</li>
            <li><span className="text-amber-400 font-semibold">Zona 2 (Creación):</span> {zoneCounts.ZONA_2} acciones</li>
            <li><span className="text-emerald-400 font-semibold">Zona 3 (Finalización):</span> {zoneCounts.ZONA_3} acciones</li>
          </ul>
        </div>
      </div>

      {/* Interactive AI Chat */}
      <div className="bg-slate-950/80 rounded-2xl border border-slate-800 flex flex-col h-[360px] overflow-hidden">
        <div className="p-3 bg-slate-900/60 border-b border-slate-800 flex items-center justify-between text-xs font-bold text-slate-300">
          <span className="flex items-center gap-1.5 text-emerald-400">
            <Sparkles className="w-3.5 h-3.5" />
            Chat Táctico en Directo con IA
          </span>
          <span className="text-[10px] text-slate-500 font-mono">
            Memoria entrenada: {trainingProfile?.examples.length ?? 0} ejemplos
          </span>
        </div>

        <div className="flex-1 p-4 overflow-y-auto space-y-3 custom-scrollbar" aria-live="polite">
          {messages.map((m, i) => (
            <div
              key={i}
              className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[85%] p-3 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-emerald-500 text-slate-950 font-medium rounded-tr-none'
                    : 'bg-slate-900 border border-slate-800 text-slate-200 rounded-tl-none'
                }`}
              >
                {m.text}
              </div>
              <span className="text-[9px] text-slate-500 font-mono mt-1 px-1">
                {m.time}
              </span>
            </div>
          ))}
          {isLoading && (
            <div className="flex items-center gap-2 text-xs text-emerald-400">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>Analizando datos del partido...</span>
            </div>
          )}
        </div>

        <div className="p-2.5 border-t border-slate-800 flex items-center gap-2 bg-slate-900/40">
          <input
            type="text"
            aria-label="Mensaje para el asistente táctico"
            value={inputQuery}
            onChange={(e) => setInputQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
            placeholder="Pregunta sobre errores en Zona 1, calidad de centros, habilitaciones o ajustes tácticos..."
            className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition-colors"
          />
          <button
            onClick={handleSendMessage}
            disabled={isLoading}
            className="p-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold shadow-md shadow-emerald-500/20 transition-all"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
