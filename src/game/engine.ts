import type { Athlete } from '../data/athletes';
import { trackBoltCollected } from '../services/analytics';
import type {
  DuelPlayerState,
  DuelRaceTelemetry,
  DuelRole,
} from '../services/multiplayer';
import { GAME_CONFIG } from './config';
import { GameInput } from './input';
import { evaluateDynamicPaceEvent } from './paceDynamics';
import {
  computeRaceGrade,
  createInitialPaceMeterState,
  stepPaceMeter,
} from './paceMeter';
import { createTrackById } from './parcaoTrack';
import {
  createInitialPedestrianState,
  resolvePedestrianCollisions,
  stepPedestrians,
  type PedestrianState,
} from './pedestrians';
import {
  applyStrideImpulse,
  createInitialRunnerState,
  stepRunnerPhysics,
} from './physics';
import { computeDuelGapMeters, RemoteRunnerInterpolator } from './remoteRunner';
import { WorldRenderer } from './renderer';
import { soundManager, type FootstepSurface } from './sound';
import type { SeasonTheme } from './themes';
import {
  resetTrackObstacles,
  shortestLoopDeltaS,
  type TrackData,
} from './track';
import {
  checkMovingCarCollision,
  createInitialTrafficState,
  stepTraffic,
  type TrafficState,
} from './traffic';
import type {
  FloatingCallout,
  GamePhase,
  HudSnapshot,
  PaceEventKind,
  PaceMeterState,
  Particle,
  RaceStats,
  RunnerState,
  TrackId,
} from './types';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onFinish: (stats: RaceStats) => void;
  onGameOver: (stats: RaceStats) => void;
  onPauseChange: (paused: boolean) => void;
}

export interface DuelEngineOptions {
  roomCode: string;
  localRole: DuelRole;
  opponentName: string;
  opponentAthlete: Athlete;
  onTelemetry: (telemetry: DuelRaceTelemetry, force?: boolean) => void;
  onDuelGo: () => void;
}

/**
 * Motor principal do jogo: gerencia loop 60fps, câmera suave, partículas,
 * transições de fase e comunicação com a camada de interface.
 */
