import type { Athlete } from '../data/athletes';
import { GAME_CONFIG } from './config';
import { sampleTrackPoint, wrapLoopS, type TrackData } from './track';
import type { RunnerState, SidewalkNpc, SidewalkNpcKind } from './types';

export interface PedestrianState {
  npcs: SidewalkNpc[];
}

export interface PedestrianCollisionResult {
  hitPedestrian: boolean;
  hitDog: boolean;
}

const SHIRT_COLORS = [
  '#0ea5e9',
  '#f97316',
  '#ec4899',
  '#8b5cf6',
  '#22c55e',
  '#ef4444',
  '#eab308',
  '#14b8a6',
];
const SHORTS_COLORS = ['#0f172a', '#1e293b', '#334155', '#18181b'];
const HAIR_COLORS = ['#1e1b18', '#5c3a21', '#d4a359', '#3f3f46', '#7c2d12'];
const SKIN_TONES = ['#f1c27d', '#e0ac69', '#c68642', '#ffdbac', '#8d5524'];
const DOG_COLORS = [
  '#d97706', // vira-lata caramelo clássico!
  '#f59e0b', // golden
  '#78350f', // marrom chocolate
  '#e2e8f0', // maltês / branco
];

/**
 * Inicializa o fluxo de outros corredores (mesmo sentido e sentido contrário)
 * e pessoas caminhando com cachorros na guia exclusivos da calçada do Parcão.
 */
export function createInitialPedestrianState(
  track: TrackData,
  difficulty: Athlete['difficulty'] = 'Médio',
): PedestrianState {
  if (track.id !== 'parcao' || !track.isLoop) {
    return { npcs: [] };
  }

  const count = GAME_CONFIG.PARCAO_NPC_COUNT_BY_DIFFICULTY[difficulty] ?? 12;
  const lapLen = track.lapLengthPx;
  const usableHalf = track.roadHalfWidthPx - 22; // ~52px de margem segura dentro da calçada de 74px
  const spacing = lapLen / count;

  const npcs: SidewalkNpc[] = [];
  const pattern: SidewalkNpcKind[] = [
    'runner_opposite',
    'dog_walker',
    'runner_same',
    'runner_opposite',
    'runner_same',
    'dog_walker',
  ];

  for (let i = 0; i < count; i++) {
    const kind = pattern[i % pattern.length];
    // Começa com espaço livre após a largada (s >= 340px)
    const s = wrapLoopS(340 + i * spacing + ((i * 37) % 45), lapLen);

    let direction: 1 | -1;
    let speedMps: number;
    let lateralOffset: number;
    let dogSide: 1 | -1 | undefined;
    let dogOffsetPx: number | undefined;

    if (kind === 'runner_opposite') {
      direction = -1;
      speedMps = 2.6 + ((i * 0.37) % 1.25); // 2.6..3.85 m/s vindo de frente
      // Alterna entre borda interna e externa deixando sempre corredor livre
      lateralOffset = (i % 2 === 0 ? -0.68 : 0.62) * usableHalf;
    } else if (kind === 'runner_same') {
      direction = 1;
      // Mistura corredores mais lentos para ultrapassar e alguns rápidos que ultrapassam o jogador
      const isFast = i % 3 === 2;
      speedMps = isFast ? 4.2 + ((i * 0.23) % 0.55) : 2.05 + ((i * 0.31) % 0.85);
      lateralOffset = (i % 2 === 0 ? 0.58 : -0.58) * usableHalf;
    } else {
      // Pessoa caminhando com cachorro na guia (ocupa largura dupla, sempre encostada num lado!)
      direction = i % 4 === 1 ? 1 : -1;
      speedMps = 1.15 + ((i * 0.19) % 0.42);
      const sideSign: 1 | -1 = i % 2 === 0 ? -1 : 1;
      lateralOffset = sideSign * (usableHalf - 4);
      // Cachorro caminha um pouco para o centro da calçada (deixando o outro lado 100% livre!)
      dogSide = sideSign === -1 ? 1 : -1;
      dogOffsetPx = 30;
    }

    const npc: SidewalkNpc = {
      id: `npc-${i}`,
      kind,
      s,
      lateralOffset,
      speedMps,
      direction,
      x: 0,
      y: 0,
      rotation: 0,
      radius: GAME_CONFIG.NPC_RUNNER_RADIUS_PX,
      stridePhase: i * 1.3,
      shirtColor: SHIRT_COLORS[i % SHIRT_COLORS.length],
      shortsColor: SHORTS_COLORS[i % SHORTS_COLORS.length],
      hairColor: HAIR_COLORS[i % HAIR_COLORS.length],
      skinTone: SKIN_TONES[i % SKIN_TONES.length],
      dogSide,
      dogOffsetPx,
      dogRadius: kind === 'dog_walker' ? GAME_CONFIG.NPC_DOG_RADIUS_PX : undefined,
      dogColor: kind === 'dog_walker' ? DOG_COLORS[i % DOG_COLORS.length] : undefined,
    };

    syncNpcWorldTransform(npc, track);
    npcs.push(npc);
  }

  return { npcs };
}

/**
 * Atualiza a posição mundial (x, y, rotação e cachorro na guia) de todos os NPCs da calçada.
 */
