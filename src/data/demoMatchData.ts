import { MatchMetadata, PlayerStats } from '../types/match';
import { MatchEvent } from '../types/events';
import { MatchFrame, PlayerTrackFrame } from '../types/tracking';

// Jugadores del Equipo Local (Azul - Camilnet FC)
const homePlayers: PlayerStats[] = [
  { id: 'H01', number: 1, name: 'T. Courtois (P)', team: 'home', role: 'GK', totalDistanceKm: 4.8, topSpeedKmh: 21.4, sprintsCount: 3, passesCompleted: 24, passesAttempted: 26, turnovers: 1, interceptions: 8, foulsCommitted: 0, foulsDrawn: 1, shots: 0, goals: 0, rating: 8.7, heatPoints: [{ x: 6, y: 34, intensity: 0.95 }, { x: 10, y: 34, intensity: 0.5 }] },
  { id: 'H02', number: 2, name: 'D. Carvajal', team: 'home', role: 'DEF', totalDistanceKm: 10.4, topSpeedKmh: 33.2, sprintsCount: 22, passesCompleted: 58, passesAttempted: 64, turnovers: 4, interceptions: 7, foulsCommitted: 2, foulsDrawn: 3, shots: 1, goals: 0, rating: 7.9, heatPoints: [{ x: 45, y: 12, intensity: 0.8 }, { x: 75, y: 10, intensity: 0.9 }] },
  { id: 'H03', number: 3, name: 'E. Militao', team: 'home', role: 'DEF', totalDistanceKm: 9.6, topSpeedKmh: 34.1, sprintsCount: 16, passesCompleted: 72, passesAttempted: 75, turnovers: 2, interceptions: 11, foulsCommitted: 1, foulsDrawn: 2, shots: 1, goals: 0, rating: 8.4, heatPoints: [{ x: 30, y: 25, intensity: 0.85 }, { x: 40, y: 28, intensity: 0.6 }] },
  { id: 'H04', number: 4, name: 'D. Alaba', team: 'home', role: 'DEF', totalDistanceKm: 9.8, topSpeedKmh: 32.5, sprintsCount: 14, passesCompleted: 80, passesAttempted: 84, turnovers: 3, interceptions: 9, foulsCommitted: 1, foulsDrawn: 1, shots: 0, goals: 0, rating: 8.1, heatPoints: [{ x: 30, y: 45, intensity: 0.85 }, { x: 45, y: 48, intensity: 0.6 }] },
  { id: 'H05', number: 23, name: 'F. Mendy', team: 'home', role: 'DEF', totalDistanceKm: 10.8, topSpeedKmh: 33.8, sprintsCount: 20, passesCompleted: 54, passesAttempted: 59, turnovers: 5, interceptions: 6, foulsCommitted: 2, foulsDrawn: 2, shots: 0, goals: 0, rating: 7.8, heatPoints: [{ x: 48, y: 58, intensity: 0.8 }, { x: 72, y: 60, intensity: 0.75 }] },
  { id: 'H06', number: 8, name: 'T. Kroos', team: 'home', role: 'MID', totalDistanceKm: 11.2, topSpeedKmh: 28.6, sprintsCount: 9, passesCompleted: 98, passesAttempted: 102, turnovers: 2, interceptions: 5, foulsCommitted: 1, foulsDrawn: 2, shots: 2, goals: 0, rating: 9.1, heatPoints: [{ x: 50, y: 38, intensity: 0.95 }, { x: 62, y: 40, intensity: 0.8 }] },
  { id: 'H07', number: 10, name: 'L. Modric (C)', team: 'home', role: 'MID', totalDistanceKm: 11.6, topSpeedKmh: 31.2, sprintsCount: 18, passesCompleted: 88, passesAttempted: 93, turnovers: 4, interceptions: 8, foulsCommitted: 1, foulsDrawn: 4, shots: 3, goals: 1, rating: 9.5, heatPoints: [{ x: 65, y: 32, intensity: 0.95 }, { x: 78, y: 30, intensity: 0.85 }] },
  { id: 'H08', number: 15, name: 'F. Valverde', team: 'home', role: 'MID', totalDistanceKm: 12.4, topSpeedKmh: 35.8, sprintsCount: 31, passesCompleted: 62, passesAttempted: 68, turnovers: 3, interceptions: 12, foulsCommitted: 3, foulsDrawn: 2, shots: 4, goals: 1, rating: 9.3, heatPoints: [{ x: 58, y: 18, intensity: 0.9 }, { x: 82, y: 22, intensity: 0.95 }] },
  { id: 'H09', number: 11, name: 'Rodrygo', team: 'home', role: 'FWD', totalDistanceKm: 10.6, topSpeedKmh: 34.4, sprintsCount: 26, passesCompleted: 42, passesAttempted: 48, turnovers: 6, interceptions: 4, foulsCommitted: 1, foulsDrawn: 3, shots: 3, goals: 0, rating: 8.2, heatPoints: [{ x: 80, y: 15, intensity: 0.85 }, { x: 92, y: 25, intensity: 0.9 }] },
  { id: 'H10', number: 7, name: 'Vinicius Jr.', team: 'home', role: 'FWD', totalDistanceKm: 11.1, topSpeedKmh: 36.5, sprintsCount: 34, passesCompleted: 46, passesAttempted: 53, turnovers: 7, interceptions: 3, foulsCommitted: 1, foulsDrawn: 6, shots: 5, goals: 1, rating: 9.6, heatPoints: [{ x: 82, y: 55, intensity: 0.98 }, { x: 96, y: 48, intensity: 0.95 }] },
  { id: 'H11', number: 5, name: 'J. Bellingham', team: 'home', role: 'FWD', totalDistanceKm: 12.1, topSpeedKmh: 33.9, sprintsCount: 28, passesCompleted: 52, passesAttempted: 58, turnovers: 5, interceptions: 6, foulsCommitted: 2, foulsDrawn: 4, shots: 4, goals: 1, rating: 9.2, heatPoints: [{ x: 78, y: 34, intensity: 0.95 }, { x: 95, y: 34, intensity: 0.9 }] }
];

