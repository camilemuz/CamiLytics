export type TeamId = 'home' | 'away' | 'referee' | 'goalkeeper';

export type PlayerRole = 'GK' | 'DEF' | 'MID' | 'FWD' | 'REF';

export interface BoundingBox {
  x: number;      // Normalizado de 0 a 1 (o píxeles de canvas)
  y: number;
  width: number;
  height: number;
}

export interface PitchPosition {
  x: number;      // Coordenadas métricas en el campo (0 a 105 metros)
  y: number;      // Coordenadas métricas en el campo (0 a 68 metros)
}

export interface PlayerTrackFrame {
  id: string;             // ID único de track (p. ej. 'H10', 'A07')
  number: number;         // Dorsal del jugador
  name: string;           // Nombre del jugador
  team: TeamId;           // Equipo al que pertenece
  role: PlayerRole;       // Posición táctica
  bbox: BoundingBox;      // Coordenada en el frame del vídeo
  pitchPos: PitchPosition;// Coordenada proyectada en el radar 2D
  speedKmh: number;       // Velocidad instantánea en km/h
  hasBall?: boolean;      // ¿Tiene la posesión del balón en este frame?
}

export interface BallTrackFrame {
  bbox: BoundingBox;
  pitchPos: PitchPosition;
  speedKmh: number;
  heightMeters: number;   // Altura estimada del balón (para tiros altos / pases)
  isInPlay: boolean;
}

export interface MatchFrame {
  frameIndex: number;
  timestamp: number;      // Tiempo en segundos (p. ej. 124.5s)
  players: PlayerTrackFrame[];
  ball: BallTrackFrame;
  possessionTeam: TeamId;
  dangerIndex: number;    // Índice de peligro de la jugada (0 a 100%)
}
