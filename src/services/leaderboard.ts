import {
  addDoc,
  collection,
  getDocs,
  limit,
  orderBy,
  query,
} from 'firebase/firestore';
import type { RaceStats, TrackId } from '../game/types';
import { db } from './firebase';

/**
 * Detecta automaticamente se o jogo está rodando em um Firebase Hosting Preview Channel
 * (ex.: `ruimners-games--preview-xxxxxx.web.app`) ou forçado via `?preview=1`.
 */
export function isPreviewEnvironment(
  hostname: string = globalThis.window?.location?.hostname ?? '',
  search: string = globalThis.window?.location?.search ?? '',
): boolean {
  if (hostname.includes('--')) {
    return true;
  }
  try {
    const params = new URLSearchParams(search);
    const flag = params.get('preview');
    return flag === '1' || flag === 'true';
  } catch {
    return false;
  }
}

/**
 * Chave de ranking no Firestore por atleta e pista.
 * Mantém 100% dos recordes existentes de Alphaville em `leaderboards/{athleteId}/runs`,
 * separa o Parcão em `leaderboards/{athleteId}__parcao/runs` e isola o ambiente de preview
 * em `preview__...` para que testes nunca poluam o ranking oficial do grupo.
 */
export function getLeaderboardKey(
  athleteId: string,
  trackId: TrackId = 'alphaville',
  isPreview: boolean = isPreviewEnvironment(),
): string {
  const baseKey = trackId === 'alphaville' ? athleteId : `${athleteId}__${trackId}`;
  return isPreview ? `preview__${baseKey}` : baseKey;
}

export interface LeaderboardEntry {
  id: string;
  athleteId: string;
  playerName: string;
  elapsedRealSec: number;
  averagePaceSec: number;
  timeInIdealPercent: number;
  grade: 'S' | 'A' | 'B' | 'C';
  createdAtMs: number;
}

export type NewLeaderboardRecord = Omit<LeaderboardEntry, 'id'>;

export interface LeaderboardRepository {
  fetchTopRuns(athleteId: string, maxItems: number): Promise<LeaderboardEntry[]>;
  insertRun(record: NewLeaderboardRecord): Promise<string>;
}

export interface SaveScoreResult {
  savedEntryId: string;
  topRuns: LeaderboardEntry[];
  rankPosition: number | null; // 1..10 se entrou no Top 10
}

export interface Top10Qualification {
  qualifies: boolean;
  provisionalRank: number | null; // 1..10 quando qualificado
  gapSeconds: number;             // diferença em segundos para bater o 10º lugar (0 se qualificado)
  cutoffSec: number | null;       // tempo do 10º lugar atual (null se houver < 10 tempos)
}

const PLAYER_NAME_STORAGE_KEY = 'ruimners_player_name';
const MAX_STORED_TOP = 10;

/**
 * Compara o tempo concluído com o Top 10 atual do atleta antes de salvar.
 */
export function evaluateTop10Qualification(
  elapsedRealSec: number,
  topRuns: LeaderboardEntry[],
  maxSlots = MAX_STORED_TOP,
): Top10Qualification {
  const sorted = [...topRuns].sort((a, b) => a.elapsedRealSec - b.elapsedRealSec).slice(0, maxSlots);
  const cutoffSec = sorted.length >= maxSlots ? sorted[maxSlots - 1].elapsedRealSec : null;

  let insertIndex = sorted.findIndex((entry) => elapsedRealSec < entry.elapsedRealSec);
  if (insertIndex === -1) {
    insertIndex = sorted.length;
  }

  if (insertIndex < maxSlots) {
    return {
      qualifies: true,
      provisionalRank: insertIndex + 1,
      gapSeconds: 0,
      cutoffSec,
    };
  }

  const gap = Math.max(0.01, Number((elapsedRealSec - (cutoffSec ?? elapsedRealSec)).toFixed(2)));
  return {
    qualifies: false,
    provisionalRank: null,
    gapSeconds: gap,
    cutoffSec,
  };
}

/**
 * Sanitiza e valida o nome/apelido do jogador (2..20 caracteres).
 */
export function sanitizePlayerName(raw: string): string | null {
  const cleaned = raw.replace(/\s+/g, ' ').trim().slice(0, 20);
  if (cleaned.length < 2) return null;
  return cleaned;
}

