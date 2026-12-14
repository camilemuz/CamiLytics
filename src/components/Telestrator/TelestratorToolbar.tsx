import React from 'react';
import { 
  MousePointer, 
  MoveRight, 
  Sun, 
  Pencil, 
  Ruler, 
  Square, 
  Circle, 
  Type, 
  RotateCcw, 
  Trash2, 
  Camera, 
  Eye, 
  EyeOff 
} from 'lucide-react';
import { TelestratorTool } from '../../types/telestrator';

interface TelestratorToolbarProps {
  currentTool: TelestratorTool;
  setCurrentTool: (tool: TelestratorTool) => void;
  currentColor: string;
  setCurrentColor: (color: string) => void;
  strokeWidth: number;
  setStrokeWidth: (width: number) => void;
  onUndo: () => void;
  onClear: () => void;
  onSnapshot: () => void;
  showAIBoxes: boolean;
  setShowAIBoxes: (show: boolean) => void;
  showSpeedTags: boolean;
  setShowSpeedTags: (show: boolean) => void;
}

const COLOR_PALETTE = [
  { name: 'Cyan Neón', value: '#00F5D4' },
  { name: 'Rojo Alerta', value: '#FF4B4B' },
  { name: 'Amarillo Táctico', value: '#FFD166' },
  { name: 'Verde Campo', value: '#06D6A0' },
  { name: 'Blanco Puro', value: '#FFFFFF' }
];

