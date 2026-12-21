import type { Athlete } from '../data/athletes';
import type { DuelPlayerState } from '../services/multiplayer';
import { GAME_CONFIG } from './config';
import type { PaceZone, RunnerState } from './types';

export interface RemoteRunnerRenderData {
  runner: RunnerState;
  athlete: Athlete;
  zone: PaceZone;
  playerName: string;
}

function shortestAngleDelta(from: number, to: number): number {
  let diff = (to - from + Math.PI) % (Math.PI * 2);
  if (diff < 0) diff += Math.PI * 2;
  return diff - Math.PI;
}

/**
 * Calcula a diferença em metros de percurso (escala HUD) entre você e o adversário.
 * Positivo = você está na frente; Negativo = adversário está na frente.
 */
export function computeDuelGapMeters(
  myProgress: number,
  opponentProgress: number,
  courseDistanceKm: number = GAME_CONFIG.COURSE_DISTANCE_KM,
): number {
  const delta = (myProgress - opponentProgress) * courseDistanceKm * 1000;
  return Math.round(delta);
}

/**
 * Suaviza a posição, rotação, passada e turbo do corredor adversário a 60 FPS
 * a partir dos snapshots enviados via Firestore (~6–7 Hz).
 */
export class RemoteRunnerInterpolator {
  private athlete: Athlete;
  private playerName: string;
  private runner: RunnerState;
  private zone: PaceZone = 'warmup';
  private targetX: number;
  private targetY: number;
  private targetHeading: number;
  private targetSpeedMps = 0;
  private progress = 0;
  private hasLivePosition = false;
  private timeSinceLastPacketSec = 0;

  constructor(
    athlete: Athlete,
    playerName: string,
    startX: number,
    startY: number,
    startHeading: number,
  ) {
    this.athlete = athlete;
    this.playerName = playerName;
    this.targetX = startX;
    this.targetY = startY;
    this.targetHeading = startHeading;

    this.runner = {
      x: startX,
      y: startY,
      headingAngle: startHeading,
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

  public getProgress(): number {
    return this.progress;
  }

  public getPlayerName(): string {
    return this.playerName;
  }

  public ingest(remote: DuelPlayerState, athlete?: Athlete): void {
    if (athlete) {
      this.athlete = athlete;
    }
    this.playerName = remote.playerName;
    this.zone = remote.zone;
    this.progress = Math.max(0, Math.min(1, remote.progress));
    this.targetSpeedMps = Math.max(0, remote.speedMps);
    this.runner.dashTimerSec = remote.dashActive ? 0.5 : 0;

    // Ignora coordenadas zeradas ainda do estado de lobby (antes da primeira posição real na pista)
    if (remote.state === 'racing' || remote.state === 'finished' || remote.state === 'dnf') {
      const hasCoords = remote.x !== 0 || remote.y !== 0;
      if (hasCoords) {
        if (!this.hasLivePosition) {
          // Primeiro pacote real: posiciona perto sem puxar lá da origem (0,0)
          this.hasLivePosition = true;
          this.runner.x = remote.x;
          this.runner.y = remote.y;
          this.runner.headingAngle = remote.headingAngle;
        }
        this.targetX = remote.x;
        this.targetY = remote.y;
        this.targetHeading = remote.headingAngle;
        this.timeSinceLastPacketSec = 0;
      }
    }
  }

  public step(dt: number): void {
    if (dt <= 0) return;

    this.timeSinceLastPacketSec += dt;

    // Extrapolação suave (limitada a 0.22s para não disparar se o rival desconectar)
    if (this.hasLivePosition && this.timeSinceLastPacketSec <= 0.22 && this.targetSpeedMps > 0.2) {
      const speedPx = this.targetSpeedMps * GAME_CONFIG.PIXELS_PER_METER;
      this.targetX += Math.cos(this.targetHeading) * speedPx * dt;
      this.targetY += Math.sin(this.targetHeading) * speedPx * dt;
    }

    const posAlpha = 1 - Math.exp(-11 * dt);
    const angleAlpha = 1 - Math.exp(-12 * dt);

    // Se houver salto extremo (ex.: reconexão após aba em segundo plano), reposiciona direto
    const dist = Math.hypot(this.targetX - this.runner.x, this.targetY - this.runner.y);
    if (dist > 320) {
      this.runner.x = this.targetX;
      this.runner.y = this.targetY;
    } else {
      this.runner.x += (this.targetX - this.runner.x) * posAlpha;
      this.runner.y += (this.targetY - this.runner.y) * posAlpha;
    }

    const angleDelta = shortestAngleDelta(this.runner.headingAngle, this.targetHeading);
    this.runner.headingAngle += angleDelta * angleAlpha;
    this.runner.speedMps += (this.targetSpeedMps - this.runner.speedMps) * posAlpha;
    this.runner.smoothedSpeedMps = this.runner.speedMps;
    this.runner.stridePhase += this.runner.speedMps * dt * 4.4;
  }

  public getRenderData(): RemoteRunnerRenderData {
    return {
      runner: this.runner,
      athlete: this.athlete,
      zone: this.zone,
      playerName: this.playerName,
    };
  }
}
