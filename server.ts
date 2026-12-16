import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '30mb' }));
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') return res.sendStatus(204);
  next();
});

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY no está configurada en el servidor.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const FALLBACK_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-3-flash-preview',
  'gemini-2.5-flash-lite',
];

async function generateWithRetry(
  ai: GoogleGenAI,
  params: Parameters<GoogleGenAI['models']['generateContent']>[0]
) {
  const requested = params.model || FALLBACK_MODELS[0];
  const queue = [requested, ...FALLBACK_MODELS.filter((m) => m !== requested)];
  let lastErr: unknown;

  for (let i = 0; i < queue.length; i++) {
    const model = queue[i];
    try {
      return await ai.models.generateContent({ ...params, model });
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isTransientOrModel = /503|UNAVAILABLE|high demand|429|404|no longer available/i.test(msg);
      if (isTransientOrModel && i < queue.length - 1) {
        await new Promise((r) => setTimeout(r, 1100 * (i + 1)));
        continue;
      }
      if (isTransientOrModel) {
        throw new Error(
          'Los servidores de IA de Google están saturados en este instante. Intenta de nuevo en unos segundos.'
        );
      }
      throw err;
    }
  }
  throw lastErr;
}

interface IncomingFrame {
  timestamp: number;
  imageBase64: string;
  mimeType?: string;
}

interface IncomingTrainingExample {
  id: string;
  label: string;
  zone: string;
  feedbackType: 'confirmed' | 'corrected' | 'manual' | 'rejected';
  originalPrediction?: string;
  coachNote?: string;
  imageBase64?: string;
}

const VALID_ACTION_TYPES = [
  'BAD_PASS',
  'TURNOVER_LOST',
  'BAD_CROSS',
  'BAD_HEADER',
  'LONG_PASS',
  'GOOD_THROUGH_BALL',
  'GOOD_CROSS',
  'GOAL',
  'SHOT_ON_TARGET',
  'SHOT_OFF_TARGET',
  'INTERCEPTION',
  'KEY_PASS',
  'CORNER_KICK',
  'OFFSIDE',
  'FOUL',
] as const;

const VALID_ZONES = ['ZONA_1', 'ZONA_2', 'ZONA_3'] as const;

function stripDataUrlPrefix(b64: string): { data: string; mimeType: string } {
  const match = /^data:([^;]+);base64,(.+)$/.exec(b64);
  if (match) {
    return { mimeType: match[1], data: match[2] };
  }
  return { mimeType: 'image/jpeg', data: b64 };
}

