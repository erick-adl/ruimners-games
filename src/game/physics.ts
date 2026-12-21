import type { Athlete } from '../data/athletes';
import { GAME_CONFIG } from './config';
import { projectPointToTrack, type TrackData } from './track';
import type { RunnerState, TrackProjection, Vec2 } from './types';

export interface PhysicsStepEvents {
  hitCone: boolean;
  hitCar: boolean;
  enteredPuddle: boolean;
  collectedBolt: boolean;
  projection: TrackProjection;
}

/**
 * Converte velocidade (m/s) em pace (segundos por km).
 * Retorna null se o corredor estiver praticamente parado.
 */
export function speedToPaceSec(speedMps: number): number | null {
  if (speedMps < GAME_CONFIG.MIN_DISPLAY_SPEED_MPS) {
    return null;
  }
  return 1000 / speedMps;
}

/**
 * Converte pace (segundos por km) em velocidade alvo (m/s).
 */
export function paceSecToSpeedMps(paceSecPerKm: number): number {
  if (paceSecPerKm <= 0) return 0;
  return 1000 / paceSecPerKm;
}

/**
 * Calcula o intervalo ideal entre cliques (segundos) para sustentar o pace alvo no asfalto limpo,
 * levando em conta o peso da passada (impulso e arrasto) do atleta.
 */
export function computeIdealTapIntervalSec(
  targetPaceSecPerKm: number,
  impulseMultiplier = 1,
  dragMultiplier = 1,
): number {
  const targetSpeed = paceSecToSpeedMps(targetPaceSecPerKm);
  const effectiveImpulse = GAME_CONFIG.STRIDE_IMPULSE_MPS * impulseMultiplier;
  const effectiveDrag = GAME_CONFIG.DRAG_RATE * dragMultiplier;
  const tapsPerSec = (effectiveDrag * targetSpeed + GAME_CONFIG.LINEAR_STOP_DRAG) / effectiveImpulse;
  return tapsPerSec > 0 ? 1 / tapsPerSec : 0.4;
}

/**
 * Formata segundos por km para string "m:ss" (ex: 340 -> "5:40").
 */
