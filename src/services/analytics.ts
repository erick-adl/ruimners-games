import { logEvent } from 'firebase/analytics';
import type { Athlete } from '../data/athletes';
import type { SeasonTheme } from '../game/themes';
import type { RaceStats, TrackId } from '../game/types';
import { analyticsPromise } from './firebase';

type AnalyticsParams = Record<string, string | number>;

function sendEvent(name: string, params: AnalyticsParams): void {
  void analyticsPromise
    .then((analytics) => {
      if (!analytics) return;
      logEvent(analytics, name, params);
    })
    .catch(() => {
      // Silencia erros causados por bloqueadores de anúncios ou ambientes sem suporte
    });
}

export function buildRaceStartParams(
  athlete: Athlete,
  theme: SeasonTheme,
  isRetry: boolean,
  trackId: TrackId = 'alphaville',
): AnalyticsParams {
  return {
    track_id: trackId,
    athlete_id: athlete.id,
    athlete_name: athlete.name,
    difficulty: athlete.difficulty,
    trait_id: athlete.traitId,
    theme,
    is_retry: isRetry ? 1 : 0,
  };
}

export function trackRaceStart(
  athlete: Athlete,
  theme: SeasonTheme,
  isRetry: boolean,
  trackId: TrackId = 'alphaville',
): void {
  sendEvent('race_start', buildRaceStartParams(athlete, theme, isRetry, trackId));
}

export function buildRaceFinishParams(
  stats: RaceStats,
  athlete: Athlete,
  theme: SeasonTheme,
): AnalyticsParams {
  return {
    track_id: stats.trackId ?? 'alphaville',
    athlete_id: athlete.id,
    athlete_name: athlete.name,
    difficulty: athlete.difficulty,
    theme,
    elapsed_sec: Math.round(stats.elapsedRealSec * 10) / 10,
    ideal_percent: stats.timeInIdealPercent,
    grade: stats.grade ?? 'C',
    cone_hits: stats.coneHits,
    puddle_hits: stats.puddleHits,
    car_hits: stats.carHits,
    pedestrian_hits: stats.pedestrianHits ?? 0,
    dog_hits: stats.dogHits ?? 0,
  };
}

export function trackRaceFinish(stats: RaceStats, athlete: Athlete, theme: SeasonTheme): void {
  sendEvent('race_finish', buildRaceFinishParams(stats, athlete, theme));
}

export function buildRaceGameOverParams(
  stats: RaceStats,
  athlete: Athlete,
  theme: SeasonTheme,
): AnalyticsParams {
  return {
    track_id: stats.trackId ?? 'alphaville',
    athlete_id: athlete.id,
    athlete_name: athlete.name,
    difficulty: athlete.difficulty,
    theme,
    reason: stats.gameOverReason ?? 'unknown',
    distance_m: Math.round(stats.distanceKm * 1000),
    elapsed_sec: Math.round(stats.elapsedRealSec * 10) / 10,
  };
}

export function trackRaceGameOver(stats: RaceStats, athlete: Athlete, theme: SeasonTheme): void {
  sendEvent('race_game_over', buildRaceGameOverParams(stats, athlete, theme));
}

export function trackBoltCollected(
  athlete: Athlete,
  theme: SeasonTheme,
  trackId: TrackId = 'alphaville',
): void {
  sendEvent('powerup_bolt_collected', {
    track_id: trackId,
    athlete_id: athlete.id,
    athlete_name: athlete.name,
    theme,
    mode: athlete.dashVisual === 'green_eclipse' ? 'green_eclipse' : 'electric',
  });
}

export function trackLeaderboardSave(
  athleteId: string,
  rankPosition: number | null,
  elapsedRealSec: number,
  trackId: TrackId = 'alphaville',
): void {
  sendEvent('leaderboard_score_saved', {
    track_id: trackId,
    athlete_id: athleteId,
    rank_position: rankPosition ?? 0,
    elapsed_sec: Math.round(elapsedRealSec * 10) / 10,
  });
}
