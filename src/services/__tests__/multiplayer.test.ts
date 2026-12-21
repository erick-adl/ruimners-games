import { describe, expect, it } from 'vitest';
import type { RaceStats } from '../../game/types';
import {
  buildRoomInviteUrl,
  DuelRoomSession,
  generateRoomCode,
  normalizeRoomCode,
  readRoomCodeFromUrl,
  type DuelPlayerState,
  type DuelRepository,
  type DuelRole,
  type DuelRoom,
} from '../multiplayer';

function createInMemoryDuelRepo(): DuelRepository {
  const rooms = new Map<string, DuelRoom>();
  const players = new Map<string, DuelPlayerState>();
  const roomSubs = new Map<string, Set<(room: DuelRoom | null) => void>>();
  const playerSubs = new Map<string, Set<(p: DuelPlayerState | null) => void>>();

  const pKey = (code: string, role: DuelRole) => `${code}:${role}`;

  const notifyRoom = (code: string) => {
    const val = rooms.get(code) ?? null;
    for (const cb of roomSubs.get(code) ?? []) cb(val);
  };

  const notifyPlayer = (code: string, role: DuelRole) => {
    const key = pKey(code, role);
    const val = players.get(key) ?? null;
    for (const cb of playerSubs.get(key) ?? []) cb(val);
  };

  return {
    async getRoom(code) {
      return rooms.get(code) ?? null;
    },
    async setRoom(code, room) {
      rooms.set(code, { ...room });
      notifyRoom(code);
    },
    async patchRoom(code, patch) {
      const curr = rooms.get(code);
      if (!curr) return;
      rooms.set(code, { ...curr, ...patch });
      notifyRoom(code);
    },
    async getPlayer(code, role) {
      return players.get(pKey(code, role)) ?? null;
    },
    async setPlayer(code, role, player) {
      players.set(pKey(code, role), { ...player });
      notifyPlayer(code, role);
    },
    async patchPlayer(code, role, patch) {
      const key = pKey(code, role);
      const curr = players.get(key);
      if (!curr) return;
      players.set(key, { ...curr, ...patch });
      notifyPlayer(code, role);
    },
    subscribeRoom(code, cb) {
      if (!roomSubs.has(code)) roomSubs.set(code, new Set());
      roomSubs.get(code)!.add(cb);
      cb(rooms.get(code) ?? null);
      return () => roomSubs.get(code)?.delete(cb);
    },
    subscribePlayer(code, role, cb) {
      const key = pKey(code, role);
      if (!playerSubs.has(key)) playerSubs.set(key, new Set());
      playerSubs.get(key)!.add(cb);
      cb(players.get(key) ?? null);
      return () => playerSubs.get(key)?.delete(cb);
    },
  };
}

function makeStats(overrides: Partial<RaceStats> = {}): RaceStats {
  return {
    trackId: 'parcao',
    trackName: 'Parcão de Gravataí',
    athleteId: 'atleta-16',
    athleteName: 'Padre Walker',
    targetPaceSec: 316,
    averagePaceSec: 315,
    distanceKm: 1,
    courseDistanceKm: 1,
    elapsedRealSec: 60.45,
    timeInIdealPercent: 91,
    strideCount: 170,
    coneHits: 0,
    puddleHits: 0,
    carHits: 0,
    pedestrianHits: 1,
    dogHits: 0,
    totalLaps: 3,
    grade: 'S',
    ...overrides,
  };
}

describe('multiplayer DuelRoomSession', () => {
  it('gera e normaliza códigos de 5 caracteres e links de convite', () => {
    const code = generateRoomCode();
    expect(code).toMatch(/^[A-Z2-9]{5}$/);
    expect(normalizeRoomCode(' rn4k7 ')).toBe('RN4K7');
    expect(normalizeRoomCode('123')).toBeNull();
    expect(readRoomCodeFromUrl('?sala=rn4k7')).toBe('RN4K7');
    expect(readRoomCodeFromUrl('')).toBeNull();
    expect(buildRoomInviteUrl('RN4K7', 'https://ruimners-games.web.app', '/')).toBe(
      'https://ruimners-games.web.app/?sala=RN4K7',
    );
  });

  it('executa fluxo completo Host cria -> Guest entra -> Largada -> Vitória -> Revanche', async () => {
    const repo = createInMemoryDuelRepo();
    const hostSession = new DuelRoomSession(repo);
    const guestSession = new DuelRoomSession(repo);

    // 1. Host cria sala em modo Mesmo Atleta no Parcão
    const room = await hostSession.createRoom({
      rawPlayerName: 'Erick',
      athleteId: 'atleta-16',
      trackId: 'parcao',
      athleteMode: 'same',
    });
    expect(room.code).toMatch(/^[A-Z2-9]{5}$/);
    expect(room.status).toBe('waiting');

    // 2. Guest entra com outro atleta, mas herda atleta do Host por ser modo 'same'
    await guestSession.joinRoom({
      rawCode: room.code.toLowerCase(),
      rawPlayerName: 'Rafael',
      athleteId: 'atleta-01',
    });
    expect(guestSession.getLocalPlayer()?.athleteId).toBe('atleta-16');
    expect(hostSession.getOpponentPlayer()?.playerName).toBe('Rafael');

    // 3. Host dispara contagem regressiva sincronizada
    await hostSession.startCountdown();
    expect(hostSession.getSnapshot().room?.status).toBe('countdown');
    expect(guestSession.getSnapshot().room?.status).toBe('countdown');

    // 4. Guest dá DNF -> Host vence imediatamente por sobrevivência
    await guestSession.reportDnf(makeStats({ grade: undefined, gameOverReason: 'too_fast' }));
    expect(hostSession.getSnapshot().room?.status).toBe('finished');
    expect(hostSession.getSnapshot().room?.winnerRole).toBe('host');
    expect(hostSession.getSnapshot().room?.winnerReason).toBe('opponent_dnf');

    // 5. Revanche incrementa round e reinicia contagem na mesma sala!
    await guestSession.requestRematch();
    expect(hostSession.getSnapshot().room?.round).toBe(2);
    expect(hostSession.getSnapshot().room?.status).toBe('countdown');
    expect(hostSession.getSnapshot().room?.winnerRole).toBeNull();

    // 6. Na revanche, Guest cruza a chegada primeiro -> vitória do Guest!
    await guestSession.reportFinish(makeStats({ elapsedRealSec: 59.12 }));
    expect(hostSession.getSnapshot().room?.winnerRole).toBe('guest');
    expect(hostSession.getSnapshot().room?.winnerReason).toBe('finish');

    hostSession.leave();
    guestSession.leave();
  });
});
