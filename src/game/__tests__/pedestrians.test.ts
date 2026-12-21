import { describe, expect, it } from 'vitest';
import { createParcaoTrack } from '../parcaoTrack';
import {
  createInitialPedestrianState,
  resolvePedestrianCollisions,
  stepPedestrians,
} from '../pedestrians';
import { createInitialRunnerState } from '../physics';
import { createAlphavilleTrack } from '../track';

describe('Pedestres, corredores e cachorros na calçada do Parcão', () => {
  it('gera corredores nos dois sentidos e pessoas com cachorros apenas no Parcão', () => {
    const alphaville = createAlphavilleTrack();
    expect(createInitialPedestrianState(alphaville, 'Médio').npcs).toHaveLength(0);

    const parcao = createParcaoTrack();
    const state = createInitialPedestrianState(parcao, 'Médio');
    expect(state.npcs.length).toBeGreaterThanOrEqual(7);

    const kinds = new Set(state.npcs.map((n) => n.kind));
    expect(kinds.has('runner_same')).toBe(true);
    expect(kinds.has('runner_opposite')).toBe(true);
    expect(kinds.has('dog_walker')).toBe(true);

    // Todos os dog_walkers devem possuir posição do cachorro calculada
    for (const walker of state.npcs.filter((n) => n.kind === 'dog_walker')) {
      expect(walker.dogX).toBeTypeOf('number');
      expect(walker.dogY).toBeTypeOf('number');
      expect(walker.dogRadius).toBeGreaterThan(0);
    }
  });

  it('move NPCs em ambos os sentidos respeitando o loop fechado da volta', () => {
    const parcao = createParcaoTrack();
    const state = createInitialPedestrianState(parcao, 'Fácil');
    const initialS = state.npcs.map((n) => n.s);

    stepPedestrians(state, parcao, 0.5);

    state.npcs.forEach((npc, idx) => {
      expect(npc.s).not.toBe(initialS[idx]);
      expect(npc.s).toBeGreaterThanOrEqual(0);
      expect(npc.s).toBeLessThan(parcao.lapLengthPx);
    });
  });

  it('reduz o pace sem Game Over ao esbarrar em corredor ou cachorro e fica imune no dash', () => {
    const parcao = createParcaoTrack();
    const state = createInitialPedestrianState(parcao, 'Médio');
    const runner = createInitialRunnerState(parcao);
    runner.speedMps = 4.0;

    // 1. Esbarrão em outro corredor
    const otherRunner = state.npcs.find((n) => n.kind === 'runner_opposite')!;
    runner.x = otherRunner.x;
    runner.y = otherRunner.y;

    const hitRes = resolvePedestrianCollisions(runner, state.npcs, 0.016, false);
    expect(hitRes.hitPedestrian).toBe(true);
    expect(runner.pedestrianHits).toBe(1);
    expect(runner.speedMps).toBeLessThan(4.0);

    // 2. Esbarrão no cachorro de um dog_walker (após zerar cooldown)
    runner.npcHitCooldown = 0;
    runner.speedMps = 4.0;
    const dogWalker = state.npcs.find((n) => n.kind === 'dog_walker')!;
    runner.x = dogWalker.dogX!;
    runner.y = dogWalker.dogY!;

    const dogRes = resolvePedestrianCollisions(runner, state.npcs, 0.016, false);
    expect(dogRes.hitDog).toBe(true);
    expect(runner.dogHits).toBe(1);
    expect(runner.speedMps).toBeLessThan(4.0);

    // 3. Durante o dash do Raio RUIMNERS / Carrinho Verde -> escudo ignora esbarrão!
    runner.npcHitCooldown = 0;
    runner.speedMps = 8.4;
    runner.x = otherRunner.x;
    runner.y = otherRunner.y;
    const dashRes = resolvePedestrianCollisions(runner, state.npcs, 0.016, true);
    expect(dashRes.hitPedestrian).toBe(false);
    expect(dashRes.hitDog).toBe(false);
    expect(runner.speedMps).toBe(8.4);
  });
});
