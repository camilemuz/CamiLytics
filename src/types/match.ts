import { MatchEvent } from './events';
import { MatchFrame, TeamId } from './tracking';

export interface PlayerStats {
  id: string;
  number: number;
  name: string;
  team: TeamId;
  role: 'GK' | 'DEF' | 'MID' | 'FWD';
  photoUrl?: string;
  totalDistanceKm: number;
  topSpeedKmh: number;
  sprintsCount: number;       // Sprints a más de 24 km/h
  passesCompleted: number;
  passesAttempted: number;
  turnovers: number;
  interceptions: number;
  foulsCommitted: number;
  foulsDrawn: number;
  shots: number;
  goals: number;
  rating: number;             // Nota de rendimiento del jugador (1.0 a 10.0)
  heatPoints: { x: number; y: number; intensity: number }[];
}

export interface TeamStats {
  id: TeamId;
  name: string;
  shortName: string;
  primaryColor: string;
  secondaryColor: string;
  score: number;
  possessionPercent: number;
  expectedGoalsXG: number;
  totalShots: number;
  shotsOnTarget: number;
  passAccuracyPercent: number;
  fouls: number;
  yellowCards: number;
  redCards: number;
  corners: number;
  offsides: number;
  defensiveLineHeightMeters: number; // Altura media de la línea defensiva (0 a 105m)
}

export interface MatchMetadata {
  id: string;
  title: string;
  competition: string;
  date: string;
  durationSeconds: number;
  videoUrl: string;
  homeTeam: TeamStats;
  awayTeam: TeamStats;
  players: PlayerStats[];
  events: MatchEvent[];
  frames: MatchFrame[];
}
