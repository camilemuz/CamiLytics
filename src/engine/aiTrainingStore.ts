import {
  AttackDirection,
  CameraMode,
  MatchEventType,
  PitchZone,
  TACTICAL_ACTIONS_CATALOG,
  TacticalActionType,
} from '../types/events';

export interface TrainingExample {
  id: string;
  label: MatchEventType;
  zone: PitchZone;
  feedbackType: 'confirmed' | 'corrected' | 'manual' | 'rejected';
  originalPrediction?: MatchEventType;
  coachNote?: string;
  imageBase64?: string;
  timestampSeconds?: number;
  sourceMode: 'video' | 'live' | 'demo';
  createdAt: string;
}

export interface AITrainingProfile {
  cameraMode: CameraMode;
  attackDirection: AttackDirection;
  sensitivity: 'conservative' | 'balanced' | 'aggressive';
  liveIntervalSeconds: number;
  customDefinitions: Record<TacticalActionType, string>;
  examples: TrainingExample[];
  totalAnalyzedWindows: number;
  updatedAt: string;
}

const STORAGE_KEY = 'camilytics_ai_training_profile_v1';
const MAX_EXAMPLES = 60;
const MAX_VISUAL_IMAGES = 16;

export function getDefaultDefinitions(): Record<TacticalActionType, string> {
  const defs = {} as Record<TacticalActionType, string>;
  for (const item of TACTICAL_ACTIONS_CATALOG) {
    defs[item.type] = item.defaultDefinition;
  }
  return defs;
}

export function getDefaultTrainingProfile(): AITrainingProfile {
  return {
    cameraMode: 'moving',
    attackDirection: 'left-to-right',
    sensitivity: 'balanced',
    liveIntervalSeconds: 5,
    customDefinitions: getDefaultDefinitions(),
    examples: [],
    totalAnalyzedWindows: 0,
    updatedAt: new Date().toISOString(),
  };
}

export function loadTrainingProfile(): AITrainingProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return getDefaultTrainingProfile();
    const parsed = JSON.parse(raw) as Partial<AITrainingProfile>;
    return {
      ...getDefaultTrainingProfile(),
      ...parsed,
      customDefinitions: {
        ...getDefaultDefinitions(),
        ...(parsed.customDefinitions || {}),
      },
      examples: Array.isArray(parsed.examples) ? parsed.examples : [],
    };
  } catch {
    return getDefaultTrainingProfile();
  }
}

export function saveTrainingProfile(profile: AITrainingProfile): void {
  try {
    // Mantener almacenamiento ligero conservando miniaturas visuales en los ejemplos más recientes
    const trimmedExamples = profile.examples.slice(0, MAX_EXAMPLES).map((ex, idx) =>
      idx < MAX_VISUAL_IMAGES ? ex : { ...ex, imageBase64: undefined }
    );
    const toStore: AITrainingProfile = {
      ...profile,
      examples: trimmedExamples,
      updatedAt: new Date().toISOString(),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(toStore));
  } catch (err) {
    console.warn('[CamiLytics AI] No se pudo guardar en localStorage (posible límite de cuota):', err);
    // Fallback sin imágenes si se excedió la cuota del navegador
    try {
      const stripped: AITrainingProfile = {
        ...profile,
        examples: profile.examples.slice(0, MAX_EXAMPLES).map((ex) => ({
          ...ex,
          imageBase64: undefined,
        })),
        updatedAt: new Date().toISOString(),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stripped));
    } catch {
      // Ignorar si almacenamiento está deshabilitado
    }
  }
}

export function computeTrainingMetrics(profile: AITrainingProfile) {
  const confirmed = profile.examples.filter((e) => e.feedbackType === 'confirmed').length;
  const corrected = profile.examples.filter((e) => e.feedbackType === 'corrected').length;
  const manual = profile.examples.filter((e) => e.feedbackType === 'manual').length;
  const rejected = profile.examples.filter((e) => e.feedbackType === 'rejected').length;
  const evaluated = confirmed + corrected + rejected;
  const accuracyPercent = evaluated > 0 ? Math.round((confirmed / evaluated) * 100) : null;

  const byAction: Record<string, number> = {};
  const byZone: Record<PitchZone, number> = { ZONA_1: 0, ZONA_2: 0, ZONA_3: 0 };
  for (const ex of profile.examples) {
    if (ex.feedbackType !== 'rejected') {
      byAction[ex.label] = (byAction[ex.label] || 0) + 1;
      byZone[ex.zone] = (byZone[ex.zone] || 0) + 1;
    }
  }

  return {
    totalExamples: profile.examples.length,
    confirmed,
    corrected,
    manual,
    rejected,
    accuracyPercent,
    byAction,
    byZone,
    visualReferencesCount: profile.examples.filter((e) => Boolean(e.imageBase64)).length,
  };
}

export function exportTrainingDatasetJson(profile: AITrainingProfile): void {
  const payload = {
    schema: 'camilytics-tactical-dataset-v1',
    exportedAt: new Date().toISOString(),
    attackDirection: profile.attackDirection,
    actionDefinitions: profile.customDefinitions,
    zones: {
      ZONA_1: 'Zona 1 (Inicial / Salida)',
      ZONA_2: 'Zona 2 (Creación / Construcción)',
      ZONA_3: 'Zona 3 (Finalización / Definición)',
    },
    examplesCount: profile.examples.length,
    examples: profile.examples,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `camilytics-dataset-entrenamiento-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(url);
}