export function getSavedPlayerName(): string {
  try {
    return globalThis.localStorage?.getItem(PLAYER_NAME_STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setSavedPlayerName(name: string): void {
  try {
    globalThis.localStorage?.setItem(PLAYER_NAME_STORAGE_KEY, name);
  } catch {
    // Ignora falhas de storage em modo privado restrito
  }
}

/**
 * Implementação padrão utilizando Cloud Firestore:
 * subcoleção `leaderboards/{athleteId}/runs` ordenada por `elapsedRealSec asc`.
 */
const firestoreRepository: LeaderboardRepository = {
  async fetchTopRuns(athleteId: string, maxItems: number): Promise<LeaderboardEntry[]> {
    const runsRef = collection(db, 'leaderboards', athleteId, 'runs');
    const q = query(runsRef, orderBy('elapsedRealSec', 'asc'), limit(maxItems));
    const snap = await getDocs(q);

    return snap.docs.map((doc) => {
      const data = doc.data();
      return {
        id: doc.id,
        athleteId: String(data.athleteId ?? athleteId),
        playerName: String(data.playerName ?? 'Corredor'),
        elapsedRealSec: Number(data.elapsedRealSec ?? 0),
        averagePaceSec: Number(data.averagePaceSec ?? 0),
        timeInIdealPercent: Number(data.timeInIdealPercent ?? 0),
        grade: (['S', 'A', 'B', 'C'].includes(data.grade) ? data.grade : 'C') as
          | 'S'
          | 'A'
          | 'B'
          | 'C',
        createdAtMs: Number(data.createdAtMs ?? 0),
      };
    });
  },

  async insertRun(record: NewLeaderboardRecord): Promise<string> {
    const runsRef = collection(db, 'leaderboards', record.athleteId, 'runs');
    const docRef = await addDoc(runsRef, record);
    return docRef.id;
  },
};

export class LeaderboardService {
  private repo: LeaderboardRepository;
  private cache = new Map<string, LeaderboardEntry[]>();

  constructor(repo: LeaderboardRepository = firestoreRepository) {
    this.repo = repo;
  }

  public clearCache(athleteId?: string): void {
    if (athleteId) {
      this.cache.delete(athleteId);
    } else {
      this.cache.clear();
    }
  }

  /**
   * Busca os melhores tempos de um atleta em determinada pista (com cache em memória por sessão).
   */
  public async getTopRuns(
    athleteId: string,
    maxItems = MAX_STORED_TOP,
    forceRefresh = false,
    trackId: TrackId = 'alphaville',
  ): Promise<LeaderboardEntry[]> {
    const key = getLeaderboardKey(athleteId, trackId);
    if (!forceRefresh && this.cache.has(key)) {
      return this.cache.get(key)!.slice(0, maxItems);
    }

    const fetchCount = Math.max(maxItems, MAX_STORED_TOP);
    const entries = await this.repo.fetchTopRuns(key, fetchCount);
    const sorted = [...entries].sort((a, b) => a.elapsedRealSec - b.elapsedRealSec);
    this.cache.set(key, sorted);
    return sorted.slice(0, maxItems);
  }

  /**
   * Salva o resultado de uma corrida concluída no Firestore e retorna o Top 10 atualizado.
   */
  public async saveRun(rawPlayerName: string, stats: RaceStats): Promise<SaveScoreResult> {
    const playerName = sanitizePlayerName(rawPlayerName);
    if (!playerName) {
      throw new Error('Digite um nome ou apelido com pelo menos 2 letras.');
    }

    const trackId: TrackId = stats.trackId ?? 'alphaville';
    const key = getLeaderboardKey(stats.athleteId, trackId);

    const record: NewLeaderboardRecord = {
      athleteId: key,
      playerName,
      elapsedRealSec: Number(stats.elapsedRealSec.toFixed(2)),
      averagePaceSec: Math.round(stats.averagePaceSec ?? stats.targetPaceSec),
      timeInIdealPercent: Math.max(0, Math.min(100, Math.round(stats.timeInIdealPercent))),
      grade: stats.grade ?? 'C',
      createdAtMs: Date.now(),
    };

    const savedEntryId = await this.repo.insertRun(record);
    setSavedPlayerName(playerName);
    this.cache.delete(key);

    const topRuns = await this.getTopRuns(stats.athleteId, MAX_STORED_TOP, true, trackId);
    const idx = topRuns.findIndex((item) => item.id === savedEntryId);
    return {
      savedEntryId,
      topRuns,
      rankPosition: idx >= 0 ? idx + 1 : null,
    };
  }
}

export const leaderboardService = new LeaderboardService();