// Jugadores del Equipo Visitante (Rojo - Red Star Analytics)
const awayPlayers: PlayerStats[] = [
  { id: 'A01', number: 1, name: 'M. Neuer (P)', team: 'away', role: 'GK', totalDistanceKm: 5.2, topSpeedKmh: 22.8, sprintsCount: 4, passesCompleted: 38, passesAttempted: 42, turnovers: 2, interceptions: 7, foulsCommitted: 0, foulsDrawn: 0, shots: 0, goals: 0, rating: 7.6, heatPoints: [{ x: 99, y: 34, intensity: 0.95 }] },
  { id: 'A02', number: 2, name: 'K. Walker', team: 'away', role: 'DEF', totalDistanceKm: 10.9, topSpeedKmh: 35.6, sprintsCount: 27, passesCompleted: 64, passesAttempted: 70, turnovers: 4, interceptions: 8, foulsCommitted: 3, foulsDrawn: 1, shots: 0, goals: 0, rating: 7.4, heatPoints: [{ x: 60, y: 58, intensity: 0.85 }] },
  { id: 'A03', number: 3, name: 'R. Dias', team: 'away', role: 'DEF', totalDistanceKm: 9.9, topSpeedKmh: 32.1, sprintsCount: 13, passesCompleted: 85, passesAttempted: 89, turnovers: 1, interceptions: 10, foulsCommitted: 2, foulsDrawn: 1, shots: 1, goals: 0, rating: 7.7, heatPoints: [{ x: 75, y: 44, intensity: 0.8 }] },
  { id: 'A04', number: 4, name: 'V. van Dijk (C)', team: 'away', role: 'DEF', totalDistanceKm: 9.7, topSpeedKmh: 32.8, sprintsCount: 15, passesCompleted: 88, passesAttempted: 92, turnovers: 1, interceptions: 12, foulsCommitted: 1, foulsDrawn: 2, shots: 1, goals: 0, rating: 8.0, heatPoints: [{ x: 75, y: 24, intensity: 0.85 }] },
  { id: 'A05', number: 5, name: 'A. Robertson', team: 'away', role: 'DEF', totalDistanceKm: 11.4, topSpeedKmh: 33.4, sprintsCount: 24, passesCompleted: 58, passesAttempted: 66, turnovers: 5, interceptions: 5, foulsCommitted: 3, foulsDrawn: 2, shots: 0, goals: 0, rating: 7.2, heatPoints: [{ x: 55, y: 10, intensity: 0.85 }] },
  { id: 'A06', number: 16, name: 'Rodri', team: 'away', role: 'MID', totalDistanceKm: 12.0, topSpeedKmh: 30.5, sprintsCount: 12, passesCompleted: 104, passesAttempted: 109, turnovers: 3, interceptions: 14, foulsCommitted: 2, foulsDrawn: 3, shots: 2, goals: 0, rating: 8.6, heatPoints: [{ x: 55, y: 34, intensity: 0.95 }] },
  { id: 'A07', number: 17, name: 'K. De Bruyne', team: 'away', role: 'MID', totalDistanceKm: 11.5, topSpeedKmh: 32.7, sprintsCount: 21, passesCompleted: 78, passesAttempted: 88, turnovers: 6, interceptions: 6, foulsCommitted: 1, foulsDrawn: 3, shots: 4, goals: 1, rating: 9.0, heatPoints: [{ x: 42, y: 22, intensity: 0.9 }] },
  { id: 'A08', number: 8, name: 'B. Silva', team: 'away', role: 'MID', totalDistanceKm: 12.7, topSpeedKmh: 31.8, sprintsCount: 25, passesCompleted: 71, passesAttempted: 76, turnovers: 4, interceptions: 7, foulsCommitted: 2, foulsDrawn: 4, shots: 2, goals: 0, rating: 8.1, heatPoints: [{ x: 48, y: 48, intensity: 0.9 }] },
  { id: 'A09', number: 10, name: 'M. Salah', team: 'away', role: 'FWD', totalDistanceKm: 10.5, topSpeedKmh: 34.9, sprintsCount: 29, passesCompleted: 39, passesAttempted: 46, turnovers: 6, interceptions: 3, foulsCommitted: 1, foulsDrawn: 3, shots: 5, goals: 1, rating: 8.8, heatPoints: [{ x: 28, y: 16, intensity: 0.92 }] },
  { id: 'A10', number: 9, name: 'E. Haaland', team: 'away', role: 'FWD', totalDistanceKm: 9.4, topSpeedKmh: 36.2, sprintsCount: 22, passesCompleted: 18, passesAttempted: 22, turnovers: 3, interceptions: 1, foulsCommitted: 2, foulsDrawn: 2, shots: 6, goals: 1, rating: 8.9, heatPoints: [{ x: 16, y: 34, intensity: 0.95 }] },
  { id: 'A11', number: 7, name: 'K. Mbappé', team: 'away', role: 'FWD', totalDistanceKm: 10.7, topSpeedKmh: 37.1, sprintsCount: 32, passesCompleted: 35, passesAttempted: 42, turnovers: 5, interceptions: 2, foulsCommitted: 1, foulsDrawn: 4, shots: 5, goals: 1, rating: 9.1, heatPoints: [{ x: 26, y: 52, intensity: 0.95 }] }
];

