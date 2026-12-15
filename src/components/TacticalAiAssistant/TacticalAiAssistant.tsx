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
  currentTime?: number;
  getFrameSnapshot?: () => { imageBase64: string; timestamp: number } | undefined;
  compact?: boolean;
}

function renderInlineFormatting(text: string): React.ReactNode[] {
  const cleaned = text.replace(/\*{3,}/g, '**');
  const tokens = cleaned.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g);
  return tokens.map((tok, idx) => {
    if (tok.startsWith('**') && tok.endsWith('**') && tok.length > 4) {
      return (
        <strong key={idx} className="text-white font-semibold">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith('*') && tok.endsWith('*') && tok.length > 2) {
      return (
        <span key={idx} className="text-emerald-300 font-medium">
          {tok.slice(1, -1)}
        </span>
      );
    }
    return tok.replace(/\*/g, '');
  });
}

const FormattedMessage: React.FC<{ text: string }> = ({ text }) => {
  const lines = text.split('\n');
  return (
    <div className="space-y-1.5 text-[13px] leading-relaxed text-zinc-200">
      {lines.map((raw, idx) => {
        const line = raw.trim();
        if (!line) return <div key={idx} className="h-1" />;

        // Bullet line (- ... or • ...)
        if (/^[-•]\s+/.test(line)) {
          const body = line.replace(/^[-•]\s+/, '');
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 mt-2 shrink-0" />
              <div className="flex-1">{renderInlineFormatting(body)}</div>
            </div>
          );
        }

        // Section heading (e.g. ***Qué veo ahora**: or **Diagnóstico táctico**:)
        const plain = line.replace(/\*/g, '').trim();
        if (plain.endsWith(':') && plain.length <= 60) {
          return (
            <div
              key={idx}
              className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 pt-2 first:pt-0 border-b border-white/5 pb-1"
            >
              {plain.slice(0, -1)}
            </div>
          );
        }

        return <p key={idx}>{renderInlineFormatting(line)}</p>;
      })}
    </div>
  );
};

const GEMINI_KEY_STORAGE = 'camilytics_gemini_api_key';
const GEMINI_MODEL = 'gemini-3.5-flash-lite';

const COACH_SYSTEM_PROMPT = `Eres el Analista Táctico Principal de CamiLytics AI, un experto de élite en fútbol (nivel staff técnico de Champions League).
Hablas en español, claro y directo, como un asistente de vídeo-análisis profesional.
Recibes: (1) un FOTOGRAMA del vídeo en el momento actual, (2) los datos objetivos del partido (eventos detectados por IA, zonas, posesión, xG).
Reglas:
- Si hay imagen, describe lo que REALMENTE ves: posiciones, bloques, líneas, espacios, presión, quién tiene el balón. No inventes lo que no se ve; si algo no es visible, dilo.
- Cruza lo que ves con los datos del partido (recuperaciones/pérdidas por zona, eventos recientes).
- Estructura: **Qué veo ahora** → **Diagnóstico táctico** → **Qué haría el entrenador** (2-3 acciones concretas).
- Usa viñetas cortas y negritas. Máximo 220 palabras salvo que pidan más detalle.`;

async function askGemini(
  apiKey: string,
  question: string,
  history: { role: 'ai' | 'user'; text: string }[],
  context: string,
  frame?: { imageBase64: string; timestamp: number }
): Promise<string> {
  const parts: Record<string, unknown>[] = [{ text: `${context}\n\nPREGUNTA DEL USUARIO: ${question}` }];
  if (frame) {
    parts.push({
      inline_data: { mime_type: 'image/jpeg', data: frame.imageBase64.replace(/^data:image\/jpeg;base64,/, '') },
    });
  }
  const contents = [
    ...history.slice(-6).map((m) => ({
      role: m.role === 'ai' ? 'model' : 'user',
      parts: [{ text: m.text }],
    })),
    { role: 'user', parts },
  ];

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: COACH_SYSTEM_PROMPT }] },
        contents,
        generationConfig: { temperature: 0.4, maxOutputTokens: 900 },
      }),
    }
  );
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg: string = data?.error?.message || `HTTP ${res.status}`;
    if (res.status === 400 && /API key/i.test(msg)) throw new Error('La clave de Gemini no es válida. Revisa que la copiaste completa.');
    if (res.status === 403) throw new Error('La clave de Gemini no tiene permiso. Genera una nueva en Google AI Studio.');
    if (res.status === 429) throw new Error('Se alcanzó el límite gratuito de Gemini. Espera 1 minuto e inténtalo de nuevo.');
    throw new Error(msg);
  }
  const text = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text || '').join('');
  if (!text) throw new Error('Gemini no devolvió respuesta. Intenta reformular la pregunta.');
  return text;
}

