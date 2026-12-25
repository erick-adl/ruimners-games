import { describe, expect, it } from 'vitest';
import { ATHLETES } from '../../data/athletes';
import { GAME_CONFIG } from '../config';
import {
  computeRaceGrade,
  createInitialPaceMeterState,
  evaluatePaceZone,
  stepPaceMeter,
} from '../paceMeter';
import { paceSecToSpeedMps } from '../physics';

describe('paceMeter', () => {
  const atleta01 = ATHLETES[0]; // Rafael Cunha (5:11 /km)

  it('protege o fôlego durante o aquecimento inicial (warmup)', () => {
    const meter = createInitialPaceMeterState();
    for (let i = 0; i < 30; i++) {
      const over = stepPaceMeter(meter, 0, atleta01, 0.1);
      expect(over).toBe(false);
    }
    expect(meter.zone).toBe('warmup');
    expect(meter.health).toBe(GAME_CONFIG.MAX_RHYTHM_HEALTH);
  });

  it('classifica corretamente zona ideal, rápido demais e devagar demais', () => {
    expect(evaluatePaceZone(340, 340, 25, false).zone).toBe('ideal');
    expect(evaluatePaceZone(320, 340, 25, false).zone).toBe('ideal');
    expect(evaluatePaceZone(290, 340, 25, false).zone).toBe('too_fast');
    expect(evaluatePaceZone(390, 340, 25, false).zone).toBe('too_slow');
    expect(evaluatePaceZone(null, 340, 25, false).zone).toBe('too_slow');
  });

  it('dispara Game Over com motivo too_fast ao correr rápido demais após o aquecimento', () => {
    const meter = createInitialPaceMeterState();
    const superFastSpeed = paceSecToSpeedMps(atleta01.targetPaceSecPerKm - 100);

    let gameOver = false;
    for (let i = 0; i < 120; i++) {
      gameOver = stepPaceMeter(meter, superFastSpeed, atleta01, 0.1);
      if (gameOver) break;
    }

    expect(gameOver).toBe(true);
    expect(meter.health).toBe(0);
    expect(meter.gameOverReason).toBe('too_fast');
  });

  it('dispara Game Over com motivo too_slow ao ficar parado após o aquecimento', () => {
    const meter = createInitialPaceMeterState();
    let gameOver = false;

    for (let i = 0; i < 120; i++) {
      gameOver = stepPaceMeter(meter, 0, atleta01, 0.1);
      if (gameOver) break;
    }

    expect(gameOver).toBe(true);
    expect(meter.health).toBe(0);
    expect(meter.gameOverReason).toBe('too_slow');
  });

  it('drena suavemente logo na borda da zona verde e bem mais rápido em desvios extremos', () => {
    const slightMeter = createInitialPaceMeterState();
    slightMeter.elapsedRaceSec = GAME_CONFIG.WARMUP_GRACE_SECONDS + 1;
    // 5s além da margem do Atleta #01 (340 + 38 + 5 = 383s)
    const slightlySlowSpeed = paceSecToSpeedMps(
      atleta01.targetPaceSecPerKm + atleta01.paceToleranceSec + 5,
    );
    stepPaceMeter(slightMeter, slightlySlowSpeed, atleta01, 1.0);

    const extremeMeter = createInitialPaceMeterState();
    extremeMeter.elapsedRaceSec = GAME_CONFIG.WARMUP_GRACE_SECONDS + 1;
    stepPaceMeter(extremeMeter, 0, atleta01, 1.0);

    const slightLoss = GAME_CONFIG.MAX_RHYTHM_HEALTH - slightMeter.health;
    const extremeLoss = GAME_CONFIG.MAX_RHYTHM_HEALTH - extremeMeter.health;

    expect(slightLoss).toBeGreaterThan(0);
    expect(slightLoss).toBeLessThan(8);
    expect(extremeLoss).toBeGreaterThan(slightLoss * 3);
  });

  it('recupera fôlego ao voltar para a zona ideal e calcula nota final coerente', () => {
    const meter = createInitialPaceMeterState();
    meter.elapsedRaceSec = GAME_CONFIG.WARMUP_GRACE_SECONDS + 1;
    meter.health = 50;

    const idealSpeed = paceSecToSpeedMps(atleta01.targetPaceSecPerKm);
    const over = stepPaceMeter(meter, idealSpeed, atleta01, 1.0);

    expect(over).toBe(false);
    expect(meter.zone).toBe('ideal');
    expect(meter.health).toBeGreaterThan(50);

    expect(computeRaceGrade(90, 0)).toBe('S');
    expect(computeRaceGrade(75, 1)).toBe('A');
    expect(computeRaceGrade(55, 0)).toBe('B');
    expect(computeRaceGrade(30, 2)).toBe('C');
  });

  it('protege o fôlego e considera zona ideal durante o dash elétrico (dashActive = true)', () => {
    const meter = createInitialPaceMeterState();
    meter.elapsedRaceSec = GAME_CONFIG.WARMUP_GRACE_SECONDS + 5;
    meter.health = 60;

    // Mesmo se a velocidade estiver fora da faixa, durante o dash não pode drenar nem dar Game Over
    const over = stepPaceMeter(meter, 9.5, atleta01, 0.5, true);
    expect(over).toBe(false);
    expect(meter.zone).toBe('ideal');
    expect(meter.health).toBeGreaterThan(60);
  });

  it('aplica a passiva Motor de Maratona reduzindo o dreno de fôlego fora da faixa verde', () => {
    const marathoner = ATHLETES.find((a) => a.traitId === 'marathon_engine')!;
    const nonMarathoner = { ...marathoner, traitId: 'agile_stride' as const };

    const m1 = createInitialPaceMeterState();
    const m2 = createInitialPaceMeterState();
    m1.elapsedRaceSec = GAME_CONFIG.WARMUP_GRACE_SECONDS + 2;
    m2.elapsedRaceSec = GAME_CONFIG.WARMUP_GRACE_SECONDS + 2;

    stepPaceMeter(m1, 0, marathoner, 1.0);
    stepPaceMeter(m2, 0, nonMarathoner, 1.0);

    expect(m1.health).toBeGreaterThan(m2.health);
  });

  it('valida que todos os 19 atletas reais têm retrato, IDs únicos, passiva, pace jogável e RPs do Strava', () => {
    expect(ATHLETES).toHaveLength(19);
    const ids = new Set<string>();
    const numbers = new Set<string>();
    for (const athlete of ATHLETES) {
      expect(ids.has(athlete.id)).toBe(false);
      expect(numbers.has(athlete.number)).toBe(false);
      ids.add(athlete.id);
      numbers.add(athlete.number);
      expect(athlete.traitId).toBeTruthy();
      expect(athlete.impulseMultiplier).toBeGreaterThan(0.8);
      expect(athlete.dragMultiplier).toBeGreaterThan(0.8);
      expect(athlete.portraitUrl).toBeTruthy();
      expect(athlete.stravaHighlights.length).toBeGreaterThanOrEqual(3);
      const targetSpeed = paceSecToSpeedMps(athlete.targetPaceSecPerKm);
      expect(targetSpeed).toBeGreaterThan(GAME_CONFIG.MIN_DISPLAY_SPEED_MPS);
      expect(targetSpeed).toBeLessThan(GAME_CONFIG.MAX_SPEED_MPS);
    }

    const padreWalker = ATHLETES.find((a) => a.id === 'atleta-16');
    expect(padreWalker?.name).toBe('Padre Walker');
    expect(padreWalker?.dashVisual).toBe('green_eclipse');
  });
});
