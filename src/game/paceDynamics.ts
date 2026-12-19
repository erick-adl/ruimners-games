import type { Athlete } from '../data/athletes';
import { GAME_CONFIG } from './config';
import type { PaceEventKind } from './types';

export interface PaceGaugeGeometry {
  greenLeftPct: number;
  greenRightPct: number;
  greenWidthPct: number;
  needlePct: number;
}

export interface DynamicPaceEventState {
  deltaSec: number; // positivo = pace alvo mais lento (subida); negativo = mais rápido (progressivo)
  label: string | null;
  kind: PaceEventKind | null;
}

interface PaceEventWindow {
  startProgress: number;
  endProgress: number;
  rampProgress: number;
  deltaSec: number;
  label: string;
  kind: PaceEventKind;
}

const MEDIUM_WINDOWS: PaceEventWindow[] = [
  {
    startProgress: 0.48,
    endProgress: 0.6,
    rampProgress: 0.018,
    deltaSec: 15,
    label: '⛰️ SUBIDINHA • SEGURA +15s',
    kind: 'hill',
  },
];

const HARD_WINDOWS: PaceEventWindow[] = [
  {
    startProgress: 0.36,
    endProgress: 0.46,
    rampProgress: 0.018,
    deltaSec: 16,
    label: '⛰️ SUBIDINHA • SEGURA +16s',
    kind: 'hill',
  },
  {
    startProgress: 0.72,
    endProgress: 0.82,
    rampProgress: 0.018,
    deltaSec: -18,
    label: '🔥 PROGRESSIVO • ACELERA -18s!',
    kind: 'surge',
  },
];

function smoothstep01(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

/**
 * Converte um pace (s/km) para posição percentual na escala global da barra:
 * 0% = devagar (8:30 /km) -> 100% = rápido (3:00 /km).
 */
export function paceToGaugePercent(paceSec: number): number {
  const slowest = GAME_CONFIG.PACE_GAUGE_SLOWEST_SEC;
  const fastest = GAME_CONFIG.PACE_GAUGE_FASTEST_SEC;
  const span = slowest - fastest;
  const raw = ((slowest - paceSec) / span) * 100;
  return Math.max(0, Math.min(100, raw));
}

/**
 * Calcula a posição e largura exatas da faixa verde e da agulha na barra de pace.
 * Garante alinhamento perfeito: quando currentPaceSec está nas bordas ±toleranceSec,
 * a agulha toca exatamente as extremidades da faixa verde!
 */
export function computePaceGaugeGeometry(
  effectiveTargetPaceSec: number,
  paceToleranceSec: number,
  currentPaceSec: number | null,
): PaceGaugeGeometry {
  const slowEdgeSec = effectiveTargetPaceSec + paceToleranceSec;
  const fastEdgeSec = effectiveTargetPaceSec - paceToleranceSec;

  const greenLeftPct = paceToGaugePercent(slowEdgeSec);
  const greenRightPct = paceToGaugePercent(fastEdgeSec);
  const greenWidthPct = Math.max(2, greenRightPct - greenLeftPct);

  const needlePct = currentPaceSec === null ? 3 : paceToGaugePercent(currentPaceSec);

  return {
    greenLeftPct,
    greenRightPct,
    greenWidthPct,
    needlePct,
  };
}

/**
 * Avalia os trechos dinâmicos ("Subidinha" / "Progressivo") durante a prova:
 * - Fácil: faixa verde 100% fixa.
 * - Médio: 1 Subidinha suave (~48%–60%).
 * - Difícil: 1 Subidinha (~36%–46%) + 1 Progressivo (~72%–82%).
 */
export function evaluateDynamicPaceEvent(
  difficulty: Athlete['difficulty'],
  progress: number,
): DynamicPaceEventState {
  const windows =
    difficulty === 'Difícil' ? HARD_WINDOWS : difficulty === 'Médio' ? MEDIUM_WINDOWS : [];

  for (const w of windows) {
    if (progress < w.startProgress || progress > w.endProgress) continue;

    let weight = 1;
    if (progress < w.startProgress + w.rampProgress) {
      weight = smoothstep01((progress - w.startProgress) / w.rampProgress);
    } else if (progress > w.endProgress - w.rampProgress) {
      weight = smoothstep01((w.endProgress - progress) / w.rampProgress);
    }

    return {
      deltaSec: Math.round(w.deltaSec * weight),
      label: w.label,
      kind: w.kind,
    };
  }

  return {
    deltaSec: 0,
    label: null,
    kind: null,
  };
}
