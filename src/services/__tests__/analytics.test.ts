import { describe, expect, it } from 'vitest';
import { ATHLETES } from '../../data/athletes';
import type { RaceStats } from '../../game/types';
import {
  buildRaceFinishParams,
  buildRaceGameOverParams,
  buildRaceStartParams,
  trackBoltCollected,
  trackLeaderboardSave,
  trackRaceFinish,
  trackRaceGameOver,
  trackRaceStart,
} from '../analytics';

describe('analytics', () => {
  const padreWalker = ATHLETES.find((a) => a.id === 'atleta-16')!;

  const sampleStats: RaceStats = {
    trackId: 'parcao',
    trackName: 'Parcão de Gravataí',
    athleteId: padreWalker.id,
    athleteName: `${padreWalker.name} (${padreWalker.nickname})`,
    targetPaceSec: padreWalker.targetPaceSecPerKm,
    averagePaceSec: 315,
    distanceKm: 1.0,
    courseDistanceKm: 1.0,
    elapsedRealSec: 61.44,
    timeInIdealPercent: 86,
    strideCount: 165,
    coneHits: 1,
    puddleHits: 0,
    carHits: 0,
    pedestrianHits: 2,
    dogHits: 1,
    totalLaps: 3,
    grade: 'S',
  };

  it('monta corretamente os payloads dos eventos de corrida, chegada e game over', () => {
    expect(buildRaceStartParams(padreWalker, 'natal', false, 'parcao')).toEqual({
      track_id: 'parcao',
      athlete_id: 'atleta-16',
      athlete_name: 'Padre Walker',
      difficulty: 'Médio',
      trait_id: 'turbo_boost',
      theme: 'natal',
      is_retry: 0,
    });

    expect(buildRaceFinishParams(sampleStats, padreWalker, 'natal')).toMatchObject({
      track_id: 'parcao',
      athlete_id: 'atleta-16',
      athlete_name: 'Padre Walker',
      elapsed_sec: 61.4,
      ideal_percent: 86,
      grade: 'S',
      cone_hits: 1,
      pedestrian_hits: 2,
      dog_hits: 1,
    });

    const overStats: RaceStats = {
      ...sampleStats,
      distanceKm: 0.452,
      grade: undefined,
      gameOverReason: 'hit_by_santa',
    };
    expect(buildRaceGameOverParams(overStats, padreWalker, 'natal')).toMatchObject({
      athlete_id: 'atleta-16',
      reason: 'hit_by_santa',
      distance_m: 452,
    });
  });

  it('executa todas as funções de tracking com segurança em ambiente headless/sem analytics', () => {
    expect(() => {
      trackRaceStart(padreWalker, 'default', true);
      trackRaceFinish(sampleStats, padreWalker, 'natal');
      trackRaceGameOver(
        { ...sampleStats, gameOverReason: 'hit_by_car' },
        padreWalker,
        'default',
      );
      trackBoltCollected(padreWalker, 'natal');
      trackLeaderboardSave(padreWalker.id, 1, 58.2);
    }).not.toThrow();
  });
});