export const TelestratorToolbar: React.FC<TelestratorToolbarProps> = ({
  currentTool,
  setCurrentTool,
  currentColor,
  setCurrentColor,
  strokeWidth,
  setStrokeWidth,
  onUndo,
  onClear,
  onSnapshot,
  showAIBoxes,
  setShowAIBoxes,
  showSpeedTags,
  setShowSpeedTags
}) => {
  return (
    <div className="glass-card p-2.5 flex flex-wrap items-center justify-between gap-3">
      {/* Left: Drawing Tools */}
      <div className="flex items-center gap-1 bg-slate-950/70 p-1 rounded-xl border border-slate-800">
        <button
          onClick={() => setCurrentTool('cursor')}
          className={`p-2 rounded-lg transition-all ${
            currentTool === 'cursor'
              ? 'bg-emerald-500 text-slate-950 shadow-md font-bold'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
          title="Cursor / Selección (V)"
        >
          <MousePointer className="w-4 h-4" />
        </button>

        <button
          onClick={() => setCurrentTool('arrow')}
          className={`p-2 rounded-lg transition-all ${
            currentTool === 'arrow'
              ? 'bg-emerald-500 text-slate-950 shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
          title="Flecha Direccional de Pase / Desmarque (A)"
        >
          <MoveRight className="w-4 h-4" />
        </button>

        <button
          onClick={() => setCurrentTool('spotlight')}
          className={`p-2 rounded-lg transition-all ${
            currentTool === 'spotlight'
              ? 'bg-emerald-500 text-slate-950 shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
          title="Foco de Luz / Spotlight sobre Jugador (S)"
        >
          <Sun className="w-4 h-4" />
        </button>

        <button
          onClick={() => setCurrentTool('distance')}
          className={`p-2 rounded-lg transition-all ${
            currentTool === 'distance'
              ? 'bg-emerald-500 text-slate-950 shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
          title="Medidor de Distancia en Metros Reales (D)"
        >
          <Ruler className="w-4 h-4" />
        </button>

        <button
          onClick={() => setCurrentTool('freehand')}
          className={`p-2 rounded-lg transition-all ${
            currentTool === 'freehand'
              ? 'bg-emerald-500 text-slate-950 shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
          title="Lápiz Táctico a Mano Alzada (P)"
        >
          <Pencil className="w-4 h-4" />
        </button>

        <button
          onClick={() => setCurrentTool('zone_rect')}
          className={`p-2 rounded-lg transition-all ${
            currentTool === 'zone_rect'
              ? 'bg-emerald-500 text-slate-950 shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
          title="Zona Táctica Rectangular (Z)"
        >
          <Square className="w-4 h-4" />
        </button>

        <button
          onClick={() => setCurrentTool('zone_circle')}
          className={`p-2 rounded-lg transition-all ${
            currentTool === 'zone_circle'
              ? 'bg-emerald-500 text-slate-950 shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
          title="Zona Táctica Circular"
        >
          <Circle className="w-4 h-4" />
        </button>

        <button
          onClick={() => setCurrentTool('text_note')}
          className={`p-2 rounded-lg transition-all ${
            currentTool === 'text_note'
              ? 'bg-emerald-500 text-slate-950 shadow-md'
              : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
          }`}
          title="Añadir Nota de Texto"
        >
          <Type className="w-4 h-4" />
        </button>
      </div>

      {/* Center: Color Palette & Stroke Width */}
      <div className="flex items-center gap-3">
        {/* Colors */}
        <div className="flex items-center gap-1.5 bg-slate-950/60 px-2 py-1.5 rounded-xl border border-slate-800">
          {COLOR_PALETTE.map((c) => (
            <button
              key={c.value}
              onClick={() => setCurrentColor(c.value)}
              className={`w-5 h-5 rounded-full transition-transform ${
                currentColor === c.value
                  ? 'ring-2 ring-white scale-110 shadow-sm'
                  : 'hover:scale-105 opacity-80 hover:opacity-100'
              }`}
              style={{ backgroundColor: c.value }}
              title={c.name}
            />
          ))}
        </div>

        {/* Stroke Width Selector */}
        <div className="flex items-center gap-1 bg-slate-950/60 px-2 py-1.5 rounded-xl border border-slate-800 text-sm">
          <span className="text-slate-400 text-xs font-medium mr-1">Grosor:</span>
          {[2, 4, 6].map((w) => (
            <button
              key={w}
              onClick={() => setStrokeWidth(w)}
              className={`w-6 h-6 rounded flex items-center justify-center font-mono font-bold text-sm transition-all ${
                strokeWidth === w
                  ? 'bg-emerald-500 text-slate-950'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              {w}
            </button>
          ))}
        </div>
      </div>

      {/* Right: AI Layer Toggles & Actions */}
      <div className="flex items-center gap-2">
        {/* AI Layer Toggle */}
        <button
          onClick={() => setShowAIBoxes(!showAIBoxes)}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm font-semibold border transition-all ${
            showAIBoxes
              ? 'bg-cyan-500/10 text-cyan-300 border-cyan-500/30'
              : 'bg-slate-800/60 text-slate-400 border-slate-700 hover:text-slate-200'
          }`}
          title="Mostrar/Ocultar Cajas de Tracking IA"
        >
          {showAIBoxes ? <Eye className="w-3.5 h-3.5 text-cyan-400" /> : <EyeOff className="w-3.5 h-3.5" />}
          <span>IA Bounding Boxes</span>
        </button>

        <button
          onClick={() => setShowSpeedTags(!showSpeedTags)}
          className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-sm font-semibold border transition-all ${
            showSpeedTags
              ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30'
              : 'bg-slate-800/60 text-slate-400 border-slate-700 hover:text-slate-200'
          }`}
          title="Mostrar Velocidad en km/h"
        >
          <span>km/h</span>
        </button>

        {/* Undo & Clear */}
        <button
          onClick={onUndo}
          className="p-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white border border-slate-700 transition-all"
          title="Deshacer último trazo (Ctrl+Z)"
        >
          <RotateCcw className="w-4 h-4" />
        </button>

        <button
          onClick={onClear}
          className="p-2 rounded-lg bg-slate-800 hover:bg-rose-500/20 text-slate-300 hover:text-rose-400 border border-slate-700 hover:border-rose-500/30 transition-all"
          title="Borrar todos los dibujos"
        >
          <Trash2 className="w-4 h-4" />
        </button>

        {/* Capture Frame */}
        <button
          onClick={onSnapshot}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-emerald-400 border border-slate-700 text-sm font-semibold transition-all"
          title="Guardar imagen del fotograma con dibujos"
        >
          <Camera className="w-3.5 h-3.5" />
          <span>Captura HD</span>
        </button>
      </div>
    </div>
  );
};
