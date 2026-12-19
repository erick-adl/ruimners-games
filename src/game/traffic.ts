import type { Athlete } from '../data/athletes';
import { GAME_CONFIG } from './config';
import type { SeasonTheme } from './themes';
import { sampleTrackAtS, type TrackData } from './track';
import type { RunnerState, TrackProjection, TrafficCar } from './types';

export interface TrafficState {
  cars: TrafficCar[];
  nextOvertakeTimerSec: number;
  nextOncomingTimerSec: number;
  idCounter: number;
  santaSpawned: boolean;
}

export interface TrafficAudioEvents {
  horn: boolean;
  passByNear: boolean;
  passByFar: boolean;
  santaApproach: boolean;
}

const TRAFFIC_COLORS = [
  '#dc2626', // vermelho
  '#e2e8f0', // prata/branco
  '#1d4ed8', // azul royal
  '#18181b', // preto
  '#64748b', // cinza metálico
  '#f59e0b', // amarelo/dourado
];

const LEFT_LANE_OFFSET = -56;
const RIGHT_LANE_OFFSET = 48;

export function createInitialTrafficState(rng: () => number = Math.random): TrafficState {
  return {
    cars: [],
    nextOvertakeTimerSec: randomRange(1.2, 2.8, rng), // primeiro carro logo após o aquecimento
    nextOncomingTimerSec: randomRange(0.6, 1.8, rng),
    idCounter: 0,
    santaSpawned: false,
  };
}

function randomRange(min: number, max: number, rng: () => number): number {
  return min + (max - min) * rng();
}

/**
 * Escolhe uma faixa segura para o carro vindo por trás sem atravessar
 * nenhum carro estacionado nem encurralar o corredor.
 */
function pickSafeOvertakeLane(
  runnerS: number,
  track: TrackData,
  rng: () => number,
): number {
  const windowMin = runnerS - 180;
  const windowMax = runnerS + 950;

  let parkedOnRight = false;
  let parkedOnLeft = false;

  for (const obs of track.obstacles) {
    if (obs.kind !== 'car') continue;
    if (obs.s < windowMin || obs.s > windowMax) continue;
    if (obs.lateralOffset > 0) parkedOnRight = true;
    else parkedOnLeft = true;
  }

  if (parkedOnRight && !parkedOnLeft) return LEFT_LANE_OFFSET;
  if (parkedOnLeft && !parkedOnRight) return RIGHT_LANE_OFFSET;

  return rng() < 0.5 ? LEFT_LANE_OFFSET : RIGHT_LANE_OFFSET;
}

/**
 * Atualiza o fluxo de carros ultrapassando por trás (pista principal)
 * e os carros decorativos descendo na contra-mão (pista duplicada esquerda).
 */
