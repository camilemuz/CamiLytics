import { describe, it, expect } from 'vitest';
import { EventDetector } from '../src/engine/eventDetector';
import { MatchFrame } from '../src/types/tracking';

describe('EventDetector - Algoritmo de Detección Automática de Faltas y Goles', () => {
  it('debe detectar una falta cuando hay colisión cercana entre rivales y frenada súbita del balón', () => {
    const prevFrame: MatchFrame = {
      frameIndex: 1,
      timestamp: 10.0,
      players: [
        { id: 'H10', number: 10, name: 'Local FWD', team: 'home', role: 'FWD', bbox: { x: 0.5, y: 0.5, width: 0.05, height: 0.1 }, pitchPos: { x: 50, y: 34 }, speedKmh: 24 },
        { id: 'A04', number: 4, name: 'Away DEF', team: 'away', role: 'DEF', bbox: { x: 0.52, y: 0.5, width: 0.05, height: 0.1 }, pitchPos: { x: 52, y: 34 }, speedKmh: 22 }
      ],
      ball: { bbox: { x: 0.5, y: 0.5, width: 0.02, height: 0.02 }, pitchPos: { x: 50, y: 34 }, speedKmh: 35, heightMeters: 0, isInPlay: true },
      possessionTeam: 'home',
      dangerIndex: 50
    };

    const currFrame: MatchFrame = {
      frameIndex: 2,
      timestamp: 10.2,
      players: [
        { id: 'H10', number: 10, name: 'Local FWD', team: 'home', role: 'FWD', bbox: { x: 0.5, y: 0.5, width: 0.05, height: 0.1 }, pitchPos: { x: 50, y: 34 }, speedKmh: 5 },
        { id: 'A04', number: 4, name: 'Away DEF', team: 'away', role: 'DEF', bbox: { x: 0.51, y: 0.5, width: 0.05, height: 0.1 }, pitchPos: { x: 50.8, y: 34 }, speedKmh: 4 }
      ],
      ball: { bbox: { x: 0.5, y: 0.5, width: 0.02, height: 0.02 }, pitchPos: { x: 50, y: 34 }, speedKmh: 3, heightMeters: 0, isInPlay: true },
      possessionTeam: 'home',
      dangerIndex: 50
    };

    const nextFrame: MatchFrame = {
      frameIndex: 3,
      timestamp: 10.4,
      players: currFrame.players,
      ball: { ...currFrame.ball, speedKmh: 0 },
      possessionTeam: 'home',
      dangerIndex: 10
    };

    const event = EventDetector.detectFoul(prevFrame, currFrame, nextFrame);
    expect(event).not.toBeNull();
    expect(event?.type).toBe('FOUL');
    expect(event?.primaryPlayerId).toBe('H10');
    expect(event?.secondaryPlayerId).toBe('A04');
  });

  it('debe detectar un gol cuando el balón va a alta velocidad hacia la portería rival', () => {
    const prevFrame: MatchFrame = {
      frameIndex: 10,
      timestamp: 45.0,
      players: [{ id: 'H09', number: 9, name: 'Delantero', team: 'home', role: 'FWD', bbox: { x: 0.8, y: 0.5, width: 0.05, height: 0.1 }, pitchPos: { x: 88, y: 34 }, speedKmh: 28, hasBall: true }],
      ball: { bbox: { x: 0.8, y: 0.5, width: 0.02, height: 0.02 }, pitchPos: { x: 88, y: 34 }, speedKmh: 30, heightMeters: 0, isInPlay: true },
      possessionTeam: 'home',
      dangerIndex: 85
    };

    const currFrame: MatchFrame = {
      frameIndex: 11,
      timestamp: 45.2,
      players: prevFrame.players,
      ball: { bbox: { x: 0.9, y: 0.5, width: 0.02, height: 0.02 }, pitchPos: { x: 96, y: 34 }, speedKmh: 95, heightMeters: 1.2, isInPlay: true },
      possessionTeam: 'home',
      dangerIndex: 98
    };

    const nextFrame: MatchFrame = {
      frameIndex: 12,
      timestamp: 45.4,
      players: prevFrame.players,
      ball: { bbox: { x: 0.98, y: 0.5, width: 0.02, height: 0.02 }, pitchPos: { x: 104.8, y: 34 }, speedKmh: 0, heightMeters: 1.0, isInPlay: true },
      possessionTeam: 'home',
      dangerIndex: 100
    };

    const event = EventDetector.detectShotOrGoal(prevFrame, currFrame, nextFrame);
    expect(event).not.toBeNull();
    expect(event?.type).toBe('GOAL');
  });
});
