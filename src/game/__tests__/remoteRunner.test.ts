import { describe, expect, it } from 'vitest';
import { ATHLETES } from '../../data/athletes';
import type { DuelPlayerState } from '../../services/multiplayer';
import { computeDuelGapMeters, RemoteRunnerInterpolator } from '../remoteRunner';

describe('RemoteRunnerInterpolator & computeDuelGapMeters', () => {
  it('calcula vantagem positiva e negativa em metros corretamente', () => {
    expect(computeDuelGapMeters(0.52, 0.5, 1.0)).toBe(20);
    expect(computeDuelGapMeters(0.3, 0.345, 1.0)).toBe(-45);
    expect(computeDuelGapMeters(0.5, 0.5, 1.0)).toBe(0);
  });

  it('interpola posição, velocidade, passada e dash do rival suavemente', () => {
    const padre = ATHLETES.find((a) => a.id === 'atleta-16')!;
    const interp = new RemoteRunnerInterpolator(padre, 'Rafael', 0, 0, -Math.PI / 2);

    const packet1: DuelPlayerState = {
      role: 'guest',
      playerName: 'Rafael',
      athleteId: padre.id,
      ready: true,
      state: 'racing',
      round: 1,
      x: 20,
      y: -100,
      headingAngle: -Math.PI / 2,
      speedMps: 3.5,
      progress: 0.12,
      currentLap: 1,
      dashActive: true,
      zone: 'ideal',
      elapsedRealSec: 7.2,
      averagePaceSec: null,
      timeInIdealPercent: 100,
      grade: null,
      dnfReason: null,
      updatedAtMs: Date.now(),
    };

    interp.ingest(packet1);
    // Primeiro pacote posiciona direto no ponto real sem puxar de (0, 0)
    expect(interp.getRenderData().runner.x).toBe(20);
    expect(interp.getRenderData().runner.y).toBe(-100);
    expect(interp.getRenderData().runner.dashTimerSec).toBeGreaterThan(0);

    // Segundo pacote mais à frente -> interpola suavemente ao longo de alguns frames
    interp.ingest({ ...packet1, y: -180, progress: 0.18 });
    interp.step(0.05);
    const mid = interp.getRenderData().runner;
    expect(mid.y).toBeLessThan(-100);
    expect(mid.y).toBeGreaterThan(-195);
    expect(mid.stridePhase).toBeGreaterThan(0);
    expect(interp.getProgress()).toBe(0.18);
  });
});
