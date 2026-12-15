import React from 'react';
import { X, Keyboard } from 'lucide-react';
import { TACTICAL_ACTIONS_CATALOG } from '../../types/events';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ShortcutsModal: React.FC<ShortcutsModalProps> = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <Keyboard className="w-5 h-5 text-cyan-400" />
            <div>
              <h2 className="text-base font-extrabold text-white">
                Atajos de Teclado Pro (Analista)
              </h2>
              <p className="text-xs text-slate-400">
                Etiqueta acciones, zonas y pizarra sin soltar el teclado.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {/* Reproducción & Zonas */}
          <div className="space-y-3">
            <h3 className="text-[11px] uppercase tracking-wider font-extrabold text-emerald-400">
              Reproducción y Zonas
            </h3>
            <div className="space-y-1.5">
              {[
                ['Espacio', 'Reproducir / Pausar'],
                ['← / →', 'Retroceder / Avanzar 0.2s'],
                ['Shift + ← / →', 'Saltar ±5 segundos'],
                ['Q', 'Activar Zona 1 (Inicial)'],
                ['W', 'Activar Zona 2 (Creación)'],
                ['E', 'Activar Zona 3 (Finalización)'],
                ['H', 'Abrir Entretiempo Express'],
                ['?', 'Mostrar / Ocultar atajos'],
              ].map(([key, desc]) => (
                <div
                  key={key}
                  className="flex items-center justify-between bg-slate-950/70 px-3 py-1.5 rounded-lg border border-slate-800"
                >
                  <span className="text-slate-300">{desc}</span>
                  <kbd className="px-2 py-0.5 rounded bg-slate-800 text-cyan-300 font-mono font-bold border border-slate-700">
                    {key}
                  </kbd>
                </div>
              ))}
            </div>

            <h3 className="text-[11px] uppercase tracking-wider font-extrabold text-amber-400 pt-2">
              Telestrator (Pizarra)
            </h3>
            <div className="space-y-1.5">
              {[
                ['V', 'Cursor / Selección'],
                ['A', 'Flecha Táctica'],
                ['S', 'Spotlight Jugador'],
                ['D', 'Distancia en Metros'],
                ['P', 'Lápiz Mano Alzada'],
                ['Z', 'Zona Rectangular'],
                ['Ctrl + Z', 'Deshacer trazo'],
              ].map(([key, desc]) => (
                <div
                  key={key}
                  className="flex items-center justify-between bg-slate-950/70 px-3 py-1.5 rounded-lg border border-slate-800"
                >
                  <span className="text-slate-300">{desc}</span>
                  <kbd className="px-2 py-0.5 rounded bg-slate-800 text-amber-300 font-mono font-bold border border-slate-700">
                    {key}
                  </kbd>
                </div>
              ))}
            </div>
          </div>

          {/* 7 Acciones Tácticas Instantáneas */}
          <div className="space-y-3">
            <h3 className="text-[11px] uppercase tracking-wider font-extrabold text-cyan-400">
              Etiquetado Instantáneo (Teclas 1 – 7)
            </h3>
            <p className="text-[11px] text-slate-400 leading-relaxed">
              Pulsa un número mientras ves el vídeo o en vivo para crear el clip al instante en la Zona activa y guardarlo en la memoria de la IA:
            </p>
            <div className="space-y-1.5">
              {TACTICAL_ACTIONS_CATALOG.map((action, idx) => (
                <div
                  key={action.type}
                  className="flex items-center justify-between bg-slate-950/70 px-3 py-2 rounded-lg border border-slate-800"
                >
                  <span className="font-bold text-slate-100">{action.label}</span>
                  <kbd className="px-2.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono font-extrabold border border-emerald-500/30">
                    {idx + 1}
                  </kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
