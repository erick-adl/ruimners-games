import { describe, expect, it } from 'vitest';
import { getThemeDecorator } from '../../game/themes';
import {
  DEFAULT_THEME,
  loadThemeSettings,
  readThemeFromSearch,
  resolveThemeFromDoc,
} from '../remoteConfig';

describe('remoteConfig (temas sazonais)', () => {
  it('resolve activeTheme do documento Firestore e cai em default para valores desconhecidos', () => {
    expect(resolveThemeFromDoc(null)).toBe(DEFAULT_THEME);
    expect(resolveThemeFromDoc({ activeTheme: 'natal' })).toBe('natal');
    expect(resolveThemeFromDoc({ activeTheme: '  NATAL  ' })).toBe('natal');
    expect(resolveThemeFromDoc({ activeTheme: 'default' })).toBe('default');
    expect(resolveThemeFromDoc({ activeTheme: 'tema_inexistente' })).toBe('default');
  });

  it('mantém compatibilidade com booleano natalMode / christmasMode quando activeTheme não está definido', () => {
    expect(resolveThemeFromDoc({ natalMode: true })).toBe('natal');
    expect(resolveThemeFromDoc({ natalMode: false })).toBe('default');
    expect(resolveThemeFromDoc({ christmasMode: true })).toBe('natal');
    // activeTheme sempre tem prioridade
    expect(resolveThemeFromDoc({ activeTheme: 'default', natalMode: true })).toBe('default');
  });

  it('suporta override rápido pela URL (?theme=natal | ?theme=default)', async () => {
    expect(readThemeFromSearch('?theme=natal')).toBe('natal');
    expect(readThemeFromSearch('?theme=default')).toBe('default');
    expect(readThemeFromSearch('?theme=invalido')).toBeNull();

    const fromUrl = await loadThemeSettings({
      search: '?theme=natal',
      repo: { fetchThemeDoc: async () => ({ activeTheme: 'default' }) },
    });
    expect(fromUrl.activeTheme).toBe('natal');
  });

  it('usa fallback default quando Firestore falha ou documento não existe', async () => {
    const missing = await loadThemeSettings({
      search: '',
      repo: { fetchThemeDoc: async () => null },
    });
    expect(missing.activeTheme).toBe('default');

    const failed = await loadThemeSettings({
      search: '',
      repo: {
        fetchThemeDoc: async () => {
          throw new Error('offline');
        },
      },
    });
    expect(failed.activeTheme).toBe('default');

    const remoteNatal = await loadThemeSettings({
      search: '',
      repo: { fetchThemeDoc: async () => ({ activeTheme: 'natal' }) },
    });
    expect(remoteNatal.activeTheme).toBe('natal');
  });

  it('usa capas distintas para os temas default e natal', () => {
    const def = getThemeDecorator('default');
    const natal = getThemeDecorator('natal');
    expect(def.landingImageUrl).toContain('land_page_default');
    expect(natal.landingImageUrl).toContain('land_page_natal');
    expect(def.landingImageUrl).not.toBe(natal.landingImageUrl);
  });
});
