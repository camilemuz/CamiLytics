import { PitchPosition } from '../types/tracking';

/**
 * Motor de Homografía y Proyección Geométrica 2D
 * Transforma coordenadas de perspectiva de cámara de vídeo a metros reales en el campo (105m x 68m).
 */
export class HomographyEngine {
  // Dimensiones estándar del terreno de juego según normativa FIFA
  public static readonly PITCH_LENGTH_METERS = 105;
  public static readonly PITCH_WIDTH_METERS = 68;

  /**
   * Calcula la distancia euclidiana en metros reales entre dos puntos del campo.
   */
  public static calculateDistanceMeters(p1: PitchPosition, p2: PitchPosition): number {
    const dx = p1.x - p2.x;
    const dy = p1.y - p2.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  /**
   * Transforma coordenadas métricas del campo (0..105, 0..68) a coordenadas normalizadas de canvas (0..1, 0..1).
   */
  public static pitchToNormalizedCanvas(pos: PitchPosition): { x: number; y: number } {
    return {
      x: Math.max(0, Math.min(1, pos.x / this.PITCH_LENGTH_METERS)),
      y: Math.max(0, Math.min(1, pos.y / this.PITCH_WIDTH_METERS))
    };
  }

  /**
   * Transforma coordenadas normalizadas de canvas (0..1, 0..1) a coordenadas métricas reales (0..105, 0..68).
   */
  public static normalizedCanvasToPitch(norm: { x: number; y: number }): PitchPosition {
    return {
      x: norm.x * this.PITCH_LENGTH_METERS,
      y: norm.y * this.PITCH_WIDTH_METERS
    };
  }

  /**
   * Aplica una matriz de homografía 3x3 para proyectar un punto (x, y) de la cámara al plano del campo.
   */
  public static applyHomography(x: number, y: number, H: number[][]): { x: number; y: number } {
    const denom = H[2][0] * x + H[2][1] * y + H[2][2];
    if (Math.abs(denom) < 1e-7) {
      return { x: 0, y: 0 };
    }
    const xProj = (H[0][0] * x + H[0][1] * y + H[0][2]) / denom;
    const yProj = (H[1][0] * x + H[1][1] * y + H[1][2]) / denom;
    return { x: xProj, y: yProj };
  }

  /**
   * Determina en qué tercio táctico se encuentra la jugada:
   * 'defensive' (0-35m), 'middle' (35-70m), 'attacking' (70-105m)
   */
  public static getTacticalThird(xMeters: number): 'defensive' | 'middle' | 'attacking' {
    if (xMeters < 35) return 'defensive';
    if (xMeters < 70) return 'middle';
    return 'attacking';
  }

  /**
   * Determina la Zona Táctica (Zona 1 Inicial, Zona 2 Creación, Zona 3 Finalización)
   * respetando la dirección de ataque del equipo local.
   */
  public static getPitchZone(
    xMeters: number,
    attackDirection: 'left-to-right' | 'right-to-left' = 'left-to-right'
  ): 'ZONA_1' | 'ZONA_2' | 'ZONA_3' {
    const clampedX = Math.max(0, Math.min(this.PITCH_LENGTH_METERS, xMeters));
    const effectiveX =
      attackDirection === 'left-to-right' ? clampedX : this.PITCH_LENGTH_METERS - clampedX;
    if (effectiveX < 35) return 'ZONA_1';
    if (effectiveX < 70) return 'ZONA_2';
    return 'ZONA_3';
  }

  /**
   * Determina si una posición está dentro del área penal (Área grande 16.5m).
   */
  public static isInPenaltyBox(pos: PitchPosition, targetGoal: 'left' | 'right'): boolean {
    const boxWidthY = 40.32; // Ancho del área grande
    const minY = (this.PITCH_WIDTH_METERS - boxWidthY) / 2;
    const maxY = minY + boxWidthY;

    if (pos.y < minY || pos.y > maxY) return false;

    if (targetGoal === 'left') {
      return pos.x <= 16.5;
    } else {
      return pos.x >= (this.PITCH_LENGTH_METERS - 16.5);
    }
  }
}