export function stepTraffic(
  state: TrafficState,
  runner: RunnerState,
  runnerProjection: TrackProjection,
  track: TrackData,
  elapsedRaceSec: number,
  dt: number,
  theme: SeasonTheme = 'default',
  rng: () => number = Math.random,
  difficulty: Athlete['difficulty'] = 'Médio',
): TrafficAudioEvents {
  const audioEvents: TrafficAudioEvents = {
    horn: false,
    passByNear: false,
    passByFar: false,
    santaApproach: false,
  };
  if (dt <= 0) return audioEvents;

  const runnerS = runnerProjection.s;
  const duplicatedLimitS = track.totalLengthPx * 0.74;
  const trafficInterval = GAME_CONFIG.TRAFFIC_INTERVAL_BY_DIFFICULTY[difficulty];

  // 1. Spawn de veículos vindo por trás na pista principal (após aquecimento e antes do sprint final)
  const canSpawnOvertaking =
    elapsedRaceSec >= GAME_CONFIG.WARMUP_GRACE_SECONDS && runnerProjection.progress < 0.92;
  const hasActiveOvertaking = state.cars.some((c) => c.role === 'overtaking');

  if (canSpawnOvertaking && !hasActiveOvertaking) {
    // Aparição única do Trenó do Papai Noel com renas no tema 'natal' (~42% do percurso)
    if (theme === 'natal' && !state.santaSpawned && runnerProjection.progress >= 0.42) {
      const spawnS = Math.max(-280, runnerS - GAME_CONFIG.TRAFFIC_SPAWN_BEHIND_PX);
      const laneOffset = pickSafeOvertakeLane(runnerS, track, rng);
      const speedMps = Math.max(
        GAME_CONFIG.TRAFFIC_MIN_SPEED_MPS + 0.6,
        Math.max(runner.speedMps, runner.smoothedSpeedMps) +
          GAME_CONFIG.TRAFFIC_OVERTAKE_BONUS_MPS +
          0.5,
      );
      const pt = sampleTrackAtS(track.points, spawnS);

      state.idCounter += 1;
      state.santaSpawned = true;
      state.cars.push({
        id: `santa-sleigh-${state.idCounter}`,
        role: 'overtaking',
        vehicleType: 'santa_sleigh',
        s: spawnS,
        lateralOffset: laneOffset,
        speedMps,
        x: pt.x + pt.nx * laneOffset,
        y: pt.y + pt.ny * laneOffset,
        rotation: Math.atan2(pt.ty, pt.tx),
        halfWidth: 21,
        halfLength: 54,
        color: '#dc2626',
      });

      state.nextOvertakeTimerSec = randomRange(
        trafficInterval.minSec,
        trafficInterval.maxSec,
        rng,
      );
    } else {
      state.nextOvertakeTimerSec -= dt;
      if (state.nextOvertakeTimerSec <= 0) {
        const spawnS = Math.max(-280, runnerS - GAME_CONFIG.TRAFFIC_SPAWN_BEHIND_PX);
        const laneOffset = pickSafeOvertakeLane(runnerS, track, rng);
        const speedMps = Math.max(
          GAME_CONFIG.TRAFFIC_MIN_SPEED_MPS,
          Math.max(runner.speedMps, runner.smoothedSpeedMps) + GAME_CONFIG.TRAFFIC_OVERTAKE_BONUS_MPS,
        );
        const color = TRAFFIC_COLORS[Math.floor(rng() * TRAFFIC_COLORS.length) % TRAFFIC_COLORS.length];
        const pt = sampleTrackAtS(track.points, spawnS);

        state.idCounter += 1;
        state.cars.push({
          id: `traffic-${state.idCounter}`,
          role: 'overtaking',
          vehicleType: 'car',
          s: spawnS,
          lateralOffset: laneOffset,
          speedMps,
          x: pt.x + pt.nx * laneOffset,
          y: pt.y + pt.ny * laneOffset,
          rotation: Math.atan2(pt.ty, pt.tx),
          halfWidth: GAME_CONFIG.CAR_HALF_WIDTH_PX,
          halfLength: GAME_CONFIG.CAR_HALF_LENGTH_PX,
          color,
        });

        state.nextOvertakeTimerSec = randomRange(
          trafficInterval.minSec,
          trafficInterval.maxSec,
          rng,
        );
      }
    }
  }

  // 2. Spawn de carros decorativos descendo na contra-mão (pista duplicada esquerda)
  const duplicatedCenterOffset = -(track.roadHalfWidthPx * 2 + 54);
  if (runnerS + 900 < duplicatedLimitS) {
    state.nextOncomingTimerSec -= dt;
    if (state.nextOncomingTimerSec <= 0) {
      const spawnS = Math.min(duplicatedLimitS - 60, runnerS + 980);
      const laneShift = rng() < 0.5 ? -52 : 52;
      const lateralOffset = duplicatedCenterOffset + laneShift;
      const speedMps = GAME_CONFIG.ONCOMING_SPEED_MPS + randomRange(-0.8, 1.4, rng);
      const color = TRAFFIC_COLORS[Math.floor(rng() * TRAFFIC_COLORS.length) % TRAFFIC_COLORS.length];
      const pt = sampleTrackAtS(track.points, spawnS);

      state.idCounter += 1;
      state.cars.push({
        id: `oncoming-${state.idCounter}`,
        role: 'oncoming',
        s: spawnS,
        lateralOffset,
        speedMps,
        x: pt.x + pt.nx * lateralOffset,
        y: pt.y + pt.ny * lateralOffset,
        rotation: Math.atan2(pt.ty, pt.tx) + Math.PI,
        halfWidth: GAME_CONFIG.CAR_HALF_WIDTH_PX,
        halfLength: GAME_CONFIG.CAR_HALF_LENGTH_PX,
        color,
      });

      state.nextOncomingTimerSec = randomRange(
        GAME_CONFIG.ONCOMING_SPAWN_MIN_SEC,
        GAME_CONFIG.ONCOMING_SPAWN_MAX_SEC,
        rng,
      );
    }
  }

  // 3. Avançar todos os veículos ao longo da curva da pista e limpar os que já passaram
  for (let i = state.cars.length - 1; i >= 0; i--) {
    const car = state.cars[i];
    const deltaS = car.speedMps * GAME_CONFIG.PIXELS_PER_METER * dt;

    if (car.role === 'overtaking') {
      car.s += deltaS;
      if (car.s > runnerS + 1350 || car.s > track.totalLengthPx + 420) {
        state.cars.splice(i, 1);
        continue;
      }
      const pt = sampleTrackAtS(track.points, car.s);
      car.x = pt.x + pt.nx * car.lateralOffset;
      car.y = pt.y + pt.ny * car.lateralOffset;
      car.rotation = Math.atan2(pt.ty, pt.tx);

      const distBehind = runnerS - car.s;
      if (car.vehicleType === 'santa_sleigh') {
        // Som mágico de sinos e guizos sempre que o trenó do Papai Noel entra em cena!
        if (!car.hornTriggered && distBehind >= 120 && distBehind <= 520) {
          car.hornTriggered = true;
          audioEvents.santaApproach = true;
        }
      } else {
        // Buzinadinha quando o carro está chegando perto atrás e alinhado com o corredor!
        const lateralDiff = Math.abs(car.lateralOffset - runnerProjection.lateralOffset);
        if (!car.hornTriggered && distBehind >= 150 && distBehind <= 440 && lateralDiff < 95) {
          car.hornTriggered = true;
          audioEvents.horn = true;
        }

        // Som Doppler quando o carro ultrapassa próximo ao corredor
        if (!car.passByTriggered && Math.abs(car.s - runnerS) < 230) {
          car.passByTriggered = true;
          audioEvents.passByNear = true;
        }
      }
    } else {
      car.s -= deltaS;
      if (car.s < runnerS - 680 || car.s < -360) {
        state.cars.splice(i, 1);
        continue;
      }
      const pt = sampleTrackAtS(track.points, car.s);
      car.x = pt.x + pt.nx * car.lateralOffset;
      car.y = pt.y + pt.ny * car.lateralOffset;
      car.rotation = Math.atan2(pt.ty, pt.tx) + Math.PI;

      // Som sutil de carro passando na contra-mão (pista duplicada esquerda)
      if (!car.passByTriggered && Math.abs(car.s - runnerS) < 190) {
        car.passByTriggered = true;
        audioEvents.passByFar = true;
      }
    }
  }

  return audioEvents;
}

