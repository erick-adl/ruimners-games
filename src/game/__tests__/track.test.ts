import { describe, expect, it } from 'vitest';
import {
  createAlphavilleTrack,
  projectPointToTrack,
  resetTrackObstacles,
  sampleTrackAtS,
} from '../track';

describe('track (Alphaville Gravataí)', () => {
  it('gera os 4 setores reais de Alphaville Gravataí com largada em s = 0 e chegada em progress = 1', () => {
    const track = createAlphavilleTrack();
    const startPt = track.points[track.startIndex];
    const finishPt = track.points[track.finishIndex];

    expect(startPt.s).toBeCloseTo(0, 3);
    expect(track.totalLengthPx).toBeGreaterThan(10000);

    const startProj = projectPointToTrack(track, startPt.x, startPt.y);
    expect(startProj.progress).toBeCloseTo(0, 3);
    expect(startProj.isOffRoad).toBe(false);

    const finishProj = projectPointToTrack(track, finishPt.x, finishPt.y);
    expect(finishProj.progress).toBeCloseTo(1, 3);
    expect(finishProj.isOffRoad).toBe(false);

    // Conferir os 4 setores reais ao longo do percurso
    expect(sampleTrackAtS(track.points, track.totalLengthPx * 0.1).sector).toBe('parana_oeste');
    expect(sampleTrackAtS(track.points, track.totalLengthPx * 0.35).sector).toBe('av_alphaville');
    expect(sampleTrackAtS(track.points, track.totalLengthPx * 0.6).sector).toBe('parana_leste');
    expect(sampleTrackAtS(track.points, track.totalLengthPx * 0.85).sector).toBe('sao_paulo');
    expect(sampleTrackAtS(track.points, track.totalLengthPx * 0.85).isPaver).toBe(true);

    // Conferir que o Gazebo RUIMNERS aparece logo depois do campinho de futebol
    const court = track.landmarks.find((lm) => lm.kind === 'sports_court');
    const gazebo = track.landmarks.find((lm) => lm.kind === 'ruimners_gazebo');
    expect(court).toBeDefined();
    expect(gazebo).toBeDefined();
    expect(gazebo!.s).toBeGreaterThan(court!.s);

    // Conferir wind-banners ao longo das laterais e os 3 pontos de manifestantes FORA RUIMNERS
    const windBanners = track.landmarks.filter((lm) => lm.kind === 'ruimners_flag');
    const protesters = track.landmarks.filter((lm) => lm.kind === 'protesters');
    expect(windBanners.length).toBeGreaterThanOrEqual(8);
    expect(protesters).toHaveLength(3);
  });

  it('detecta corretamente quando o corredor sai da pista', () => {
    const track = createAlphavilleTrack();
    const midPt = track.points[Math.floor((track.startIndex + track.finishIndex) / 2)];
    const offRoadOffset = track.roadHalfWidthPx + 45;

    const proj = projectPointToTrack(
      track,
      midPt.x + midPt.nx * offRoadOffset,
      midPt.y + midPt.ny * offRoadOffset,
    );

    expect(proj.isOffRoad).toBe(true);
    expect(proj.lateralOffset).toBeGreaterThan(track.roadHalfWidthPx);
  });

  it('gera cones, poças e carros estacionados sem bloquear o centro da pista e reseta colisões', () => {
    const track = createAlphavilleTrack();
    const cones = track.obstacles.filter((o) => o.kind === 'cone');
    const puddles = track.obstacles.filter((o) => o.kind === 'puddle');
    const cars = track.obstacles.filter((o) => o.kind === 'car');

    expect(cones.length).toBeGreaterThan(5);
    expect(puddles.length).toBeGreaterThan(3);
    expect(cars.length).toBeGreaterThanOrEqual(5);

    // Carros devem estar estacionados encostados na lateral (centro livre!)
    for (const car of cars) {
      expect(Math.abs(car.lateralOffset)).toBeGreaterThan(track.roadHalfWidthPx * 0.6);
    }

    for (const obs of track.obstacles) {
      expect(Math.abs(obs.lateralOffset)).toBeLessThan(track.roadHalfWidthPx);
      obs.hit = true;
    }

    // Deve gerar exatamente 2 power-ups Raio RUIMNERS dentro da pista e resetá-los
    expect(track.powerups).toHaveLength(2);
    for (const powerup of track.powerups) {
      expect(powerup.kind).toBe('ruimners_bolt');
      expect(Math.abs(powerup.lateralOffset)).toBeLessThan(track.roadHalfWidthPx);
      powerup.collected = true;
    }

    resetTrackObstacles(track);
    expect(track.obstacles.every((o) => !o.hit)).toBe(true);
    expect(track.powerups.every((p) => !p.collected)).toBe(true);
  });
});
