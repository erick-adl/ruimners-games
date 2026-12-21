export interface Vec2 {
  x: number;
  y: number;
}

export type PaceZone = 'warmup' | 'ideal' | 'too_fast' | 'too_slow';

export type GameOverReason = 'too_fast' | 'too_slow' | 'hit_by_car' | 'hit_by_santa';

export type GamePhase = 'ready' | 'countdown' | 'running' | 'paused' | 'finished' | 'gameover';

export type ObstacleKind = 'cone' | 'puddle' | 'car';

export type TrackId = 'alphaville' | 'parcao';

export type TrackSector =
  | 'parana_oeste'
  | 'av_alphaville'
  | 'parana_leste'
  | 'sao_paulo'
  | 'parada_79'
  | 'angelino_lorenzi'
  | 'lago_parcao'
  | 'alfredo_pitres';

export type SidewalkNpcKind = 'runner_same' | 'runner_opposite' | 'dog_walker';

export interface SidewalkNpc {
  id: string;
  kind: SidewalkNpcKind;
  s: number;             // posição ao longo da volta (0..lapLengthPx)
  lateralOffset: number; // deslocamento lateral na calçada (px)
  speedMps: number;      // velocidade escalar (m/s)
  direction: 1 | -1;     // +1 mesmo sentido anti-horário | -1 sentido contrário
  x: number;
  y: number;
  rotation: number;      // ângulo de deslocamento (rad)
  radius: number;        // raio de colisão da pessoa
  stridePhase: number;
  shirtColor: string;
  shortsColor: string;
  hairColor: string;
  skinTone: string;
  // Apenas para 'dog_walker': cachorro caminhando na guia ao lado
  dogSide?: 1 | -1;
  dogOffsetPx?: number;
  dogX?: number;
  dogY?: number;
  dogRadius?: number;
  dogColor?: string;
}

export interface TrackObstacle {
  id: string;
  kind: ObstacleKind;
  x: number;
  y: number;
  s: number;             // distância ao longo da pista (px)
  lateralOffset: number; // deslocamento lateral do centro (px)
  radius: number;
  rotation: number;      // rotação visual / orientação do carro ou poça
  halfWidth?: number;    // metade da largura (para carros estacionados)
  halfLength?: number;   // metade do comprimento (para carros estacionados)
  color?: string;        // cor da lataria do carro
  hit: boolean;          // se já foi atingido nesta corrida
}

export interface TrackPowerup {
  id: string;
  kind: 'ruimners_bolt';
  x: number;
  y: number;
  s: number;
  lateralOffset: number;
  radius: number;
  collected: boolean;
}

export interface TrafficCar {
  id: string;
  role: 'overtaking' | 'oncoming'; // 'overtaking' = pista principal (sobe) | 'oncoming' = contra-mão (desce)
  s: number;
  lateralOffset: number;
  speedMps: number;
  x: number;
  y: number;
  rotation: number;
  halfWidth: number;
  halfLength: number;
  color: string;
  vehicleType?: 'car' | 'santa_sleigh';
  hornTriggered?: boolean;
  passByTriggered?: boolean;
}

export interface TrackPoint {
  x: number;
  y: number;
  s: number;           // comprimento acumulado do arco (px)
  tx: number;          // tangente normalizada X (sentido do percurso)
  ty: number;          // tangente normalizada Y
  nx: number;          // normal à direita X
  ny: number;          // normal à direita Y
  sector: TrackSector; // setor real de Alphaville Gravataí
  streetLabel: string; // nome exibido no HUD (ex: "R. Paraná", "Av. Alphaville", "R. São Paulo")
  isPaver: boolean;    // true nos trechos de bloquete/paver bege (R. Paraná início e R. São Paulo)
}

export interface TrackProjection {
  closestPoint: TrackPoint;
  s: number;
  progress: number;      // 0..1
  lateralOffset: number; // positivo = direita (mar), negativo = esquerda (parque)
  isOffRoad: boolean;
}

export interface RunnerState {
  x: number;
  y: number;
  headingAngle: number;     // radianos (-PI/2 = Norte / cima)
  speedMps: number;         // velocidade instantânea (m/s)
  smoothedSpeedMps: number; // velocidade suavizada para leitura e avaliação do pace
  stridePhase: number;      // fase da animação de corrida (radianos)
  lastFoot: 'left' | 'right';
  strideCount: number;
  coneHitCooldown: number;
  carHitCooldown: number;
  npcHitCooldown: number;
  inPuddle: boolean;
  isOffRoad: boolean;
  coneHits: number;
  puddleHits: number;
  carHits: number;
  pedestrianHits: number;
  dogHits: number;
  lastStrideFlash: number;  // 0..1 para feedback visual de passada
  dashTimerSec: number;     // tempo restante do dash elétrico do Raio RUIMNERS
  preDashSpeedMps: number;  // velocidade salva antes do dash para retorno suave ao ritmo
}

export interface PaceMeterState {
  health: number;           // 0..100
  zone: PaceZone;
  currentPaceSec: number | null;
  deltaFromTargetSec: number; // negativo = rápido demais, positivo = devagar demais
  elapsedRaceSec: number;
  timeInIdealSec: number;
  timeEvaluatedSec: number;
  gameOverReason: GameOverReason | null;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

export interface FloatingCallout {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface RaceStats {
  trackId: TrackId;
  trackName: string;
  athleteId: string;
  athleteName: string;
  targetPaceSec: number;
  averagePaceSec: number | null;
  distanceKm: number;
  courseDistanceKm: number;
  elapsedRealSec: number;
  timeInIdealPercent: number;
  strideCount: number;
  coneHits: number;
  puddleHits: number;
  carHits: number;
  pedestrianHits: number;
  dogHits: number;
  totalLaps: number;
  grade?: 'S' | 'A' | 'B' | 'C';
  gameOverReason?: GameOverReason;
}

export type PaceEventKind = 'hill' | 'surge';

export interface DuelHudState {
  roomCode: string;
  opponentName: string;
  opponentProgress: number; // 0..1
  gapMeters: number;        // positivo = você na frente | negativo = rival na frente
  isLeading: boolean;
  countdownRemainingSec: number; // >0 durante 3..2..1..VAI!
}

export interface HudSnapshot {
  trackId: TrackId;
  phase: GamePhase;
  currentPaceSec: number | null;
  targetPaceSec: number;
  effectiveTargetPaceSec: number;
  paceToleranceSec: number;
  impulseMultiplier: number;
  dragMultiplier: number;
  zone: PaceZone;
  health: number;
  distanceKm: number;
  courseDistanceKm: number;
  progress: number;
  currentLap: number;
  totalLaps: number;
  elapsedRealSec: number;
  inPuddle: boolean;
  isOffRoad: boolean;
  currentStreet: string;
  warmupRemainingSec: number;
  dashActive: boolean;
  dashVisual?: 'electric' | 'green_eclipse';
  paceEventLabel: string | null;
  paceEventKind: PaceEventKind | null;
  duel?: DuelHudState;
}
