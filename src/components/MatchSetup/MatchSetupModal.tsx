import React, { useEffect, useState } from 'react';
import { ArrowLeftRight, Check, X } from 'lucide-react';
import { AttackDirection } from '../../types/events';

export interface MatchSetupValues {
  homeName: string;
  homeColor: string;
  awayName: string;
  awayColor: string;
  attackDirection: AttackDirection;
}

interface MatchSetupModalProps {
  isOpen: boolean;
  initial: MatchSetupValues;
  sourceLabel: string;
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
      <label className="relative w-7 h-7 rounded-full border-2 border-dashed border-white/40 flex items-center justify-center text-[10px] text-zinc-300 cursor-pointer overflow-hidden" title="Otro color">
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

export const MatchSetupModal: React.FC<MatchSetupModalProps> = ({
  isOpen,
  initial,
  sourceLabel,
  onConfirm,
  onSkip,
}) => {
  const [values, setValues] = useState<MatchSetupValues>(initial);

  useEffect(() => {
    if (isOpen) setValues(initial);
  }, [isOpen, initial]);

  if (!isOpen) return null;

  const canConfirm = values.homeName.trim().length > 0 && values.awayName.trim().length > 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Configurar equipos del partido"
      className="fixed inset-0 z-[60] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="w-full max-w-lg bg-[#111622] border border-white/10 rounded-2xl p-5 sm:p-6 shadow-2xl max-h-[92vh] overflow-y-auto flex flex-col gap-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold text-white">Antes de analizar, cuéntame del partido</h2>
            <p className="text-xs text-zinc-400 mt-1">
              Así la IA sabrá cuál es tu equipo y cuál el rival: {sourceLabel}
            </p>
          </div>
          <button onClick={onSkip} aria-label="Omitir" className="p-1.5 rounded-lg bg-white/5 text-zinc-400 hover:text-white">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/5 p-3.5 flex flex-col gap-3">
          <span className="text-xs font-bold uppercase tracking-wider text-emerald-300">Mi equipo</span>
          <input
            type="text"
            value={values.homeName}
            onChange={(e) => setValues((v) => ({ ...v, homeName: e.target.value }))}
            placeholder="Nombre de mi equipo (ej. MC Emprender)"
            aria-label="Nombre de mi equipo"
            className="w-full bg-[#0B0F17] border border-white/15 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-400"
          />
          <ColorPicker
            label="¿De qué color es la camiseta de mi equipo?"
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
            placeholder="Nombre del equipo contrario"
            aria-label="Nombre del equipo rival"
            className="w-full bg-[#0B0F17] border border-white/15 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-rose-400"
          />
          <ColorPicker
            label="¿De qué color es la camiseta del rival?"
            value={values.awayColor}
            onChange={(hex) => setValues((v) => ({ ...v, awayColor: hex }))}
          />
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
          <div>
            <div className="text-xs font-bold text-white">¿Hacia dónde ataca mi equipo (1er tiempo)?</div>
            <div className="text-[11px] text-zinc-400">En el 2º tiempo la IA detecta el cambio de lado sola.</div>
          </div>
          <button
            type="button"
            onClick={() =>
              setValues((v) => ({
                ...v,
                attackDirection: v.attackDirection === 'left-to-right' ? 'right-to-left' : 'left-to-right',
              }))
            }
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-500/15 border border-amber-500/40 text-amber-200 text-xs font-bold whitespace-nowrap"
          >
            <ArrowLeftRight className="w-3.5 h-3.5" />
            {values.attackDirection === 'left-to-right' ? 'Izquierda → Derecha' : 'Derecha → Izquierda'}
          </button>
        </div>

        <div className="flex flex-col-reverse sm:flex-row gap-2 sm:justify-end">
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
            onClick={() => onConfirm({ ...values, homeName: values.homeName.trim(), awayName: values.awayName.trim() })}
            className="flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold text-slate-950 bg-gradient-to-r from-emerald-500 to-green-500 hover:from-emerald-400 hover:to-green-400 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Check className="w-4 h-4" />
            Guardar y analizar
          </button>
        </div>
      </div>
    </div>
  );
};
