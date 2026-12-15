import { TelestratorElement } from './telestrator';

export type PitchZone = 'ZONA_1' | 'ZONA_2' | 'ZONA_3';

export type AttackDirection = 'left-to-right' | 'right-to-left';

export type CameraMode = 'moving' | 'fixed';

export interface CameraViewportEstimate {
  xStartMeters: number;
  xEndMeters: number;
  detectedLandmark: string;
  panDirection: 'left' | 'right' | 'static' | 'zoom-in';
  zoneConfidence: number;
}

export type TacticalActionType =
  | 'BAD_PASS'           // Mal pase
  | 'TURNOVER_LOST'      // Pérdida de balón
  | 'BAD_CROSS'          // Mal centro
  | 'BAD_HEADER'         // Mal cabeceo
  | 'LONG_PASS'          // Pase largo
  | 'GOOD_THROUGH_BALL'  // Buena habilitación
  | 'GOOD_CROSS';        // Buen centro

export type MatchEventType =
  | TacticalActionType
  | 'FOUL'                // Falta cometida
  | 'YELLOW_CARD'         // Tarjeta amarilla
  | 'RED_CARD'            // Tarjeta roja
  | 'GOAL'                // Gol marcado
  | 'SHOT_ON_TARGET'      // Tiro a puerta / Ocasión clara
  | 'SHOT_OFF_TARGET'     // Tiro fuera
  | 'CORNER_KICK'         // Saque de esquina
  | 'OFFSIDE'             // Fuera de juego
  | 'INTERCEPTION'        // Recuperación táctica
  | 'KEY_PASS'            // Pase clave / Asistencia
  | 'TACTICAL_GAP';       // Desajuste o espacio libre detectado por IA

export type EventSeverity = 'low' | 'medium' | 'high' | 'critical';

export type FeedbackStatus = 'pending' | 'confirmed' | 'corrected' | 'rejected';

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
  primaryPlayerName?: string; // Nombre legible del jugador asignado
  primaryPlayerNumber?: number; // Dorsal asignado
  secondaryPlayerId?: string; // ID del jugador secundario (infractor o receptor)
  pitchPos: { x: number; y: number }; // Coordenada en el campo 2D (0-105m, 0-68m)
  zone?: PitchZone;           // Zona táctica del campo (Zona 1 Inicial, Zona 2 Creación, Zona 3 Finalización)
  severity: EventSeverity;
  tags: string[];
  aiConfidence: number;       // Confianza de la IA (0.0 a 1.0)
  videoThumbnail?: string;    // Miniatura del fotograma (base64 JPEG)
  coachTip?: string;          // Recomendación táctica de la IA
  feedbackStatus?: FeedbackStatus; // Estado de validación por el entrenador (Aprendizaje IA)
  coachNote?: string;         // Nota del entrenador al confirmar/corregir
  source?: 'demo' | 'video-ai' | 'live-ai' | 'manual';
  // Telestrator anclado al clip (dibujos tácticos + pausa estilo TV)
  telestratorDrawings?: TelestratorElement[];
  freezeFrameAt?: number;
}

export interface TacticalPlaylist {
  id: string;
  name: string;
  description: string;
  matchId: string;
  clipIds: string[];
  createdAt: string;
}

export interface HalftimeReportData {
  headline: string;
  criticalAlerts: Array<{
    title: string;
    zone: PitchZone;
    detail: string;
    severity: 'high' | 'critical';
  }>;
  adjustments: Array<{
    title: string;
    action: string;
  }>;
  strengths: string[];
  recommendedClipIds: string[];
  generatedAt: string;
  source: 'ai' | 'local';
}

export interface TacticalActionMeta {
  type: TacticalActionType;
  label: string;
  shortLabel: string;
  polarity: 'negative' | 'positive' | 'neutral';
  color: string;
  badgeClass: string;
  defaultDefinition: string;
}