// Eventos Detectados Automáticamente por la IA
export const demoEvents: MatchEvent[] = [
  {
    id: 'evt-01',
    type: 'GOAL',
    title: '⚽ ¡GOL! Vinicius Jr. (1-0)',
    description: 'Desborde supersónico por banda izquierda a 35.8 km/h, regate al central y disparo raso ajustado al poste izquierdo (xG: 0.82).',
    timestamp: 18.5,
    duration: 10,
    clipStart: 14.0,
    clipEnd: 24.0,
    team: 'home',
    primaryPlayerId: 'H10',
    secondaryPlayerId: 'A02',
    pitchPos: { x: 98, y: 48 },
    severity: 'critical',
    tags: ['Gol', 'Highlight', 'Desborde', 'xG Alto'],
    aiConfidence: 0.99
  },
  {
    id: 'evt-02',
    type: 'FOUL',
    title: '⚠️ Falta Táctica y Tarjeta (Walker)',
    description: 'Entrada a destiempo de K. Walker frenando el contraataque de Vinicius Jr. en transición ofensiva abierta.',
    timestamp: 34.0,
    duration: 8,
    clipStart: 30.5,
    clipEnd: 38.5,
    team: 'away',
    primaryPlayerId: 'H10',
    secondaryPlayerId: 'A02',
    pitchPos: { x: 62, y: 56 },
    severity: 'high',
    tags: ['Falta', 'Tarjeta Amarilla', 'Transición', 'Táctica'],
    aiConfidence: 0.95
  },
  {
    id: 'evt-03',
    type: 'SHOT_ON_TARGET',
    title: '🧤 Gran Parada de Courtois (Tiro De Bruyne)',
    description: 'Disparo de volea desde la frontal del área a 104 km/h repelido a mano cambiada por T. Courtois.',
    timestamp: 52.0,
    duration: 8,
    clipStart: 48.0,
    clipEnd: 56.0,
    team: 'away',
    primaryPlayerId: 'A07',
    secondaryPlayerId: 'H01',
    pitchPos: { x: 22, y: 32 },
    severity: 'high',
    tags: ['Tiro a Puerta', 'Parada Pro', 'Tiro Lejano'],
    aiConfidence: 0.96
  },
  {
    id: 'evt-04',
    type: 'GOAL',
    title: '⚽ ¡GOLAZO! K. De Bruyne (1-1)',
    description: 'Golazo desde 24 metros directo a la escuadra derecha a 112 km/h tras recuperación en presión alta (xG: 0.24).',
    timestamp: 75.0,
    duration: 10,
    clipStart: 70.0,
    clipEnd: 80.0,
    team: 'away',
    primaryPlayerId: 'A07',
    pitchPos: { x: 18, y: 30 },
    severity: 'critical',
    tags: ['Golazo', 'Highlight', 'Disparo Exterior', 'Top Goal'],
    aiConfidence: 0.98
  },
  {
    id: 'evt-05',
    type: 'INTERCEPTION',
    title: '🛡️ Recuperación y Pase Filtrado (F. Valverde)',
    description: 'Intercepción en campo propio y aceleración vertical a 34.2 km/h rompiendo dos líneas de presión rival.',
    timestamp: 92.5,
    duration: 8,
    clipStart: 88.5,
    clipEnd: 96.5,
    team: 'home',
    primaryPlayerId: 'H08',
    pitchPos: { x: 52, y: 20 },
    severity: 'medium',
    tags: ['Recuperación', 'Pase Clave', 'Presión'],
    aiConfidence: 0.93
  },
  {
    id: 'evt-06',
    type: 'FOUL',
    title: '⚠️ Falta sobre J. Bellingham en la frontal',
    description: 'Derribo al borde de la media luna tras cambio de ritmo. Posición inmejorable de tiro libre directo.',
    timestamp: 110.0,
    duration: 8,
    clipStart: 106.0,
    clipEnd: 114.0,
    team: 'home',
    primaryPlayerId: 'H11',
    secondaryPlayerId: 'A06',
    pitchPos: { x: 86, y: 34 },
    severity: 'high',
    tags: ['Falta', 'Tiro Libre', 'Peligro Máximo'],
    aiConfidence: 0.94
  },
  {
    id: 'evt-07',
    type: 'GOAL',
    title: '⚽ ¡GOL! F. Valverde (2-1)',
    description: 'Cañonazo teledirigido de tiro libre a 118 km/h imparable para el portero rival. Asedio completado.',
    timestamp: 122.0,
    duration: 10,
    clipStart: 117.0,
    clipEnd: 127.0,
    team: 'home',
    primaryPlayerId: 'H08',
    pitchPos: { x: 88, y: 33 },
    severity: 'critical',
    tags: ['Gol', 'Tiro Libre', 'Highlight', 'Top Goal'],
    aiConfidence: 0.99
  },
  {
    id: 'evt-08',
    type: 'OFFSIDE',
    title: '🚩 Fuera de Juego Milimétrico (Haaland)',
    description: 'Línea defensiva coordinada por Militao y Alaba adelantándose 1.2 metros en el momento del pase.',
    timestamp: 138.0,
    duration: 7,
    clipStart: 135.0,
    clipEnd: 142.0,
    team: 'away',
    primaryPlayerId: 'A10',
    pitchPos: { x: 18, y: 35 },
    severity: 'low',
    tags: ['Fuera de Juego', 'Línea Defensiva'],
    aiConfidence: 0.91
  }
];

