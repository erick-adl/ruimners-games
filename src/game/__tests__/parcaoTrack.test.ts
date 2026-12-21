import { describe, expect, it } from 'vitest';
import { createParcaoTrack, createTrackById } from '../parcaoTrack';
import { createInitialRunnerState, stepRunnerPhysics } from '../physics';
import { projectPointToTrack, shortestLoopDeltaS, wrapLoopS } from '../track';

describe('Parcão de Gravataí (circuito oval fechado)', () => {
  it('gera circuito fechado de 3 voltas com calçada estreita, lago, pedras e 2 Raios RUIMNERS', () => {
    const track = createParcaoTrack();
    expect(track.id).toBe('parcao');
    expect(track.isLoop).toBe(true);
    expect(track.totalLaps).toBe(3);
    expect(track.roadHalfWidthPx).toBeLessThan(100); // calçada mais estreita que Alphaville (132px)
    expect(track.totalLengthPx).toBeCloseTo(track.lapLengthPx * 3, 2);

    // Costura fechada exata entre o primeiro e o último ponto
    const first = track.points[0];
    const last = track.points[track.points.length - 1];
    expect(Math.hypot(last.x - first.x, last.y - first.y)).toBeLessThan(0.01);

    // Detalhes icônicos do Parcão
    expect(track.parcaoDetails).toBeDefined();
    expect(track.parcaoDetails!.boulders.length).toBeGreaterThan(20);
    expect(track.parcaoDetails!.lakePolygon.length).toBeGreaterThan(10);
    expect(track.powerups).toHaveLength(2);
    expect(track.landmarks.some((l) => l.kind === 'bus_stop_parada79')).toBe(true);
    expect(track.landmarks.some((l) => l.kind === 'public_restroom')).toBe(true);
    expect(track.landmarks.some((l) => l.kind === 'playground')).toBe(true);
  });

  it('projeta e calcula delta contínuo atravessando a linha de volta sem teleporte', () => {
    const track = createParcaoTrack();
    const lapLen = track.lapLengthPx;

    // Atravessando de s = lapLen - 20 para s = 25 -> delta positivo de +45px!
    expect(shortestLoopDeltaS(lapLen - 20, 25, lapLen)).toBeCloseTo(45, 5);
    // Andando de ré sobre a largada (de s = 10 para s = lapLen - 15) -> delta negativo de -25px!
    expect(shortestLoopDeltaS(10, lapLen - 15, lapLen)).toBeCloseTo(-25, 5);
    expect(wrapLoopS(-30, lapLen)).toBeCloseTo(lapLen - 30, 5);

    const startPt = track.points[0];
    const proj = projectPointToTrack(track, startPt.x, startPt.y);
    expect(Math.abs(proj.lateralOffset)).toBeLessThan(1);
    expect(proj.isOffRoad).toBe(false);
  });

  it('impede cortar caminho pelo meio do lago mantendo o corredor na faixa da calçada', () => {
    const track = createTrackById('parcao');
    const runner = createInitialRunnerState(track);
    // Tenta jogar o corredor para dentro do lago (muito para a esquerda)
    runner.x -= 260;
    const events = stepRunnerPhysics(runner, { x: -1, y: 0 }, 0.016, track);
    expect(Math.abs(events.projection.lateralOffset)).toBeLessThanOrEqual(
      track.maxLateralOffsetPx + 0.5,
    );
  });
});
