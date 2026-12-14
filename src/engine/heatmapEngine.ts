import { HomographyEngine } from './homographyEngine';

export interface HeatPoint {
  x: number; // Metros en campo (0 a 105)
  y: number; // Metros en campo (0 a 68)
  intensity: number; // 0.0 a 1.0
}

/**
 * Motor de Mapas de Calor Tácticos (Heatmap Engine)
 * Renderiza distribuciones de densidad gaussianas sobre el terreno de juego 2D.
 */
export class HeatmapEngine {
  /**
   * Renderiza el mapa de calor sobre un Canvas 2D dado un conjunto de puntos.
   */
  public static renderHeatmap(
    ctx: CanvasRenderingContext2D,
    points: HeatPoint[],
    canvasWidth: number,
    canvasHeight: number,
    options: {
      radius?: number;
      blur?: number;
      opacity?: number;
    } = {}
  ): void {
    if (!points || points.length === 0) return;

    const radius = options.radius || Math.max(15, canvasWidth * 0.045);
    const opacity = options.opacity !== undefined ? options.opacity : 0.65;

    // Crear canvas temporal para calcular intensidades en escala de grises / alfa
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = canvasWidth;
    tempCanvas.height = canvasHeight;
    const tempCtx = tempCanvas.getContext('2d');
    if (!tempCtx) return;

    // Dibujar cada punto gaussiano
    for (const pt of points) {
      const norm = HomographyEngine.pitchToNormalizedCanvas({ x: pt.x, y: pt.y });
      const px = norm.x * canvasWidth;
      const py = norm.y * canvasHeight;

      const radGrad = tempCtx.createRadialGradient(px, py, 0, px, py, radius);
      const alpha = Math.min(1, Math.max(0.1, pt.intensity));
      radGrad.addColorStop(0, `rgba(0,0,0,${alpha})`);
      radGrad.addColorStop(0.5, `rgba(0,0,0,${alpha * 0.5})`);
      radGrad.addColorStop(1, 'rgba(0,0,0,0)');

      tempCtx.fillStyle = radGrad;
      tempCtx.beginPath();
      tempCtx.arc(px, py, radius, 0, Math.PI * 2);
      tempCtx.fill();
    }

    // Colorear el gradiente térmico (Azul -> Verde -> Amarillo -> Rojo)
    const imgData = tempCtx.getImageData(0, 0, canvasWidth, canvasHeight);
    const data = imgData.data;

    // Paleta de gradiente térmico
    const palette = this.createColorPalette();

    for (let i = 0; i < data.length; i += 4) {
      const alphaVal = data[i + 3];
      if (alphaVal > 0) {
        const palIdx = alphaVal * 4;
        data[i] = palette[palIdx];         // R
        data[i + 1] = palette[palIdx + 1]; // G
        data[i + 2] = palette[palIdx + 2]; // B
        data[i + 3] = Math.floor(alphaVal * opacity); // Alpha
      }
    }

    tempCtx.putImageData(imgData, 0, 0);

    // Dibujar sobre el canvas principal
    ctx.drawImage(tempCanvas, 0, 0);
  }

  /**
   * Genera una paleta de 256 colores para el mapa de calor (Azul -> Cian -> Verde -> Amarillo -> Rojo).
   */
  private static createColorPalette(): Uint8ClampedArray {
    const paletteCanvas = document.createElement('canvas');
    paletteCanvas.width = 256;
    paletteCanvas.height = 1;
    const pCtx = paletteCanvas.getContext('2d');
    if (!pCtx) return new Uint8ClampedArray(256 * 4);

    const gradient = pCtx.createLinearGradient(0, 0, 256, 0);
    gradient.addColorStop(0.0, 'rgba(0, 0, 255, 0)');
    gradient.addColorStop(0.2, 'rgba(0, 245, 212, 0.4)');
    gradient.addColorStop(0.4, 'rgba(0, 255, 128, 0.7)');
    gradient.addColorStop(0.7, 'rgba(255, 230, 0, 0.85)');
    gradient.addColorStop(0.9, 'rgba(255, 75, 75, 0.95)');
    gradient.addColorStop(1.0, 'rgba(255, 0, 0, 1.0)');

    pCtx.fillStyle = gradient;
    pCtx.fillRect(0, 0, 256, 1);

    return pCtx.getImageData(0, 0, 256, 1).data;
  }
}
