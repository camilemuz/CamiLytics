import { MatchFrame } from '../types/tracking';
import { TelestratorElement } from '../types/telestrator';
import { TrackingEngine } from './trackingEngine';
import { TelestratorEngine } from './telestratorEngine';

export interface RenderClipOptions {
  frames: MatchFrame[];
  telestratorElements: TelestratorElement[];
  startTime: number;
  endTime: number;
  matchTitle: string;
  homeColor?: string;
  awayColor?: string;
  onProgress?: (progressPercent: number) => void;
}

/**
 * Motor de Renderizado y Exportación de Clips de Vídeo con Telestrator e IA Incrustados.
 * Utiliza HTML5 Canvas captureStream y MediaRecorder nativo para generar archivos de vídeo listos para WhatsApp y redes sociales.
 */
export class VideoExporterEngine {
  /**
   * Renderiza una secuencia de fotogramas con dibujos y compila un archivo de vídeo descargable.
   */
  public static async exportClipToVideo(options: RenderClipOptions): Promise<Blob> {
    return new Promise((resolve, reject) => {
      const width = 1280;
      const height = 720;
      const fps = 30;

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');

      if (!ctx) {
        reject(new Error('No se pudo inicializar el contexto de Canvas 2D.'));
        return;
      }

      // Configurar captura de stream desde el canvas
      const stream = canvas.captureStream(fps);

      // Determinar el mejor formato soportado por el navegador
      let mimeType = 'video/webm;codecs=vp9';
      if (MediaRecorder.isTypeSupported('video/mp4')) {
        mimeType = 'video/mp4';
      } else if (MediaRecorder.isTypeSupported('video/webm;codecs=h264')) {
        mimeType = 'video/webm;codecs=h264';
      } else if (MediaRecorder.isTypeSupported('video/webm')) {
        mimeType = 'video/webm';
      }

      const recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 5000000 // 5 Mbps para excelente calidad HD
      });

      const chunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) {
          chunks.push(e.data);
        }
      };

      recorder.onstop = () => {
        const finalBlob = new Blob(chunks, { type: mimeType });
        resolve(finalBlob);
      };

      recorder.onerror = (err) => {
        reject(err);
      };

      recorder.start();

      // Duración y frames totales a renderizar
      const totalDuration = Math.max(1, options.endTime - options.startTime);
      const totalSteps = Math.floor(totalDuration * fps);

      const renderFrame = async (step: number): Promise<void> => {
        if (step > totalSteps) {
          // Wait a bit for the last frame to be encoded, then stop
          await new Promise(r => setTimeout(r, 300));
          recorder.stop();
          return;
        }

        const currentSec = options.startTime + (step / fps);
        const progress = Math.min(100, Math.floor((step / totalSteps) * 100));
        if (options.onProgress) options.onProgress(progress);

        // 1. Obtener frame actual
        const frame = TrackingEngine.getFrameAtTime(options.frames, currentSec);

        // 2. Dibujar fondo de césped
        this.drawPitchBackground(ctx, width, height);

        // 3. Dibujar jugadores y balón con IA
        if (frame) {
          TrackingEngine.renderTrackingOverlay(ctx, frame, width, height, {
            showBoxes: true,
            showNames: true,
            showSpeed: true,
            showBallTrail: true,
            homeColor: options.homeColor,
            awayColor: options.awayColor
          });
        }

        // 4. Dibujar Telestrator (Flechas, focos, zonas, distancias)
        TelestratorEngine.renderElements(ctx, options.telestratorElements, width, height);

        // 5. Dibujar Banner de Transmisión TV Profesional (Scoreboard y Watermark)
        this.drawBroadcastWatermark(ctx, width, height, currentSec);

        // Wait for next frame timing
        await new Promise(r => setTimeout(r, 1000 / fps));
        return renderFrame(step + 1);
      };

      renderFrame(0).catch(err => reject(err));
    });
  }

  private static drawPitchBackground(ctx: CanvasRenderingContext2D, width: number, height: number): void {
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, '#0a3820');
    grad.addColorStop(0.5, '#0e4a2b');
    grad.addColorStop(1, '#082f1b');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    // Franjas de corte
    const stripes = 12;
    const stripeW = width / stripes;
    for (let i = 0; i < stripes; i += 2) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
      ctx.fillRect(i * stripeW, 0, stripeW, height);
    }

    // Líneas
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(width * 0.05, height * 0.12, width * 0.9, height * 0.76);
    ctx.beginPath();
    ctx.moveTo(width * 0.5, height * 0.12);
    ctx.lineTo(width * 0.5, height * 0.88);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(width * 0.5, height * 0.5, width * 0.08, height * 0.14, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeRect(width * 0.05, height * 0.28, width * 0.13, height * 0.44);
    ctx.strokeRect(width * 0.82, height * 0.28, width * 0.13, height * 0.44);
  }

  private static drawBroadcastWatermark(
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    timeSec: number
  ): void {
    // Banner superior izquierdo
    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
    ctx.beginPath();
    ctx.roundRect(24, 24, 340, 38, 8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(0, 245, 212, 0.4)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = 'bold 13px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#00F5D4';
    ctx.textAlign = 'left';
    ctx.fillText('⚡ CamiLytics AI Pro', 36, 48);

    const m = Math.floor(timeSec / 60);
    const s = Math.floor(timeSec % 60);
    const timeStr = `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    ctx.font = 'bold 12px "JetBrains Mono", monospace';
    ctx.fillStyle = '#F8FAFC';
    ctx.fillText(`• ${timeStr}`, 210, 48);

    // Watermark inferior derecho
    ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
    ctx.beginPath();
    ctx.roundRect(width - 240, height - 36, 216, 26, 6);
    ctx.fill();
    ctx.font = '10px "Plus Jakarta Sans", sans-serif';
    ctx.fillStyle = '#94A3B8';
    ctx.fillText('Videoanálisis Táctico Oficial', width - 230, height - 20);
  }
}
