import { describe, expect, it } from 'vitest';
import { ATHLETES } from '../../data/athletes';
import {
  computePaceGaugeGeometry,
  evaluateDynamicPaceEvent,
  paceToGaugePercent,
} from '../paceDynamics';

describe('paceDynamics', () => {
  it('posiciona atletas lentos à esquerda, médios no centro e rápidos à direita na barra global', () => {
    const erica = ATHLETES.find((a) => a.id === 'atleta-10')!; // 7:10 /km
    const rafael = ATHLETES.find((a) => a.id === 'atleta-01')!; // 5:11 /km
    const peterson = ATHLETES.find((a) => a.id === 'atleta-03')!; // 3:49 /km

    const ericaG = computePaceGaugeGeometry(erica.targetPaceSecPerKm, erica.paceToleranceSec, erica.targetPaceSecPerKm);
    const rafaelG = computePaceGaugeGeometry(rafael.targetPaceSecPerKm, rafael.paceToleranceSec, rafael.targetPaceSecPerKm);
    const petersonG = computePaceGaugeGeometry(peterson.targetPaceSecPerKm, peterson.paceToleranceSec, peterson.targetPaceSecPerKm);

    expect(ericaG.greenLeftPct).toBeLessThan(25);
    expect(rafaelG.greenLeftPct).toBeGreaterThan(45);
    expect(rafaelG.greenLeftPct).toBeLessThan(62);
    expect(petersonG.greenLeftPct).toBeGreaterThan(75);
  });

  it('alinha a agulha exatamente nas bordas da faixa verde em ±paceToleranceSec', () => {
    const target = 311;
    const tol = 18;
    const atSlowEdge = computePaceGaugeGeometry(target, tol, target + tol);
    const atFastEdge = computePaceGaugeGeometry(target, tol, target - tol);

    expect(atSlowEdge.needlePct).toBeCloseTo(atSlowEdge.greenLeftPct, 5);
    expect(atFastEdge.needlePct).toBeCloseTo(atFastEdge.greenRightPct, 5);
    expect(paceToGaugePercent(600)).toBe(0);
    expect(paceToGaugePercent(120)).toBe(100);
  });

  it('mantém barra fixa no Fácil, dispara 1 Subidinha no Médio e 2 eventos no Difícil', () => {
    // Fácil: sempre 0 ao longo de toda a corrida
    for (let p = 0; p <= 1; p += 0.05) {
      expect(evaluateDynamicPaceEvent('Fácil', p).deltaSec).toBe(0);
    }

    // Médio: Subidinha no meio (progress = 0.54)
    const medHill = evaluateDynamicPaceEvent('Médio', 0.54);
    expect(medHill.kind).toBe('hill');
    expect(medHill.deltaSec).toBeGreaterThan(10);
    expect(evaluateDynamicPaceEvent('Médio', 0.2).deltaSec).toBe(0);

    // Difícil: Subidinha (0.41) + Progressivo (0.77)
    const hardHill = evaluateDynamicPaceEvent('Difícil', 0.41);
    const hardSurge = evaluateDynamicPaceEvent('Difícil', 0.77);
    expect(hardHill.kind).toBe('hill');
    expect(hardHill.deltaSec).toBeGreaterThan(10);
    expect(hardSurge.kind).toBe('surge');
    expect(hardSurge.deltaSec).toBeLessThan(-10);
  });
});
