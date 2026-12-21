import { describe, expect, it } from 'vitest';
import { buildDuelSummary } from '../duelSummary';
import type { DuelPlayerState, DuelRoom, DuelSnapshot } from '../multiplayer';

function makePlayer(overrides: Partial<DuelPlayerState>): DuelPlayerState {
  return {
    role: 'host',
    playerName: 'Erick',
    athleteId: 'atleta-16',
    ready: true,
    state: 'finished',
    round: 1,
    x: 0,
    y: 0,
    headingAngle: -Math.PI / 2,
    speedMps: 0,
    progress: 1,
    currentLap: 3,
    dashActive: false,
    zone: 'ideal',
    elapsedRealSec: 60.12,
    averagePaceSec: 301,
    timeInIdealPercent: 92,
    grade: 'S',
    dnfReason: null,
    updatedAtMs: 1,
    ...overrides,
  };
}

function makeSnapshot(
  roomOverrides: Partial<DuelRoom>,
  hostOverrides: Partial<DuelPlayerState> = {},
  guestOverrides: Partial<DuelPlayerState> = {},
): DuelSnapshot {
  return {
    room: {
      code: 'RN4K7',
      trackId: 'parcao',
      athleteMode: 'same',
      hostAthleteId: 'atleta-16',
      status: 'finished',
      round: 1,
      winnerRole: 'host',
      winnerReason: 'finish',
      createdAtMs: 1,
      updatedAtMs: 2,
      ...roomOverrides,
    },
    host: makePlayer({ role: 'host', playerName: 'Erick', ...hostOverrides }),
    guest: makePlayer({
      role: 'guest',
      playerName: 'Rafael',
      elapsedRealSec: 60.95,
      ...guestOverrides,
    }),
  };
}

describe('buildDuelSummary', () => {
  it('gera manchete "Fulano venceu Ciclano!" e texto de foto finish para chegadas apertadas', () => {
    const snap = makeSnapshot({ winnerRole: 'host', winnerReason: 'finish' });
    const hostView = buildDuelSummary(snap, 'host', 'Parcão de Gravataí');
    const guestView = buildDuelSummary(snap, 'guest', 'Parcão de Gravataí');

    expect(hostView.headline).toBe('Erick venceu Rafael!');
    expect(guestView.headline).toBe('Erick venceu Rafael!');
    expect(hostView.iWon).toBe(true);
    expect(guestView.iWon).toBe(false);
    expect(hostView.banterLine).toMatch(/Foto finish/i);
    expect(hostView.banterLine).toContain('0.83s');
    expect(hostView.shareText).toContain('Erick venceu Rafael');
    expect(hostView.shareText).toContain('Parcão de Gravataí');
  });

  it('gera frases zoeiras específicas para DNF por pace rápido, carro, Papai Noel e abandono', () => {
    const fastDnf = buildDuelSummary(
      makeSnapshot({ winnerReason: 'opponent_dnf' }, {}, { state: 'dnf', dnfReason: 'too_fast' }),
      'host',
      'Alphaville Gravataí',
    );
    expect(fastDnf.banterLine).toMatch(/foguete/i);

    const carDnf = buildDuelSummary(
      makeSnapshot({ winnerReason: 'opponent_dnf' }, {}, { state: 'dnf', dnfReason: 'hit_by_car' }),
      'host',
      'Alphaville Gravataí',
    );
    expect(carDnf.banterLine).toMatch(/retrovisor/i);

    const santaDnf = buildDuelSummary(
      makeSnapshot(
        { winnerReason: 'opponent_dnf' },
        {},
        { state: 'dnf', dnfReason: 'hit_by_santa' },
      ),
      'host',
      'Alphaville Gravataí',
    );
    expect(santaDnf.banterLine).toMatch(/Papai Noel/i);

    const left = buildDuelSummary(
      makeSnapshot({ winnerReason: 'opponent_left' }, {}, { state: 'dnf' }),
      'host',
      'Parcão de Gravataí',
    );
    expect(left.banterLine).toMatch(/arregou/i);
  });
});
