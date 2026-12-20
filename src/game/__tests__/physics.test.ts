import { describe, expect, it } from 'vitest';
import { ATHLETES } from '../../data/athletes';
import { GAME_CONFIG } from '../config';
import {
  applyStrideImpulse,
  computeIdealTapIntervalSec,
  createInitialRunnerState,
  formatClock,
  formatPace,
  paceSecToSpeedMps,
  speedToPaceSec,
  stepRunnerPhysics,
} from '../physics';
import { createOrlaTrack, projectPointToTrack } from '../track';

describe('physics', () => {
  it('converte velocidade e pace corretamente e formata mm:ss', () => {
    const speedFor540 = paceSecToSpeedMps(340); // 5:40 /km
    expect(speedFor540).toBeCloseTo(2.9412, 3);
    expect(speedToPaceSec(speedFor540)).toBeCloseTo(340, 1);
    expect(formatPace(340)).toBe('5:40');
    expect(formatPace(275)).toBe('4:35');
    expect(formatPace(null)).toBe('--:--');
    expect(speedToPaceSec(0.2)).toBeNull();
    expect(formatClock(68.4, true)).toBe('1:08.4');
    expect(formatClock(36.91, 2)).toBe('0:36.91');
    expect(formatClock(36.95, 2)).toBe('0:36.95');
    expect(formatClock(59.996, 2)).toBe('1:00.00');
  });

  it('mantém pace estável no centro de 5:40 /km ao clicar na cadência ideal seguindo a curva', () => {
    const track = createOrlaTrack();
    // Isola obstáculos para validar a cadência pura no asfalto
    track.obstacles = [];
    const runner = createInitialRunnerState(track);

    const dt = 1 / 60;
    const tapIntervalSec = computeIdealTapIntervalSec(340); // ~0.353s (~2.83 cliques/s)
    expect(tapIntervalSec).toBeGreaterThan(0.3);
    expect(tapIntervalSec).toBeLessThan(0.42);
    let tapAccumulator = 0;

    // Simula 9 segundos de corrida acompanhando a tangente da pista da orla
    for (let step = 0; step < 60 * 9; step++) {
      tapAccumulator += dt;
      if (tapAccumulator >= tapIntervalSec) {
        tapAccumulator -= tapIntervalSec;
        applyStrideImpulse(runner);
      }
      const proj = projectPointToTrack(track, runner.x, runner.y);
      const steerDir = {
        x: proj.closestPoint.tx - proj.closestPoint.nx * (proj.lateralOffset * 0.015),
        y: proj.closestPoint.ty - proj.closestPoint.ny * (proj.lateralOffset * 0.015),
      };
      stepRunnerPhysics(runner, steerDir, dt, track);
    }

    const pace = speedToPaceSec(runner.smoothedSpeedMps);
    expect(runner.isOffRoad).toBe(false);
    expect(pace).not.toBeNull();
    // Deve estabilizar bem próximo do centro de 5:40 (340s ± 18s)
    expect(pace!).toBeGreaterThanOrEqual(322);
    expect(pace!).toBeLessThanOrEqual(358);
  });

  it('aplica maior desaceleração fora do asfalto (grama/calçadão)', () => {
    const track = createOrlaTrack();
    track.obstacles = [];

    const onRoadRunner = createInitialRunnerState(track);
    onRoadRunner.speedMps = 3.5;

    const offRoadRunner = createInitialRunnerState(track);
    offRoadRunner.x += track.roadHalfWidthPx + 40;
    offRoadRunner.speedMps = 3.5;

    stepRunnerPhysics(onRoadRunner, { x: 0, y: -1 }, 0.1, track);
    stepRunnerPhysics(offRoadRunner, { x: 0, y: -1 }, 0.1, track);

    expect(onRoadRunner.isOffRoad).toBe(false);
    expect(offRoadRunner.isOffRoad).toBe(true);
    expect(offRoadRunner.speedMps).toBeLessThan(onRoadRunner.speedMps);
  });

  it('derruba a velocidade e contabiliza colisão ao atingir um cone', () => {
    const track = createOrlaTrack();
    const runner = createInitialRunnerState(track);
    const firstCone = track.obstacles.find((obs) => obs.kind === 'cone')!;

    runner.x = firstCone.x;
    runner.y = firstCone.y + GAME_CONFIG.RUNNER_RADIUS_PX;
    runner.speedMps = 4.0;
    runner.smoothedSpeedMps = 4.0;

    const events = stepRunnerPhysics(runner, { x: 0, y: -1 }, 1 / 60, track);

    expect(events.hitCone).toBe(true);
    expect(runner.coneHits).toBe(1);
    expect(runner.speedMps).toBeLessThan(2.6);
  });

  it('resolve colisão OBB com carro estacionado sem prender o corredor e reduz velocidade', () => {
    const track = createOrlaTrack();
    const runner = createInitialRunnerState(track);
    const firstCar = track.obstacles.find((obs) => obs.kind === 'car')!;

    runner.x = firstCar.x;
    runner.y = firstCar.y;
    runner.speedMps = 4.0;
    runner.smoothedSpeedMps = 4.0;

    const events = stepRunnerPhysics(runner, { x: 0, y: -1 }, 1 / 60, track);

    expect(events.hitCar).toBe(true);
    expect(runner.carHits).toBe(1);
    expect(runner.speedMps).toBeLessThan(2.0);
    // Deve empurrar o corredor para fora do centro do carro
    expect(Math.hypot(runner.x - firstCar.x, runner.y - firstCar.y)).toBeGreaterThan(
      GAME_CONFIG.CAR_HALF_WIDTH_PX,
    );
  });

  it('aplica maior desaceleração dentro de poça d’água do que no asfalto limpo', () => {
    const cleanTrack = createOrlaTrack();
    cleanTrack.obstacles = [];
    const cleanRunner = createInitialRunnerState(cleanTrack);
    cleanRunner.speedMps = 3.5;

    const puddleTrack = createOrlaTrack();
    const puddle = puddleTrack.obstacles.find((obs) => obs.kind === 'puddle')!;
    const puddleRunner = createInitialRunnerState(puddleTrack);
    puddleRunner.x = puddle.x;
    puddleRunner.y = puddle.y;
    puddleRunner.speedMps = 3.5;

    stepRunnerPhysics(cleanRunner, { x: 0, y: -1 }, 0.05, cleanTrack);
    const puddleEvents = stepRunnerPhysics(puddleRunner, { x: 0, y: -1 }, 0.05, puddleTrack);

    expect(puddleEvents.enteredPuddle).toBe(true);
    expect(puddleRunner.inPuddle).toBe(true);
    expect(puddleRunner.speedMps).toBeLessThan(cleanRunner.speedMps);
  });

  it('coleta o Raio RUIMNERS, dispara dash rápido protegido e retorna ao pace anterior ao terminar', () => {
    const track = createOrlaTrack();
    const bolt = track.powerups[0];
    const runner = createInitialRunnerState(track);
    runner.x = bolt.x;
    runner.y = bolt.y;
    runner.speedMps = 3.2;
    runner.smoothedSpeedMps = 3.2;

    const startS = projectPointToTrack(track, runner.x, runner.y).s;
    const pickupEvents = stepRunnerPhysics(runner, { x: 0, y: 0 }, 0.05, track);

    expect(pickupEvents.collectedBolt).toBe(true);
    expect(bolt.collected).toBe(true);
    expect(runner.dashTimerSec).toBeGreaterThan(0);

    // Simula todo o resto do dash (e garante que o corredor avança muito além do normal sem alterar smoothedSpeedMps)
    for (let i = 0; i < 20; i++) {
      stepRunnerPhysics(runner, { x: 0, y: 0 }, 0.05, track);
    }

    const endS = projectPointToTrack(track, runner.x, runner.y).s;
    const distanceGainedPx = endS - startS;
    expect(distanceGainedPx).toBeGreaterThan(500);
    expect(runner.dashTimerSec).toBe(0);
    expect(runner.smoothedSpeedMps).toBeCloseTo(3.2, 0);
  });

  it('mantém imunidade a cones durante o dash elétrico do Raio RUIMNERS', () => {
    const track = createOrlaTrack();
    const cone = track.obstacles.find((o) => o.kind === 'cone')!;
    const runner = createInitialRunnerState(track);
    runner.x = cone.x;
    runner.y = cone.y;
    runner.speedMps = 3.2;
    runner.smoothedSpeedMps = 3.2;
    runner.preDashSpeedMps = 3.2;
    runner.dashTimerSec = 0.5;

    const events = stepRunnerPhysics(runner, { x: 0, y: -1 }, 0.05, track);

    expect(events.hitCone).toBe(false);
    expect(runner.coneHits).toBe(0);
  });

  it('aplica passiva Turbo Estendido (dash mais longo) e Desvio Ágil (giro mais rápido)', () => {
    const turboAthlete = ATHLETES.find((a) => a.traitId === 'turbo_boost')!;
    const agileAthlete = ATHLETES.find((a) => a.traitId === 'agile_stride')!;
    const normalAthlete = ATHLETES.find((a) => a.traitId === 'marathon_engine')!;

    // 1. Turbo Estendido gera dash mais longo ao coletar Raio RUIMNERS
    const trackTurbo = createOrlaTrack();
    const runnerTurbo = createInitialRunnerState(trackTurbo);
    runnerTurbo.x = trackTurbo.powerups[0].x;
    runnerTurbo.y = trackTurbo.powerups[0].y;
    stepRunnerPhysics(runnerTurbo, { x: 0, y: 0 }, 0.01, trackTurbo, turboAthlete);

    const trackNormal = createOrlaTrack();
    const runnerNormal = createInitialRunnerState(trackNormal);
    runnerNormal.x = trackNormal.powerups[0].x;
    runnerNormal.y = trackNormal.powerups[0].y;
    stepRunnerPhysics(runnerNormal, { x: 0, y: 0 }, 0.01, trackNormal, normalAthlete);

    expect(runnerTurbo.dashTimerSec).toBeGreaterThan(runnerNormal.dashTimerSec);

    // 2. Desvio Ágil gira mais rápido para a direita do que outro perfil
    const t1 = createOrlaTrack();
    t1.obstacles = [];
    const rAgile = createInitialRunnerState(t1);
    const rBase = createInitialRunnerState(t1);
    const startAngle = rAgile.headingAngle;

    stepRunnerPhysics(rAgile, { x: 1, y: 0 }, 0.05, t1, agileAthlete);
    stepRunnerPhysics(rBase, { x: 1, y: 0 }, 0.05, t1, normalAthlete);

    expect(Math.abs(rAgile.headingAngle - startAngle)).toBeGreaterThan(
      Math.abs(rBase.headingAngle - startAngle),
    );

    // 3. Padre Walker (#16) ganha transformação estendida de 2.0s no carrinho verde Eclipse
    const padreWalker = ATHLETES.find((a) => a.id === 'atleta-16')!;
    const trackPadre = createOrlaTrack();
    const runnerPadre = createInitialRunnerState(trackPadre);
    runnerPadre.x = trackPadre.powerups[0].x;
    runnerPadre.y = trackPadre.powerups[0].y;
    stepRunnerPhysics(runnerPadre, { x: 0, y: 0 }, 0.01, trackPadre, padreWalker);

    expect(padreWalker.isSpecial).toBe(true);
    expect(runnerPadre.dashTimerSec).toBeCloseTo(GAME_CONFIG.GREEN_ECLIPSE_DASH_DURATION_SEC - 0.01, 2);
    expect(runnerPadre.dashTimerSec).toBeGreaterThan(runnerTurbo.dashTimerSec);
  });
});
