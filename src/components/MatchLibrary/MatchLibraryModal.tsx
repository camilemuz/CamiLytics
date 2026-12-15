import React, { useEffect, useState, useCallback } from 'react';
import {
  Library,
  X,
  Play,
  Download,
  Trash2,
  Calendar,
  Clock,
  Sparkles,
  HardDrive,
} from 'lucide-react';
import { offlineDb, MatchRecord } from '../../db/offlineDb';

interface MatchLibraryModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenSavedMatch: (record: MatchRecord, videoBlob: Blob | null) => void;
  currentMatchId?: string;
}

export const MatchLibraryModal: React.FC<MatchLibraryModalProps> = ({
  isOpen,
  onClose,
  onOpenSavedMatch,
  currentMatchId,
}) => {
  const [matches, setMatches] = useState<MatchRecord[]>([]);
  const [videoMetas, setVideoMetas] = useState<
    Record<string, { sizeBytes: number; fileName: string; mimeType: string }>
  >({});
  const [isLoading, setIsLoading] = useState(false);

  const loadLibrary = useCallback(async () => {
    setIsLoading(true);
    try {
      const [allMatches, metas] = await Promise.all([
        offlineDb.getAllMatches(),
        offlineDb.getAllVideoBlobMetas(),
      ]);
      allMatches.sort(
        (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
      setMatches(allMatches);
      setVideoMetas(metas);
    } catch (err) {
      console.error('[MatchLibrary] Error loading saved matches:', err);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      loadLibrary();
    }
  }, [isOpen, loadLibrary]);

  if (!isOpen) return null;

  const formatBytes = (bytes?: number) => {
    if (!bytes) return 'Sin vídeo';
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const formatDuration = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  const handleOpen = async (rec: MatchRecord) => {
    const videoRec = await offlineDb.getVideoBlob(rec.id);
    onOpenSavedMatch(rec, videoRec?.blob || null);
    onClose();
  };

  const handleDownloadVideo = async (rec: MatchRecord) => {
    const videoRec = await offlineDb.getVideoBlob(rec.id);
    if (!videoRec?.blob) return;
    const url = URL.createObjectURL(videoRec.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = videoRec.fileName || `${rec.title.replace(/[^a-z0-9]/gi, '_')}.webm`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDelete = async (matchId: string) => {
    await offlineDb.deleteMatch(matchId);
    loadLibrary();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Biblioteca de Partidos Guardados"
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div className="glass-card rounded-3xl w-full max-w-3xl p-6 flex flex-col gap-5 shadow-2xl max-h-[88vh]">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
              <Library className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">
                Biblioteca de Partidos Grabados (Estilo Veo Local)
              </h2>
              <p className="text-xs text-slate-400">
                Todos tus partidos grabados en vivo o analizados quedan guardados aquí con vídeo completo, clips IA y zonas.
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

        {/* List */}
        <div className="flex-1 overflow-y-auto space-y-3 pr-1 custom-scrollbar">
          {isLoading ? (
            <div className="p-8 text-center text-xs text-slate-400">
              Cargando biblioteca local...
            </div>
          ) : matches.length === 0 ? (
            <div className="bg-slate-950/70 border border-slate-800 rounded-2xl p-8 text-center flex flex-col items-center gap-2">
              <Library className="w-10 h-10 text-slate-600" />
              <div className="text-sm font-bold text-slate-200">
                Tu biblioteca de partidos está vacía
              </div>
              <p className="text-xs text-slate-400 max-w-md">
                Graba un partido desde tu cámara/celular en vivo o sube un vídeo y pulsa <strong>Guardar en Biblioteca</strong> para conservar el vídeo completo y todos sus clips IA.
              </p>
            </div>
          ) : (
            matches.map((rec) => {
              const meta = videoMetas[rec.id];
              const validEvents = rec.events.filter((e) => e.feedbackStatus !== 'rejected');
              const z1 = validEvents.filter((e) => e.zone === 'ZONA_1').length;
              const z2 = validEvents.filter((e) => e.zone === 'ZONA_2').length;
              const z3 = validEvents.filter((e) => e.zone === 'ZONA_3').length;
              const isCurrent = currentMatchId === rec.id;

              return (
                <div
                  key={rec.id}
                  className={`p-4 rounded-2xl border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    isCurrent
                      ? 'bg-slate-800/80 border-emerald-500/50'
                      : 'bg-slate-950/70 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex flex-col gap-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-bold text-white truncate">{rec.title}</h3>
                      {isCurrent && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                          Abierto ahora
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3 h-3" />
                        {new Date(rec.updatedAt).toLocaleDateString('es-ES')}
                      </span>
                      <span className="flex items-center gap-1 font-mono">
                        <Clock className="w-3 h-3" />
                        {formatDuration(rec.durationSeconds)}
                      </span>
                      <span className="flex items-center gap-1 font-mono">
                        <HardDrive className="w-3 h-3 text-cyan-400" />
                        {formatBytes(meta?.sizeBytes)}
                      </span>
                      <span className="flex items-center gap-1 text-emerald-400 font-semibold">
                        <Sparkles className="w-3 h-3" />
                        {validEvents.length} clips (Z1:{z1} · Z2:{z2} · Z3:{z3})
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      onClick={() => handleOpen(rec)}
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-bold transition-all"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      Abrir
                    </button>

                    {meta && (
                      <button
                        onClick={() => handleDownloadVideo(rec)}
                        className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-all"
                        title="Descargar vídeo completo al dispositivo"
                      >
                        <Download className="w-4 h-4" />
                      </button>
                    )}

                    <button
                      onClick={() => handleDelete(rec.id)}
                      className="p-2 rounded-xl bg-slate-900 hover:bg-rose-500/20 text-slate-400 hover:text-rose-400 border border-slate-800 transition-all"
                      title="Eliminar partido guardado"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
