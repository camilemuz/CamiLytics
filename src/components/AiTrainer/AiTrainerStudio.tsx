import React, { useState } from 'react';
import {
  Brain,
  CheckCircle2,
  XCircle,
  Edit3,
  Download,
  RotateCcw,
  Trash2,
  Sparkles,
  ArrowLeftRight,
  Sliders,
  Layers,
  Image as ImageIcon,
  Save,
} from 'lucide-react';
import {
  MatchEvent,
  MatchEventType,
  PitchZone,
  PITCH_ZONES_CATALOG,
  TACTICAL_ACTIONS_CATALOG,
  TacticalActionType,
  getActionLabel,
} from '../../types/events';
import {
  AITrainingProfile,
  computeTrainingMetrics,
  exportTrainingDatasetJson,
  getDefaultDefinitions,
} from '../../engine/aiTrainingStore';

interface AiTrainerStudioProps {
  profile: AITrainingProfile;
  onUpdateProfile: (next: AITrainingProfile) => void;
  events: MatchEvent[];
  onConfirmEvent: (event: MatchEvent) => void;
  onCorrectEvent: (
    event: MatchEvent,
    correctType: MatchEventType,
    correctZone: PitchZone,
    note?: string
  ) => void;
  onRejectEvent: (event: MatchEvent, note?: string) => void;
  onDeleteTrainingExample: (exampleId: string) => void;
  onPlayEvent: (event: MatchEvent) => void;
}