export function formatPace(paceSecPerKm: number | null): string {
  if (paceSecPerKm === null || !Number.isFinite(paceSecPerKm) || paceSecPerKm > 1200) {
    return '--:--';
  }
  const rounded = Math.max(0, Math.round(paceSecPerKm));
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Formata tempo de relógio em segundos para "m:ss", "m:ss.d" ou "m:ss.dd" (centésimos).
 */
export function formatClock(
  totalSeconds: number,
  fractionDigits: boolean | 0 | 1 | 2 = false,
): string {
  const safe = Math.max(0, totalSeconds);
  const digits = fractionDigits === true ? 1 : fractionDigits === false ? 0 : fractionDigits;

  if (digits === 2) {
    const totalHundredths = Math.round(safe * 100);
    const mins = Math.floor(totalHundredths / 6000);
    const secs = Math.floor((totalHundredths % 6000) / 100);
    const hundredths = totalHundredths % 100;
    return `${mins}:${secs.toString().padStart(2, '0')}.${hundredths.toString().padStart(2, '0')}`;
  }

  if (digits === 1) {
    const totalTenths = Math.floor(safe * 10 + 1e-9);
    const mins = Math.floor(totalTenths / 600);
    const secs = Math.floor((totalTenths % 600) / 10);
    const tenths = totalTenths % 10;
    return `${mins}:${secs.toString().padStart(2, '0')}.${tenths}`;
  }

  const mins = Math.floor(safe / 60);
  const secs = Math.floor(safe % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

/**
 * Cria o estado inicial do corredor posicionado na linha de largada.
 */
export function createInitialRunnerState(track: TrackData): RunnerState {
  const startPt = track.points[track.startIndex];
  return {
    x: startPt.x,
    y: startPt.y,
    headingAngle: Math.atan2(startPt.ty, startPt.tx),
    speedMps: 0,
    smoothedSpeedMps: 0,
    stridePhase: 0,
    lastFoot: 'right',
    strideCount: 0,
    coneHitCooldown: 0,
    carHitCooldown: 0,
    npcHitCooldown: 0,
    inPuddle: false,
    isOffRoad: false,
    coneHits: 0,
    puddleHits: 0,
    carHits: 0,
    pedestrianHits: 0,
    dogHits: 0,
    lastStrideFlash: 0,
    dashTimerSec: 0,
    preDashSpeedMps: 0,
  };
}

/**
 * Aplica um impulso de passada (chamado a cada clique, Espaço ou toque mobile),
 * respeitando a sensibilidade de passada (`impulseMultiplier`) do atleta.
 */
export function applyStrideImpulse(runner: RunnerState, athlete?: Athlete): void {
  if (runner.dashTimerSec <= 0) {
    const impulse = GAME_CONFIG.STRIDE_IMPULSE_MPS * (athlete?.impulseMultiplier ?? 1);
    runner.speedMps = Math.min(GAME_CONFIG.MAX_SPEED_MPS, runner.speedMps + impulse);
  }
  runner.strideCount += 1;
  runner.lastFoot = runner.lastFoot === 'left' ? 'right' : 'left';
  runner.lastStrideFlash = 1.0;
}

/**
 * Calcula o menor ângulo assinado entre dois ângulos (em [-PI, PI]).
 */
function shortestAngleDelta(from: number, to: number): number {
  let diff = (to - from + Math.PI) % (Math.PI * 2);
  if (diff < 0) diff += Math.PI * 2;
  return diff - Math.PI;
}

/**
 * Avança um passo da física do corredor (direção, desaceleração, colisão e limites da orla).
 */
export function stepRunnerPhysics(
  runner: RunnerState,
  inputDir: Vec2,
  dt: number,
  track: TrackData,
  athlete?: Athlete,
): PhysicsStepEvents {
  const events: PhysicsStepEvents = {
    hitCone: false,
    hitCar: false,
    enteredPuddle: false,
    collectedBolt: false,
    projection: projectPointToTrack(track, runner.x, runner.y),
  };

  if (dt <= 0) return events;

  const isTurboTrait = athlete?.traitId === 'turbo_boost';
  const isAgileTrait = athlete?.traitId === 'agile_stride';
  const isGreenEclipse = athlete?.dashVisual === 'green_eclipse';

  // 0. Coleta do power-up "Raio RUIMNERS" (ativa dash/sprint elétrico — ou 2s no carrinho verde do Padre Walker!)
  for (const powerup of track.powerups) {
    if (powerup.collected) continue;
    const dx = runner.x - powerup.x;
    const dy = runner.y - powerup.y;
    const pickupDist = GAME_CONFIG.RUNNER_RADIUS_PX + powerup.radius;
    if (dx * dx + dy * dy <= pickupDist * pickupDist) {
      powerup.collected = true;
      if (runner.dashTimerSec <= 0) {
        runner.preDashSpeedMps = Math.max(runner.speedMps, runner.smoothedSpeedMps);
      }
      runner.dashTimerSec = isGreenEclipse
        ? GAME_CONFIG.GREEN_ECLIPSE_DASH_DURATION_SEC
        : GAME_CONFIG.DASH_DURATION_SEC +
          (isTurboTrait ? GAME_CONFIG.TRAIT_TURBO_DASH_BONUS_SEC : 0);
      events.collectedBolt = true;
      break;
    }
  }

  const isDashing = runner.dashTimerSec > 0;
  if (isDashing) {
    runner.dashTimerSec = Math.max(0, runner.dashTimerSec - dt);
  }

  // 1. Rotação suave na direção do WASD / joystick (passiva Desvio Ágil gira +28% mais rápido!)
  const inputMag = Math.hypot(inputDir.x, inputDir.y);
  const turnSpeedRad =
    GAME_CONFIG.TURN_SPEED_RAD_S * (isAgileTrait ? GAME_CONFIG.TRAIT_AGILE_TURN_MULTIPLIER : 1);
  if (inputMag > 0.15) {
    const desiredAngle = Math.atan2(inputDir.y, inputDir.x);
    const delta = shortestAngleDelta(runner.headingAngle, desiredAngle);
    const maxTurn = turnSpeedRad * dt;
    if (Math.abs(delta) <= maxTurn) {
      runner.headingAngle = desiredAngle;
    } else {
      runner.headingAngle += Math.sign(delta) * maxTurn;
    }
  } else if (isDashing) {
    const pt = events.projection.closestPoint;
    const trackAngle = Math.atan2(pt.ty, pt.tx);
    const delta = shortestAngleDelta(runner.headingAngle, trackAngle);
    const maxAutoTurn = 5.5 * dt;
    if (Math.abs(delta) <= maxAutoTurn) {
      runner.headingAngle = trackAngle;
    } else {
      runner.headingAngle += Math.sign(delta) * maxAutoTurn;
    }
  }

  // 2. Verificar se está em poça d'água ou fora do asfalto (ignorado durante o escudo elétrico do dash)
  const wasInPuddle = runner.inPuddle;
  let currentlyInPuddle = false;

  if (!isDashing) {
    for (const obs of track.obstacles) {
      if (obs.kind !== 'puddle') continue;
      // Checagem rápida por distância elíptica aproximada
      const dx = runner.x - obs.x;
      const dy = runner.y - obs.y;
      if (Math.abs(dx) > 65 || Math.abs(dy) > 65) continue;

      const cos = Math.cos(-obs.rotation);
      const sin = Math.sin(-obs.rotation);
      const lx = dx * cos - dy * sin;
      const ly = dx * sin + dy * cos;
      const norm =
        (lx * lx) / (GAME_CONFIG.PUDDLE_RADIUS_X_PX * GAME_CONFIG.PUDDLE_RADIUS_X_PX) +
        (ly * ly) / (GAME_CONFIG.PUDDLE_RADIUS_Y_PX * GAME_CONFIG.PUDDLE_RADIUS_Y_PX);

      if (norm <= 1.0) {
        currentlyInPuddle = true;
        if (!obs.hit) {
          obs.hit = true;
          runner.puddleHits += 1;
        }
        break;
      }
    }
  }

  runner.inPuddle = currentlyInPuddle;
  if (currentlyInPuddle && !wasInPuddle) {
    events.enteredPuddle = true;
  }

  runner.isOffRoad = events.projection.isOffRoad;

  // 3. Desaceleração exponencial (ou sprint explosivo durante o dash)
  let moveSpeedMps: number;
  if (isDashing) {
    moveSpeedMps = isGreenEclipse
      ? GAME_CONFIG.GREEN_ECLIPSE_DASH_SPEED_MPS
      : GAME_CONFIG.DASH_SPEED_MPS;
    if (runner.dashTimerSec <= 0) {
      // Ao encerrar o dash, retorna suavemente ao ritmo em que estava antes do poder
      runner.speedMps = runner.preDashSpeedMps;
    }
  } else {
    let dragRate = GAME_CONFIG.DRAG_RATE * (athlete?.dragMultiplier ?? 1);
    if (runner.isOffRoad) {
      dragRate *= GAME_CONFIG.OFFROAD_DRAG_MULTIPLIER;
    }
    if (runner.inPuddle) {
      const puddleMult = isAgileTrait
        ? 1 +
          (GAME_CONFIG.PUDDLE_DRAG_MULTIPLIER - 1) *
            (1 - GAME_CONFIG.TRAIT_AGILE_PUDDLE_DRAG_REDUCTION)
        : GAME_CONFIG.PUDDLE_DRAG_MULTIPLIER;
      dragRate *= puddleMult;
    }

    runner.speedMps *= Math.exp(-dragRate * dt);
    if (runner.speedMps > 0) {
      runner.speedMps = Math.max(0, runner.speedMps - GAME_CONFIG.LINEAR_STOP_DRAG * dt);
    }
    moveSpeedMps = runner.speedMps;
  }

  // 4. Deslocamento em pixels no mundo top-down
  const speedPxPerSec = moveSpeedMps * GAME_CONFIG.PIXELS_PER_METER;
  runner.x += Math.cos(runner.headingAngle) * speedPxPerSec * dt;
  runner.y += Math.sin(runner.headingAngle) * speedPxPerSec * dt;

  // 5. Colisão com cones e carros estacionados (imune durante o escudo elétrico do dash!)
  runner.coneHitCooldown = Math.max(0, runner.coneHitCooldown - dt);
  runner.carHitCooldown = Math.max(0, runner.carHitCooldown - dt);

  if (!isDashing) {
    const combinedConeRadius = GAME_CONFIG.RUNNER_RADIUS_PX + GAME_CONFIG.CONE_RADIUS_PX;

    for (const obs of track.obstacles) {
      if (obs.kind !== 'cone') continue;
      const dx = runner.x - obs.x;
      const dy = runner.y - obs.y;
      const distSq = dx * dx + dy * dy;
      if (distSq < combinedConeRadius * combinedConeRadius) {
        const dist = Math.sqrt(distSq) || 0.001;
        const overlap = combinedConeRadius - dist;
        const nx = dx / dist;
        const ny = dy / dist;

        // Separa corredor do cone para nunca travar
        runner.x += nx * (overlap + 2);
        runner.y += ny * (overlap + 2);

        if (runner.coneHitCooldown <= 0) {
          const retention = isTurboTrait
            ? GAME_CONFIG.TRAIT_TURBO_CONE_RETENTION
            : GAME_CONFIG.CONE_SPEED_RETENTION;
          runner.speedMps *= retention;
          runner.coneHitCooldown = GAME_CONFIG.CONE_HIT_COOLDOWN_S;
          runner.coneHits += 1;
          obs.hit = true;
          events.hitCone = true;
        }
      }
    }

    // 5b. Colisão OBB (círculo vs retângulo orientado) com carros estacionados
    const runnerRadius = GAME_CONFIG.RUNNER_RADIUS_PX;

    for (const obs of track.obstacles) {
      if (obs.kind !== 'car') continue;
      const dx = runner.x - obs.x;
      const dy = runner.y - obs.y;
      const maxBroad = (obs.halfLength ?? GAME_CONFIG.CAR_HALF_LENGTH_PX) + runnerRadius + 8;
      if (Math.abs(dx) > maxBroad || Math.abs(dy) > maxBroad) continue;

      const halfL = obs.halfLength ?? GAME_CONFIG.CAR_HALF_LENGTH_PX;
      const halfW = obs.halfWidth ?? GAME_CONFIG.CAR_HALF_WIDTH_PX;
      const cos = Math.cos(-obs.rotation);
      const sin = Math.sin(-obs.rotation);
      const lx = dx * cos - dy * sin;
      const ly = dx * sin + dy * cos;

      const closestX = Math.max(-halfL, Math.min(halfL, lx));
      const closestY = Math.max(-halfW, Math.min(halfW, ly));
      const dlx = lx - closestX;
      const dly = ly - closestY;
      const distSq = dlx * dlx + dly * dly;

      if (distSq < runnerRadius * runnerRadius) {
        let pushLocalX = 0;
        let pushLocalY = 0;

        if (distSq > 0.0001) {
          const dist = Math.sqrt(distSq);
          const overlap = runnerRadius - dist + 2;
          pushLocalX = (dlx / dist) * overlap;
          pushLocalY = (dly / dist) * overlap;
        } else {
          // Corredor dentro do retângulo: empurra pela borda lateral mais próxima
          const penX = halfL - Math.abs(lx) + runnerRadius + 2;
          const penY = halfW - Math.abs(ly) + runnerRadius + 2;
          if (penY <= penX) {
            pushLocalY = (ly >= 0 ? 1 : -1) * penY;
          } else {
            pushLocalX = (lx >= 0 ? 1 : -1) * penX;
          }
        }

        const wCos = Math.cos(obs.rotation);
        const wSin = Math.sin(obs.rotation);
        runner.x += pushLocalX * wCos - pushLocalY * wSin;
        runner.y += pushLocalX * wSin + pushLocalY * wCos;

        if (runner.carHitCooldown <= 0) {
          runner.speedMps *= GAME_CONFIG.CAR_SPEED_RETENTION;
          runner.carHitCooldown = GAME_CONFIG.CAR_HIT_COOLDOWN_S;
          runner.carHits += 1;
          obs.hit = true;
          events.hitCar = true;
        }
      }
    }
  }

  // 6. Manter corredor dentro dos limites físicos da pista (Alphaville: mureta/areia | Parcão: lago/avenida)
  const updatedProjection = projectPointToTrack(track, runner.x, runner.y);
  const maxLat = track.maxLateralOffsetPx;
  if (Math.abs(updatedProjection.lateralOffset) > maxLat) {
    const clampedLat = Math.sign(updatedProjection.lateralOffset) * maxLat;
    const pt = updatedProjection.closestPoint;
    runner.x = pt.x + pt.nx * clampedLat;
    runner.y = pt.y + pt.ny * clampedLat;
    events.projection = projectPointToTrack(track, runner.x, runner.y);
  } else {
    events.projection = updatedProjection;
  }

  // Em pistas lineares, evitar correr muito para trás da linha de largada
  if (!track.isLoop && events.projection.s < -140) {
    const pt = track.points[track.startIndex];
    runner.y = Math.min(runner.y, pt.y + 140);
    events.projection = projectPointToTrack(track, runner.x, runner.y);
  }

  runner.isOffRoad = events.projection.isOffRoad;

  // 7. Atualizar velocidade suavizada (EMA) para exibição e julgamento justo do pace (congelada durante o dash)
  if (!isDashing) {
    const alpha = 1 - Math.exp(-dt / GAME_CONFIG.PACE_SMOOTH_TAU);
    runner.smoothedSpeedMps += (runner.speedMps - runner.smoothedSpeedMps) * alpha;
  }

  // 8. Avançar animação de passada e decair flash visual
  runner.stridePhase += moveSpeedMps * dt * 4.4;
  runner.lastStrideFlash = Math.max(0, runner.lastStrideFlash - dt * 4.0);

  return events;
}
