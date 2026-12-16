import { CameraViewportEstimate } from '../types/events';
import { MatchFrame, PlayerTrackFrame, TeamId } from '../types/tracking';

interface TrackedBlob {
  nx: number;
  ny: number;
  nw: number;
  nh: number;
  r: number;
  g: number;
  b: number;
  lum: number;
}

interface InternalTrack {
  id: string;
  number: number;
  team: TeamId;
  nx: number;
  ny: number;
  nw: number;
  nh: number;
  age: number;
  missed: number;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [16, 185, 129];
  return [
    parseInt(clean.slice(0, 2), 16) || 0,
    parseInt(clean.slice(2, 4), 16) || 0,
    parseInt(clean.slice(4, 6), 16) || 0,
  ];
}

function colorDistSq(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number) {
  return (r1 - r2) ** 2 + (g1 - g2) ** 2 + (b1 - b2) ** 2;
}

/**
 * Tracker visual ligero en navegador (CV sobre canvas) para vídeos reales y cámara en vivo.
 * Detecta la máscara de césped, separa jugadores sobre el campo, clasifica por color de camiseta
 * y detecta el balón para alimentar en tiempo real al Radar transparente estilo Veo y aros en pies.
 */
export class LiveVideoTracker {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D | null;
  private tracks: InternalTrack[] = [];
  private nextId = 1;
  private lastBallPos: { x: number; y: number } = { x: 52.5, y: 34 };
  private frameCounter = 0;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = 160;
    this.canvas.height = 90;
    this.ctx = this.canvas.getContext('2d', { willReadFrequently: true });
  }

  public reset(): void {
    this.tracks = [];
    this.nextId = 1;
    this.frameCounter = 0;
  }

  public processVideoFrame(
    video: HTMLVideoElement,
    options: {
      timestamp: number;
      homeColor: string;
      awayColor: string;
      cameraViewport?: CameraViewportEstimate | null;
      aiBallPos?: { x: number; y: number } | null;
    }
  ): MatchFrame | null {
    if (!this.ctx || !video.videoWidth || !video.videoHeight) return null;

    const w = this.canvas.width;
    const h = this.canvas.height;
    try {
      this.ctx.drawImage(video, 0, 0, w, h);
    } catch {
      return null;
    }

    const data = this.ctx.getImageData(0, 0, w, h).data;
    const isGrass = new Uint8Array(w * h);
    const rowGrassCount = new Int32Array(h);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        // Máscara tolerante de césped verde / seco (funciona tanto en campos verdes como amarillentos)
        if (g > 42 && g > b * 1.12 && g >= r * 0.92 && r < 215 && b < 165) {
          isGrass[y * w + x] = 1;
          rowGrassCount[y]++;
        }
      }
    }

    // Encontrar banda vertical del campo (>=35% de césped en la fila) para ignorar gradas/edificios/cielo
    let topRow = Math.floor(h * 0.28);
    let bottomRow = h - 2;
    for (let y = Math.floor(h * 0.12); y < h - 5; y++) {
      if (rowGrassCount[y] >= w * 0.35) {
        topRow = y;
        break;
      }
    }
    for (let y = h - 2; y > topRow + 10; y--) {
      if (rowGrassCount[y] >= w * 0.25) {
        bottomRow = y;
        break;
      }
    }

    if (bottomRow - topRow < 16) return null;

    // Detectar celdas no-césped rodeadas de césped mediante cuadrícula 4x4 px
    const cellW = 4;
    const cellH = 4;
    const cols = Math.floor(w / cellW);
    const rows = Math.floor(h / cellH);
    const activeGrid = new Uint8Array(cols * rows);
    const cellStats: Array<{ r: number; g: number; b: number; lum: number; fgCount: number }> =
      new Array(cols * rows);

    for (let gy = Math.floor(topRow / cellH); gy <= Math.floor(bottomRow / cellH); gy++) {
      for (let gx = 1; gx < cols - 1; gx++) {
        let fg = 0;
        let grassN = 0;
        let sr = 0;
        let sg = 0;
        let sb = 0;
        for (let dy = 0; dy < cellH; dy++) {
          const py = gy * cellH + dy;
          if (py >= h) continue;
          for (let dx = 0; dx < cellW; dx++) {
            const px = gx * cellW + dx;
            const pIdx = py * w + px;
            if (isGrass[pIdx]) {
              grassN++;
            } else {
              fg++;
              const cIdx = pIdx * 4;
              sr += data[cIdx];
              sg += data[cIdx + 1];
              sb += data[cIdx + 2];
            }
          }
        }
        // Celda candidata: mezcla significativa de píxeles no-césped
        if (fg >= 5 && fg <= 16) {
          activeGrid[gy * cols + gx] = 1;
          cellStats[gy * cols + gx] = {
            r: sr / fg,
            g: sg / fg,
            b: sb / fg,
            lum: (sr + sg + sb) / (3 * fg),
            fgCount: fg,
          };
        }
        void grassN;
      }
    }

    // Agrupar componentes conectados (BFS) para extraer jugadores y posible balón
    const visited = new Uint8Array(cols * rows);
    const playerBlobs: TrackedBlob[] = [];
    let bestBallBlob: TrackedBlob | null = null;
    let bestBallScore = 0;

    for (let gy = Math.floor(topRow / cellH); gy <= Math.floor(bottomRow / cellH); gy++) {
      for (let gx = 1; gx < cols - 1; gx++) {
        const start = gy * cols + gx;
        if (!activeGrid[start] || visited[start]) continue;

        const queue = [start];
        visited[start] = 1;
        let minX = gx;
        let maxX = gx;
        let minY = gy;
        let maxY = gy;
        let count = 0;
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let slum = 0;

        while (queue.length > 0 && count < 40) {
          const cur = queue.pop()!;
          const cx = cur % cols;
          const cy = Math.floor(cur / cols);
          minX = Math.min(minX, cx);
          maxX = Math.max(maxX, cx);
          minY = Math.min(minY, cy);
          maxY = Math.max(maxY, cy);
          count++;
          const st = cellStats[cur];
          sr += st.r;
          sg += st.g;
          sb += st.b;
          slum += st.lum;

          for (const [ox, oy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
            [0, 2],
          ]) {
            const nx = cx + ox;
            const ny = cy + oy;
            if (nx < 1 || nx >= cols - 1 || ny < 0 || ny >= rows) continue;
            const nIdx = ny * cols + nx;
            if (activeGrid[nIdx] && !visited[nIdx]) {
              visited[nIdx] = 1;
              queue.push(nIdx);
            }
          }
        }

        const bw = (maxX - minX + 1) * cellW;
        const bh = (maxY - minY + 1) * cellH;
        const avgR = sr / count;
        const avgG = sg / count;
        const avgB = sb / count;
        const avgLum = slum / count;
        const cxNorm = ((minX + maxX + 1) * cellW) / (2 * w);
        const cyNorm = ((maxY + 1) * cellH) / h;

        // Evitar líneas blancas largas del campo (muy anchas y delgadas o muy largas)
        if (bw > w * 0.16 && bh < 10) continue;

        if (count === 1 && avgLum > 185) {
          const score = avgLum;
          if (score > bestBallScore) {
            bestBallScore = score;
            bestBallBlob = {
              nx: cxNorm,
              ny: cyNorm,
              nw: bw / w,
              nh: bh / h,
              r: avgR,
              g: avgG,
              b: avgB,
              lum: avgLum,
            };
          }
        } else if (count >= 2 && count <= 18 && bw <= 28 && bh >= 6 && bh <= 36) {
          playerBlobs.push({
            nx: cxNorm,
            ny: cyNorm,
            nw: Math.max(0.022, bw / w),
            nh: Math.max(0.065, bh / h),
            r: avgR,
            g: avgG,
            b: avgB,
            lum: avgLum,
          });
        }
      }
    }

    const [hr, hg, hb] = hexToRgb(options.homeColor);
    const [ar, ag, ab] = hexToRgb(options.awayColor);
    const colorsTooClose = colorDistSq(hr, hg, hb, ar, ag, ab) < 2800;

    // Asociar blobs a tracks existentes (suavizado exponencial para evitar parpadeo)
    const usedTrackIdx = new Set<number>();
    for (const blob of playerBlobs.slice(0, 24)) {
      const team: TeamId = colorsTooClose
        ? blob.lum < 115
          ? 'away'
          : 'home'
        : colorDistSq(blob.r, blob.g, blob.b, hr, hg, hb) <=
          colorDistSq(blob.r, blob.g, blob.b, ar, ag, ab)
        ? 'home'
        : 'away';

      let bestIdx = -1;
      let bestDist = 0.065;
      for (let i = 0; i < this.tracks.length; i++) {
        if (usedTrackIdx.has(i)) continue;
        const tr = this.tracks[i];
        const d = Math.hypot(tr.nx - blob.nx, tr.ny - blob.ny);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }

      if (bestIdx >= 0) {
        usedTrackIdx.add(bestIdx);
        const tr = this.tracks[bestIdx];
        tr.nx = tr.nx * 0.52 + blob.nx * 0.48;
        tr.ny = tr.ny * 0.52 + blob.ny * 0.48;
        tr.nw = tr.nw * 0.65 + blob.nw * 0.35;
        tr.nh = tr.nh * 0.65 + blob.nh * 0.35;
        tr.team = team;
        tr.age += 1;
        tr.missed = 0;
      } else if (this.tracks.length < 26) {
        const num = ((this.nextId - 1) % 22) + 1;
        this.tracks.push({
          id: `L${this.nextId++}`,
          number: num,
          team,
          nx: blob.nx,
          ny: blob.ny,
          nw: blob.nw,
          nh: blob.nh,
          age: 1,
          missed: 0,
        });
        usedTrackIdx.add(this.tracks.length - 1);
      }
    }

    // Limpiar tracks perdidos más de 4 ciclos
    for (let i = this.tracks.length - 1; i >= 0; i--) {
      if (!usedTrackIdx.has(i)) {
        this.tracks[i].missed += 1;
        if (this.tracks[i].missed > 4) {
          this.tracks.splice(i, 1);
        }
      }
    }

    const xMin = options.cameraViewport ? options.cameraViewport.xStartMeters : 10;
    const xMax = options.cameraViewport ? options.cameraViewport.xEndMeters : 95;
    const grassSpan = Math.max(0.2, (bottomRow - topRow) / h);
    const grassTopNorm = topRow / h;

    const projectToPitch = (nx: number, ny: number) => {
      const relY = Math.max(0, Math.min(1, (ny - grassTopNorm) / grassSpan));
      const px = Math.max(2, Math.min(103, xMin + nx * (xMax - xMin)));
      const py = Math.max(3, Math.min(65, 5 + relY * 58));
      return { x: px, y: py };
    };

    const players: PlayerTrackFrame[] = this.tracks
      .filter((t) => t.age >= 2)
      .slice(0, 22)
      .map((t) => ({
        id: t.id,
        number: t.number,
        name: `Jugador #${t.number}`,
        team: t.team,
        role: 'MID',
        bbox: {
          x: Math.max(0, t.nx - t.nw / 2),
          y: Math.max(0, t.ny - t.nh),
          width: t.nw,
          height: t.nh,
        },
        pitchPos: projectToPitch(t.nx, t.ny),
        speedKmh: 0,
      }));

    let ballPitch = options.aiBallPos || this.lastBallPos;
    let ballBbox = { x: 0.5, y: 0.5, width: 0.015, height: 0.025 };
    if (bestBallBlob) {
      const projected = projectToPitch(bestBallBlob.nx, bestBallBlob.ny);
      ballPitch = {
        x: this.lastBallPos.x * 0.45 + projected.x * 0.55,
        y: this.lastBallPos.y * 0.45 + projected.y * 0.55,
      };
      ballBbox = {
        x: bestBallBlob.nx - 0.008,
        y: bestBallBlob.ny - 0.015,
        width: 0.016,
        height: 0.028,
      };
    }
    this.lastBallPos = ballPitch;

    return {
      frameIndex: this.frameCounter++,
      timestamp: options.timestamp,
      players,
      ball: {
        bbox: ballBbox,
        pitchPos: ballPitch,
        speedKmh: 0,
        heightMeters: 0,
        isInPlay: true,
      },
      possessionTeam: 'home',
      dangerIndex: 50,
    };
  }
}