// Generador de Fotogramas de Tracking Realista Sincronizados
export function generateDemoMatchFrames(durationSeconds: number = 150): MatchFrame[] {
  const frames: MatchFrame[] = [];
  const fps = 5; // 5 fotogramas clave por segundo para máxima ligereza y fluidez
  const totalFrames = durationSeconds * fps;

  for (let f = 0; f < totalFrames; f++) {
    const t = f / fps;
    
    // Posición dinámica del balón
    const ballPhase = (Math.sin(t * 0.35) + 1) / 2;
    const bxMeters = 20 + ballPhase * 65 + Math.sin(t * 1.8) * 8;
    const byMeters = 15 + ((Math.cos(t * 0.45) + 1) / 2) * 38;
    const ballSpeed = 12 + Math.abs(Math.cos(t * 2.2)) * 48;

    // Fotograma de jugadores
    const playersInFrame: PlayerTrackFrame[] = [];

    // Local
    homePlayers.forEach((p, idx) => {
      const baseX = 10 + (idx % 4) * 24 + Math.sin(t * 0.5 + idx) * 6;
      const baseY = 8 + (idx * 5.5) % 52 + Math.cos(t * 0.4 + idx) * 5;
      const speed = 8 + Math.abs(Math.sin(t * 1.2 + idx)) * 22;

      playersInFrame.push({
        id: p.id,
        number: p.number,
        name: p.name,
        team: 'home',
        role: p.role,
        bbox: {
          x: Math.max(0.05, Math.min(0.92, (baseX / 105) * 0.85 + 0.08 + Math.sin(t + idx) * 0.02)),
          y: Math.max(0.15, Math.min(0.85, (baseY / 68) * 0.7 + 0.15)),
          width: 0.038,
          height: 0.09
        },
        pitchPos: { x: Math.max(2, Math.min(103, baseX)), y: Math.max(2, Math.min(66, baseY)) },
        speedKmh: speed,
        hasBall: idx === 7 && ballSpeed < 20 // Valverde tiene el balón ocasionalmente
      });
    });

    // Visitante
    awayPlayers.forEach((p, idx) => {
      const baseX = 95 - (idx % 4) * 22 - Math.cos(t * 0.5 + idx) * 6;
      const baseY = 8 + (idx * 5.5) % 52 - Math.sin(t * 0.4 + idx) * 5;
      const speed = 8 + Math.abs(Math.cos(t * 1.1 + idx)) * 20;

      playersInFrame.push({
        id: p.id,
        number: p.number,
        name: p.name,
        team: 'away',
        role: p.role,
        bbox: {
          x: Math.max(0.05, Math.min(0.92, (baseX / 105) * 0.85 + 0.08 - Math.cos(t + idx) * 0.02)),
          y: Math.max(0.15, Math.min(0.85, (baseY / 68) * 0.7 + 0.15)),
          width: 0.038,
          height: 0.09
        },
        pitchPos: { x: Math.max(2, Math.min(103, baseX)), y: Math.max(2, Math.min(66, baseY)) },
        speedKmh: speed,
        hasBall: idx === 6 && ballSpeed < 20 // De Bruyne
      });
    });

    frames.push({
      frameIndex: f,
      timestamp: Number(t.toFixed(2)),
      players: playersInFrame,
      ball: {
        bbox: {
          x: Math.max(0.05, Math.min(0.95, (bxMeters / 105) * 0.85 + 0.08)),
          y: Math.max(0.15, Math.min(0.88, (byMeters / 68) * 0.7 + 0.15)),
          width: 0.018,
          height: 0.028
        },
        pitchPos: { x: bxMeters, y: byMeters },
        speedKmh: ballSpeed,
        heightMeters: Math.max(0, Math.sin(t * 1.5) * 1.8),
        isInPlay: true
      },
      possessionTeam: bxMeters > 52 ? 'home' : 'away',
      dangerIndex: Math.min(100, Math.floor(Math.abs(bxMeters - 52.5) * 1.8 + ballSpeed * 0.4))
    });
  }

  return frames;
}

