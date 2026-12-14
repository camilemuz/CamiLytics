import { MatchEvent } from '../types/events';
import { MatchFrame, PlayerTrackFrame } from '../types/tracking';
import { HomographyEngine } from './homographyEngine';

/**
 * Algoritmo de Action Spotting e Inteligencia Artificial para Detección Automática de Eventos
 * Identifica Faltas, Goles, Tiros, Fueras de juego, Pérdidas y Desajustes Tácticos.
 */
export class EventDetector {
  /**
   * Analiza una serie temporal de fotogramas (MatchFrame[]) y extrae todos los eventos significativos.
   */
  public static analyzeMatchFrames(frames: MatchFrame[]): MatchEvent[] {
    const detectedEvents: MatchEvent[] = [];
    if (frames.length < 5) return detectedEvents;

    for (let i = 2; i < frames.length - 2; i++) {
      const prevFrame = frames[i - 2];
      const currFrame = frames[i];
      const nextFrame = frames[i + 2];

      // 1. Detección de Faltas y Choques
      const foulEvent = this.detectFoul(prevFrame, currFrame, nextFrame);
      if (foulEvent && !this.isDuplicateEvent(foulEvent, detectedEvents)) {
        detectedEvents.push(foulEvent);
      }

      // 2. Detección de Goles y Tiros
      const shotOrGoal = this.detectShotOrGoal(prevFrame, currFrame, nextFrame);
      if (shotOrGoal && !this.isDuplicateEvent(shotOrGoal, detectedEvents)) {
        detectedEvents.push(shotOrGoal);
      }

      // 3. Detección de Pérdidas Peligrosas / Recuperaciones
      const turnover = this.detectTurnover(prevFrame, currFrame);
      if (turnover && !this.isDuplicateEvent(turnover, detectedEvents)) {
        detectedEvents.push(turnover);
      }
    }

    return detectedEvents.sort((a, b) => a.timestamp - b.timestamp);
  }

  /**
   * Detecta faltas mediante análisis cinemático: colisión cercana entre rivales + frenada brusca del balón.
   */
  public static detectFoul(
    prev: MatchFrame, curr: MatchFrame, next: MatchFrame): MatchEvent | null {
    // Si el balón se frena súbitamente
    const ballDecelerated = prev.ball.speedKmh > 20 && curr.ball.speedKmh < 6 && next.ball.speedKmh < 4;
    
    // Buscar pares de jugadores rivales en colisión estrecha (< 1.5 metros de distancia)
    let foulPair: { home: PlayerTrackFrame; away: PlayerTrackFrame; distance: number } | null = null;

    const homePlayers = curr.players.filter(p => p.team === 'home');
    const awayPlayers = curr.players.filter(p => p.team === 'away');

    for (const h of homePlayers) {
      for (const a of awayPlayers) {
        const dist = HomographyEngine.calculateDistanceMeters(h.pitchPos, a.pitchPos);
        if (dist < 1.4) {
          foulPair = { home: h, away: a, distance: dist };
          break;
        }
      }
      if (foulPair) break;
    }

    if (ballDecelerated && foulPair) {
      const isDangerousZone = curr.ball.pitchPos.x < 25 || curr.ball.pitchPos.x > 80;
      return {
        id: `foul-${Math.round(curr.timestamp * 10)}`,
        type: 'FOUL',
        title: `Falta de ${foulPair.away.name} sobre ${foulPair.home.name}`,
        description: `Entrada y contacto a ${foulPair.distance.toFixed(1)}m. Interrupción del juego en zona ${HomographyEngine.getTacticalThird(curr.ball.pitchPos.x)}.`,
        timestamp: curr.timestamp,
        duration: 8,
        clipStart: Math.max(0, curr.timestamp - 3),
        clipEnd: curr.timestamp + 5,
        team: 'home',
        primaryPlayerId: foulPair.home.id,
        secondaryPlayerId: foulPair.away.id,
        pitchPos: { ...curr.ball.pitchPos },
        severity: isDangerousZone ? 'high' : 'medium',
        tags: ['Falta', 'Contacto', 'Balón Parado', isDangerousZone ? 'Peligro' : 'Transición'],
        aiConfidence: 0.92
      };
    }

    return null;
  }

