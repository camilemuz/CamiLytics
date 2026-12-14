import { describe, it, expect } from 'vitest';
import { HomographyEngine } from '../src/engine/homographyEngine';

describe('HomographyEngine - Geometría y Proyección 2D del Terreno de Juego', () => {
  it('debe calcular correctamente la distancia euclidiana en metros entre dos puntos', () => {
    const p1 = { x: 10, y: 10 };
    const p2 = { x: 10, y: 20 };
    const dist = HomographyEngine.calculateDistanceMeters(p1, p2);
    expect(dist).toBeCloseTo(10, 2);
  });

  it('debe normalizar coordenadas métricas de campo a coordenadas de canvas entre 0 y 1', () => {
    const pitchPos = { x: 52.5, y: 34 }; // Punto central exacto (105/2, 68/2)
    const norm = HomographyEngine.pitchToNormalizedCanvas(pitchPos);
    expect(norm.x).toBeCloseTo(0.5, 2);
    expect(norm.y).toBeCloseTo(0.5, 2);
  });

  it('debe revertir coordenadas de canvas a coordenadas métricas de campo', () => {
    const norm = { x: 0.5, y: 0.5 };
    const pitchPos = HomographyEngine.normalizedCanvasToPitch(norm);
    expect(pitchPos.x).toBeCloseTo(52.5, 2);
    expect(pitchPos.y).toBeCloseTo(34, 2);
  });

  it('debe identificar correctamente los tercios tácticos del campo', () => {
    expect(HomographyEngine.getTacticalThird(20)).toBe('defensive');
    expect(HomographyEngine.getTacticalThird(50)).toBe('middle');
    expect(HomographyEngine.getTacticalThird(85)).toBe('attacking');
  });

  it('debe detectar si un punto está dentro del área penal reglamentaria', () => {
    // Dentro del área izquierda
    expect(HomographyEngine.isInPenaltyBox({ x: 10, y: 34 }, 'left')).toBe(true);
    // Fuera de banda
    expect(HomographyEngine.isInPenaltyBox({ x: 10, y: 5 }, 'left')).toBe(false);
  });
});
