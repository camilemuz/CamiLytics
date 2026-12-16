import React, { useState } from 'react';
import { MatchMetadata } from '../../types/match';
import { TelestratorElement } from '../../types/telestrator';
import { VideoExporterEngine } from '../../engine/videoExporterEngine';
import { exportClipsAsVideo } from '../../engine/clipVideoExporter';
import { 
  Download, 
  FileJson, 
  FileSpreadsheet, 
  Film, 
  Video, 
  CheckCircle2, 
  Loader2, 
  Sparkles, 
  X,
  AlertTriangle
} from 'lucide-react';

interface ExportModalProps {
  isOpen: boolean;
  onClose: () => void;
  match: MatchMetadata;
  currentTime: number;
  telestratorElements: TelestratorElement[];
  videoUrl?: string | null;
}

export const ExportModal: React.FC<ExportModalProps> = ({
  isOpen,
  onClose,
  match,
  currentTime,
  telestratorElements,
  videoUrl,
}) => {
  const [activeTab, setActiveTab] = useState<'video' | 'data'>('video');
  const [isExportingVideo, setIsExportingVideo] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const [clipDuration, setClipDuration] = useState<number>(16);
  const [downloaded, setDownloaded] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleExportVideoClip = async () => {
    setIsExportingVideo(true);
    setVideoProgress(0);
    setErrorMsg(null);

    const preRoll = Math.min(6, Math.floor(clipDuration * 0.4));
    const startTime = Math.max(0, currentTime - preRoll);
    const maxDur = match.durationSeconds > 0 ? match.durationSeconds : startTime + clipDuration;
    const endTime = Math.min(maxDur, startTime + clipDuration);

    try {
      if (videoUrl) {
        await exportClipsAsVideo(
          videoUrl,
          [
            {
              id: `clip_${Math.round(currentTime)}`,
              type: 'GOOD_CROSS',
              title: `Clip ${Math.round(startTime)}s-${Math.round(endTime)}s`,
              timestamp: currentTime,
              clipStart: startTime,
              clipEnd: endTime,
              telestratorDrawings: telestratorElements,
            },
          ],
          {
            matchTitle: match.title,
            includeOverlay: true,
            onProgress: (pct) => setVideoProgress(pct),
          }
        );
      } else {
        const videoBlob = await VideoExporterEngine.exportClipToVideo({
          frames: match.frames,
          telestratorElements,
          startTime,
          endTime,
          matchTitle: match.title,
          homeColor: match.homeTeam.primaryColor,
          awayColor: match.awayTeam.primaryColor,
          onProgress: (p) => setVideoProgress(p),
        });

        const url = URL.createObjectURL(videoBlob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `CamiLytics_Clip_${Math.round(currentTime)}s_con_Dibujos.webm`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
      }

      setDownloaded('Vídeo HD con Dibujos');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error desconocido al exportar.';
      console.error('Error exportando vídeo:', err);
      setErrorMsg(`No se pudo exportar el clip: ${msg}`);
    } finally {
      setIsExportingVideo(false);
    }
  };

  const handleDownloadJSON = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(match, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `CamiLytics_Match_${match.id}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
    setDownloaded('JSON');
  };

  const handleDownloadCSV = () => {
    let csv = "ID,Numero,Nombre,Equipo,Posicion,DistanciaKm,VelocidadMaxKmh,Sprints,PasesCompletados,PasesTotales,Nota\n";
    match.players.forEach(p => {
      csv += `${p.id},${p.number},"${p.name}",${p.team},${p.role},${p.totalDistanceKm},${p.topSpeedKmh},${p.sprintsCount},${p.passesCompleted},${p.passesAttempted},${p.rating}\n`;
    });

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `CamiLytics_Players_Stats_${match.id}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    setDownloaded('CSV');
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Modal de Exportación" className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="glass-card rounded-3xl w-full max-w-lg p-6 flex flex-col gap-5 relative overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-400 to-cyan-500 flex items-center justify-center text-slate-950 font-black shadow-md shadow-emerald-500/20">
              <Film className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">
                Exportar Vídeo & Informes
              </h2>
              <p className="text-xs text-slate-400">
                Exporta clips con dibujos tácticos para WhatsApp o datos para scouting.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="grid grid-cols-2 gap-2 bg-slate-950/80 p-1 rounded-xl border border-slate-800">
          <button
            onClick={() => setActiveTab('video')}
            className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
              activeTab === 'video'
                ? 'bg-emerald-500 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Video className="w-4 h-4" />
            <span>Clip de Vídeo (con Dibujos)</span>
          </button>

          <button
            onClick={() => setActiveTab('data')}
            className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
              activeTab === 'data'
                ? 'bg-emerald-500 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <Download className="w-4 h-4" />
            <span>Datos (JSON / Excel)</span>
          </button>
        </div>

        {/* Tab 1: Video Clip Exporter with Telestrator */}
        {activeTab === 'video' && (
          <div className="bg-slate-950/60 p-5 rounded-2xl border border-slate-800 flex flex-col gap-4">
            {errorMsg && (
              <div className="bg-rose-500/10 border border-rose-500/20 text-rose-400 p-3 rounded-xl text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <p>{errorMsg}</p>
              </div>
            )}
            <div className="flex items-center justify-between text-xs">
              <span className="text-slate-300 font-semibold">Duración del Clip a Exportar:</span>
              <div className="flex items-center gap-1 bg-slate-900 p-1 rounded-xl border border-slate-800 font-mono font-bold text-xs">
                {[5, 10, 15].map((sec) => (
                  <button
                    key={sec}
                    onClick={() => setClipDuration(sec)}
                    className={`px-2.5 py-1 rounded-lg transition-all ${
                      clipDuration === sec
                        ? 'bg-emerald-500 text-slate-950'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>

            <div className="p-3 bg-slate-900/80 rounded-xl border border-slate-800 text-[11px] text-slate-300 space-y-1">
              <div className="font-bold text-emerald-400 flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" /> Incluye automáticamente:
              </div>
              <div>• Todas las <strong>flechas, focos de luz y distancias</strong> dibujadas.</div>
              <div>• Cajas de seguimiento IA y dorsales de los 22 jugadores.</div>
              <div>• Banner de retransmisión oficial y tiempo de juego.</div>
              <div>• Formato optimizado para compartir en <strong>WhatsApp, Instagram y TikTok</strong>.</div>
            </div>

            {!isExportingVideo ? (
              <button
                onClick={handleExportVideoClip}
                className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 font-black text-xs flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25 transition-all transform active:scale-95"
              >
                <Film className="w-4 h-4" />
                <span>Generar y Descargar Clip de {clipDuration} Segundos</span>
              </button>
            ) : (
              <div className="flex flex-col gap-2 pt-2">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-emerald-400 flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Renderizando fotogramas y dibujos...
                  </span>
                  <span className="font-mono text-white">{videoProgress}%</span>
                </div>
                <div className="h-2.5 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-150 rounded-full"
                    style={{ width: `${videoProgress}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Data Exporter */}
        {activeTab === 'data' && (
          <div className="space-y-2.5">
            <button
              onClick={handleDownloadJSON}
              className="w-full p-3.5 rounded-2xl bg-slate-950/60 hover:bg-slate-800 border border-slate-800 flex items-center justify-between transition-all group text-left"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-cyan-500/10 text-cyan-400 border border-cyan-500/20">
                  <FileJson className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-100 group-hover:text-cyan-400 transition-colors">
                    Dataset Completo JSON (Tracking + Eventos)
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Compatible con StatsBomb, Opta y Wyscout.
                  </div>
                </div>
              </div>
              <Download className="w-4 h-4 text-slate-500 group-hover:text-cyan-400 transition-colors" />
            </button>

            <button
              onClick={handleDownloadCSV}
              className="w-full p-3.5 rounded-2xl bg-slate-950/60 hover:bg-slate-800 border border-slate-800 flex items-center justify-between transition-all group text-left"
            >
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                  <FileSpreadsheet className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-100 group-hover:text-emerald-400 transition-colors">
                    Métricas Físicas CSV (Excel / Preparador Físico)
                  </div>
                  <div className="text-[10px] text-slate-400">
                    Distancias, velocidades punta y conteo de sprints.
                  </div>
                </div>
              </div>
              <Download className="w-4 h-4 text-slate-500 group-hover:text-emerald-400 transition-colors" />
            </button>
          </div>
        )}

        {downloaded && (
          <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 p-2.5 rounded-xl text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" />
            <span>¡{downloaded} exportado y descargado exitosamente!</span>
          </div>
        )}
      </div>
    </div>
  );
};