export const TacticalAiAssistant: React.FC<TacticalAiAssistantProps> = ({
  match,
  trainingProfile,
  currentTime = 0,
  getFrameSnapshot,
  compact = false,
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
  const [apiKey, setApiKey] = useState<string>(() => localStorage.getItem(GEMINI_KEY_STORAGE) || '');
  const [keyDraft, setKeyDraft] = useState('');
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [includeFrame, setIncludeFrame] = useState(true);

  const saveKey = () => {
    const k = keyDraft.trim();
    if (k.length < 20) {
      setErrorBanner('La clave parece incompleta. Debe empezar con "AIza..." y tener unos 39 caracteres.');
      return;
    }
    localStorage.setItem(GEMINI_KEY_STORAGE, k);
    setApiKey(k);
    setKeyDraft('');
    setErrorBanner(null);
  };

  const removeKey = () => {
    localStorage.removeItem(GEMINI_KEY_STORAGE);
    setApiKey('');
  };

  const buildContext = (frameTime?: number) => {
    const recent = validEvents
      .slice(-20)
      .map((e) => `- ${Math.round(e.timestamp)}s | ${getActionLabel(e.type)} | ${e.zone ? PITCH_ZONES_CATALOG[e.zone].label : 'Sin zona'} | ${e.title}`)
      .join('\n');
    return `PARTIDO: ${match.title}
MARCADOR: ${match.homeTeam.name} ${match.homeTeam.score} - ${match.awayTeam.score} ${match.awayTeam.name}
POSESIÓN: ${match.homeTeam.possessionPercent}% vs ${match.awayTeam.possessionPercent}% | xG: ${match.homeTeam.expectedGoalsXG} vs ${match.awayTeam.expectedGoalsXG} | Tiros: ${match.homeTeam.totalShots} vs ${match.awayTeam.totalShots}
EVENTOS POR ZONA: Zona 1 inicial=${zoneCounts.ZONA_1}, Zona 2 creación=${zoneCounts.ZONA_2}, Zona 3 finalización=${zoneCounts.ZONA_3}
ACCIONES: ${Object.entries(actionCounts).filter(([, n]) => n > 0).map(([k, n]) => `${k}=${n}`).join(', ') || 'ninguna'}
EVENTOS RECIENTES:
${recent || '(sin eventos)'}
MOMENTO DEL VÍDEO: ${Math.round(frameTime ?? currentTime)}s${frameTime === undefined ? '' : ' (fotograma adjunto)'}`;
  };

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
      if (apiKey) {
        const frame = includeFrame ? getFrameSnapshot?.() : undefined;
        const reply = await askGemini(apiKey, trimmed, messages, buildContext(frame?.timestamp), frame);
        setErrorBanner(null);
        setMessages((prev) => [...prev, { role: 'ai', text: reply, time: nowTime }]);
        setIsLoading(false);
        return;
      }
      throw new Error('NO_KEY');
    } catch (geminiErr) {
      const msg = geminiErr instanceof Error ? geminiErr.message : 'Error desconocido';
      if (msg !== 'NO_KEY') setErrorBanner(msg);
      else setErrorBanner('Estás usando el modo básico. Conecta tu clave de Gemini (gratis) para que la IA vea el vídeo y responda cualquier pregunta.');
    }

    try {
      throw new Error('LOCAL');
    } catch {
      const lower = trimmed.toLowerCase();
      let reply = '';
      if (lower.includes('zona') || lower.includes('recupera') || lower.includes('pérdid') || lower.includes('perdid')) {
        reply = `📊 **Análisis Zonal de ${match.title}:**\n• **Zona 1 (Inicio):** ${zoneCounts.ZONA_1} eventos registrados.\n• **Zona 2 (Media):** ${zoneCounts.ZONA_2} eventos (zona clave de recuperación).\n• **Zona 3 (Finalización):** ${zoneCounts.ZONA_3} eventos.\n\n💡 *Recomendación:* Reforzar la presión tras pérdida en Zona 2 para evitar transiciones rápidas del rival.`;
      } else if (lower.includes('resumen') || lower.includes('partido') || lower.includes('marcador')) {
        reply = `⚽ **Resumen Táctico — ${match.title}:**\n• **${match.homeTeam.name}:** ${match.homeTeam.score} goles | ${match.homeTeam.possessionPercent}% posesión | ${match.homeTeam.expectedGoalsXG} xG.\n• **${match.awayTeam.name}:** ${match.awayTeam.score} goles | ${match.awayTeam.possessionPercent}% posesión | ${match.awayTeam.expectedGoalsXG} xG.\n• **Total eventos IA:** ${validEvents.length} acciones detectadas.`;
      } else {
        reply = `🤖 **Análisis IA (${validEvents.length} eventos en ${match.title}):**\n• Posesión: **${match.homeTeam.possessionPercent}%** vs **${match.awayTeam.possessionPercent}%**\n• Tiros totales: **${match.homeTeam.totalShots}** vs **${match.awayTeam.totalShots}**\n• Distribución zonal: Zona 1 (${zoneCounts.ZONA_1}), Zona 2 (${zoneCounts.ZONA_2}), Zona 3 (${zoneCounts.ZONA_3}).\n\nPregúntame por *recuperaciones por zona*, *pérdidas en finalización*, *resumen del partido* o *ajustes tácticos*.`;
      }
      setMessages((prev) => [
        ...prev,
        { role: 'ai', text: reply, time: nowTime },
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

  const chatPanel = (
    <div
      className={`bg-[#111622] rounded-xl border border-white/10 flex flex-col overflow-hidden shadow-lg ${
        compact ? 'h-[560px]' : 'h-[540px]'
      }`}
    >
        <div className="p-3 bg-slate-900/60 border-b border-slate-800 flex items-center justify-between text-sm font-bold text-slate-300">
          <span className="flex items-center gap-1.5 text-emerald-400">
            <Sparkles className="w-4 h-4" />
            Coach IA — {apiKey ? 'Gemini conectado (ve el vídeo)' : 'Modo básico'}
          </span>
          {apiKey ? (
            <button onClick={removeKey} className="text-[11px] text-slate-400 hover:text-rose-400 underline">
              Desconectar
            </button>
          ) : (
            <span className="text-[11px] text-amber-400 font-semibold">Sin conectar</span>
          )}
        </div>

        {!apiKey && (
          <div className="p-3 bg-amber-500/10 border-b border-amber-500/30 text-xs text-amber-100 space-y-2">
            <p className="font-semibold">
              🔑 Para que la IA vea el vídeo y responda cualquier pregunta, pega tu clave gratuita de Gemini:
            </p>
            <ol className="list-decimal ml-4 text-[11px] text-amber-200/90 space-y-0.5">
              <li>
                Entra a{' '}
                <a className="underline text-cyan-300" href="https://aistudio.google.com/apikey" target="_blank" rel="noreferrer">
                  aistudio.google.com/apikey
                </a>
              </li>
              <li>Pulsa “Create API key” y cópiala.</li>
              <li>Pégala aquí abajo. Se guarda solo en tu navegador.</li>
            </ol>
            <div className="flex gap-2">
              <input
                type="password"
                value={keyDraft}
                onChange={(e) => setKeyDraft(e.target.value)}
                placeholder="AIza..."
                aria-label="Clave de API de Gemini"
                className="flex-1 bg-slate-950 border border-amber-500/40 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
              />
              <button onClick={saveKey} className="px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-sm font-bold">
                Conectar
              </button>
            </div>
          </div>
        )}

        {errorBanner && (
          <div role="alert" className="px-3 py-2 bg-rose-500/15 border-b border-rose-500/40 text-xs text-rose-200 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
            <span>
              <strong className="text-rose-300">No se pudo usar Gemini: </strong>
              {errorBanner}
            </span>
          </div>
        )}

        <div className="flex-1 p-4 overflow-y-auto space-y-3 custom-scrollbar" aria-live="polite">
          {messages.map((m, i) => (
            <div
              key={i}
              className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[92%] p-3.5 rounded-2xl leading-relaxed ${
                  m.role === 'user'
                    ? 'bg-emerald-500 text-slate-950 text-xs sm:text-sm font-semibold rounded-tr-none'
                    : 'bg-[#0B0F17] border border-white/10 text-zinc-100 rounded-tl-none'
                }`}
              >
                {m.role === 'ai' ? <FormattedMessage text={m.text} /> : m.text}
              </div>
              <span className="text-[10px] text-slate-500 font-mono mt-1 px-1">
                {m.time}
              </span>
            </div>
          ))}
          {isLoading && (
            <div className="flex items-center gap-2 text-sm text-emerald-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{apiKey && includeFrame ? 'Analizando el fotograma del vídeo...' : 'Analizando datos del partido...'}</span>
            </div>
          )}
        </div>

        <div className="px-2.5 pt-2 flex flex-wrap gap-1.5 border-t border-slate-800 bg-slate-900/40">
          {[
            '¿Qué está pasando en esta jugada?',
            '¿Cómo está el bloque defensivo?',
            '¿Qué espacios hay para atacar?',
            'Dame 3 ajustes para el próximo tiempo',
          ].map((q) => (
            <button
              key={q}
              onClick={() => setInputQuery(q)}
              className="text-[11px] px-2 py-1 rounded-full bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-700"
            >
              {q}
            </button>
          ))}
          <label className="ml-auto flex items-center gap-1 text-[11px] text-slate-400 cursor-pointer">
            <input type="checkbox" checked={includeFrame} onChange={(e) => setIncludeFrame(e.target.checked)} />
            Enviar fotograma del vídeo
          </label>
        </div>

        <div className="p-2.5 flex items-center gap-2 bg-slate-900/40">
          <input
            type="text"
            aria-label="Mensaje para el asistente táctico"
            value={inputQuery}
            onChange={(e) => setInputQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
            placeholder="Pregúntale lo que quieras sobre el vídeo..."
            className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition-colors"
          />
          <button
            onClick={handleSendMessage}
            disabled={isLoading}
            aria-label="Enviar mensaje"
            className="p-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-bold shadow-md shadow-emerald-500/20 transition-all"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
  );

  if (compact) return chatPanel;

  return (
    <div className="bg-[#111622] border border-white/10 rounded-2xl p-5 shadow-2xl flex flex-col gap-5">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-white/10 pb-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-gradient-to-br from-emerald-400 to-cyan-500 flex items-center justify-center text-slate-950 font-black shadow-lg shadow-emerald-500/20">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-extrabold text-white flex items-center gap-2">
              Asistente Táctico IA & Informes por Zonas
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                IA REAL ACTIVA
              </span>
            </h2>
            <p className="text-xs text-zinc-400">
              Análisis basado en las acciones técnicas detectadas y distribución en Zona 1 (Inicial), Zona 2 (Creación) y Zona 3 (Finalización).
            </p>
          </div>
        </div>
      </div>

      {/* Dynamic Insights Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#0B0F17] p-4 rounded-xl border border-white/10 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-wider">
            <CheckCircle2 className="w-4 h-4" />
            <span>Acciones Positivas ({positivesCount})</span>
          </div>
          <ul className="text-xs text-zinc-300 space-y-1.5 list-disc list-inside">
            <li>Buenas Habilitaciones: <strong>{actionCounts['Buena Habilitación'] || 0}</strong></li>
            <li>Buenos Centros: <strong>{actionCounts['Buen Centro'] || 0}</strong></li>
            <li>Pases Largos / Cambios de orientación: <strong>{actionCounts['Pase Largo'] || 0}</strong></li>
          </ul>
        </div>

        <div className="bg-[#0B0F17] p-4 rounded-xl border border-white/10 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-rose-400 text-xs font-bold uppercase tracking-wider">
            <AlertCircle className="w-4 h-4" />
            <span>Errores Técnicos ({errorsCount})</span>
          </div>
          <ul className="text-xs text-zinc-300 space-y-1.5 list-disc list-inside">
            <li>Malos Pases: <strong>{actionCounts['Mal Pase'] || 0}</strong> · Pérdidas: <strong>{actionCounts['Pérdida de Balón'] || 0}</strong></li>
            <li>Malos Centros: <strong>{actionCounts['Mal Centro'] || 0}</strong></li>
            <li>Malos Cabeceos: <strong>{actionCounts['Mal Cabeceo'] || 0}</strong></li>
          </ul>
        </div>

        <div className="bg-[#0B0F17] p-4 rounded-xl border border-white/10 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-amber-400 text-xs font-bold uppercase tracking-wider">
            <Lightbulb className="w-4 h-4" />
            <span>Actividad por Zonas del Campo</span>
          </div>
          <ul className="text-xs text-zinc-300 space-y-1.5 list-disc list-inside">
            <li><span className="text-sky-400 font-semibold">Zona 1 (Inicial):</span> {zoneCounts.ZONA_1} acciones</li>
            <li><span className="text-amber-400 font-semibold">Zona 2 (Creación):</span> {zoneCounts.ZONA_2} acciones</li>
            <li><span className="text-emerald-400 font-semibold">Zona 3 (Finalización):</span> {zoneCounts.ZONA_3} acciones</li>
          </ul>
        </div>
      </div>

      {chatPanel}
    </div>
  );
};