export const TACTICAL_ACTIONS_CATALOG: TacticalActionMeta[] = [
  {
    type: 'BAD_PASS',
    label: 'Mal Pase',
    shortLabel: 'Mal Pase',
    polarity: 'negative',
    color: '#F97316',
    badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
    defaultDefinition:
      'Pase impreciso, demasiado fuerte o corto, dirigido a la espalda del compañero, que sale fuera de banda o es interceptado fácilmente por el rival.',
  },
  {
    type: 'TURNOVER_LOST',
    label: 'Pérdida de Balón',
    shortLabel: 'Pérdida',
    polarity: 'negative',
    color: '#EF4444',
    badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    defaultDefinition:
      'Pérdida de posesión en conducción, control defectuoso, regate fallido o robo directo del rival bajo presión.',
  },
  {
    type: 'BAD_CROSS',
    label: 'Mal Centro',
    shortLabel: 'Mal Centro',
    polarity: 'negative',
    color: '#F43F5E',
    badgeClass: 'bg-pink-500/15 text-pink-300 border-pink-500/30',
    defaultDefinition:
      'Centro desde banda que queda corto al primer palo, pasado al segundo palo, bloqueado por el lateral rival o sin ningún rematador en posición.',
  },
  {
    type: 'BAD_HEADER',
    label: 'Mal Cabeceo',
    shortLabel: 'Mal Cabeceo',
    polarity: 'negative',
    color: '#EAB308',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    defaultDefinition:
      'Golpeo de cabeza defectuoso: despeje corto al centro regalado al rival, cabeceo sin dirección o remate muy desviado/débil en posición favorable.',
  },
  {
    type: 'LONG_PASS',
    label: 'Pase Largo',
    shortLabel: 'Pase Largo',
    polarity: 'neutral',
    color: '#38BDF8',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    defaultDefinition:
      'Envío largo (>25 metros) aéreo o tenso para cambiar de orientación, saltar líneas de presión o lanzar a la espalda de la defensa.',
  },
  {
    type: 'GOOD_THROUGH_BALL',
    label: 'Buena Habilitación',
    shortLabel: 'Habilitación',
    polarity: 'positive',
    color: '#00F5D4',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    defaultDefinition:
      'Pase filtrado entre líneas o al espacio libre que rompe la línea defensiva rival y deja al compañero en ventaja clara de avance o remate.',
  },
  {
    type: 'GOOD_CROSS',
    label: 'Buen Centro',
    shortLabel: 'Buen Centro',
    polarity: 'positive',
    color: '#22C55E',
    badgeClass: 'bg-green-500/15 text-green-300 border-green-500/30',
    defaultDefinition:
      'Centro tenso y preciso desde banda o línea de fondo hacia zona de remate (punto penal o segundo palo) que genera ventaja real al atacante.',
  },
];

export const PITCH_ZONES_CATALOG: Record<
  PitchZone,
  { id: PitchZone; label: string; shortLabel: string; subtitle: string; color: string; bgClass: string; rangeMeters: string }
> = {
  ZONA_1: {
    id: 'ZONA_1',
    label: 'Zona 1 (Inicial)',
    shortLabel: 'Zona 1 · Inicial',
    subtitle: 'Salida de balón y tercio defensivo propio',
    color: '#38BDF8',
    bgClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    rangeMeters: '0m – 35m',
  },
  ZONA_2: {
    id: 'ZONA_2',
    label: 'Zona 2 (Creación)',
    shortLabel: 'Zona 2 · Creación',
    subtitle: 'Construcción, progresión y mediocampo',
    color: '#F59E0B',
    bgClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    rangeMeters: '35m – 70m',
  },
  ZONA_3: {
    id: 'ZONA_3',
    label: 'Zona 3 (Finalización)',
    shortLabel: 'Zona 3 · Finalización',
    subtitle: 'Último tercio, desequilibrio y definición',
    color: '#10B981',
    bgClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    rangeMeters: '70m – 105m',
  },
};

export function getActionLabel(type: MatchEventType): string {
  const tactical = TACTICAL_ACTIONS_CATALOG.find((a) => a.type === type);
  if (tactical) return tactical.label;
  switch (type) {
    case 'GOAL':
      return 'Gol';
    case 'SHOT_ON_TARGET':
      return 'Tiro a Puerta';
    case 'SHOT_OFF_TARGET':
      return 'Tiro Fuera';
    case 'FOUL':
      return 'Falta';
    case 'YELLOW_CARD':
      return 'Tarjeta Amarilla';
    case 'RED_CARD':
      return 'Tarjeta Roja';
    case 'CORNER_KICK':
      return 'Saque de Esquina';
    case 'OFFSIDE':
      return 'Fuera de Juego';
    case 'INTERCEPTION':
      return 'Recuperación';
    case 'KEY_PASS':
      return 'Pase Clave';
    case 'TACTICAL_GAP':
      return 'Desajuste Táctico';
    default:
      return type;
  }
}
