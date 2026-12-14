export type MatchEventType = 
  | 'FOUL'                // Falta cometida
  | 'YELLOW_CARD'        // Tarjeta amarilla
  | 'RED_CARD'           // Tarjeta roja
  | 'GOAL'               // Gol marcado
  | 'SHOT_ON_TARGET'     // Tiro a puerta / Ocasión clara
  | 'SHOT_OFF_TARGET'    // Tiro fuera
  | 'CORNER_KICK'        // Saque de esquina
  | 'OFFSIDE'            // Fuera de juego
  | 'TURNOVER_LOST'      // Pérdida en campo propio
  | 'INTERCEPTION'       // Recuperación táctica
  | 'KEY_PASS'           // Pase clave / Asistencia
  | 'TACTICAL_GAP';      // Desajuste o espacio libre detectado por IA

export type EventSeverity = 'low' | 'medium' | 'high' | 'critical';

export interface MatchEvent {
  id: string;
  type: MatchEventType;
  title: string;
  description: string;
  timestamp: number;          // Segundo exacto del evento
  duration: number;           // Duración del clip sugerido en segundos (p. ej. 8s)
  clipStart: number;          // Segundo donde inicia el clip (timestamp - 3s)
  clipEnd: number;            // Segundo donde termina el clip (timestamp + 5s)
  team: 'home' | 'away';
  primaryPlayerId: string;    // ID del jugador protagonista (p. ej. 'H10')
  secondaryPlayerId?: string;  // ID del jugador secundario (infractor o receptor)
  pitchPos: { x: number; y: number }; // Coordenada en el campo 2D (0-105m, 0-68m)
  severity: EventSeverity;
  tags: string[];
  aiConfidence: number;       // Confianza de la IA (0.0 a 1.0)
  videoThumbnail?: string;    // Miniatura del fotograma
}