app.post('/api/ai/analyze-sequence', async (req, res) => {
  try {
    const {
      frames,
      mode = 'video',
      cameraMode = 'moving',
      attackDirection = 'left-to-right',
      previousContext = null,
      teamContext,
      customDefinitions,
      trainingExamples = [],
      sensitivity = 'balanced',
    } = req.body as {
      frames?: IncomingFrame[];
      mode?: 'video' | 'live';
      cameraMode?: 'moving' | 'fixed';
      attackDirection?: 'left-to-right' | 'right-to-left';
      previousContext?: {
        lastZone?: string;
        lastBallX?: number;
        lastLandmark?: string;
        secondsSinceLast?: number;
      } | null;
      teamContext?: {
        homeName?: string;
        homeColor?: string;
        awayName?: string;
        awayColor?: string;
      };
      customDefinitions?: Record<string, string>;
      trainingExamples?: IncomingTrainingExample[];
      sensitivity?: 'conservative' | 'balanced' | 'aggressive';
    };

    if (!Array.isArray(frames) || frames.length === 0) {
      return res.status(400).json({ error: 'Se requiere al menos un fotograma para analizar.' });
    }

    const ai = getGeminiClient();

    const dirDescription =
      attackDirection === 'left-to-right'
        ? 'El equipo local ataca de IZQUIERDA a DERECHA: Portería/área propia a la IZQUIERDA = Zona 1 (Inicial, 0-35m); Medio campo/círculo central = Zona 2 (Creación, 35-70m); Portería/área rival a la DERECHA = Zona 3 (Finalización, 70-105m).'
        : 'El equipo local ataca de DERECHA a IZQUIERDA: Portería/área propia a la DERECHA = Zona 1 (Inicial, 70-105m); Medio campo/círculo central = Zona 2 (Creación, 35-70m); Portería/área rival a la IZQUIERDA = Zona 3 (Finalización, 0-35m).';

    const cameraStrategy =
      cameraMode === 'moving'
        ? `MODO CÁMARA EN MOVIMIENTO (PANEO / ZOOM / BROADCAST):
- La cámara NO enfoca la cancha completa: sigue al balón haciendo paneo y zoom.
- PROHIBIDO usar solo la posición izquierda/centro/derecha de la pantalla para decidir la zona.
- DEBES determinar la zona mediante REFERENCIAS VISUALES REALES DEL CAMPO (Landmarks):
  * ZONA_1 (Inicial): se observa portería propia, área chica (5.5m) o área grande (16.5m) propia, medialuna propia, portero propio o salida desde línea de fondo propia.
  * ZONA_2 (Creación): se observa la línea de medio campo, el círculo central, banquillos o juego abierto en mediocampo sin áreas penales en cuadro.
  * ZONA_3 (Finalización): se observa el área grande (16.5m) rival, medialuna rival, área chica rival, portero rival, portería rival o línea de fondo ofensiva.
- CONTINUIDAD TEMPORAL (cuando hay zoom cerrado y solo se ve césped sin líneas): usa el contexto de la ventana anterior + la dirección de paneo de la cámara y avance del balón entre los fotogramas para inferir con lógica en qué zona continúa la jugada.
- Estima también qué franja horizontal del campo (viewportStartX a viewportEndX en metros 0..105) está encuadrando la cámara en este momento.`
        : `MODO CÁMARA FIJA PANORÁMICA:
- La cámara muestra casi toda la cancha (viewportStartX ≈ 0, viewportEndX ≈ 105).
- Usa las líneas del campo y la posición del balón para clasificar ZONA_1, ZONA_2 o ZONA_3.`;

    const continuityContextText =
      previousContext && previousContext.lastZone
        ? `CONTEXTO TEMPORAL PREVIO (hace ${Math.round(previousContext.secondsSinceLast ?? 5)}s):
- Última zona confirmada: ${previousContext.lastZone}
- Última posición X estimada del balón: ${Math.round(previousContext.lastBallX ?? 52)}m
- Última referencia visual: ${previousContext.lastLandmark || 'No especificada'}
Usa este contexto para mantener continuidad si la cámara hace zoom cerrado sin líneas visibles.`
        : 'No hay ventana previa aún; basa tu estimación en las referencias visuales del campo visibles en estos fotogramas.';

    const homeLabel = `${teamContext?.homeName || 'Equipo Local'} (color ${teamContext?.homeColor || '#00F5D4'})`;
    const awayLabel = `${teamContext?.awayName || 'Equipo Rival'} (color ${teamContext?.awayColor || '#FF4B4B'})`;

    const defsText = customDefinitions
      ? Object.entries(customDefinitions)
          .map(([k, v]) => `- ${k}: ${v}`)
          .join('\n')
      : '';

    const sensitivityNote =
      sensitivity === 'conservative'
        ? 'Reporta acciones claras con confianza >= 0.65. Si hay juego activo, identifica al menos 1 acción.'
        : sensitivity === 'aggressive'
        ? 'Sé muy proactivo: detecta TODAS las acciones técnicas y tácticas visibles (1 a 3 detecciones por ventana) con confianza >= 0.40.'
        : 'Sé proactivo y completo: en cada ventana con juego activo detecta de 1 a 3 acciones visibles (BAD_PASS, TURNOVER_LOST, BAD_CROSS, BAD_HEADER, LONG_PASS, GOOD_THROUGH_BALL, GOOD_CROSS, INTERCEPTION, KEY_PASS, SHOT_ON_TARGET, SHOT_OFF_TARGET, GOAL, FOUL, OFFSIDE, CORNER_KICK, TACTICAL_GAP) con confianza >= 0.45. No devuelvas detections vacío si hay jugadores moviéndose o disputando el balón.';

    const systemInstruction = `Eres el motor de Visión por Computador y Análisis Táctico de Fútbol de CamiLytics AI.
Analizas secuencias reales de fotogramas de fútbol (tanto de video grabado como de cámara en vivo) para detectar con precisión acciones técnicas/tácticas específicas y la zona del campo donde ocurren.

EQUIPOS:
- Local (home): ${homeLabel}
- Rival (away): ${awayLabel}

MAPEO ESPACIAL DE ZONAS (OBLIGATORIO):
${dirDescription}

${cameraStrategy}

${continuityContextText}

ACCIONES OBJETIVO PRIORITARIAS (clasifica usando exactamente estos códigos):
1. BAD_PASS (Mal pase): pase impreciso, interceptado por rival, fuera de banda, demasiado largo o corto.
2. TURNOVER_LOST (Pérdida de balón): pérdida de posesión por control defectuoso, regate fallido o robo bajo presión.
3. BAD_CROSS (Mal centro): centro desde banda pasado, corto al primer palo, bloqueado o sin rematador posible.
4. BAD_HEADER (Mal cabeceo): golpeo de cabeza defectuoso (despeje corto al rival o remate muy desviado/débil).
5. LONG_PASS (Pase largo): envío largo (>25m), cambio de orientación o balón en largo buscando romper líneas.
6. GOOD_THROUGH_BALL (Buena habilitación): pase filtrado, al espacio o entre líneas que deja al compañero en ventaja clara.
7. GOOD_CROSS (Buen centro): centro preciso al área con ventaja para el rematador.
8. GOAL (¡GOL! — MÁXIMA PRIORIDAD): balón entrando a la portería / tocando la red, portero vencido tras remate, jugadores celebrando o levantando brazos, o jugadores regresando al círculo central para saque de centro. Asigna team="home" si anotó el equipo local (color ${teamContext?.homeColor || 'local'}) o team="away" si anotó el rival (gol en contra).
9. INTERCEPTION (Recuperación de balón): robo limpio, corte de pase rival o recuperación de posesión.
10. SHOT_ON_TARGET / SHOT_OFF_TARGET (Remates), KEY_PASS, CORNER_KICK, OFFSIDE, FOUL.

DETECCIÓN AUTOMÁTICA DE CAMBIO DE LADO (2º TIEMPO):
- Observa hacia qué portería ataca el equipo Local (home, ${homeLabel}) comparando su portero, línea defensiva y dirección de ataque.
- Si confirmas claramente que el equipo Local ahora ataca en sentido contrario al configurado (${attackDirection}) — típico al iniciar el 2º tiempo — devuelve "halftimeSideSwitch": true y el nuevo "detectedAttackDirection" ("left-to-right" o "right-to-left"). Si sigue igual o no es concluyente, devuelve "halftimeSideSwitch": false y "detectedAttackDirection": "${attackDirection}".

CRITERIOS PERSONALIZADOS DEL ENTRENADOR:
${defsText || 'Usa criterios profesionales estándar FIFA/UEFA.'}

POLÍTICA DE DETECCIÓN:
- ${sensitivityNote}
- Observa la evolución temporal entre los fotogramas (trayectoria del balón, postura corporal, cambios de posesión, paneo de cámara).
- Si NO ocurre ninguna acción técnica clara en estos fotogramas (ej. juego detenido, imagen borrosa o simple conducción sin evento), devuelve "detections": [] y aun así estima "currentZone", "detectedLandmark", "cameraPan", "viewportStartX", "viewportEndX", "zoneReasoning" y "ballPitchX/Y".
- Si hay ejemplos de entrenamiento o correcciones previas del entrenador abajo, APLÍCALOS con máxima prioridad para no repetir errores pasados.
- Responde SIEMPRE en español táctico conciso y profesional.`;

    const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

    // 1. Inyectar memoria de entrenamiento del entrenador (Few-Shot Learning visual y textual)
    const visualExamples = trainingExamples
      .filter((ex) => ex.imageBase64 && ex.feedbackType !== 'rejected')
      .slice(0, 3);

    const textLessons = trainingExamples.slice(0, 12);

    if (textLessons.length > 0) {
      const lessonLines = textLessons.map((ex, idx) => {
        if (ex.feedbackType === 'rejected') {
          return `${idx + 1}. [FALSO POSITIVO RECHAZADO] La IA dijo "${ex.originalPrediction || ex.label}" en ${ex.zone}, pero el entrenador indicó que NO era esa acción.${ex.coachNote ? ` Motivo: ${ex.coachNote}` : ''}`;
        }
        if (ex.feedbackType === 'corrected') {
          return `${idx + 1}. [CORRECCIÓN DEL ENTRENADOR] La IA predijo "${ex.originalPrediction}", pero la etiqueta correcta es "${ex.label}" en ${ex.zone}.${ex.coachNote ? ` Criterio: ${ex.coachNote}` : ''}`;
        }
        return `${idx + 1}. [EJEMPLO CONFIRMADO POR ENTRENADOR] Acción "${ex.label}" en ${ex.zone}.${ex.coachNote ? ` Detalle: ${ex.coachNote}` : ''}`;
      });

      parts.push({
        text: `=== MEMORIA DE APRENDIZAJE DEL ENTRENADOR (FEW-SHOT) ===\nAprende de estas correcciones y ejemplos confirmados por el entrenador:\n${lessonLines.join('\n')}`,
      });
    }

    if (visualExamples.length > 0) {
      parts.push({
        text: '=== REFERENCIAS VISUALES ETIQUETADAS POR EL ENTRENADOR ===',
      });
      for (const ex of visualExamples) {
        const cleaned = stripDataUrlPrefix(ex.imageBase64!);
        parts.push({
          text: `Ejemplo visual etiquetado por el entrenador -> Acción: ${ex.label} | Zona: ${ex.zone}${ex.coachNote ? ` | Nota: ${ex.coachNote}` : ''}`,
        });
        parts.push({
          inlineData: {
            mimeType: cleaned.mimeType,
            data: cleaned.data,
          },
        });
      }
    }

    // 2. Secuencia actual de fotogramas a analizar
    parts.push({
      text: `=== SECUENCIA ACTUAL A ANALIZAR (Modo: ${mode === 'live' ? 'EN VIVO' : 'VIDEO'} | Cámara: ${cameraMode === 'moving' ? 'EN MOVIMIENTO' : 'FIJA'}) ===\nAnaliza los siguientes ${frames.length} fotogramas en orden cronológico:`,
    });

    const cappedFrames = frames.slice(0, 6);
    for (let i = 0; i < cappedFrames.length; i++) {
      const frame = cappedFrames[i];
      const cleaned = stripDataUrlPrefix(frame.imageBase64);
      parts.push({
        text: `Fotograma ${i + 1}/${cappedFrames.length} — Tiempo: ${frame.timestamp.toFixed(1)}s`,
      });
      parts.push({
        inlineData: {
          mimeType: frame.mimeType || cleaned.mimeType,
          data: cleaned.data,
        },
      });
    }

    parts.push({
      text: 'Identifica las referencias visuales del campo, el encuadre actual de la cámara (viewportStartX..viewportEndX), la zona real (ZONA_1, ZONA_2 o ZONA_3) y TODAS las acciones ocurridas equilibrando positivas y negativas: tanto recuperaciones (INTERCEPTION), pases largos (LONG_PASS), buenas habilitaciones (GOOD_THROUGH_BALL), buenos centros (GOOD_CROSS), pases clave (KEY_PASS), remates (SHOT_ON_TARGET / SHOT_OFF_TARGET) y goles (GOAL), como pérdidas (TURNOVER_LOST), malos pases (BAD_PASS), malos centros (BAD_CROSS), malos cabeceos (BAD_HEADER) y faltas (FOUL). NO reportes solo errores negativos. Cuando se vea el dorsal en la camiseta, incluye playerNumber.',
    });

    const response = await generateWithRetry(ai, {
      model: 'gemini-3.5-flash-lite',
      contents: { parts },
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            currentZone: {
              type: Type.STRING,
              enum: [...VALID_ZONES],
              description: 'Zona táctica actual del balón: ZONA_1 (Inicial), ZONA_2 (Creación), ZONA_3 (Finalización).',
            },
            zoneConfidence: {
              type: Type.NUMBER,
              description: 'Confianza en la identificación de zona (0.0 a 1.0).',
            },
            detectedLandmark: {
              type: Type.STRING,
              description: 'Referencia visual exacta usada para ubicar la cámara (ej. "Área grande rival + portería", "Círculo central", "Sin líneas - continuidad temporal").',
            },
            cameraPan: {
              type: Type.STRING,
              enum: ['left', 'right', 'static', 'zoom-in'],
              description: 'Movimiento principal de la cámara entre los fotogramas.',
            },
            viewportStartX: {
              type: Type.NUMBER,
              description: 'Borde izquierdo en metros (0 a 105) de la porción de cancha visible en cámara.',
            },
            viewportEndX: {
              type: Type.NUMBER,
              description: 'Borde derecho en metros (0 a 105) de la porción de cancha visible en cámara.',
            },
            zoneReasoning: {
              type: Type.STRING,
              description: 'Explicación breve (1 frase) de por qué la jugada está en esa zona.',
            },
            detectedAttackDirection: {
              type: Type.STRING,
              enum: ['left-to-right', 'right-to-left'],
              description: 'Dirección de ataque real observada para el equipo Local (home).',
            },
            halftimeSideSwitch: {
              type: Type.BOOLEAN,
              description: 'true solo si se confirma cambio de lado respecto a la dirección configurada (ej. inicio de 2º tiempo).',
            },
            ballPitchX: {
              type: Type.NUMBER,
              description: 'Posición estimada X del balón en el campo (0 a 105 metros).',
            },
            ballPitchY: {
              type: Type.NUMBER,
              description: 'Posición estimada Y del balón en el campo (0 a 68 metros).',
            },
            detections: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  actionType: {
                    type: Type.STRING,
                    enum: [...VALID_ACTION_TYPES],
                  },
                  zone: {
                    type: Type.STRING,
                    enum: [...VALID_ZONES],
                  },
                  timestamp: {
                    type: Type.NUMBER,
                    description: 'Segundo exacto dentro del rango de los fotogramas enviados.',
                  },
                  title: {
                    type: Type.STRING,
                    description: 'Título corto y claro de la jugada en español.',
                  },
                  description: {
                    type: Type.STRING,
                    description: 'Descripción táctica concisa de lo observado.',
                  },
                  team: {
                    type: Type.STRING,
                    enum: ['home', 'away'],
                  },
                  playerNumber: {
                    type: Type.INTEGER,
                    description: 'Dorsal visible en la camiseta del jugador protagonista (ej. 6), si se distingue.',
                  },
                  confidence: {
                    type: Type.NUMBER,
                    description: 'Confianza entre 0.0 y 1.0.',
                  },
                  pitchX: {
                    type: Type.NUMBER,
                    description: 'Coordenada X (0-105m).',
                  },
                  pitchY: {
                    type: Type.NUMBER,
                    description: 'Coordenada Y (0-68m).',
                  },
                  severity: {
                    type: Type.STRING,
                    enum: ['low', 'medium', 'high', 'critical'],
                  },
                  tags: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  coachTip: {
                    type: Type.STRING,
                    description: 'Consejo táctico inmediato de 1 frase para el entrenador.',
                  },
                },
                required: [
                  'actionType',
                  'zone',
                  'timestamp',
                  'title',
                  'description',
                  'team',
                  'confidence',
                  'pitchX',
                  'pitchY',
                  'severity',
                  'tags',
                ],
              },
            },
          },
          required: [
            'currentZone',
            'zoneConfidence',
            'detectedLandmark',
            'cameraPan',
            'viewportStartX',
            'viewportEndX',
            'zoneReasoning',
            'ballPitchX',
            'ballPitchY',
            'detections',
          ],
        },
      },
    });

    const rawText = (response.text ?? '{}').trim();
    const parsed = JSON.parse(rawText);
    return res.json(parsed);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error al analizar la secuencia con IA.';
    console.error('[CamiLytics AI] analyze-sequence error:', err);
    return res.status(500).json({ error: message });
  }
});

