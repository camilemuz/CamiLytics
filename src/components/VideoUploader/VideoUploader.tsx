import React, { useState, useEffect, useRef } from 'react';
import { UploadCloud, Radio, Loader2, X, FileVideo, Video, Play, AlertTriangle, Terminal, Server } from 'lucide-react';

interface VideoUploaderProps {
  isOpen: boolean;
  onClose: () => void;
  onVideoLoaded: (videoName: string) => void;
}

export const VideoUploader: React.FC<VideoUploaderProps> = ({
  isOpen,
  onClose,
  onVideoLoaded
}) => {
  const [activeTab, setActiveTab] = useState<'upload' | 'live'>('upload');
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [stage, setStage] = useState('');
  const [logs, setLogs] = useState<{ time: string; msg: string }[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [rtspUrl, setRtspUrl] = useState('rtsp://192.168.1.100:554/live/ch0');
  const [isLiveConnected, setIsLiveConnected] = useState(false);
  const logsEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (logsEndRef.current) {
      logsEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);

  if (!isOpen) return null;

  const addLog = (msg: string) => {
    const date = new Date();
    const ms = date.getMilliseconds().toString().padStart(3, '0');
    const time = `${date.toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' })}.${ms}`;
    setLogs(prev => [...prev, { time, msg }]);
  };

  const simulateCloudPipeline = (fileName: string) => {
    setIsProcessing(true);
    setProgress(0);
    setLogs([]);
    setErrorMsg(null);

    const pipelineSteps = [
      { t: 0, p: 2, msg: 'Iniciando conexión segura (TLS 1.3) con CamiLytics Cloud...', stage: 'Conectando...' },
      { t: 800, p: 5, msg: 'Autenticación completada. Subiendo archivo de vídeo (Chunked Upload)...', stage: 'Subiendo vídeo a la nube...' },
      { t: 2500, p: 15, msg: 'Subida completada (100%). Validando integridad SHA-256 del archivo...', stage: 'Subiendo vídeo a la nube...' },
      { t: 3000, p: 18, msg: 'Aprovisionando clúster de procesamiento IA (Instancia GPU NVIDIA A100)...', stage: 'Aprovisionando Servidor GPU...' },
      { t: 4500, p: 22, msg: 'GPU lista (A100-SXM4-40GB). Iniciando contenedor Docker PyTorch...', stage: 'Aprovisionando Servidor GPU...' },
      { t: 5500, p: 25, msg: 'Ejecutando FFmpeg: Extrayendo fotogramas a 30 FPS. Formato H.264 detectado.', stage: 'Decodificando vídeo...' },
      { t: 7000, p: 35, msg: 'Cargando pesos del modelo YOLOv8 (Detector de Jugadores y Balón)...', stage: 'Inferencia IA (YOLOv8)...' },
      { t: 8000, p: 45, msg: 'Inferencia TensorRT en curso: Analizando bounding boxes por fotograma...', stage: 'Inferencia IA (YOLOv8)...' },
      { t: 9500, p: 55, msg: 'Iniciando ByteTrack: Asignando IDs únicos y enlazando trayectorias temporales...', stage: 'Tracking de Jugadores...' },
      { t: 11000, p: 68, msg: 'Cargando motor de homografía: Calibrando coordenadas métricas (Pitch 2D)...', stage: 'Homografía y Tracking Espacial...' },
      { t: 12500, p: 78, msg: 'Calculando velocidades (km/h), aceleraciones y distancias recorridas...', stage: 'Homografía y Tracking Espacial...' },
      { t: 13500, p: 85, msg: 'Ejecutando Action Spotting: Buscando goles, tiros, faltas y transiciones...', stage: 'Extracción Táctica de Eventos...' },
      { t: 14500, p: 92, msg: 'Eventos detectados con confianza > 85%. Compilando JSON de metadatos...', stage: 'Generando Reporte Final...' },
      { t: 15500, p: 98, msg: 'Descargando metadatos estructurados al cliente web y liberando GPU...', stage: 'Sincronizando...' },
      { t: 16000, p: 100, msg: '¡Procesamiento finalizado con éxito! Cargando visualizador de partido.', stage: '¡Listo!' },
    ];

    pipelineSteps.forEach(({ t, p, msg, stage: s }) => {
      setTimeout(() => {
        setProgress(p);
        setStage(s);
        addLog(msg);
      }, t);
    });

    setTimeout(() => {
      setIsProcessing(false);
      onVideoLoaded(fileName);
      onClose();
    }, 17500);
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const isValidExtension = /\.(mp4|mov|webm|mkv|avi)$/i.test(file.name);
    if (!file.type.startsWith('video/') && !isValidExtension) {
      setErrorMsg('Formato no soportado. Por favor, asegúrate de subir un archivo de vídeo válido (MP4, MOV, WEBM, MKV).');
      return;
    }

    simulateCloudPipeline(file.name);
  };

  const handleConnectLive = () => {
    setIsLiveConnected(true);
    setTimeout(() => {
      onVideoLoaded(`Transmisión en Vivo (${rtspUrl})`);
      setIsLiveConnected(false);
      onClose();
    }, 1500);
  };

  return (
    <div role="dialog" aria-modal="true" aria-label="Modal de Subida de Vídeo" className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-md flex items-center justify-center p-4">
      <div className="glass-card rounded-3xl w-full max-w-2xl p-6 flex flex-col gap-5 relative overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400">
              <Video className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">
                Ingesta de Vídeo & Streaming en Vivo
              </h2>
              <p className="text-xs text-slate-400">
                Sube un vídeo y nosotros nos encargamos del procesamiento IA pesado en nuestros servidores GPU.
              </p>
            </div>
          </div>
          {!isProcessing && (
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-white transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        {/* Tab Switcher: Archivo vs Streaming en Vivo */}
        {!isProcessing && (
          <div className="grid grid-cols-2 gap-2 bg-slate-950/80 p-1 rounded-xl border border-slate-800">
            <button
              onClick={() => setActiveTab('upload')}
              className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                activeTab === 'upload'
                  ? 'bg-emerald-500 text-slate-950 shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <UploadCloud className="w-4 h-4" />
              <span>Subir Archivo de Vídeo</span>
            </button>

            <button
              onClick={() => setActiveTab('live')}
              className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                activeTab === 'live'
                  ? 'bg-emerald-500 text-slate-950 shadow-md'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Radio className="w-4 h-4 text-rose-500 animate-pulse" />
              <span>Filmación en Vivo (RTSP)</span>
            </button>
          </div>
        )}

        {/* Tab 1: Subir Archivo Local */}
        {activeTab === 'upload' && (
          <div className="flex flex-col gap-3">
            {errorMsg && (
              <div className="bg-rose-500/10 border border-rose-500/20 text-rose-400 p-3 rounded-xl text-xs flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <p>{errorMsg}</p>
              </div>
            )}
            {!isProcessing ? (
              <label className="border-2 border-dashed border-slate-700 hover:border-emerald-400 bg-slate-950/60 rounded-2xl p-10 flex flex-col items-center justify-center gap-4 cursor-pointer transition-all hover:bg-slate-900/40 group">
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime,video/mkv"
                  className="hidden"
                  onChange={handleFileUpload}
                />
                <div className="w-16 h-16 rounded-2xl bg-slate-900 border border-slate-800 flex items-center justify-center text-emerald-400 group-hover:scale-110 transition-transform shadow-lg group-hover:shadow-emerald-500/20 group-hover:border-emerald-500/30">
                  <FileVideo className="w-8 h-8" />
                </div>
                <div className="text-center">
                  <span className="text-sm font-bold text-slate-200 group-hover:text-emerald-400 transition-colors block mb-1.5">
                    Haz clic o arrastra tu vídeo aquí (MP4, MOV, WebM)
                  </span>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                    Los algoritmos de Visión por Computador requieren tarjetas gráficas potentes. Al subir el vídeo, se procesará en un servidor Cloud con GPUs NVIDIA en tiempo récord.
                  </p>
                </div>
              </label>
            ) : (
              <div className="bg-slate-950/80 rounded-2xl p-5 border border-slate-800 flex flex-col gap-5 shadow-inner">
                {/* Status Header */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/20 shadow-inner">
                      <Server className="w-5 h-5 text-emerald-400 animate-pulse" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-emerald-400 flex items-center gap-2">
                        {progress < 100 && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        {stage}
                      </h3>
                      <p className="text-xs text-slate-400 font-mono mt-0.5">
                        [Cloud AI Engine] NVIDIA A100 GPU Cluster
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="font-mono text-2xl font-black text-white">{progress}%</span>
                  </div>
                </div>
                
                {/* Progress Bar */}
                <div className="h-2.5 bg-slate-900 rounded-full overflow-hidden border border-slate-800">
                  <div
                    className="h-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all duration-300 ease-out shadow-[0_0_10px_rgba(16,185,129,0.4)]"
                    style={{ width: `${progress}%` }}
                  />
                </div>

                {/* Terminal Log Window */}
                <div className="bg-[#0D1117] border border-slate-800 rounded-xl p-3 h-48 overflow-y-auto font-mono text-[10px] leading-relaxed flex flex-col gap-1.5 custom-scrollbar shadow-inner relative mt-1">
                  <div className="sticky top-0 left-0 bg-[#0D1117]/90 backdrop-blur-sm pb-2 mb-1 border-b border-slate-800/50 flex items-center gap-2 text-slate-500 z-10">
                    <Terminal className="w-3 h-3" />
                    <span>camilytics-ai-node-01 ~ GPU: A100-SXM4-40GB ~ status: PROCESSING</span>
                  </div>
                  {logs.map((log, i) => (
                    <div key={i} className="text-slate-300 animate-in fade-in slide-in-from-bottom-2 duration-300 flex items-start gap-2">
                      <span className="text-cyan-500 shrink-0">[{log.time}]</span> 
                      <span className="text-slate-300">{log.msg}</span>
                    </div>
                  ))}
                  <div ref={logsEndRef} />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Streaming en Vivo */}
        {activeTab === 'live' && !isProcessing && (
          <div className="bg-slate-950/60 p-5 rounded-2xl border border-slate-800 flex flex-col gap-4">
            <div>
              <label className="text-xs font-bold text-slate-300 block mb-1">
                URL del Flujo de Cámara en Vivo (RTSP, RTMP o WebRTC):
              </label>
              <input
                type="text"
                value={rtspUrl}
                onChange={(e) => setRtspUrl(e.target.value)}
                placeholder="rtsp://192.168.1.50:554/live/stream o rtmp://localhost/live"
                className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs font-mono text-emerald-400 focus:outline-none focus:border-emerald-400 transition-colors"
              />
            </div>

            <div className="p-3 bg-slate-900/80 rounded-xl border border-slate-800 text-[11px] text-slate-400 space-y-1">
              <div className="font-bold text-slate-200">💡 ¿Cómo filmar en vivo gratis?</div>
              <div>• Puedes usar <strong>OBS Studio</strong> en un portátil conectado a la cámara.</div>
              <div>• O una app móvil gratuita como <strong>Larix Broadcaster</strong> en tu iPhone/Android.</div>
              <div>• La IA de CamiLytics Cloud procesará cada segundo en directo para enviar alertas al banquillo en tiempo real.</div>
            </div>

            <button
              onClick={handleConnectLive}
              disabled={isLiveConnected}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 hover:from-emerald-400 hover:to-cyan-400 text-slate-950 font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition-all mt-2"
            >
              {isLiveConnected ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Sincronizando flujo en directo con la IA...</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 fill-current" />
                  <span>Conectar Filmación en Vivo</span>
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