export const demoMatch: MatchMetadata = {
  id: 'match-cam-2026-01',
  title: 'Gran Final: Camilnet FC vs Red Star Analytics',
  competition: 'Champions League Pro Analysis Series',
  date: '2026-08-16',
  durationSeconds: 150,
  videoUrl: '', // Se usa canvas interactivo 60fps con visualización de campo real y AI
  homeTeam: {
    id: 'home',
    name: 'Camilnet FC Pro',
    shortName: 'CAM',
    primaryColor: '#00F5D4', // Electric Cyan
    secondaryColor: '#3B82F6', // Blue
    score: 2,
    possessionPercent: 57,
    expectedGoalsXG: 2.34,
    totalShots: 14,
    shotsOnTarget: 8,
    passAccuracyPercent: 89,
    fouls: 9,
    yellowCards: 1,
    redCards: 0,
    corners: 6,
    offsides: 2,
    defensiveLineHeightMeters: 54.2
  },
  awayTeam: {
    id: 'away',
    name: 'Red Star Analytics',
    shortName: 'RED',
    primaryColor: '#FF4B4B', // Crimson Neon
    secondaryColor: '#E11D48',
    score: 1,
    possessionPercent: 43,
    expectedGoalsXG: 1.48,
    totalShots: 11,
    shotsOnTarget: 5,
    passAccuracyPercent: 84,
    fouls: 13,
    yellowCards: 2,
    redCards: 0,
    corners: 4,
    offsides: 3,
    defensiveLineHeightMeters: 46.8
  },
  players: [...homePlayers, ...awayPlayers],
  events: demoEvents,
  frames: generateDemoMatchFrames(150)
};