export function stepPedestrians(
  state: PedestrianState,
  track: TrackData,
  dt: number,
): void {
  if (dt <= 0 || state.npcs.length === 0 || !track.isLoop) return;

  for (const npc of state.npcs) {
    const deltaS = npc.direction * npc.speedMps * GAME_CONFIG.PIXELS_PER_METER * dt;
    npc.s = wrapLoopS(npc.s + deltaS, track.lapLengthPx);
    npc.stridePhase += npc.speedMps * dt * (npc.kind === 'dog_walker' ? 3.1 : 4.5);
    syncNpcWorldTransform(npc, track);
  }
}

function syncNpcWorldTransform(npc: SidewalkNpc, track: TrackData): void {
  const pt = sampleTrackPoint(track, npc.s);
  npc.x = pt.x + pt.nx * npc.lateralOffset;
  npc.y = pt.y + pt.ny * npc.lateralOffset;

  const baseAngle = Math.atan2(pt.ty, pt.tx);
  npc.rotation = npc.direction === 1 ? baseAngle : baseAngle + Math.PI;

  if (npc.kind === 'dog_walker' && npc.dogSide && npc.dogOffsetPx) {
    // Cachorrinho caminha levemente à frente do tutor e deslocado lateralmente na guia
    const forwardLead = 12 * npc.direction;
    const wiggle = Math.sin(npc.stridePhase * 1.4) * 2.8;
    const dogLat = npc.lateralOffset + npc.dogSide * (npc.dogOffsetPx + wiggle);
    npc.dogX = pt.x + pt.nx * dogLat + pt.tx * forwardLead;
    npc.dogY = pt.y + pt.ny * dogLat + pt.ty * forwardLead;
  }
}

/**
 * Resolve esbarrões suaves do corredor com outros corredores ou cachorros na guia.
 * Nunca causa Game Over instantâneo: empurra suavemente para fora, reduz o pace
 * e respeita invulnerabilidade durante o dash do Raio RUIMNERS / Carrinho Verde.
 */
export function resolvePedestrianCollisions(
  runner: RunnerState,
  npcs: SidewalkNpc[],
  dt: number,
  isDashing: boolean,
): PedestrianCollisionResult {
  const result: PedestrianCollisionResult = {
    hitPedestrian: false,
    hitDog: false,
  };

  runner.npcHitCooldown = Math.max(0, runner.npcHitCooldown - dt);
  if (isDashing || npcs.length === 0) {
    return result;
  }

  const runnerRadius = GAME_CONFIG.RUNNER_RADIUS_PX;

  for (const npc of npcs) {
    // 1. Checar colisão com a pessoa
    const dx = runner.x - npc.x;
    const dy = runner.y - npc.y;
    const minDist = runnerRadius + npc.radius;
    const distSq = dx * dx + dy * dy;

    if (distSq < minDist * minDist) {
      const dist = Math.sqrt(distSq) || 0.001;
      const overlap = minDist - dist + 2;
      runner.x += (dx / dist) * overlap;
      runner.y += (dy / dist) * overlap;

      if (runner.npcHitCooldown <= 0) {
        runner.speedMps *= GAME_CONFIG.NPC_BUMP_SPEED_RETENTION;
        runner.npcHitCooldown = GAME_CONFIG.NPC_HIT_COOLDOWN_S;
        runner.pedestrianHits += 1;
        result.hitPedestrian = true;
      }
      continue;
    }

    // 2. Para tutor com cachorro: checar colisão com o cachorrinho e com o ponto médio da guia
    if (
      npc.kind === 'dog_walker' &&
      npc.dogX !== undefined &&
      npc.dogY !== undefined &&
      npc.dogRadius !== undefined
    ) {
      const ddx = runner.x - npc.dogX;
      const ddy = runner.y - npc.dogY;
      const dogMinDist = runnerRadius + npc.dogRadius;
      const dogDistSq = ddx * ddx + ddy * ddy;

      // Ponto médio da guia esticada (evita atravessar bem no meio da coleira!)
      const leashX = (npc.x + npc.dogX) * 0.5;
      const leashY = (npc.y + npc.dogY) * 0.5;
      const ldx = runner.x - leashX;
      const ldy = runner.y - leashY;
      const leashMinDist = runnerRadius + 6;
      const leashDistSq = ldx * ldx + ldy * ldy;

      const hitDogBody = dogDistSq < dogMinDist * dogMinDist;
      const hitLeash = leashDistSq < leashMinDist * leashMinDist;

      if (hitDogBody || hitLeash) {
        const pushDx = hitDogBody ? ddx : ldx;
        const pushDy = hitDogBody ? ddy : ldy;
        const dist = Math.hypot(pushDx, pushDy) || 0.001;
        const targetDist = hitDogBody ? dogMinDist : leashMinDist;
        const overlap = targetDist - dist + 3;
        runner.x += (pushDx / dist) * overlap;
        runner.y += (pushDy / dist) * overlap;

        if (runner.npcHitCooldown <= 0) {
          runner.speedMps *= GAME_CONFIG.NPC_BUMP_SPEED_RETENTION;
          runner.npcHitCooldown = GAME_CONFIG.NPC_HIT_COOLDOWN_S;
          runner.dogHits += 1;
          result.hitDog = true;
        }
      }
    }
  }

  return result;
}
