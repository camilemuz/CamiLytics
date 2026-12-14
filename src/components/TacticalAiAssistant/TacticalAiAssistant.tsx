import React, { useState } from 'react';
import { MatchMetadata } from '../../types/match';
import { 
  Bot, 
  Sparkles, 
  AlertCircle, 
  CheckCircle2, 
  Lightbulb, 
  Send
} from 'lucide-react';

interface TacticalAiAssistantProps {
  match: MatchMetadata;
}

export const TacticalAiAssistant: React.FC<TacticalAiAssistantProps> = () => {
  const [messages, setMessages] = useState<{ role: 'ai' | 'user'; text: string; time: string }[]>([
    {
      role: 'ai',
      text: `¡Hola, Míster! He analizado los 90 minutos del partido mediante Visión por Computador. **Camilnet FC** ha dominado la posesión (57%) y generado un xG superior (2.34 vs 1.48). Sin embargo, he detectado 2 pérdidas críticas en salida de balón en el carril central que provocaron ocasiones claras del rival. ¿Qué aspecto táctico te gustaría profundizar?`,
      time: '19:45'
    }
  ]);
  const [inputQuery, setInputQuery] = useState('');

  const handleSendMessage = () => {
    if (!inputQuery.trim()) return;

    const newMsg = { role: 'user' as const, text: inputQuery, time: '19:46' };
    setMessages(prev => [...prev, newMsg]);
    setInputQuery('');

    // Respuesta inteligente contextual basada en el análisis táctico
    setTimeout(() => {
      let reply = '';
      const q = inputQuery.toLowerCase();

      if (q.includes('falta') || q.includes('foul')) {
        reply = `He detectado **9 faltas** cometidas por el equipo local y **13 por el rival**. El 70% de las faltas rivales fueron tácticas para cortar transiciones de Vinicius Jr. Recomiendo circular el balón con cambios de orientación rápidos para evitar que fijen el bloque defensivo.`;
      } else if (q.includes('defensa') || q.includes('presión')) {
        reply = `La línea defensiva de Camilnet FC se mantuvo a **54.2 metros** (bloque medio-alto). La presión tras pérdida tuvo una efectividad del 78%, recuperando el balón en menos de 5 segundos en 12 ocasiones.`;
      } else if (q.includes('mvp') || q.includes('jugador') || q.includes('vinicius') || q.includes('valverde')) {
        reply = `El jugador más destacado ha sido **Vinicius Jr. (Rating 9.6)** con 1 gol, 5 disparos, 34 sprints (>24 km/h) y 6 faltas provocadas. F. Valverde también fue clave con 12.4 km recorridos y 1 gol de tiro libre.`;
      } else {
        reply = `Basado en el tracking 2D y mapas de calor, el rival deja un espacio de 18 metros entre sus centrales y mediocentros. Si colocamos a Bellingham recibiendo a la espalda de Rodri, aumentaremos la probabilidad de remate en un 35%.`;
      }

      setMessages(prev => [...prev, { role: 'ai', text: reply, time: '19:46' }]);
    }, 600);
  };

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
              Asistente Táctico IA & Informes de Partido
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                PRO COACH
              </span>
            </h2>
            <p className="text-xs text-slate-400">
              Análisis automatizado de rendimiento, desajustes defensivos y recomendaciones tácticas.
            </p>
          </div>
        </div>
      </div>

      {/* AI Key Insights Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Card 1: Fortalezas */}
        <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-bold uppercase tracking-wider">
            <CheckCircle2 className="w-4 h-4" />
            <span>Fortalezas Detectadas</span>
          </div>
          <ul className="text-xs text-slate-300 space-y-1.5 list-disc list-inside">
            <li>Efectividad letal en transiciones por banda izquierda (xG 2.34).</li>
            <li>Presión alta exitosa recuperando 14 balones en campo rival.</li>
            <li>Superioridad física con 11.8 km promedio por jugador.</li>
          </ul>
        </div>

        {/* Card 2: Vulnerabilidades */}
        <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-rose-400 text-xs font-bold uppercase tracking-wider">
            <AlertCircle className="w-4 h-4" />
            <span>Vulnerabilidades Críticas</span>
          </div>
          <ul className="text-xs text-slate-300 space-y-1.5 list-disc list-inside">
            <li>Desajuste en la frontal del área ante tiros lejanos (gol de De Bruyne).</li>
            <li>Pérdidas en salida de balón bajo presión coordinada rival.</li>
            <li>Distancia excesiva (22m) entre mediocampo y delantera en minuto 60.</li>
          </ul>
        </div>

        {/* Card 3: Recomendaciones */}
        <div className="bg-slate-950/60 p-4 rounded-xl border border-slate-800 flex flex-col gap-2">
          <div className="flex items-center gap-2 text-yellow-400 text-xs font-bold uppercase tracking-wider">
            <Lightbulb className="w-4 h-4" />
            <span>Ajustes para el Próximo Partido</span>
          </div>
          <ul className="text-xs text-slate-300 space-y-1.5 list-disc list-inside">
            <li>Reducir el bloque defensivo a 48m para compactar el carril central.</li>
            <li>Doblar marcas en banda derecha sobre el extremo rival.</li>
            <li>Explotar el juego directo a la espalda de los laterales contrarios.</li>
          </ul>
        </div>
      </div>

      {/* Interactive AI Chat */}
      <div className="bg-slate-950/80 rounded-2xl border border-slate-800 flex flex-col h-[340px] overflow-hidden">
        {/* Chat Header */}
        <div className="p-3 bg-slate-900/60 border-b border-slate-800 flex items-center justify-between text-xs font-bold text-slate-300">
          <span className="flex items-center gap-1.5 text-emerald-400">
            <Sparkles className="w-3.5 h-3.5" />
            Chat con el Analista Táctico de IA
          </span>
          <span className="text-[10px] text-slate-500 font-mono">Modelo: CamiLytics-Coach-v2</span>
        </div>

        {/* Messages */}
        <div className="flex-1 p-4 overflow-y-auto space-y-3 custom-scrollbar" aria-live="polite">
          {messages.map((m, i) => (
            <div
              key={i}
              className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
            >
              <div
                className={`max-w-[85%] p-3 rounded-2xl text-xs leading-relaxed ${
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
        </div>

        {/* Input Bar */}
        <div className="p-2.5 border-t border-slate-800 flex items-center gap-2 bg-slate-900/40">
          <input
            type="text"
            aria-label="Mensaje para el asistente táctico"
            value={inputQuery}
            onChange={(e) => setInputQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
            placeholder="Pregunta a la IA sobre faltas, desajustes defensivos, jugadores o táctica..."
            className="flex-1 bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2 text-xs text-slate-200 placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition-colors"
          />
          <button
            onClick={handleSendMessage}
            className="p-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold shadow-md shadow-emerald-500/20 transition-all"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
