import { describe, it, expect } from 'vitest';
import { TrackingEngine } from '../src/engine/trackingEngine';
import { MatchFrame } from '../src/types/tracking';

describe('TrackingEngine - Recuperación e Interpolación de Fotogramas', () => {
  const dummyFrames: MatchFrame[] = [
    {
      frameIndex: 0,
      timestamp: 0.0,
      players: [],
      ball: { bbox: { x: 0, y: 0, width: 0, height: 0 }, pitchPos: { x: 0, y: 0 }, speedKmh: 0, heightMeters: 0, isInPlay: true },
      possessionTeam: 'home',
      dangerIndex: 0
    },
    {
      frameIndex: 1,
      timestamp: 10.0,
      players: [],
      ball: { bbox: { x: 0, y: 0, width: 0, height: 0 }, pitchPos: { x: 0, y: 0 }, speedKmh: 0, heightMeters: 0, isInPlay: true },
      possessionTeam: 'home',
      dangerIndex: 0
    },
    {
      frameIndex: 2,
      timestamp: 20.0,
      players: [],
      ball: { bbox: { x: 0, y: 0, width: 0, height: 0 }, pitchPos: { x: 0, y: 0 }, speedKmh: 0, heightMeters: 0, isInPlay: true },
      possessionTeam: 'home',
      dangerIndex: 0
    }
  ];

  it('debe devolver null si el array de frames está vacío', () => {
    expect(TrackingEngine.getFrameAtTime([], 5)).toBeNull();
  });

  it('debe retornar el frame exacto o más próximo en tiempo', () => {
    const frame = TrackingEngine.getFrameAtTime(dummyFrames, 10.0);
    expect(frame?.frameIndex).toBe(1);
  });

  it('debe acotar correctamente tiempos fuera de rango', () => {
    expect(TrackingEngine.getFrameAtTime(dummyFrames, -5)?.frameIndex).toBe(0);
    expect(TrackingEngine.getFrameAtTime(dummyFrames, 50)?.frameIndex).toBe(2);
  });
});
