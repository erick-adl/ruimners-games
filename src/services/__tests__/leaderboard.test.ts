import { describe, expect, it, vi } from 'vitest';
import type { RaceStats } from '../../game/types';
import {
  evaluateTop10Qualification,
  getLeaderboardKey,
  isPreviewEnvironment,
  LeaderboardService,
  sanitizePlayerName,
  type LeaderboardEntry,
  type LeaderboardRepository,
  type NewLeaderboardRecord,
} from '../leaderboard';

function makeMockStats(overrides: Partial<RaceStats> = {}): RaceStats {
  return {
    trackId: 'alphaville',
    trackName: 'Alphaville Gravataí',
    athleteId: 'atleta-01',
    athleteName: 'Rafael Cunha (Pace Clássico)',
    targetPaceSec: 311,
    averagePaceSec: 310,
    distanceKm: 1.0,
    courseDistanceKm: 1.0,
    elapsedRealSec: 61.8,
    timeInIdealPercent: 92,
    strideCount: 185,
    coneHits: 0,
    puddleHits: 0,
    carHits: 0,
    pedestrianHits: 0,
    dogHits: 0,
    totalLaps: 1,
    grade: 'S',
    ...overrides,
  };
}

describe('leaderboardService', () => {
  it('sanitiza nomes corretamente e rejeita nomes com menos de 2 caracteres', () => {
    expect(sanitizePlayerName('  Erick   Lima  ')).toBe('Erick Lima');
    expect(sanitizePlayerName('A')).toBeNull();
    expect(sanitizePlayerName('   ')).toBeNull();
    expect(sanitizePlayerName('NomeMuitoLongoDemaisParaCaberNaTela')).toHaveLength(20);
  });

  it('ordena pelo menor tempo, respeita limite (Top 3 / Top 10) e usa cache em memória', async () => {
    const store: LeaderboardEntry[] = [
      {
        id: 'r1',
        athleteId: 'atleta-01',
        playerName: 'Joao',
        elapsedRealSec: 65.2,
        averagePaceSec: 326,
        timeInIdealPercent: 80,
        grade: 'A',
        createdAtMs: 1,
      },
      {
        id: 'r2',
        athleteId: 'atleta-01',
        playerName: 'Maria',
        elapsedRealSec: 59.4,
        averagePaceSec: 297,
        timeInIdealPercent: 95,
        grade: 'S',
        createdAtMs: 2,
      },
      {
        id: 'r3',
        athleteId: 'atleta-01',
        playerName: 'Lucas',
        elapsedRealSec: 62.1,
        averagePaceSec: 311,
        timeInIdealPercent: 88,
        grade: 'S',
        createdAtMs: 3,
      },
      {
        id: 'r4',
        athleteId: 'atleta-01',
        playerName: 'Ana',
        elapsedRealSec: 70.0,
        averagePaceSec: 350,
        timeInIdealPercent: 60,
        grade: 'B',
        createdAtMs: 4,
      },
    ];

    const fetchSpy = vi.fn(async (_id: string, max: number) => store.slice(0, max));
    const repo: LeaderboardRepository = {
      fetchTopRuns: fetchSpy,
      insertRun: vi.fn(async () => 'new-id'),
    };

    const service = new LeaderboardService(repo);
    const top3 = await service.getTopRuns('atleta-01', 3);

    expect(top3).toHaveLength(3);
    expect(top3.map((r) => r.playerName)).toEqual(['Maria', 'Lucas', 'Joao']);

    // Segunda chamada deve vir do cache sem chamar o repositório novamente
    const top10Cached = await service.getTopRuns('atleta-01', 10);
    expect(top10Cached).toHaveLength(4);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('salva corrida, invalida cache e retorna a posição exata no Top 10', async () => {
    const store: LeaderboardEntry[] = [
      {
        id: 'r1',
        athleteId: 'atleta-01',
        playerName: 'Lider',
        elapsedRealSec: 58.0,
        averagePaceSec: 290,
        timeInIdealPercent: 94,
        grade: 'S',
        createdAtMs: 1,
      },
      {
        id: 'r2',
        athleteId: 'atleta-01',
        playerName: 'Terceiro',
        elapsedRealSec: 64.5,
        averagePaceSec: 322,
        timeInIdealPercent: 82,
        grade: 'A',
        createdAtMs: 2,
      },
    ];

    const repo: LeaderboardRepository = {
      fetchTopRuns: async (athleteId, max) =>
        store
          .filter((item) => item.athleteId === athleteId)
          .sort((a, b) => a.elapsedRealSec - b.elapsedRealSec)
          .slice(0, max),
      insertRun: async (record: NewLeaderboardRecord) => {
        const id = `run-${store.length + 1}`;
        store.push({ id, ...record });
        return id;
      },
    };

    const service = new LeaderboardService(repo);
    await service.getTopRuns('atleta-01', 3); // aquece o cache

    const result = await service.saveRun('  Erick  ', makeMockStats({ elapsedRealSec: 61.8 }));

    expect(result.rankPosition).toBe(2);
    expect(result.topRuns.map((r) => r.playerName)).toEqual(['Lider', 'Erick', 'Terceiro']);

    await expect(service.saveRun('A', makeMockStats())).rejects.toThrow(/pelo menos 2 letras/i);
  });

  it('avalia corretamente qualificação prévia no Top 10 (entra vs fora do corte)', () => {
    const fullTop10: LeaderboardEntry[] = Array.from({ length: 10 }, (_, idx) => ({
      id: `r-${idx + 1}`,
      athleteId: 'atleta-01',
      playerName: `Corredor ${idx + 1}`,
      elapsedRealSec: 55 + idx, // 55s até 64s (corte do 10º lugar = 64s)
      averagePaceSec: 300,
      timeInIdealPercent: 90,
      grade: 'S',
      createdAtMs: idx,
    }));

    // Bateu o recorde #1
    expect(evaluateTop10Qualification(52.3, fullTop10)).toEqual({
      qualifies: true,
      provisionalRank: 1,
      gapSeconds: 0,
      cutoffSec: 64,
    });

    // Entrou em 4º lugar (57.5s < 58s)
    expect(evaluateTop10Qualification(57.5, fullTop10)).toEqual({
      qualifies: true,
      provisionalRank: 4,
      gapSeconds: 0,
      cutoffSec: 64,
    });

    // Ficou fora do Top 10 (66.4s vs corte 64s -> faltaram 2.4s)
    expect(evaluateTop10Qualification(66.4, fullTop10)).toEqual({
      qualifies: false,
      provisionalRank: null,
      gapSeconds: 2.4,
      cutoffSec: 64,
    });

    // Menos de 10 tempos salvos -> sempre qualifica
    expect(evaluateTop10Qualification(95.0, fullTop10.slice(0, 3))).toEqual({
      qualifies: true,
      provisionalRank: 4,
      gapSeconds: 0,
      cutoffSec: null,
    });
  });

  it('separa rankings de Alphaville (compatível com dados atuais) e Parcão de Gravataí', async () => {
    expect(getLeaderboardKey('atleta-01', 'alphaville')).toBe('atleta-01');
    expect(getLeaderboardKey('atleta-01', 'parcao')).toBe('atleta-01__parcao');

    const store: LeaderboardEntry[] = [];
    const repo: LeaderboardRepository = {
      fetchTopRuns: async (key, max) =>
        store
          .filter((item) => item.athleteId === key)
          .sort((a, b) => a.elapsedRealSec - b.elapsedRealSec)
          .slice(0, max),
      insertRun: async (record) => {
        const id = `run-${store.length + 1}`;
        store.push({ id, ...record });
        return id;
      },
    };

    const service = new LeaderboardService(repo);
    await service.saveRun('Erick', makeMockStats({ trackId: 'alphaville', elapsedRealSec: 61.2 }));
    await service.saveRun('Ana', makeMockStats({ trackId: 'parcao', elapsedRealSec: 63.4 }));

    const alphaTop = await service.getTopRuns('atleta-01', 10, true, 'alphaville');
    const parcaoTop = await service.getTopRuns('atleta-01', 10, true, 'parcao');

    expect(alphaTop.map((r) => r.playerName)).toEqual(['Erick']);
    expect(parcaoTop.map((r) => r.playerName)).toEqual(['Ana']);
  });

  it('detecta ambiente de preview do Firebase e isola as chaves de ranking da produção', () => {
    expect(isPreviewEnvironment('ruimners-games--preview-ab12cd34.web.app', '')).toBe(true);
    expect(isPreviewEnvironment('localhost', '?preview=1')).toBe(true);
    expect(isPreviewEnvironment('ruimners-games.web.app', '')).toBe(false);
    expect(isPreviewEnvironment('localhost', '')).toBe(false);

    expect(getLeaderboardKey('atleta-01', 'alphaville', true)).toBe('preview__atleta-01');
    expect(getLeaderboardKey('atleta-01', 'parcao', true)).toBe('preview__atleta-01__parcao');
    expect(getLeaderboardKey('atleta-01', 'parcao', false)).toBe('atleta-01__parcao');
  });
});