/**
 * Verifica colisão OBB (com hitbox justa para desvios apertados)
 * entre o corredor e carros em movimento na pista principal (`overtaking`).
 * Carros decorativos na contra-mão (`oncoming`) nunca colidem com o corredor.
 */
export function checkMovingCarCollision(runner: RunnerState, cars: TrafficCar[]): TrafficCar | null {
  const runnerRadius = GAME_CONFIG.RUNNER_RADIUS_PX - 2;

  for (const car of cars) {
    if (car.role !== 'overtaking') continue;

    const dx = runner.x - car.x;
    const dy = runner.y - car.y;
    const maxBroad = car.halfLength + runnerRadius + 8;
    if (Math.abs(dx) > maxBroad || Math.abs(dy) > maxBroad) continue;

    // Hitbox levemente justa (-3px largura / -4px comprimento) para desvios emocionantes
    const halfL = Math.max(8, car.halfLength - 4);
    const halfW = Math.max(6, car.halfWidth - 3);
    const cos = Math.cos(-car.rotation);
    const sin = Math.sin(-car.rotation);
    const lx = dx * cos - dy * sin;
    const ly = dx * sin + dy * cos;

    const closestX = Math.max(-halfL, Math.min(halfL, lx));
    const closestY = Math.max(-halfW, Math.min(halfW, ly));
    const dlx = lx - closestX;
    const dly = ly - closestY;

    if (dlx * dlx + dly * dly < runnerRadius * runnerRadius) {
      return car;
    }
  }

  return null;
}