export class GameEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private renderer: WorldRenderer;
  private input: GameInput;
  private callbacks: EngineCallbacks;

  private trackId: TrackId = 'alphaville';
  private track: TrackData;
  private athlete: Athlete;
  private runner: RunnerState;
  private paceMeter: PaceMeterState;
  private traffic: TrafficState;
  private pedestrians: PedestrianState;
  private activeTheme: SeasonTheme = 'default';
  private phase: GamePhase = 'ready';
  private phaseBeforePause: 'ready' | 'running' = 'running';
  private duelOptions: DuelEngineOptions | null = null;
  private remoteRunner: RemoteRunnerInterpolator | null = null;
  private duelCountdownSec = 0;
  private lastCountdownDigit = 4;
  private duelMenuOpen = false;

  private particles: Particle[] = [];
  private callouts: FloatingCallout[] = [];
  private cameraX = 0;
  private cameraY = 0;
  private animTimeSec = 0;
  private lastFrameTs = 0;
  private rafId: number | null = null;
  private hudSyncAccumulator = 0;
  private sweatTimer = 0;
  private dustTimer = 0;
  private dashTrailTimer = 0;
  private santaSparkleTimer = 0;
  private lastFootstepIndex = 0;
  private maxProgressReached = 0;
  private currentRunnerS = 0;
  private lastLapS = 0;
  private cumulativeS = 0;
  private currentLap = 1;
  private currentStreet = 'R. Paraná';
  private effectiveTargetPaceSec = 311;
  private activePaceEventLabel: string | null = null;
  private activePaceEventKind: PaceEventKind | null = null;

  private viewportWidth = 0;
  private viewportHeight = 0;

  constructor(
    canvas: HTMLCanvasElement,
    input: GameInput,
    initialAthlete: Athlete,
    callbacks: EngineCallbacks,
  ) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Não foi possível inicializar o contexto 2D do Canvas.');
    }
    this.ctx = ctx;
    this.renderer = new WorldRenderer();
    this.input = input;
    this.callbacks = callbacks;
    this.athlete = initialAthlete;
    this.track = createTrackById(this.trackId);
    this.runner = createInitialRunnerState(this.track);
    this.paceMeter = createInitialPaceMeterState();
    this.traffic = createInitialTrafficState();
    this.pedestrians = createInitialPedestrianState(this.track, initialAthlete.difficulty);
    this.cameraX = this.runner.x;
    this.cameraY = this.runner.y;

    this.resize();
    window.addEventListener('resize', this.handleResize);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  public startRace(athlete: Athlete, trackId: TrackId = this.trackId): void {
    this.duelOptions = null;
    this.remoteRunner = null;
    this.duelCountdownSec = 0;
    this.duelMenuOpen = false;

    this.athlete = athlete;
    if (trackId !== this.trackId || this.track.id !== trackId) {
      this.trackId = trackId;
      this.track = createTrackById(trackId);
    }
    resetTrackObstacles(this.track);
    this.runner = createInitialRunnerState(this.track);
    this.paceMeter = createInitialPaceMeterState();
    this.traffic = createInitialTrafficState();
    this.pedestrians = createInitialPedestrianState(this.track, athlete.difficulty);
    this.particles = [];
    this.callouts = [];
    this.lastFootstepIndex = 0;
    this.maxProgressReached = 0;
    this.currentRunnerS = 0;
    this.lastLapS = 0;
    this.cumulativeS = 0;
    this.currentLap = 1;
    this.currentStreet = this.track.points[this.track.startIndex].streetLabel;
    this.effectiveTargetPaceSec = athlete.targetPaceSecPerKm;
    this.activePaceEventLabel = null;
    this.activePaceEventKind = null;
    this.phase = 'ready';
    this.cameraX = this.runner.x + Math.cos(this.runner.headingAngle) * (this.track.isLoop ? 70 : 0);
    this.cameraY = this.runner.y + Math.sin(this.runner.headingAngle) * (this.track.isLoop ? 70 : 40);

    soundManager.unlock();
    soundManager.startMusic(this.activeTheme);

    this.input.reset();
    this.input.setEnabled(true);
    this.callbacks.onPauseChange(false);
    this.emitHudSnapshot();
    this.startLoop();
  }

  /**
   * Inicia uma corrida online 1v1 com largada sincronizada (contagem regressiva 3..2..1..VAI!)
   * e posicionamento lado a lado na linha de largada.
   */
  public startDuelRace(
    athlete: Athlete,
    trackId: TrackId,
    duel: DuelEngineOptions,
  ): void {
    this.athlete = athlete;
    if (trackId !== this.trackId || this.track.id !== trackId) {
      this.trackId = trackId;
      this.track = createTrackById(trackId);
    }
    resetTrackObstacles(this.track);
    this.runner = createInitialRunnerState(this.track);

    // Posiciona Host à esquerda (-26px) e Guest à direita (+26px) lado a lado na largada!
    const startPt = this.track.points[this.track.startIndex];
    const localLaneOffset = duel.localRole === 'host' ? -26 : 26;
    const oppLaneOffset = -localLaneOffset;
    this.runner.x = startPt.x + startPt.nx * localLaneOffset;
    this.runner.y = startPt.y + startPt.ny * localLaneOffset;

    const oppX = startPt.x + startPt.nx * oppLaneOffset;
    const oppY = startPt.y + startPt.ny * oppLaneOffset;
    this.remoteRunner = new RemoteRunnerInterpolator(
      duel.opponentAthlete,
      duel.opponentName,
      oppX,
      oppY,
      this.runner.headingAngle,
    );

    this.duelOptions = duel;
    this.duelCountdownSec = 3.2;
    this.lastCountdownDigit = 4;
    this.duelMenuOpen = false;

    this.paceMeter = createInitialPaceMeterState();
    this.traffic = createInitialTrafficState();
    this.pedestrians = createInitialPedestrianState(this.track, athlete.difficulty);
    this.particles = [];
    this.callouts = [];
    this.lastFootstepIndex = 0;
    this.maxProgressReached = 0;
    this.currentRunnerS = 0;
    this.lastLapS = 0;
    this.cumulativeS = 0;
    this.currentLap = 1;
    this.currentStreet = startPt.streetLabel;
    this.effectiveTargetPaceSec = athlete.targetPaceSecPerKm;
    this.activePaceEventLabel = null;
    this.activePaceEventKind = null;
    this.phase = 'countdown';
    this.cameraX = this.runner.x + Math.cos(this.runner.headingAngle) * (this.track.isLoop ? 70 : 0);
    this.cameraY = this.runner.y + Math.sin(this.runner.headingAngle) * (this.track.isLoop ? 70 : 40);

    soundManager.unlock();
    soundManager.startMusic(this.activeTheme);

    this.input.reset();
    this.input.setEnabled(true);
    this.callbacks.onPauseChange(false);
    this.emitHudSnapshot();
    this.startLoop();

    duel.onTelemetry(
      {
        x: this.runner.x,
        y: this.runner.y,
        headingAngle: this.runner.headingAngle,
        speedMps: 0,
        progress: 0,
        currentLap: 1,
        dashActive: false,
        zone: 'warmup',
        elapsedRealSec: 0,
      },
      true,
    );
  }

  public updateRemoteRunner(remote: DuelPlayerState, opponentAthlete?: Athlete): void {
    this.remoteRunner?.ingest(remote, opponentAthlete);
  }

  public isDuelMode(): boolean {
    return this.duelOptions !== null;
  }

  public getCurrentRaceStats(completed: boolean): RaceStats {
    return this.buildStats(completed);
  }

  public stop(): void {
    this.input.setEnabled(false);
    this.stopLoop();
    soundManager.stopMusic();
    this.duelOptions = null;
    this.remoteRunner = null;
    this.duelMenuOpen = false;
  }

  public renderPreview(athlete: Athlete, trackId: TrackId = this.trackId): void {
    this.athlete = athlete;
    if (trackId !== this.trackId || this.track.id !== trackId) {
      this.trackId = trackId;
      this.track = createTrackById(trackId);
    }
    this.runner = createInitialRunnerState(this.track);
    this.paceMeter = createInitialPaceMeterState();
    this.traffic = createInitialTrafficState();
    this.pedestrians = createInitialPedestrianState(this.track, athlete.difficulty);
    this.currentRunnerS = 0;
    this.lastLapS = 0;
    this.cumulativeS = 0;
    this.currentLap = 1;
    this.cameraX = this.runner.x + Math.cos(this.runner.headingAngle) * (this.track.isLoop ? 70 : 0);
    this.cameraY = this.runner.y + Math.sin(this.runner.headingAngle) * (this.track.isLoop ? 70 : 40);
    this.renderFrame();
  }

  public setTheme(theme: SeasonTheme): void {
    this.activeTheme = theme;
    if ((this.phase === 'ready' || this.phase === 'running') && this.rafId !== null) {
      soundManager.startMusic(theme);
    }
    if (this.rafId === null) {
      this.renderFrame();
    }
  }

  public handleStrideAction(): void {
    soundManager.unlock();
    if (this.phase === 'ready') {
      this.phase = 'running';
      applyStrideImpulse(this.runner, this.athlete);
      this.spawnStrideBurst();
      this.addCallout(this.runner.x, this.runner.y - 34, 'VAI!', '#22c55e');
      this.emitHudSnapshot();
      return;
    }

    if (this.phase !== 'running') return;

    applyStrideImpulse(this.runner, this.athlete);
    this.spawnStrideBurst();
  }

  public togglePause(): void {
    // Em Duelo 1v1 online, abrir o menu não congela a corrida (apenas abre opções de Som/Touch/Abandonar)
    if (this.duelOptions) {
      if (this.phase === 'countdown' || this.phase === 'running') {
        this.duelMenuOpen = !this.duelMenuOpen;
        this.callbacks.onPauseChange(this.duelMenuOpen);
      }
      return;
    }

    if (this.phase === 'running' || this.phase === 'ready') {
      this.phaseBeforePause = this.phase;
      this.phase = 'paused';
      soundManager.pauseMusic();
      this.callbacks.onPauseChange(true);
      this.emitHudSnapshot();
    } else if (this.phase === 'paused') {
      this.phase = this.phaseBeforePause;
      this.lastFrameTs = performance.now();
      soundManager.resumeMusic();
      this.callbacks.onPauseChange(false);
      this.emitHudSnapshot();
    }
  }

  public getPhase(): GamePhase {
    return this.phase;
  }

  public destroy(): void {
    this.stopLoop();
    soundManager.stopMusic();
    window.removeEventListener('resize', this.handleResize);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      soundManager.pauseMusic();
    } else if ((this.phase === 'ready' || this.phase === 'running') && this.rafId !== null) {
      soundManager.resumeMusic();
    }
  };

  private handleResize = (): void => {
    this.resize();
  };

  private resize(): void {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.viewportWidth = window.innerWidth;
    this.viewportHeight = window.innerHeight;
    this.canvas.width = Math.floor(this.viewportWidth * dpr);
    this.canvas.height = Math.floor(this.viewportHeight * dpr);
    this.canvas.style.width = `${this.viewportWidth}px`;
    this.canvas.style.height = `${this.viewportHeight}px`;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  private startLoop(): void {
    if (this.rafId !== null) return;
    this.lastFrameTs = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  private stopLoop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  private loop = (ts: number): void => {
    const rawDt = (ts - this.lastFrameTs) / 1000;
    this.lastFrameTs = ts;
    const dt = Math.min(Math.max(rawDt, 0), 0.05);

    this.animTimeSec += dt;

    if (this.phase === 'countdown') {
      this.updateCountdown(dt);
    } else if (this.phase === 'running') {
      this.updateRunning(dt);
    } else if (this.phase === 'ready') {
      // Câmera acompanha suavemente no ponto de largada enquanto aguarda a primeira passada
      this.updateCamera(dt);
    }

    this.remoteRunner?.step(dt);
    this.updateEffects(dt);
    this.renderFrame();

    this.rafId = requestAnimationFrame(this.loop);
  };

  private updateCountdown(dt: number): void {
    this.duelCountdownSec = Math.max(0, this.duelCountdownSec - dt);
    const digit = Math.ceil(this.duelCountdownSec);
    if (digit < this.lastCountdownDigit && digit >= 1 && digit <= 3) {
      this.lastCountdownDigit = digit;
      soundManager.playCountdownBeep(false);
    }

    this.updateCamera(dt);

    if (this.duelCountdownSec <= 0) {
      this.phase = 'running';
      soundManager.playCountdownBeep(true);
      this.addCallout(this.runner.x, this.runner.y - 42, 'LARGOU! 🔥', '#c8ff00');
      this.duelOptions?.onDuelGo();
      this.emitHudSnapshot();
      return;
    }

    this.hudSyncAccumulator += dt;
    if (this.hudSyncAccumulator >= 0.05) {
      this.hudSyncAccumulator = 0;
      this.emitHudSnapshot();
    }
  }

  private updateRunning(dt: number): void {
    const dir = this.input.getDirection();
    const events = stepRunnerPhysics(this.runner, dir, dt, this.track, this.athlete);
    this.currentRunnerS = events.projection.s;
    this.currentStreet = events.projection.closestPoint.streetLabel;

    // Progresso acumulado (linear em Alphaville; contínuo por voltas no circuito oval do Parcão!)
    let overallProgress: number;
    if (this.track.isLoop) {
      const deltaS = shortestLoopDeltaS(this.lastLapS, events.projection.s, this.track.lapLengthPx);
      this.lastLapS = events.projection.s;
      this.cumulativeS = Math.max(0, this.cumulativeS + deltaS);
      overallProgress = Math.max(0, Math.min(1, this.cumulativeS / this.track.totalLengthPx));

      const nextLap = Math.min(
        this.track.totalLaps,
        Math.floor(this.cumulativeS / this.track.lapLengthPx) + 1,
      );
      if (nextLap > this.currentLap) {
        this.currentLap = nextLap;
        const isFinal = nextLap === this.track.totalLaps;
        soundManager.playLapComplete(isFinal);
        this.addCallout(
          this.runner.x,
          this.runner.y - 52,
          isFinal
            ? `🔥 ÚLTIMA VOLTA (${nextLap}/${this.track.totalLaps})!`
            : `🏁 VOLTA ${nextLap}/${this.track.totalLaps}!`,
          isFinal ? '#f97316' : '#c8ff00',
        );
      }
    } else {
      this.cumulativeS = events.projection.s;
      overallProgress = events.projection.progress;
    }

    // Avaliar trechos dinâmicos de pace (Subidinha / Progressivo conforme dificuldade do atleta)
    const paceEvent = evaluateDynamicPaceEvent(this.athlete.difficulty, overallProgress);
    const prevEventLabel = this.activePaceEventLabel;
    this.effectiveTargetPaceSec = this.athlete.targetPaceSecPerKm + paceEvent.deltaSec;
    this.activePaceEventLabel = paceEvent.label;
    this.activePaceEventKind = paceEvent.kind;

    if (paceEvent.label && paceEvent.label !== prevEventLabel) {
      this.addCallout(
        this.runner.x,
        this.runner.y - 48,
        paceEvent.kind === 'hill' ? '⛰️ SUBIDINHA!' : '🔥 PROGRESSIVO!',
        paceEvent.kind === 'hill' ? '#fbbf24' : '#f97316',
      );
    }

    // Fluxo da pista: carros em movimento em Alphaville | corredores e pets na calçada no Parcão
    if (!this.track.isLoop) {
      const trafficAudio = stepTraffic(
        this.traffic,
        this.runner,
        events.projection,
        this.track,
        this.paceMeter.elapsedRaceSec,
        dt,
        this.activeTheme,
        Math.random,
        this.athlete.difficulty,
      );

      // Efeitos sonoros de trânsito (sinos do trenó, buzinadinha de proximidade + passagem Doppler)
      if (trafficAudio.santaApproach) {
        soundManager.playSantaSleighChime();
      }
      if (trafficAudio.horn) {
        soundManager.playCarHorn();
      }
      if (trafficAudio.passByNear) {
        soundManager.playCarPassBy('near');
      }
      if (trafficAudio.passByFar) {
        soundManager.playCarPassBy('far');
      }

      // Rastro cintilante dourado atrás do Trenó do Papai Noel enquanto ele cruza a pista
      const activeSanta = this.traffic.cars.find((c) => c.vehicleType === 'santa_sleigh');
      if (activeSanta) {
        this.santaSparkleTimer += dt;
        if (this.santaSparkleTimer >= 0.045) {
          this.santaSparkleTimer = 0;
          this.spawnSantaSparkle(activeSanta.x, activeSanta.y, activeSanta.rotation);
        }
      }
    } else {
      stepPedestrians(this.pedestrians, this.track, dt);
    }

    const isGreenEclipseDash =
      this.runner.dashTimerSec > 0 && this.athlete.dashVisual === 'green_eclipse';

    // Som de passos sincronizado com o ciclo da passada e tipo de piso (silenciado dentro do carrinho verde!)
    const footstepIndex = Math.floor(this.runner.stridePhase / Math.PI);
    if (footstepIndex > this.lastFootstepIndex && this.runner.speedMps > 0.6) {
      this.lastFootstepIndex = footstepIndex;
      if (!isGreenEclipseDash) {
        const surface: FootstepSurface = this.runner.inPuddle
          ? 'puddle'
          : this.runner.isOffRoad
            ? 'offroad'
            : 'road';
        const foot = footstepIndex % 2 === 0 ? 'left' : 'right';
        soundManager.playFootstep(surface, foot);
      }
    }

    if (overallProgress > this.maxProgressReached) {
      this.maxProgressReached = overallProgress;
    }

    // Feedback ao coletar o power-up Raio RUIMNERS! (No Padre Walker ativa o carrinho verde + NITRO!)
    if (events.collectedBolt) {
      trackBoltCollected(this.athlete, this.activeTheme, this.trackId);
      if (this.athlete.dashVisual === 'green_eclipse') {
        soundManager.playNitroEngineDash();
        this.spawnNitroBurst(this.runner.x, this.runner.y);
        this.addCallout(this.runner.x, this.runner.y - 46, '🏎️ MODO NITRO!', '#4ade80');
      } else {
        soundManager.playPowerupDash();
        this.spawnDashBurst(this.runner.x, this.runner.y);
        this.addCallout(this.runner.x, this.runner.y - 44, '⚡ TURBO RUIMNERS!', '#c8ff00');
      }
    }

    const isDashing = this.runner.dashTimerSec > 0;
    if (isDashing) {
      this.dashTrailTimer += dt;
      if (this.dashTrailTimer >= 0.03) {
        this.dashTrailTimer = 0;
        if (this.athlete.dashVisual === 'green_eclipse') {
          this.spawnNitroTrail(this.runner.x, this.runner.y, this.runner.headingAngle);
        } else {
          this.spawnDashTrail(this.runner.x, this.runner.y, this.runner.headingAngle);
        }
      }
    }

    // Colisões com agentes em movimento:
    // - Alphaville: carros vindo por trás -> Game Over imediato (escudo ativo durante o dash!)
    // - Parcão: corredores e pessoas com cachorro -> esbarrão que derruba pace (sem Game Over!)
    if (!this.track.isLoop) {
      const hitTrafficCar = isDashing ? null : checkMovingCarCollision(this.runner, this.traffic.cars);
      if (hitTrafficCar) {
        const hitSanta = hitTrafficCar.vehicleType === 'santa_sleigh';
        this.spawnCarImpact(this.runner.x, this.runner.y);
        this.addCallout(
          this.runner.x,
          this.runner.y - 42,
          hitSanta ? 'HO-HO-OPS! 🎅' : 'ATROPELADO! 🚗',
          hitSanta ? '#fbbf24' : '#ef4444',
        );
        soundManager.stopMusic();
        soundManager.playGameOverSound();
        this.paceMeter.gameOverReason = hitSanta ? 'hit_by_santa' : 'hit_by_car';
        this.phase = 'gameover';
        this.input.setEnabled(false);
        this.emitHudSnapshot();
        this.callbacks.onGameOver(this.buildStats(false));
        return;
      }
    } else {
      const npcCollision = resolvePedestrianCollisions(
        this.runner,
        this.pedestrians.npcs,
        dt,
        isDashing,
      );
      if (npcCollision.hitDog) {
        soundManager.playDogBark();
        this.spawnConeImpact(this.runner.x, this.runner.y);
        this.addCallout(this.runner.x, this.runner.y - 40, '🐶 AU-AU! -PACE', '#fbbf24');
      } else if (npcCollision.hitPedestrian) {
        soundManager.playConeHit();
        this.spawnConeImpact(this.runner.x, this.runner.y);
        this.addCallout(this.runner.x, this.runner.y - 38, 'OPS! -PACE', '#38bdf8');
      }
    }

    // Feedback visual e sonoro de obstáculos
    if (events.hitCone) {
      soundManager.playConeHit();
      this.spawnConeImpact(this.runner.x, this.runner.y);
      this.addCallout(this.runner.x, this.runner.y - 36, 'CONE! -PACE', '#a3e635');
    }
    if (events.hitCar) {
      soundManager.playConeHit();
      this.spawnCarImpact(this.runner.x, this.runner.y);
      this.addCallout(this.runner.x, this.runner.y - 40, 'CARRO! -PACE', '#f87171');
    }
    if (events.enteredPuddle) {
      this.spawnSplash(this.runner.x, this.runner.y, 8);
      this.addCallout(this.runner.x, this.runner.y - 34, 'POÇA!', '#38bdf8');
    }

    // Partículas contínuas (poça, fora da pista e suor quando rápido demais)
    this.dustTimer += dt;
    if (this.runner.inPuddle && this.runner.speedMps > 0.6 && this.dustTimer >= 0.07) {
      this.dustTimer = 0;
      this.spawnSplash(this.runner.x, this.runner.y, 2);
    } else if (this.runner.isOffRoad && this.runner.speedMps > 0.6 && this.dustTimer >= 0.09) {
      this.dustTimer = 0;
      this.spawnDust(this.runner.x, this.runner.y, '#d6b47a');
    }

    // Atualizar medidor de pace e checar Game Over (protegido durante o dash elétrico!)
    const isGameOver = stepPaceMeter(
      this.paceMeter,
      this.runner.smoothedSpeedMps,
      this.athlete,
      dt,
      isDashing,
      this.effectiveTargetPaceSec,
    );

    if (this.paceMeter.zone === 'too_fast') {
      this.sweatTimer += dt;
      if (this.sweatTimer >= 0.14) {
        this.sweatTimer = 0;
        this.spawnSweatDrop(this.runner.x, this.runner.y);
      }
    }

    this.updateCamera(dt);

    // Envia telemetria em tempo real para a sala de duelo (com throttle interno de ~145ms)
    this.duelOptions?.onTelemetry({
      x: this.runner.x,
      y: this.runner.y,
      headingAngle: this.runner.headingAngle,
      speedMps: this.runner.speedMps,
      progress: this.maxProgressReached,
      currentLap: this.currentLap,
      dashActive: isDashing,
      zone: this.paceMeter.zone,
      elapsedRealSec: this.paceMeter.elapsedRaceSec,
    });

    // Checar conclusão do percurso (cruzou a linha de chegada / concluiu todas as voltas)
    if (this.cumulativeS >= this.track.totalLengthPx) {
      this.phase = 'finished';
      this.input.setEnabled(false);
      soundManager.stopMusic();
      soundManager.playFinishFanfare();
      this.emitHudSnapshot();
      this.callbacks.onFinish(this.buildStats(true));
      return;
    }

    // Checar Game Over por perda de ritmo/fôlego
    if (isGameOver) {
      this.phase = 'gameover';
      this.input.setEnabled(false);
      soundManager.stopMusic();
      soundManager.playGameOverSound();
      this.emitHudSnapshot();
      this.callbacks.onGameOver(this.buildStats(false));
      return;
    }

    // Atualiza HUD em ~20Hz para manter DOM levíssimo e números super fluidos
    this.hudSyncAccumulator += dt;
    if (this.hudSyncAccumulator >= 0.05) {
      this.hudSyncAccumulator = 0;
      this.emitHudSnapshot();
    }
  }

  private updateCamera(dt: number): void {
    const lookAheadDist = this.track.isLoop ? 82 : 32;
    const northBias = this.track.isLoop ? 0 : -22;
    const lookAheadX = Math.cos(this.runner.headingAngle) * lookAheadDist;
    const lookAheadY = Math.sin(this.runner.headingAngle) * lookAheadDist + northBias;
    const targetX = this.runner.x + lookAheadX;
    const targetY = this.runner.y + lookAheadY;

    const smooth = 1 - Math.exp(-7.5 * dt);
    this.cameraX += (targetX - this.cameraX) * smooth;
    this.cameraY += (targetY - this.cameraY) * smooth;
  }

  private updateEffects(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.94;
      p.vy *= 0.94;
    }

    for (let i = this.callouts.length - 1; i >= 0; i--) {
      const c = this.callouts[i];
      c.life -= dt;
      if (c.life <= 0) {
        this.callouts.splice(i, 1);
        continue;
      }
      c.y -= 34 * dt;
    }
  }

  private renderFrame(): void {
    this.renderer.render(this.ctx, this.viewportWidth, this.viewportHeight, {
      track: this.track,
      runner: this.runner,
      runnerS: this.currentRunnerS,
      athlete: this.athlete,
      zone: this.paceMeter.zone,
      theme: this.activeTheme,
      trafficCars: this.traffic.cars,
      pedestrians: this.pedestrians.npcs,
      remoteRunner: this.remoteRunner?.getRenderData() ?? null,
      particles: this.particles,
      callouts: this.callouts,
      timeSec: this.animTimeSec,
      cameraX: this.cameraX,
      cameraY: this.cameraY,
    });
  }

  private emitHudSnapshot(): void {
    const progress = this.maxProgressReached;
    const distanceKm = progress * GAME_CONFIG.COURSE_DISTANCE_KM;
    const warmupRemainingSec = Math.max(
      0,
      GAME_CONFIG.WARMUP_GRACE_SECONDS - this.paceMeter.elapsedRaceSec,
    );

    const duelHud =
      this.duelOptions && this.remoteRunner
        ? (() => {
            const opponentProgress = this.remoteRunner.getProgress();
            const gapMeters = computeDuelGapMeters(
              progress,
              opponentProgress,
              GAME_CONFIG.COURSE_DISTANCE_KM,
            );
            return {
              roomCode: this.duelOptions.roomCode,
              opponentName: this.remoteRunner.getPlayerName(),
              opponentProgress,
              gapMeters,
              isLeading: gapMeters >= 0,
              countdownRemainingSec: this.phase === 'countdown' ? this.duelCountdownSec : 0,
            };
          })()
        : undefined;

    this.callbacks.onHudUpdate({
      trackId: this.trackId,
      phase: this.phase,
      currentPaceSec: this.paceMeter.currentPaceSec,
      targetPaceSec: this.athlete.targetPaceSecPerKm,
      effectiveTargetPaceSec: this.effectiveTargetPaceSec,
      paceToleranceSec: this.athlete.paceToleranceSec,
      impulseMultiplier: this.athlete.impulseMultiplier,
      dragMultiplier: this.athlete.dragMultiplier,
      zone: this.paceMeter.zone,
      health: this.paceMeter.health,
      distanceKm,
      courseDistanceKm: GAME_CONFIG.COURSE_DISTANCE_KM,
      progress,
      currentLap: this.currentLap,
      totalLaps: this.track.totalLaps,
      elapsedRealSec: this.paceMeter.elapsedRaceSec,
      inPuddle: this.runner.inPuddle,
      isOffRoad: this.runner.isOffRoad,
      currentStreet: this.currentStreet,
      warmupRemainingSec,
      dashActive: this.runner.dashTimerSec > 0,
      dashVisual: this.athlete.dashVisual,
      paceEventLabel: this.activePaceEventLabel,
      paceEventKind: this.activePaceEventKind,
      duel: duelHud,
    });
  }

  private buildStats(completed: boolean): RaceStats {
    const distanceKm = completed
      ? GAME_CONFIG.COURSE_DISTANCE_KM
      : this.maxProgressReached * GAME_CONFIG.COURSE_DISTANCE_KM;
    const scaledElapsedSec = this.paceMeter.elapsedRaceSec * GAME_CONFIG.DISTANCE_SCALE;
    const averagePaceSec =
      distanceKm > 0.01 ? scaledElapsedSec / distanceKm : this.paceMeter.currentPaceSec;

    const timeInIdealPercent =
      this.paceMeter.timeEvaluatedSec > 0
        ? Math.round((this.paceMeter.timeInIdealSec / this.paceMeter.timeEvaluatedSec) * 100)
        : 0;

    const totalBumps =
      this.runner.coneHits +
      this.runner.carHits +
      this.runner.pedestrianHits +
      this.runner.dogHits;

    return {
      trackId: this.trackId,
      trackName: this.track.name,
      athleteId: this.athlete.id,
      athleteName: `${this.athlete.name} (${this.athlete.nickname})`,
      targetPaceSec: this.athlete.targetPaceSecPerKm,
      averagePaceSec,
      distanceKm,
      courseDistanceKm: GAME_CONFIG.COURSE_DISTANCE_KM,
      elapsedRealSec: this.paceMeter.elapsedRaceSec,
      timeInIdealPercent,
      strideCount: this.runner.strideCount,
      coneHits: this.runner.coneHits,
      puddleHits: this.runner.puddleHits,
      carHits: this.runner.carHits,
      pedestrianHits: this.runner.pedestrianHits,
      dogHits: this.runner.dogHits,
      totalLaps: this.track.totalLaps,
      grade: completed ? computeRaceGrade(timeInIdealPercent, totalBumps) : undefined,
      gameOverReason: this.paceMeter.gameOverReason ?? undefined,
    };
  }

  private spawnStrideBurst(): void {
    const backAngle = this.runner.headingAngle + Math.PI;
    for (let i = 0; i < 3; i++) {
      const spread = (Math.random() - 0.5) * 0.9;
      const spd = 25 + Math.random() * 45;
      this.particles.push({
        x: this.runner.x + Math.cos(backAngle) * 12,
        y: this.runner.y + Math.sin(backAngle) * 12,
        vx: Math.cos(backAngle + spread) * spd,
        vy: Math.sin(backAngle + spread) * spd,
        life: 0.28,
        maxLife: 0.28,
        size: 2.5 + Math.random() * 2,
        color: this.runner.isOffRoad ? '#e5c687' : 'rgba(226, 232, 240, 0.7)',
      });
    }
  }

  private spawnSplash(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 75;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: 0.35,
        maxLife: 0.35,
        size: 2.5 + Math.random() * 2.5,
        color: '#7dd3fc',
      });
    }
  }

  private spawnDust(x: number, y: number, color: string): void {
    const angle = Math.random() * Math.PI * 2;
    this.particles.push({
      x,
      y,
      vx: Math.cos(angle) * 28,
      vy: Math.sin(angle) * 28,
      life: 0.32,
      maxLife: 0.32,
      size: 3 + Math.random() * 2,
      color,
    });
  }

  private spawnConeImpact(x: number, y: number): void {
    for (let i = 0; i < 10; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 55 + Math.random() * 90;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: 0.42,
        maxLife: 0.42,
        size: 3 + Math.random() * 2.5,
        color: i % 2 === 0 ? '#a3e635' : '#f8fafc',
      });
    }
  }

  private spawnCarImpact(x: number, y: number): void {
    for (let i = 0; i < 12; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 65 + Math.random() * 105;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: 0.46,
        maxLife: 0.46,
        size: 3 + Math.random() * 2.5,
        color: i % 2 === 0 ? '#f87171' : '#fef08a',
      });
    }
  }

  private spawnSweatDrop(x: number, y: number): void {
    const angle = Math.random() * Math.PI * 2;
    this.particles.push({
      x: x + Math.cos(angle) * 10,
      y: y + Math.sin(angle) * 10,
      vx: Math.cos(angle) * 35,
      vy: Math.sin(angle) * 35,
      life: 0.3,
      maxLife: 0.3,
      size: 2.6,
      color: '#bae6fd',
    });
  }

  private spawnSantaSparkle(x: number, y: number, rotation: number): void {
    const backAngle = rotation + Math.PI;
    const backX = x + Math.cos(backAngle) * 44;
    const backY = y + Math.sin(backAngle) * 44;
    const colors = ['#fef08a', '#fbbf24', '#ffffff', '#fca5a5'];

    for (let i = 0; i < 2; i++) {
      const spread = (Math.random() - 0.5) * 1.4;
      const spd = 20 + Math.random() * 48;
      const lateralJitter = (Math.random() - 0.5) * 26;
      this.particles.push({
        x: backX + Math.cos(rotation + Math.PI / 2) * lateralJitter,
        y: backY + Math.sin(rotation + Math.PI / 2) * lateralJitter,
        vx: Math.cos(backAngle + spread) * spd,
        vy: Math.sin(backAngle + spread) * spd,
        life: 0.55,
        maxLife: 0.55,
        size: 2.2 + Math.random() * 2.4,
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }
  }

  private spawnDashBurst(x: number, y: number): void {
    for (let i = 0; i < 16; i++) {
      const angle = (Math.PI * 2 * i) / 16 + (Math.random() - 0.5) * 0.2;
      const spd = 75 + Math.random() * 115;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: 0.44,
        maxLife: 0.44,
        size: 2.8 + Math.random() * 2.6,
        color: i % 2 === 0 ? '#c8ff00' : '#f7fee7',
      });
    }
  }

  private spawnDashTrail(x: number, y: number, headingAngle: number): void {
    const backAngle = headingAngle + Math.PI;
    for (let i = 0; i < 3; i++) {
      const spread = (Math.random() - 0.5) * 0.7;
      const spd = 45 + Math.random() * 75;
      const sideOffset = (Math.random() - 0.5) * 18;
      this.particles.push({
        x: x + Math.cos(backAngle) * 12 + Math.cos(headingAngle + Math.PI / 2) * sideOffset,
        y: y + Math.sin(backAngle) * 12 + Math.sin(headingAngle + Math.PI / 2) * sideOffset,
        vx: Math.cos(backAngle + spread) * spd,
        vy: Math.sin(backAngle + spread) * spd,
        life: 0.34,
        maxLife: 0.34,
        size: 2.5 + Math.random() * 2.4,
        color: i === 0 ? '#f7fee7' : '#c8ff00',
      });
    }
  }

  private spawnNitroBurst(x: number, y: number): void {
    const colors = ['#4ade80', '#38bdf8', '#f0f9ff', '#22c55e'];
    for (let i = 0; i < 18; i++) {
      const angle = (Math.PI * 2 * i) / 18 + (Math.random() - 0.5) * 0.2;
      const spd = 80 + Math.random() * 120;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * spd,
        vy: Math.sin(angle) * spd,
        life: 0.48,
        maxLife: 0.48,
        size: 3 + Math.random() * 2.8,
        color: colors[i % colors.length],
      });
    }
  }

  private spawnNitroTrail(x: number, y: number, headingAngle: number): void {
    const backAngle = headingAngle + Math.PI;
    const colors = ['#38bdf8', '#7dd3fc', '#f0f9ff', '#4ade80'];
    for (let i = 0; i < 4; i++) {
      const exhaustSide = i % 2 === 0 ? -7.5 : 7.5;
      const spread = (Math.random() - 0.5) * 0.38;
      const spd = 65 + Math.random() * 85;
      this.particles.push({
        x: x + Math.cos(backAngle) * 38 + Math.cos(headingAngle + Math.PI / 2) * exhaustSide,
        y: y + Math.sin(backAngle) * 38 + Math.sin(headingAngle + Math.PI / 2) * exhaustSide,
        vx: Math.cos(backAngle + spread) * spd,
        vy: Math.sin(backAngle + spread) * spd,
        life: 0.36,
        maxLife: 0.36,
        size: 2.6 + Math.random() * 2.6,
        color: colors[i % colors.length],
      });
    }
  }

  private addCallout(x: number, y: number, text: string, color: string): void {
    this.callouts.push({
      x,
      y,
      text,
      color,
      life: 0.85,
      maxLife: 0.85,
    });
  }
}
