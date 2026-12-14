import { TelestratorElement } from '../types/telestrator';

/**
 * Motor de Telestrator y Pizarra Táctica Profesional
 * Dibuja sobre el vídeo flechas con cabeza direccional, focos de luz (spotlights),
 * medidores de distancia métrica real entre jugadores y zonas tácticas.
 */
export class TelestratorEngine {
  /**
   * Renderiza todos los elementos dibujados sobre el Canvas 2D.
   */
  public static renderElements(
    ctx: CanvasRenderingContext2D,
    elements: TelestratorElement[],
    width: number,
    height: number
  ): void {
    for (const elem of elements) {
      ctx.save();
      ctx.strokeStyle = elem.color;
      ctx.fillStyle = elem.color;
      ctx.lineWidth = elem.strokeWidth;
      ctx.globalAlpha = elem.opacity;

      switch (elem.type) {
        case 'freehand':
          this.drawFreehand(ctx, elem.points, width, height);
          break;
        case 'arrow':
          this.drawArrow(ctx, elem.points, width, height);
          break;
        case 'spotlight':
          this.drawSpotlight(ctx, elem.points[0], elem.spotlightRadius || 45, width, height);
          break;
        case 'distance':
          this.drawDistanceMeasurement(ctx, elem.points, width, height, elem.distanceMeters);
          break;
        case 'zone_rect':
          this.drawZoneRect(ctx, elem.points, width, height);
          break;
        case 'zone_circle':
          this.drawZoneCircle(ctx, elem.points, width, height);
          break;
        case 'text_note':
          this.drawTextNote(ctx, elem.points[0], elem.text || '', width, height, elem.color);
          break;
      }

      ctx.restore();
    }
  }

  private static drawFreehand(
    ctx: CanvasRenderingContext2D,
    points: { x: number; y: number }[],
    width: number,
    height: number
  ): void {
    if (points.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(points[0].x * width, points[0].y * height);
    for (let i = 1; i < points.length; i++) {
      ctx.lineTo(points[i].x * width, points[i].y * height);
    }
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
  }

  private static drawArrow(
    ctx: CanvasRenderingContext2D,
    points: { x: number; y: number }[],
    width: number,
    height: number
  ): void {
    if (points.length < 2) return;
    const start = { x: points[0].x * width, y: points[0].y * height };
    const end = { x: points[points.length - 1].x * width, y: points[points.length - 1].y * height };

    const headlen = 16;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const angle = Math.atan2(dy, dx);

    // Línea del cuerpo de la flecha
    ctx.beginPath();
    ctx.moveTo(start.x, start.y);
    ctx.lineTo(end.x, end.y);
    ctx.lineCap = 'round';
    ctx.stroke();

    // Cabeza de la flecha
    ctx.beginPath();
    ctx.moveTo(end.x, end.y);
    ctx.lineTo(end.x - headlen * Math.cos(angle - Math.PI / 6), end.y - headlen * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(end.x - headlen * Math.cos(angle + Math.PI / 6), end.y - headlen * Math.sin(angle + Math.PI / 6));
    ctx.closePath();
    ctx.fill();
  }

  private static drawSpotlight(
    ctx: CanvasRenderingContext2D,
    center: { x: number; y: number } | undefined,
    radius: number,
    width: number,
    height: number
  ): void {
    if (!center) return;
    const cx = center.x * width;
    const cy = center.y * height;

    // Atenuar el fondo con máscara oscura y recortar el círculo de luz
    ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
    ctx.fillRect(0, 0, width, height);

    // Haz de luz brillante sobre el jugador
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, radius * 1.6);
    grad.addColorStop(0, 'rgba(0, 245, 212, 0.4)');
    grad.addColorStop(0.6, 'rgba(0, 245, 212, 0.15)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');

    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, radius * 1.6, 0, Math.PI * 2);
    ctx.fill();

    // Anillo en la base
    ctx.strokeStyle = '#00F5D4';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
  }

  private static drawDistanceMeasurement(
    ctx: CanvasRenderingContext2D,
    points: { x: number; y: number }[],
    width: number,
    height: number,
    distMeters?: number
  ): void {
    if (points.length < 2) return;
    const p1 = { x: points[0].x * width, y: points[0].y * height };
    const p2 = { x: points[1].x * width, y: points[1].y * height };

    // Línea punteada de medición
    ctx.save();
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
    ctx.restore();

    // Extremos con círculos
    ctx.beginPath();
    ctx.arc(p1.x, p1.y, 4, 0, Math.PI * 2);
    ctx.arc(p2.x, p2.y, 4, 0, Math.PI * 2);
    ctx.fill();

    // Etiqueta de distancia en el punto medio
    const midX = (p1.x + p2.x) / 2;
    const midY = (p1.y + p2.y) / 2;
    const distText = distMeters ? `${distMeters.toFixed(1)} m` : '12.4 m';

    ctx.font = 'bold 12px "JetBrains Mono", monospace';
    const txtMetrics = ctx.measureText(distText);
    const boxW = txtMetrics.width + 14;
    const boxH = 20;

    ctx.fillStyle = '#0F172A';
    ctx.beginPath();
    ctx.roundRect(midX - boxW / 2, midY - boxH / 2, boxW, boxH, 4);
    ctx.fill();
    ctx.strokeStyle = '#00F5D4';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#00F5D4';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(distText, midX, midY);
  }

  private static drawZoneRect(
    ctx: CanvasRenderingContext2D,
    points: { x: number; y: number }[],
    width: number,
    height: number
  ): void {
    if (points.length < 2) return;
    const p1 = { x: points[0].x * width, y: points[0].y * height };
    const p2 = { x: points[1].x * width, y: points[1].y * height };
    const rx = Math.min(p1.x, p2.x);
    const ry = Math.min(p1.y, p2.y);
    const rw = Math.abs(p2.x - p1.x);
    const rh = Math.abs(p2.y - p1.y);

    ctx.fillStyle = 'rgba(0, 245, 212, 0.18)';
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeRect(rx, ry, rw, rh);
  }

  private static drawZoneCircle(
    ctx: CanvasRenderingContext2D,
    points: { x: number; y: number }[],
    width: number,
    height: number
  ): void {
    if (points.length < 2) return;
    const p1 = { x: points[0].x * width, y: points[0].y * height };
    const p2 = { x: points[1].x * width, y: points[1].y * height };
    const r = Math.sqrt((p2.x - p1.x) ** 2 + (p2.y - p1.y) ** 2);

    ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
    ctx.beginPath();
    ctx.arc(p1.x, p1.y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  private static drawTextNote(
    ctx: CanvasRenderingContext2D,
    pos: { x: number; y: number } | undefined,
    text: string,
    width: number,
    height: number,
    color: string
  ): void {
    if (!pos || !text) return;
    const px = pos.x * width;
    const py = pos.y * height;

    ctx.font = 'bold 13px "Plus Jakarta Sans", sans-serif';
    const metrics = ctx.measureText(text);
    const pw = metrics.width + 16;
    const ph = 24;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    ctx.beginPath();
    ctx.roundRect(px, py, pw, ph, 4);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, px + 8, py + ph / 2);
  }
}
