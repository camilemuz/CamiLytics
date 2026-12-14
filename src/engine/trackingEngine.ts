import { MatchFrame, } from '../types/tracking';

/**
 * Motor de Renderizado e Interpolación de Tracking de Jugadores
 * Proporciona renderizado a 60 FPS sobre el canvas de vídeo, con cajas delimitadoras,
 * nombres, dorsales, etiquetas de velocidad y estelas del balón.
 */
export class TrackingEngine {
  /**
   * Obtiene o interpola el fotograma de tracking correspondiente a un tiempo exacto en segundos.
   */
  public static getFrameAtTime(frames: MatchFrame[], timeSeconds: number): MatchFrame | null {
    if (!frames || frames.length === 0) return null;
    
    // Si está fuera de rango, acotar al primero o último
    if (timeSeconds <= frames[0].timestamp) return frames[0];
    if (timeSeconds >= frames[frames.length - 1].timestamp) return frames[frames.length - 1];

    // Búsqueda binaria para alta velocidad de consulta
    let low = 0;
    let high = frames.length - 1;

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const frameTime = frames[mid].timestamp;

      if (Math.abs(frameTime - timeSeconds) < 0.001) {
        return frames[mid];
      }

      if (frameTime < timeSeconds) {
        low = mid + 1;
      } else {
        high = mid - 1;
      }
    }

    // Interpolar entre los dos frames más cercanos (frameA y frameB)
    const frameA = frames[high];
    const frameB = frames[low];

    if (!frameA) return frameB;
    if (!frameB) return frameA;

    const t = (timeSeconds - frameA.timestamp) / (frameB.timestamp - frameA.timestamp);

    const interpolatedPlayers = frameA.players.map(playerA => {
      const playerB = frameB.players.find(p => p.id === playerA.id);
      if (!playerB) return playerA;

      return {
        ...playerA,
        bbox: {
          x: playerA.bbox.x + (playerB.bbox.x - playerA.bbox.x) * t,
          y: playerA.bbox.y + (playerB.bbox.y - playerA.bbox.y) * t,
          width: playerA.bbox.width + (playerB.bbox.width - playerA.bbox.width) * t,
          height: playerA.bbox.height + (playerB.bbox.height - playerA.bbox.height) * t
        },
        pitchPos: {
          x: playerA.pitchPos.x + (playerB.pitchPos.x - playerA.pitchPos.x) * t,
          y: playerA.pitchPos.y + (playerB.pitchPos.y - playerA.pitchPos.y) * t
        },
        speedKmh: playerA.speedKmh + (playerB.speedKmh - playerA.speedKmh) * t
      };
    });

    let interpolatedBall = frameA.ball;
    if (frameA.ball && frameB.ball) {
      interpolatedBall = {
        ...frameA.ball,
        bbox: {
          x: frameA.ball.bbox.x + (frameB.ball.bbox.x - frameA.ball.bbox.x) * t,
          y: frameA.ball.bbox.y + (frameB.ball.bbox.y - frameA.ball.bbox.y) * t,
          width: frameA.ball.bbox.width + (frameB.ball.bbox.width - frameA.ball.bbox.width) * t,
          height: frameA.ball.bbox.height + (frameB.ball.bbox.height - frameA.ball.bbox.height) * t
        },
        pitchPos: {
          x: frameA.ball.pitchPos.x + (frameB.ball.pitchPos.x - frameA.ball.pitchPos.x) * t,
          y: frameA.ball.pitchPos.y + (frameB.ball.pitchPos.y - frameA.ball.pitchPos.y) * t
        },
        speedKmh: frameA.ball.speedKmh + (frameB.ball.speedKmh - frameA.ball.speedKmh) * t
      };
    }