app.post('/api/ai/coach-chat', async (req, res) => {
  try {
    const { message, history = [], matchSummary, trainingStats, frameBase64, viewMode = 'coach' } = req.body as {
      message?: string;
      history?: Array<{ role: 'user' | 'ai'; text: string }>;
      matchSummary?: Record<string, unknown>;
      trainingStats?: Record<string, unknown>;
      frameBase64?: string;
      viewMode?: 'coach' | 'player';
    };

    if (!message || !message.trim()) {
      return res.status(400).json({ error: 'El mensaje no puede estar vacío.' });
    }

    const ai = getGeminiClient();

    const roleTone =
      viewMode === 'player'
        ? 'Hablas con un JUGADOR: usa un tono cercano, motivador y directo enfocado en su toma de decisiones, posicionamiento y mejora individual.'
        : 'Hablas con el ENTRENADOR ("Míster"): usa un tono natural, cercano y profesional de compañero de cuerpo técnico.';

    const systemInstruction = `Eres un analista táctico y amigo del cuerpo técnico en CamiLytics AI (creado por Camilnet).
${roleTone}
Habla siempre como una persona real y cercana:
- Si solo te saludan ("hola", "buenas", "qué tal", "cómo estás"), responde el saludo con naturalidad y calidez en 1 o 2 frases y pregunta qué quieren revisar del partido. PROHIBIDO soltar informes tácticos, listas ni análisis si no te lo pidieron.
- Responde exactamente a lo que te pregunten, de forma directa y conversacional, sin sonar a plantilla ni robot.
- Usa encabezados ("Qué veo:", "Diagnóstico:", "Recomendación:") y viñetas SOLO cuando te pidan analizar una jugada, la imagen o dar ajustes tácticos. Evita asteriscos triples "***".
- Si te preguntan por el vídeo y recibes fotograma, comenta lo que ves realmente en el campo.

RESUMEN DEL PARTIDO ACTUAL:
${JSON.stringify(matchSummary || {}, null, 2)}

ESTADO DEL ENTRENAMIENTO IA:
${JSON.stringify(trainingStats || {}, null, 2)}`;

    const conversation = history
      .slice(-8)
      .map((m) => `${m.role === 'user' ? 'Entrenador' : 'Analista IA'}: ${m.text}`)
      .join('\n');

    const prompt = conversation
      ? `${conversation}\nEntrenador: ${message}\nAnalista IA:`
      : `Entrenador: ${message}\nAnalista IA:`;

    const parts: Array<{ text?: string; inlineData?: { mimeType: string; data: string } }> = [{ text: prompt }];
    if (frameBase64) {
      parts.push({
        inlineData: {
          mimeType: 'image/jpeg',
          data: frameBase64.replace(/^data:image\/\w+;base64,/, ''),
        },
      });
    }

    const response = await generateWithRetry(ai, {
      model: 'gemini-3.5-flash-lite',
      contents: { parts },
      config: {
        systemInstruction,
      },
    });

    return res.json({
      reply: (response.text ?? 'No pude generar una respuesta táctica en este momento.').trim(),
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error al consultar al Asistente Táctico IA.';
    console.error('[CamiLytics AI] coach-chat error:', err);
    return res.status(500).json({ error: message });
  }
});

app.post('/api/ai/halftime-report', async (req, res) => {
  try {
    const { matchTitle, homeTeam, awayTeam, events = [] } = req.body as {
      matchTitle?: string;
      homeTeam?: string;
      awayTeam?: string;
      events?: Array<{
        id: string;
        type: string;
        title: string;
        zone?: string;
        timestamp: number;
        description: string;
        primaryPlayerName?: string;
        primaryPlayerNumber?: number;
      }>;
    };

    const ai = getGeminiClient();

    const prompt = `Genera un informe táctico EXPRESS DE ENTRETIEMPO (para mostrar en 90 segundos en el vestuario) del partido "${matchTitle || 'Partido Actual'}" (${homeTeam || 'Local'} vs ${awayTeam || 'Rival'}).

EVENTOS DETECTADOS HASTA EL MOMENTO (${events.length}):
${JSON.stringify(events.slice(0, 40), null, 2)}

Reglas:
- Habla directo al entrenador y jugadores en español claro y futbolero.
- Identifica exactamente las 3 alertas más críticas (priorizando pérdidas en Zona 1, malos pases, malos centros y malos cabeceos).
- Propón exactamente 3 ajustes tácticos accionables e inmediatos para el segundo tiempo.
- Destaca 2 o 3 fortalezas reales observadas (buenas habilitaciones, buenos centros, pases largos efectivos).
- Elige hasta 4 IDs exactos de la lista de eventos en "recommendedClipIds" que sean los más importantes para proyectar en el vestuario.`;

    const response = await generateWithRetry(ai, {
      model: 'gemini-3.5-flash-lite',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            headline: {
              type: Type.STRING,
              description: 'Titular ejecutivo de 1 línea para el vestuario.',
            },
            criticalAlerts: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  zone: { type: Type.STRING, enum: [...VALID_ZONES] },
                  detail: { type: Type.STRING },
                  severity: { type: Type.STRING, enum: ['high', 'critical'] },
                },
                required: ['title', 'zone', 'detail', 'severity'],
              },
            },
            adjustments: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  title: { type: Type.STRING },
                  action: { type: Type.STRING },
                },
                required: ['title', 'action'],
              },
            },
            strengths: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
            recommendedClipIds: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['headline', 'criticalAlerts', 'adjustments', 'strengths', 'recommendedClipIds'],
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '{}').trim());
    return res.json({
      ...parsed,
      generatedAt: new Date().toISOString(),
      source: 'ai',
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Error al generar el informe de entretiempo.';
    console.error('[CamiLytics AI] halftime-report error:', err);
    return res.status(500).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CamiLytics AI server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
