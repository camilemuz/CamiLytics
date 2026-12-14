export type TelestratorTool = 
  | 'cursor'
  | 'freehand'
  | 'arrow'
  | 'curved_arrow'
  | 'spotlight'
  | 'distance'
  | 'zone_rect'
  | 'zone_circle'
  | 'text_note';

export interface Point2D {
  x: number;
  y: number;
}

export interface TelestratorElement {
  id: string;
  type: TelestratorTool;
  points: Point2D[];
  color: string;
  strokeWidth: number;
  opacity: number;
  text?: string;
  spotlightRadius?: number;
  distanceMeters?: number;
  timestamp: number;          // Segundo del vídeo donde se dibujó
}
