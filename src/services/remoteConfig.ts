import { doc, getDoc } from 'firebase/firestore';
import { isValidSeasonTheme, type SeasonTheme } from '../game/themes';
import { db } from './firebase';

export interface ThemeSettings {
  activeTheme: SeasonTheme;
}

export interface RemoteThemeRepository {
  fetchThemeDoc(): Promise<Record<string, unknown> | null>;
}

export const DEFAULT_THEME: SeasonTheme = 'default';

const firestoreThemeRepository: RemoteThemeRepository = {
  async fetchThemeDoc(): Promise<Record<string, unknown> | null> {
    const snap = await getDoc(doc(db, 'config', 'theme'));
    if (!snap.exists()) return null;
    return snap.data() as Record<string, unknown>;
  },
};

/**
 * Resolve o tema a partir do conteúdo do documento `config/theme`.
 * Prioriza `activeTheme` (ex: "natal", "default", futuramente "carnaval"),
 * mas aceita também booleanos legados (`natalMode` / `christmasMode`) por praticidade.
 */
export function resolveThemeFromDoc(data: Record<string, unknown> | null): SeasonTheme {
  if (!data) return DEFAULT_THEME;

  if (typeof data.activeTheme === 'string') {
    const normalized = data.activeTheme.trim().toLowerCase();
    if (isValidSeasonTheme(normalized)) {
      return normalized;
    }
    return DEFAULT_THEME;
  }

  if (typeof data.natalMode === 'boolean') {
    return data.natalMode ? 'natal' : 'default';
  }

  if (typeof data.christmasMode === 'boolean') {
    return data.christmasMode ? 'natal' : 'default';
  }

  return DEFAULT_THEME;
}

/**
 * Lê override opcional da URL (?theme=natal | ?theme=default) para testes rápidos.
 */
export function readThemeFromSearch(search: string): SeasonTheme | null {
  if (!search) return null;
  const params = new URLSearchParams(search);
  const raw = params.get('theme');
  if (!raw) return null;
  const normalized = raw.trim().toLowerCase();
  return isValidSeasonTheme(normalized) ? normalized : null;
}

export interface LoadThemeOptions {
  repo?: RemoteThemeRepository;
  search?: string;
  timeoutMs?: number;
}

/**
 * Carrega o tema ativo do Firestore (`config/theme`) com fallback seguro para `default`.
 */
export async function loadThemeSettings(options: LoadThemeOptions = {}): Promise<ThemeSettings> {
  const search = options.search ?? (typeof window !== 'undefined' ? window.location.search : '');
  const urlOverride = readThemeFromSearch(search);
  if (urlOverride) {
    return { activeTheme: urlOverride };
  }

  const repo = options.repo ?? firestoreThemeRepository;
  const timeoutMs = options.timeoutMs ?? 2500;

  try {
    const data = await Promise.race<Record<string, unknown> | null>([
      repo.fetchThemeDoc(),
      new Promise<null>((resolve) => {
        globalThis.setTimeout(() => resolve(null), timeoutMs);
      }),
    ]);
    return { activeTheme: resolveThemeFromDoc(data) };
  } catch {
    return { activeTheme: DEFAULT_THEME };
  }
}