export const AiTrainerStudio: React.FC<AiTrainerStudioProps> = ({
  profile,
  onUpdateProfile,
  events,
  onConfirmEvent,
  onCorrectEvent,
  onRejectEvent,
  onDeleteTrainingExample,
  onPlayEvent,
}) => {
  const [editingDefs, setEditingDefs] = useState<Record<TacticalActionType, string>>(
    profile.customDefinitions
  );
  const [defsSavedToast, setDefsSavedToast] = useState(false);

  // Estado de corrección en línea de un evento detectado por la IA
  const [correctingId, setCorrectingId] = useState<string | null>(null);
  const [corrType, setCorrType] = useState<MatchEventType>('BAD_PASS');
  const [corrZone, setCorrZone] = useState<PitchZone>('ZONA_2');
  const [corrNote, setCorrNote] = useState('');

  const metrics = computeTrainingMetrics(profile);

  // Eventos detectados por IA (video-ai / live-ai) para revisar y retroalimentar
  const aiEvents = events.filter(
    (e) => e.source === 'video-ai' || e.source === 'live-ai' || e.source === 'manual'
  );

  // Matriz de conteo de acciones detectadas en el partido actual por Zona 1, 2 y 3
  const zoneActionMatrix = TACTICAL_ACTIONS_CATALOG.map((action) => {
    const matching = events.filter((e) => e.type === action.type && e.feedbackStatus !== 'rejected');
    return {
      action,
      z1: matching.filter((e) => e.zone === 'ZONA_1').length,
      z2: matching.filter((e) => e.zone === 'ZONA_2').length,
      z3: matching.filter((e) => e.zone === 'ZONA_3').length,
      total: matching.length,
    };
  });

  const handleSaveDefinitions = () => {
    onUpdateProfile({
      ...profile,
      customDefinitions: { ...editingDefs },
    });
    setDefsSavedToast(true);
    setTimeout(() => setDefsSavedToast(false), 2500);
  };

  const handleResetDefinitions = () => {
    const defaults = getDefaultDefinitions();
    setEditingDefs(defaults);
    onUpdateProfile({
      ...profile,
      customDefinitions: defaults,
    });
  };

  const startCorrection = (evt: MatchEvent) => {
    setCorrectingId(evt.id);
    setCorrType(evt.type);
    setCorrZone(evt.zone || 'ZONA_2');
    setCorrNote(evt.coachNote || '');
  };

  const submitCorrection = (evt: MatchEvent) => {
    onCorrectEvent(evt, corrType, corrZone, corrNote.trim() || undefined);
    setCorrectingId(null);
    setCorrNote('');
  };

  return (
    <div className="flex flex-col gap-5">
      {/* Header Banner */}
      <div className="glass-card p-5 flex flex-wrap items-center justify-between gap-4 border border-emerald-500/20">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-cyan-500 flex items-center justify-center text-slate-950 shadow-lg shadow-emerald-500/20">
            <Brain className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-white flex items-center gap-2">
              Laboratorio de Entrenamiento IA Táctica
              <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-400 border border-emerald-500/30">
                Few-Shot Visual + Reglas
              </span>
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Enséñale a CamiLytics tu criterio exacto para Mal Pase, Pérdida, Centros, Cabeceos, Pase Largo, Habilitaciones y Zonas 1, 2 y 3. Cada confirmación o corrección mejora el reconocimiento en vídeo y en vivo al instante.
            </p>
          </div>
        </div>

        <button
          onClick={() => exportTrainingDatasetJson(profile)}
          className="flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-400 text-xs font-bold border border-emerald-500/30 transition-all"
        >
          <Download className="w-4 h-4" />
          <span>Exportar Dataset ({profile.examples.length} ejemplos)</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card p-4">
          <span className="text-xs text-slate-400 font-medium">Ejemplos en Memoria IA</span>
          <div className="text-2xl font-black text-white font-mono mt-1">
            {metrics.totalExamples}
          </div>
          <span className="text-[11px] text-emerald-400">
            {metrics.visualReferencesCount} referencias visuales activas
          </span>
        </div>

        <div className="glass-card p-4">
          <span className="text-xs text-slate-400 font-medium">Precisión Validada</span>
          <div className="text-2xl font-black text-emerald-400 font-mono mt-1">
            {metrics.accuracyPercent !== null ? `${metrics.accuracyPercent}%` : '—'}
          </div>
          <span className="text-[11px] text-slate-400">
            {metrics.confirmed} aciertos · {metrics.corrected} correcciones · {metrics.rejected} descartes
          </span>
        </div>

        <div className="glass-card p-4">
          <span className="text-xs text-slate-400 font-medium">Ejemplos Manuales</span>
          <div className="text-2xl font-black text-cyan-400 font-mono mt-1">
            {metrics.manual}
          </div>
          <span className="text-[11px] text-slate-400">
            Capturados directo por el entrenador
          </span>
        </div>

        <div className="glass-card p-4">
          <span className="text-xs text-slate-400 font-medium">Ventanas Analizadas</span>
          <div className="text-2xl font-black text-amber-400 font-mono mt-1">
            {profile.totalAnalyzedWindows}
          </div>
          <span className="text-[11px] text-slate-400">
            Secuencias vídeo y en vivo procesadas
          </span>
        </div>
      </div>

      {/* Main 2-column Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        {/* Left Column (7 cols): Matriz 7 Acciones x 3 Zonas + Reglas Editables */}
        <div className="xl:col-span-7 flex flex-col gap-5">
          {/* Matriz de Acciones por Zona 1, 2 y 3 */}
          <div className="glass-card p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Layers className="w-4 h-4 text-emerald-400" />
                Mapa de Acciones Detectadas por Zona (Partido Actual)
              </h3>
              <span className="text-[11px] text-slate-400">
                Z1 Inicial · Z2 Creación · Z3 Finalización
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead>
                  <tr className="border-b border-slate-800 text-slate-400">
                    <th className="py-2 pr-3 font-semibold">Acción Técnica</th>
                    <th className="py-2 px-3 text-center text-sky-400 font-bold">Zona 1 (Inicial)</th>
                    <th className="py-2 px-3 text-center text-amber-400 font-bold">Zona 2 (Creación)</th>
                    <th className="py-2 px-3 text-center text-emerald-400 font-bold">Zona 3 (Finalización)</th>
                    <th className="py-2 pl-3 text-right font-bold text-white">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60">
                  {zoneActionMatrix.map(({ action, z1, z2, z3, total }) => (
                    <tr key={action.type} className="hover:bg-slate-900/40">
                      <td className="py-2.5 pr-3">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border font-bold ${action.badgeClass}`}
                        >
                          {action.label}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-200">{z1}</td>
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-200">{z2}</td>
                      <td className="py-2.5 px-3 text-center font-mono font-bold text-slate-200">{z3}</td>
                      <td className="py-2.5 pl-3 text-right font-mono font-extrabold text-white">{total}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Parámetros del Motor + Definiciones Personalizables de las 7 Acciones */}
          <div className="glass-card p-4 flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Sliders className="w-4 h-4 text-cyan-400" />
                Criterios de Reconocimiento del Entrenador
              </h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={handleResetDefinitions}
                  className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold border border-slate-700"
                >
                  <RotateCcw className="w-3 h-3" />
                  Restaurar
                </button>
                <button
                  onClick={handleSaveDefinitions}
                  className="flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold"
                >
                  <Save className="w-3.5 h-3.5" />
                  {defsSavedToast ? '¡Guardado!' : 'Guardar Criterios'}
                </button>
              </div>
            </div>

            {/* Config rápida: Tipo de Cámara, Sensibilidad, Intervalo En Vivo, Dirección de Ataque */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 bg-slate-950/60 p-3 rounded-xl border border-slate-800">
              <div>
                <label className="text-[11px] font-bold text-slate-400 block mb-1">
                  Tipo de Cámara
                </label>
                <select
                  value={profile.cameraMode}
                  onChange={(e) =>
                    onUpdateProfile({
                      ...profile,
                      cameraMode: e.target.value as AITrainingProfile['cameraMode'],
                    })
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-cyan-300 font-semibold focus:outline-none focus:border-emerald-400"
                >
                  <option value="moving">Cámara Móvil (Paneo/Zoom)</option>
                  <option value="fixed">Cámara Fija (Cancha Completa)</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-400 block mb-1">
                  Sensibilidad de Detección
                </label>
                <select
                  value={profile.sensitivity}
                  onChange={(e) =>
                    onUpdateProfile({
                      ...profile,
                      sensitivity: e.target.value as AITrainingProfile['sensitivity'],
                    })
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-emerald-400"
                >
                  <option value="conservative">Conservadora (≥72%)</option>
                  <option value="balanced">Balanceada (≥60%)</option>
                  <option value="aggressive">Sensible (≥50%)</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-400 block mb-1">
                  Frecuencia En Vivo
                </label>
                <select
                  value={profile.liveIntervalSeconds}
                  onChange={(e) =>
                    onUpdateProfile({
                      ...profile,
                      liveIntervalSeconds: Number(e.target.value),
                    })
                  }
                  className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-emerald-400"
                >
                  <option value={3}>Cada 3 segundos</option>
                  <option value={5}>Cada 5 segundos</option>
                  <option value={8}>Cada 8 segundos</option>
                </select>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-400 block mb-1">
                  Sentido de Ataque (Z1 → Z3)
                </label>
                <button
                  onClick={() =>
                    onUpdateProfile({
                      ...profile,
                      attackDirection:
                        profile.attackDirection === 'left-to-right'
                          ? 'right-to-left'
                          : 'left-to-right',
                    })
                  }
                  className="w-full flex items-center justify-center gap-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-amber-300"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  {profile.attackDirection === 'left-to-right'
                    ? 'Z1 Izq → Z3 Der'
                    : 'Z1 Der → Z3 Izq'}
                </button>
              </div>
            </div>

            {/* Definiciones editables de cada una de las 7 acciones */}
            <div className="space-y-3">
              {TACTICAL_ACTIONS_CATALOG.map((action) => (
                <div
                  key={action.type}
                  className="bg-slate-950/60 p-3 rounded-xl border border-slate-800 flex flex-col gap-1.5"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`text-xs font-bold px-2 py-0.5 rounded border ${action.badgeClass}`}
                    >
                      {action.label}
                    </span>
                    <span className="text-[11px] text-slate-500 font-mono">
                      {metrics.byAction[action.type] || 0} ejemplos enseñados
                    </span>
                  </div>
                  <textarea
                    rows={2}
                    value={editingDefs[action.type] || ''}
                    onChange={(e) =>
                      setEditingDefs((prev) => ({ ...prev, [action.type]: e.target.value }))
                    }
                    className="w-full bg-slate-900/90 border border-slate-800 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-emerald-400 resize-none"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right Column (5 cols): Validación de Detecciones + Galería de Memoria Few-Shot */}
        <div className="xl:col-span-5 flex flex-col gap-5">
          {/* Cola de Validación de Eventos Detectados */}
          <div className="glass-card p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-400" />
                Validar Detecciones IA ({aiEvents.length})
              </h3>
              <span className="text-[11px] text-slate-400">Confirma o corrige para entrenar</span>
            </div>

            {aiEvents.length === 0 ? (
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-6 text-center text-xs text-slate-400">
                Aún no hay detecciones reales en esta sesión. Ve a <strong>Videoanálisis & IA</strong>, carga un vídeo o conecta tu cámara en vivo y pulsa <strong>Analizar Escena IA</strong> o <strong>Enseñar Jugada</strong>.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1 custom-scrollbar">
                {aiEvents.map((evt) => {
                  const isEditing = correctingId === evt.id;
                  const zoneMeta = evt.zone ? PITCH_ZONES_CATALOG[evt.zone] : null;
                  return (
                    <div
                      key={evt.id}
                      className="bg-slate-950/70 border border-slate-800 rounded-xl p-3 flex flex-col gap-2"
                    >
                      <div className="flex items-start gap-2.5">
                        {evt.videoThumbnail && (
                          <img
                            src={evt.videoThumbnail}
                            alt={evt.title}
                            onClick={() => onPlayEvent(evt)}
                            className="w-20 h-12 rounded-lg object-cover border border-slate-700 cursor-pointer shrink-0 hover:border-emerald-400"
                          />
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-white truncate">
                              {evt.title}
                            </span>
                            {zoneMeta && (
                              <span
                                className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${zoneMeta.bgClass}`}
                              >
                                {zoneMeta.shortLabel}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-400 line-clamp-2 mt-0.5">
                            {evt.description}
                          </p>
                        </div>
                      </div>

                      {!isEditing ? (
                        <div className="flex items-center justify-between pt-1.5 border-t border-slate-800/60 gap-2">
                          <span className="text-[11px] font-mono text-slate-400">
                            {evt.feedbackStatus === 'confirmed' && (
                              <span className="text-emerald-400 font-bold">✓ Confirmado</span>
                            )}
                            {evt.feedbackStatus === 'corrected' && (
                              <span className="text-amber-400 font-bold">✎ Corregido y Aprendido</span>
                            )}
                            {evt.feedbackStatus === 'rejected' && (
                              <span className="text-rose-400 font-bold">✕ Falso Positivo</span>
                            )}
                            {(!evt.feedbackStatus || evt.feedbackStatus === 'pending') &&
                              `Pendiente · ${Math.round(evt.aiConfidence * 100)}% IA`}
                          </span>

                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => onConfirmEvent(evt)}
                              className="px-2 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold flex items-center gap-1"
                              title="Confirmar acierto (entrena a la IA)"
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              Bien
                            </button>
                            <button
                              onClick={() => startCorrection(evt)}
                              className="px-2 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/30 text-amber-300 border border-amber-500/30 text-[11px] font-bold flex items-center gap-1"
                              title="Corregir etiqueta o zona"
                            >
                              <Edit3 className="w-3 h-3" />
                              Corregir
                            </button>
                            <button
                              onClick={() => onRejectEvent(evt)}
                              className="px-2 py-1 rounded-lg bg-rose-500/15 hover:bg-rose-500/30 text-rose-300 border border-rose-500/30 text-[11px] font-bold flex items-center gap-1"
                              title="Marcar como falso positivo"
                            >
                              <XCircle className="w-3 h-3" />
                              No es
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className="bg-slate-900/90 p-2.5 rounded-lg border border-amber-500/30 flex flex-col gap-2">
                          <div className="grid grid-cols-2 gap-2">
                            <select
                              value={corrType}
                              onChange={(e) => setCorrType(e.target.value as MatchEventType)}
                              className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
                            >
                              {TACTICAL_ACTIONS_CATALOG.map((a) => (
                                <option key={a.type} value={a.type}>
                                  {a.label}
                                </option>
                              ))}
                              <option value="GOAL">Gol</option>
                              <option value="SHOT_ON_TARGET">Tiro a Puerta</option>
                              <option value="FOUL">Falta</option>
                            </select>

                            <select
                              value={corrZone}
                              onChange={(e) => setCorrZone(e.target.value as PitchZone)}
                              className="bg-slate-950 border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100"
                            >
                              <option value="ZONA_1">Zona 1 (Inicial)</option>
                              <option value="ZONA_2">Zona 2 (Creación)</option>
                              <option value="ZONA_3">Zona 3 (Finalización)</option>
                            </select>
                          </div>

                          <input
                            type="text"
                            value={corrNote}
                            onChange={(e) => setCorrNote(e.target.value)}
                            placeholder="Explica a la IA por qué (ej: 'El centro sí llegó al delantero en el punto penal')..."
                            className="bg-slate-950 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 placeholder-slate-500"
                          />

                          <div className="flex justify-end gap-1.5">
                            <button
                              onClick={() => setCorrectingId(null)}
                              className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 text-xs font-semibold"
                            >
                              Cancelar
                            </button>
                            <button
                              onClick={() => submitCorrection(evt)}
                              className="px-3 py-1 rounded-lg bg-amber-500 text-slate-950 text-xs font-bold"
                            >
                              Guardar Corrección
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Memoria Few-Shot Guardada */}
          <div className="glass-card p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-cyan-400" />
                Memoria de Ejemplos Aprendidos ({profile.examples.length})
              </h3>
            </div>

            {profile.examples.length === 0 ? (
              <div className="bg-slate-950/60 border border-slate-800 rounded-xl p-5 text-center text-xs text-slate-400">
                La memoria Few-Shot está vacía. Usa <strong>Enseñar Jugada</strong> sobre cualquier vídeo/cámara o confirma/corrige detecciones para que la IA aprenda tus referencias visuales.
              </div>
            ) : (
              <div className="space-y-2 max-h-[380px] overflow-y-auto pr-1 custom-scrollbar">
                {profile.examples.map((ex) => {
                  const zoneMeta = PITCH_ZONES_CATALOG[ex.zone];
                  return (
                    <div
                      key={ex.id}
                      className="bg-slate-950/70 border border-slate-800 rounded-xl p-2.5 flex items-start gap-2.5"
                    >
                      {ex.imageBase64 ? (
                        <img
                          src={ex.imageBase64}
                          alt={getActionLabel(ex.label)}
                          className="w-16 h-10 rounded-lg object-cover border border-slate-700 shrink-0"
                        />
                      ) : (
                        <div className="w-16 h-10 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-600 shrink-0">
                          <Brain className="w-4 h-4" />
                        </div>
                      )}

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold text-slate-100">
                            {ex.feedbackType === 'rejected'
                              ? `Descartado: ${getActionLabel(ex.originalPrediction || ex.label)}`
                              : getActionLabel(ex.label)}
                          </span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${zoneMeta.bgClass}`}
                          >
                            {zoneMeta.shortLabel}
                          </span>
                        </div>
                        {ex.feedbackType === 'corrected' && ex.originalPrediction && (
                          <div className="text-[10px] text-amber-300 mt-0.5">
                            Corregido de {getActionLabel(ex.originalPrediction)} → {getActionLabel(ex.label)}
                          </div>
                        )}
                        {ex.coachNote && (
                          <p className="text-[11px] text-slate-400 truncate mt-0.5">
                            “{ex.coachNote}”
                          </p>
                        )}
                      </div>

                      <button
                        onClick={() => onDeleteTrainingExample(ex.id)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                        title="Eliminar ejemplo de la memoria"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