    return {
      ...frameA,
      timestamp: timeSeconds,
      players: interpolatedPlayers,
      ball: interpolatedBall
    };
  }

  /**
   * Dibuja los tracks de los jugadores y el balón en el canvas de vídeo.
   */
  public static renderTrackingOverlay(
    ctx: CanvasRenderingContext2D,
    frame: MatchFrame,
    width: number,
    height: number,
    options: {
      showBoxes: boolean;
      showNames: boolean;
      showSpeed: boolean;
      showBallTrail: boolean;
      selectedPlayerId?: string | null;
      homeColor?: string;
      awayColor?: string;
    }
  ): void {
    ctx.save();

    // 1. Dibujar Jugadores
    for (const player of frame.players) {
      const isSelected = options.selectedPlayerId === player.id;
      
      const px = player.bbox.x * width;
      const py = player.bbox.y * height;
      const pw = player.bbox.width * width;
      const ph = player.bbox.height * height;

      // Color según equipo
      let teamColor = '#3B82F6'; // Home Blue
      if (player.team === 'away') teamColor = '#EF4444'; // Away Red
      if (player.team === 'referee') teamColor = '#EAB308'; // Referee Yellow
      if (player.role === 'GK') teamColor = '#10B981'; // Goalkeeper Emerald

      if (options.homeColor && player.team === 'home') teamColor = options.homeColor;
      if (options.awayColor && player.team === 'away') teamColor = options.awayColor;

      // Si está seleccionado, resaltar con aura brillante
      if (isSelected) {
        ctx.strokeStyle = '#00F5D4';
        ctx.lineWidth = 3.5;
        ctx.shadowColor = '#00F5D4';
        ctx.shadowBlur = 14;
        ctx.strokeRect(px - 3, py - 3, pw + 6, ph + 6);
        ctx.shadowBlur = 0; // Reset shadow
      } else if (options.showBoxes) {
        // Caja delimitadora profesional con esquinas redondeadas o corchetes
        ctx.strokeStyle = teamColor;
        ctx.lineWidth = 2;
        ctx.strokeRect(px, py, pw, ph);
      }

      // Base elíptica en los pies del jugador (estilo FIFA / Veo Analytics)
      const feetX = px + pw / 2;
      const feetY = py + ph;
      ctx.beginPath();
      ctx.ellipse(feetX, feetY, pw * 0.45, 5, 0, 0, Math.PI * 2);
      ctx.fillStyle = isSelected ? 'rgba(0, 245, 212, 0.4)' : `${teamColor}44`;
      ctx.fill();
      ctx.strokeStyle = isSelected ? '#00F5D4' : teamColor;
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Chip con Dorsal y Nombre arriba del jugador
      if (options.showNames || isSelected) {
        const badgeText = `#${player.number} ${player.name}`;
        ctx.font = 'bold 11px "Plus Jakarta Sans", sans-serif';
        const textMetrics = ctx.measureText(badgeText);
        const badgeWidth = textMetrics.width + 12;
        const badgeHeight = 18;
        const badgeX = px + (pw - badgeWidth) / 2;
        const badgeY = py - 22;

        // Fondo del badge
        ctx.fillStyle = isSelected ? '#00F5D4' : 'rgba(15, 23, 42, 0.85)';
        ctx.beginPath();
        ctx.roundRect(badgeX, badgeY, badgeWidth, badgeHeight, 4);
        ctx.fill();
        ctx.strokeStyle = isSelected ? '#FFFFFF' : teamColor;
        ctx.lineWidth = 1;
        ctx.stroke();

        // Texto del badge
        ctx.fillStyle = isSelected ? '#0F172A' : '#FFFFFF';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(badgeText, badgeX + badgeWidth / 2, badgeY + badgeHeight / 2);
      }

      // Velocidad instantánea abajo
      if (options.showSpeed && player.speedKmh > 12) {
        const speedText = `${player.speedKmh.toFixed(1)} km/h`;
        ctx.font = '9px "JetBrains Mono", monospace';
        ctx.fillStyle = player.speedKmh > 24 ? '#FF4B4B' : '#00F5D4';
        ctx.textAlign = 'center';
        ctx.fillText(speedText, feetX, feetY + 12);
      }
    }

    // 2. Dibujar Balón de Fútbol
    if (frame.ball && frame.ball.isInPlay) {
      const bx = frame.ball.bbox.x * width + (frame.ball.bbox.width * width) / 2;
      const by = frame.ball.bbox.y * height + (frame.ball.bbox.height * height) / 2;
      const br = Math.max(5, (frame.ball.bbox.width * width) / 2);

      // Aura brillante en el balón
      ctx.beginPath();
      ctx.arc(bx, by, br + 3, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.3)';
      ctx.fill();

      // Balón central
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fillStyle = '#FFFFFF';
      ctx.fill();
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Indicador de velocidad del disparo
      if (frame.ball.speedKmh > 35) {
        ctx.fillStyle = '#FF4B4B';
        ctx.font = 'bold 10px "JetBrains Mono", monospace';
        ctx.textAlign = 'center';
        ctx.fillText(`⚡ ${frame.ball.speedKmh.toFixed(0)} km/h`, bx, by - 10);
      }
    }

    ctx.restore();
  }
}
