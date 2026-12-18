import type { TrackPoint } from '../types';

/**
 * Temas sazonais disponíveis no jogo.
 * Para adicionar novos temas no futuro (ex: 'carnaval', 'festa_junina', 'halloween'),
 * basta acrescentar o ID aqui e registrar o decorador em `src/game/themes/index.ts`.
 */
export type SeasonTheme = 'default' | 'natal';

export interface ScenarioThemeDecorator {
  id: SeasonTheme;
  label: string;
  pageTitle: string;
  landingImageUrl: string;
  windBannerImageUrl: string;
  decorateWall?(
    ctx: CanvasRenderingContext2D,
    points: TrackPoint[],
    midOffset: number,
    timeSec: number,
  ): void;
  decorateTree?(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    timeSec: number,
  ): void;
  decorateLamp?(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    timeSec: number,
  ): void;
  decorateCone?(ctx: CanvasRenderingContext2D, x: number, y: number): void;
  decorateGazebo?(ctx: CanvasRenderingContext2D, timeSec: number): void;
  decorateStartFinish?(
    ctx: CanvasRenderingContext2D,
    pt: TrackPoint,
    roadHalfWidth: number,
    isFinish: boolean,
    timeSec: number,
  ): void;
  decorateRunnerHead?(ctx: CanvasRenderingContext2D, timeSec: number): void;
}
