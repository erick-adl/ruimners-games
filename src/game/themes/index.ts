import landPageDefault from '../../assets/images/land_page.png';
import windBannerDefault from '../../assets/images/avulso/wind-banner.png';
import { natalThemeDecorator } from './natalDecorator';
import type { ScenarioThemeDecorator, SeasonTheme } from './types';

/**
 * Tema padrão (Alphaville Gravataí limpo, sem enfeites sazonais).
 * Quando uma capa padrão sem tema de Natal for adicionada, basta trocar o import acima.
 */
export const defaultThemeDecorator: ScenarioThemeDecorator = {
  id: 'default',
  label: 'Padrão',
  pageTitle: 'RUIMNERS — Pace Challenge',
  landingImageUrl: landPageDefault,
  windBannerImageUrl: windBannerDefault,
};

/**
 * Registro central de temas sazonais.
 * Para adicionar novos temas no futuro (ex: 'carnaval'), basta registrá-los aqui!
 */
export const THEME_REGISTRY: Record<SeasonTheme, ScenarioThemeDecorator> = {
  default: defaultThemeDecorator,
  natal: natalThemeDecorator,
};

export function isValidSeasonTheme(value: unknown): value is SeasonTheme {
  return typeof value === 'string' && value in THEME_REGISTRY;
}

export function getThemeDecorator(theme: SeasonTheme): ScenarioThemeDecorator {
  return THEME_REGISTRY[theme] ?? THEME_REGISTRY.default;
}

export type { ScenarioThemeDecorator, SeasonTheme };
