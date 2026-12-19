import { describe, expect, it } from 'vitest';
import { GAME_CONFIG } from '../config';
import { createInitialRunnerState } from '../physics';
import { createAlphavilleTrack, projectPointToTrack, sampleTrackAtS } from '../track';
import {
  checkMovingCarCollision,
  createInitialTrafficState,
  stepTraffic,
} from '../traffic';

describe('traffic', () => {
  it('não gera carros ultrapassando durante o aquecimento inicial (warmup)', () => {
    const track = createAlphavilleTrack();
    const runner = createInitialRunnerState(track);
    const proj = projectPointToTrack(track, runner.x, runner.y);
    const state = createInitialTrafficState(() => 0.1);
    state.nextOvertakeTimerSec = 0;

    stepTraffic(
      state,
      runner,
      proj,
      track,
      GAME_CONFIG.WARMUP_GRACE_SECONDS - 1,
      0.1,
      'default',
      () => 0.5,
    );

    expect(state.cars.filter((c) => c.role === 'overtaking')).toHaveLength(0);
  });

  it('gera carro vindo por trás após o aquecimento e avança de baixo para cima (s crescente)', () => {
    const track = createAlphavilleTrack();
    const runner = createInitialRunnerState(track);
    const targetPt = sampleTrackAtS(track.points, 2500);
    runner.x = targetPt.x;
    runner.y = targetPt.y;
    runner.speedMps = 3.2;
    const proj = projectPointToTrack(track, runner.x, runner.y);

    const state = createInitialTrafficState(() => 0.5);
    state.nextOvertakeTimerSec = 0;

    stepTraffic(
      state,
      runner,
      proj,
      track,
      GAME_CONFIG.WARMUP_GRACE_SECONDS + 2,
      0.05,
      'default',
      () => 0.5,
    );
    const overtaking = state.cars.find((c) => c.role === 'overtaking');
    expect(overtaking).toBeDefined();
    const initialS = overtaking!.s;
    expect(initialS).toBeLessThan(proj.s); // nasce atrás do corredor

    stepTraffic(
      state,
      runner,
      proj,
      track,
      GAME_CONFIG.WARMUP_GRACE_SECONDS + 2.5,
      0.5,
      'default',
      () => 0.5,
    );
    expect(overtaking!.s).toBeGreaterThan(initialS); // sobe no sentido do percurso
  });

  it('escolhe faixa oposta quando há carro estacionado próximo à direita', () => {
    const track = createAlphavilleTrack();
    const parkedRight = track.obstacles.find((o) => o.kind === 'car' && o.lateralOffset > 0)!;
    const pt = sampleTrackAtS(track.points, parkedRight.s - 200);
    const runner = createInitialRunnerState(track);
    runner.x = pt.x;
    runner.y = pt.y;
    const proj = projectPointToTrack(track, runner.x, runner.y);

    const state = createInitialTrafficState(() => 0.9);
    state.nextOvertakeTimerSec = 0;

    // Mesmo com rng = 0.9 (que escolheria direita), deve optar pela faixa esquerda segura
    stepTraffic(
      state,
      runner,
      proj,
      track,
      GAME_CONFIG.WARMUP_GRACE_SECONDS + 5,
      0.05,
      'default',
      () => 0.9,
    );
    const overtaking = state.cars.find((c) => c.role === 'overtaking');
    expect(overtaking).toBeDefined();
    expect(overtaking!.lateralOffset).toBeLessThan(0);
  });

  it('gera carros decorativos descendo na contra-mão (s decrescente) apenas nos trechos duplicados', () => {
    const track = createAlphavilleTrack();
    const pt = sampleTrackAtS(track.points, 2000);
    const runner = createInitialRunnerState(track);
    runner.x = pt.x;
    runner.y = pt.y;
    const proj = projectPointToTrack(track, runner.x, runner.y);

    const state = createInitialTrafficState(() => 0.5);
    state.nextOncomingTimerSec = 0;

    stepTraffic(state, runner, proj, track, 1.0, 0.05, 'default', () => 0.5);
    const oncoming = state.cars.find((c) => c.role === 'oncoming');
    expect(oncoming).toBeDefined();
    const initialS = oncoming!.s;
    expect(oncoming!.lateralOffset).toBeLessThan(-track.roadHalfWidthPx);

    stepTraffic(state, runner, proj, track, 1.5, 0.5, 'default', () => 0.5);
    expect(oncoming!.s).toBeLessThan(initialS); // desce na contra-mão
  });

  it('detecta colisão com carro ultrapassando (Game Over) e ignora carros da contra-mão', () => {
    const track = createAlphavilleTrack();
    const runner = createInitialRunnerState(track);

    const oncomingAtRunner = {
      id: 'oncoming-1',
      role: 'oncoming' as const,
      s: 0,
      lateralOffset: -300,
      speedMps: 6,
      x: runner.x,
      y: runner.y,
      rotation: Math.PI / 2,
      halfWidth: GAME_CONFIG.CAR_HALF_WIDTH_PX,
      halfLength: GAME_CONFIG.CAR_HALF_LENGTH_PX,
      color: '#dc2626',
    };
    expect(checkMovingCarCollision(runner, [oncomingAtRunner])).toBeNull();

    const overtakingAtRunner = {
      ...oncomingAtRunner,
      id: 'traffic-1',
      role: 'overtaking' as const,
      lateralOffset: 0,
      rotation: -Math.PI / 2,
    };
    expect(checkMovingCarCollision(runner, [overtakingAtRunner])).toEqual(overtakingAtRunner);
  });

  it('dispara evento de buzina uma única vez quando carro se aproxima atrás na mesma faixa e passByNear ao cruzar', () => {
    const track = createAlphavilleTrack();
    const runnerPt = sampleTrackAtS(track.points, 3000);
    const runner = createInitialRunnerState(track);
    runner.x = runnerPt.x;
    runner.y = runnerPt.y;
    const proj = projectPointToTrack(track, runner.x, runner.y);

    const state = createInitialTrafficState(() => 0.5);
    state.cars.push({
      id: 'traffic-horn-test',
      role: 'overtaking',
      s: proj.s - 340,
      lateralOffset: 20, // alinhado lateralmente com o corredor (offset ~0)
      speedMps: 6.0,
      x: runnerPt.x,
      y: runnerPt.y + 340,
      rotation: -Math.PI / 2,
      halfWidth: GAME_CONFIG.CAR_HALF_WIDTH_PX,
      halfLength: GAME_CONFIG.CAR_HALF_LENGTH_PX,
      color: '#dc2626',
    });

    const firstTick = stepTraffic(state, runner, proj, track, 10, 0.05, 'default', () => 0.5);
    expect(firstTick.horn).toBe(true);
    expect(firstTick.passByNear).toBe(false);

    // Próximo tick não deve repetir a buzina para o mesmo carro, e ao cruzar deve disparar passByNear
    const secondTick = stepTraffic(state, runner, proj, track, 10.5, 0.35, 'default', () => 0.5);
    expect(secondTick.horn).toBe(false);
    expect(secondTick.passByNear).toBe(true);
  });

  it('nunca gera o Trenó do Papai Noel no tema default mesmo após 42% do percurso', () => {
    const track = createAlphavilleTrack();
    const midPt = sampleTrackAtS(track.points, track.totalLengthPx * 0.5);
    const runner = createInitialRunnerState(track);
    runner.x = midPt.x;
    runner.y = midPt.y;
    const proj = projectPointToTrack(track, runner.x, runner.y);

    const state = createInitialTrafficState(() => 0.5);
    state.nextOvertakeTimerSec = 0;

    stepTraffic(
      state,
      runner,
      proj,
      track,
      GAME_CONFIG.WARMUP_GRACE_SECONDS + 10,
      0.05,
      'default',
      () => 0.5,
    );

    expect(state.santaSpawned).toBe(false);
    expect(state.cars.some((c) => c.vehicleType === 'santa_sleigh')).toBe(false);
  });

  it('gera o Trenó do Papai Noel exatamente uma vez no tema natal após 42% e dispara santaApproach', () => {
    const track = createAlphavilleTrack();
    const midPt = sampleTrackAtS(track.points, track.totalLengthPx * 0.48);
    const runner = createInitialRunnerState(track);
    runner.x = midPt.x;
    runner.y = midPt.y;
    runner.speedMps = 3.2;
    const proj = projectPointToTrack(track, runner.x, runner.y);

    const state = createInitialTrafficState(() => 0.5);

    stepTraffic(
      state,
      runner,
      proj,
      track,
      GAME_CONFIG.WARMUP_GRACE_SECONDS + 12,
      0.05,
      'natal',
      () => 0.5,
    );

    const santa = state.cars.find((c) => c.vehicleType === 'santa_sleigh');
    expect(santa).toBeDefined();
    expect(state.santaSpawned).toBe(true);

    // Aproxima o trenó na janela de áudio e garante que toca santaApproach (e não buzina comum)
    santa!.s = proj.s - 320;
    const audioTick = stepTraffic(
      state,
      runner,
      proj,
      track,
      GAME_CONFIG.WARMUP_GRACE_SECONDS + 12.1,
      0.05,
      'natal',
      () => 0.5,
    );
    expect(audioTick.santaApproach).toBe(true);
    expect(audioTick.horn).toBe(false);

    // Remove o trenó depois que ele passa e garante que o próximo spawn é carro normal (não repete o Papai Noel)
    state.cars = [];
    state.nextOvertakeTimerSec = 0;
    stepTraffic(
      state,
      runner,
      proj,
      track,
      GAME_CONFIG.WARMUP_GRACE_SECONDS + 20,
      0.05,
      'natal',
      () => 0.5,
    );

    const nextOvertaking = state.cars.find((c) => c.role === 'overtaking');
    expect(nextOvertaking).toBeDefined();
    expect(nextOvertaking!.vehicleType).toBe('car');
  });

  it('encurta o intervalo entre carros no nível Difícil em relação ao Fácil (Horário de Pico)', () => {
    const track = createAlphavilleTrack();
    const pt = sampleTrackAtS(track.points, 2500);
    const runner = createInitialRunnerState(track);
    runner.x = pt.x;
    runner.y = pt.y;
    const proj = projectPointToTrack(track, runner.x, runner.y);

    const easyState = createInitialTrafficState(() => 0.5);
    easyState.nextOvertakeTimerSec = 0;
    stepTraffic(
      easyState,
      runner,
      proj,
      track,
      GAME_CONFIG.WARMUP_GRACE_SECONDS + 3,
      0.05,
      'default',
      () => 0.5,
      'Fácil',
    );

    const hardState = createInitialTrafficState(() => 0.5);
    hardState.nextOvertakeTimerSec = 0;
    stepTraffic(
      hardState,
      runner,
      proj,
      track,
      GAME_CONFIG.WARMUP_GRACE_SECONDS + 3,
      0.05,
      'default',
      () => 0.5,
      'Difícil',
    );

    expect(hardState.nextOvertakeTimerSec).toBeLessThan(easyState.nextOvertakeTimerSec);
  });
});
