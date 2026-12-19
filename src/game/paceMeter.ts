import type { Athlete } from '../data/athletes';
import { GAME_CONFIG } from './config';
import { speedToPaceSec } from './physics';
import type { PaceMeterState, PaceZone } from './types';

export function createInitialPaceMeterState(): PaceMeterState {
  return {
    health: GAME_CONFIG.MAX_RHYTHM_HEALTH,
    zone: 'warmup',
    currentPaceSec: null,
    deltaFromTargetSec: 0,
    elapsedRaceSec: 0,
    timeInIdealSec: 0,
    timeEvaluatedSec: 0,
    gameOverReason: null,
  };
}

/**
 * Classifica o pace atual em relação ao pace alvo e margem do atleta.
 * Lembrete: pace MENOR (ex: 4:40 vs 5:40) significa correr RÁPIDO DEMAIS.
 */
export function evaluatePaceZone(
  currentPaceSec: number | null,
  targetPaceSec: number,
  toleranceSec: number,
  inWarmup: boolean,
): { zone: PaceZone; deltaSec: number; excessSec: number } {
  if (inWarmup) {
    const delta = currentPaceSec === null ? toleranceSec : currentPaceSec - targetPaceSec;
    return { zone: 'warmup', deltaSec: delta, excessSec: 0 };
  }

  if (currentPaceSec === null) {
    // Corredor praticamente parado -> muito devagar
    return {
      zone: 'too_slow',
      deltaSec: toleranceSec + GAME_CONFIG.DRAIN_SCALE_PACE_SEC,
      excessSec: GAME_CONFIG.DRAIN_SCALE_PACE_SEC,
    };
  }

  const deltaSec = currentPaceSec - targetPaceSec;
  if (Math.abs(deltaSec) <= toleranceSec) {
    return { zone: 'ideal', deltaSec, excessSec: 0 };
  }

  if (deltaSec < -toleranceSec) {
    return {
      zone: 'too_fast',
      deltaSec,
      excessSec: Math.abs(deltaSec) - toleranceSec,
    };
  }

  return {
    zone: 'too_slow',
    deltaSec,
    excessSec: deltaSec - toleranceSec,
  };
}

/**
 * Atualiza a barra de ritmo/fôlego e detecta condição de Game Over.
 * Durante o dash do Raio RUIMNERS (`dashActive = true`), o corredor fica protegido
 * contra qualquer dreno e recupera fôlego como se estivesse na zona ideal.
 * Também respeita o `effectiveTargetPaceSec` (Subida/Progressivo) e a passiva `marathon_engine`.
 */
export function stepPaceMeter(
  meter: PaceMeterState,
  smoothedSpeedMps: number,
  athlete: Athlete,
  dt: number,
  dashActive = false,
  effectiveTargetPaceSec?: number,
): boolean {
  if (dt <= 0) return false;

  const targetPaceSec = effectiveTargetPaceSec ?? athlete.targetPaceSecPerKm;

  meter.elapsedRaceSec += dt;
  const currentPaceSec = speedToPaceSec(smoothedSpeedMps);
  meter.currentPaceSec = currentPaceSec;

  const inWarmup = meter.elapsedRaceSec < GAME_CONFIG.WARMUP_GRACE_SECONDS;

  if (dashActive) {
    meter.zone = 'ideal';
    meter.deltaFromTargetSec = 0;
    if (!inWarmup) {
      meter.timeEvaluatedSec += dt;
      meter.timeInIdealSec += dt;
    }
    meter.health = Math.min(
      GAME_CONFIG.MAX_RHYTHM_HEALTH,
      meter.health + GAME_CONFIG.RECOVERY_PER_SEC * dt,
    );
    return false;
  }

  const { zone, deltaSec, excessSec } = evaluatePaceZone(
    currentPaceSec,
    targetPaceSec,
    athlete.paceToleranceSec,
    inWarmup,
  );

  meter.zone = zone;
  meter.deltaFromTargetSec = deltaSec;

  if (inWarmup) {
    // Durante o aquecimento, se já entrou na faixa, conta como tempo ideal
    if (
      currentPaceSec !== null &&
      Math.abs(currentPaceSec - targetPaceSec) <= athlete.paceToleranceSec
    ) {
      meter.timeInIdealSec += dt;
      meter.timeEvaluatedSec += dt;
    }
    return false;
  }

  meter.timeEvaluatedSec += dt;

  if (zone === 'ideal') {
    meter.timeInIdealSec += dt;
    meter.health = Math.min(
      GAME_CONFIG.MAX_RHYTHM_HEALTH,
      meter.health + GAME_CONFIG.RECOVERY_PER_SEC * dt,
    );
    return false;
  }

  // Fora da zona ideal: dreno progressivo suave na borda (passiva Motor de Maratona reduz 18%!)
  const severity = Math.min(1, excessSec / GAME_CONFIG.DRAIN_SCALE_PACE_SEC);
  const curvedSeverity = Math.pow(severity, 1.35);
  const traitDrainMult =
    athlete.traitId === 'marathon_engine' ? GAME_CONFIG.TRAIT_MARATHON_DRAIN_MULTIPLIER : 1;
  const drainRate =
    (GAME_CONFIG.BASE_DRAIN_PER_SEC +
      curvedSeverity * (GAME_CONFIG.MAX_DRAIN_PER_SEC - GAME_CONFIG.BASE_DRAIN_PER_SEC)) *
    traitDrainMult;

  meter.health = Math.max(0, meter.health - drainRate * dt);

  if (meter.health <= 0) {
    meter.gameOverReason = zone === 'too_fast' ? 'too_fast' : 'too_slow';
    return true;
  }

  return false;
}

/**
 * Calcula a nota final da corrida com base na precisão de pace.
 */
export function computeRaceGrade(timeInIdealPercent: number, coneHits: number): 'S' | 'A' | 'B' | 'C' {
  const effectiveScore = timeInIdealPercent - coneHits * 3;
  if (effectiveScore >= 85) return 'S';
  if (effectiveScore >= 70) return 'A';
  if (effectiveScore >= 50) return 'B';
  return 'C';
}