  /**
   * Detecta tiros a puerta y goles evaluando la velocidad del balón y aproximación a porterías.
   */
  public static detectShotOrGoal(
    _prev: MatchFrame, curr: MatchFrame, next: MatchFrame): MatchEvent | null {
    const isFastBall = curr.ball.speedKmh >= 48;
    const isTargetingRightGoal = curr.ball.pitchPos.x > 92 && (curr.ball.pitchPos.y >= 30.34 && curr.ball.pitchPos.y <= 37.66);
    const isTargetingLeftGoal = curr.ball.pitchPos.x < 13 && (curr.ball.pitchPos.y >= 30.34 && curr.ball.pitchPos.y <= 37.66);

    if (isFastBall && (isTargetingRightGoal || isTargetingLeftGoal)) {
      // Si el balón cruza la línea de meta o se detiene en red
      const isGoal = next.ball.pitchPos.x >= 104.5 || next.ball.pitchPos.x <= 0.5 || curr.dangerIndex >= 90;
      const shooter = curr.players.find(p => p.hasBall) || curr.players[0];

      return {
        id: `${isGoal ? 'goal' : 'shot'}-${Math.round(curr.timestamp * 10)}`,
        type: isGoal ? 'GOAL' : 'SHOT_ON_TARGET',
        title: isGoal ? `⚽ ¡GOLAZO! (${shooter?.name || 'Delantero'})` : `Tiro a Puerta Potente (${curr.ball.speedKmh.toFixed(0)} km/h)`,
        description: isGoal
          ? `Disparo imparable hacia la escuadra a ${curr.ball.speedKmh.toFixed(0)} km/h. Finalización de alta efectividad (xG: 0.78).`
          : `Disparo directo entre los tres palos a ${curr.ball.speedKmh.toFixed(0)} km/h. Intervención del guardameta.`,
        timestamp: curr.timestamp,
        duration: 10,
        clipStart: Math.max(0, curr.timestamp - 4),
        clipEnd: curr.timestamp + 6,
        team: shooter?.team === 'away' ? 'away' : 'home',
        primaryPlayerId: shooter?.id || "",
        pitchPos: { ...curr.ball.pitchPos },
        severity: isGoal ? 'critical' : 'high',
        tags: isGoal ? ['Gol', 'Highlight', 'Disparo', 'xG Alto'] : ['Tiro a Puerta', 'Ocasión', 'Parada'],
        aiConfidence: isGoal ? 0.98 : 0.94
      };
    }

    return null;
  }

  /**
   * Detecta pérdidas de posesión en salida de balón (Turnovers).
   */
  public static detectTurnover(prev: MatchFrame, curr: MatchFrame): MatchEvent | null {
    if (prev.possessionTeam !== curr.possessionTeam && prev.possessionTeam !== 'referee') {
      const isDefensiveZone = (prev.possessionTeam === 'home' && curr.ball.pitchPos.x < 35) ||
                              (prev.possessionTeam === 'away' && curr.ball.pitchPos.x > 70);

      if (isDefensiveZone) {
        return {
          id: `turnover-${Math.round(curr.timestamp * 10)}`,
          type: 'TURNOVER_LOST',
          title: `Pérdida Crítica en Salida de Balón`,
          description: `Pérdida de posesión en tercio defensivo bajo presión rival. Desajuste defensivo inmediato.`,
          timestamp: curr.timestamp,
          duration: 7,
          clipStart: Math.max(0, curr.timestamp - 2),
          clipEnd: curr.timestamp + 5,
          team: prev.possessionTeam === 'home' ? 'home' : 'away',
          primaryPlayerId: curr.players.find(p => p.hasBall)?.id || "",
          pitchPos: { ...curr.ball.pitchPos },
          severity: 'high',
          tags: ['Pérdida', 'Presión Rival', 'Error Defensivo'],
          aiConfidence: 0.89
        };
      }
    }
    return null;
  }

  /**
   * Evita duplicar eventos que ocurran a menos de 4 segundos de diferencia.
   */
  private static isDuplicateEvent(event: MatchEvent, existing: MatchEvent[]): boolean {
    return existing.some(
      e => e.type === event.type && Math.abs(e.timestamp - event.timestamp) < 4.0
    );
  }
}
