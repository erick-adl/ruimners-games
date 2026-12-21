import {
  doc,
  getDoc,
  onSnapshot,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import type { GameOverReason, PaceZone, RaceStats, TrackId } from '../game/types';
import { db } from './firebase';
import { sanitizePlayerName, setSavedPlayerName } from './leaderboard';

export type DuelRole = 'host' | 'guest';
export type DuelAthleteMode = 'same' | 'free';
export type DuelRoomStatus = 'waiting' | 'countdown' | 'running' | 'finished';
export type DuelPlayerStage = 'waiting' | 'ready' | 'racing' | 'finished' | 'dnf';
export type DuelWinReason = 'finish' | 'opponent_dnf' | 'opponent_left';

export interface DuelRoom {
  code: string;
  trackId: TrackId;
  athleteMode: DuelAthleteMode;
  hostAthleteId: string;
  status: DuelRoomStatus;
  round: number;
  winnerRole: DuelRole | null;
  winnerReason: DuelWinReason | null;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface DuelPlayerState {
  role: DuelRole;
  playerName: string;
  athleteId: string;
  ready: boolean;
  state: DuelPlayerStage;
  round: number;
  x: number;
  y: number;
  headingAngle: number;
  speedMps: number;
  progress: number;
  currentLap: number;
  dashActive: boolean;
  zone: PaceZone;
  elapsedRealSec: number;
  averagePaceSec: number | null;
  timeInIdealPercent: number;
  grade: 'S' | 'A' | 'B' | 'C' | null;
  dnfReason: GameOverReason | null;
  updatedAtMs: number;
}

export interface DuelSnapshot {
  room: DuelRoom | null;
  host: DuelPlayerState | null;
  guest: DuelPlayerState | null;
}

export interface DuelRaceTelemetry {
  x: number;
  y: number;
  headingAngle: number;
  speedMps: number;
  progress: number;
  currentLap: number;
  dashActive: boolean;
  zone: PaceZone;
  elapsedRealSec: number;
}

export interface DuelRepository {
  getRoom(code: string): Promise<DuelRoom | null>;
  setRoom(code: string, room: DuelRoom): Promise<void>;
  patchRoom(code: string, patch: Partial<DuelRoom>): Promise<void>;
  getPlayer(code: string, role: DuelRole): Promise<DuelPlayerState | null>;
  setPlayer(code: string, role: DuelRole, player: DuelPlayerState): Promise<void>;
  patchPlayer(code: string, role: DuelRole, patch: Partial<DuelPlayerState>): Promise<void>;
  subscribeRoom(code: string, cb: (room: DuelRoom | null) => void): () => void;
  subscribePlayer(
    code: string,
    role: DuelRole,
    cb: (player: DuelPlayerState | null) => void,
  ): () => void;
}

const ROOM_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const ROOM_CODE_LENGTH = 5;
const SYNC_INTERVAL_MS = 145;

/**
 * Gera código curto de 5 caracteres sem letras/números ambíguos (sem 0/O/1/I/L).
 */
export function generateRoomCode(rng: () => number = Math.random): string {
  let out = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    const idx = Math.floor(rng() * ROOM_CODE_ALPHABET.length);
    out += ROOM_CODE_ALPHABET[Math.min(ROOM_CODE_ALPHABET.length - 1, Math.max(0, idx))];
  }
  return out;
}

/**
 * Normaliza código digitado pelo usuário para maiúsculas sem espaços e valida o formato.
 */
export function normalizeRoomCode(raw: string): string | null {
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!/^[A-Z2-9]{5}$/.test(cleaned)) {
    return null;
  }
  return cleaned;
}

/**
 * Lê um possível código de convite da URL (`?sala=RN4K7`).
 */
export function readRoomCodeFromUrl(
  search: string = globalThis.window?.location?.search ?? '',
): string | null {
  try {
    const params = new URLSearchParams(search);
    const raw = params.get('sala');
    return raw ? normalizeRoomCode(raw) : null;
  } catch {
    return null;
  }
}

/**
 * Constrói o link direto de convite para compartilhar no WhatsApp.
 */
export function buildRoomInviteUrl(
  code: string,
  origin: string = globalThis.window?.location?.origin ?? 'https://ruimners-games.web.app',
  pathname: string = globalThis.window?.location?.pathname ?? '/',
): string {
  const cleanPath = pathname.endsWith('/') ? pathname : `${pathname}/`;
  return `${origin}${cleanPath}?sala=${encodeURIComponent(code)}`;
}

function makeInitialPlayerState(
  role: DuelRole,
  playerName: string,
  athleteId: string,
  round: number,
  ready = false,
): DuelPlayerState {
  return {
    role,
    playerName,
    athleteId,
    ready,
    state: ready ? 'ready' : 'waiting',
    round,
    x: 0,
    y: 0,
    headingAngle: -Math.PI / 2,
    speedMps: 0,
    progress: 0,
    currentLap: 1,
    dashActive: false,
    zone: 'warmup',
    elapsedRealSec: 0,
    averagePaceSec: null,
    timeInIdealPercent: 0,
    grade: null,
    dnfReason: null,
    updatedAtMs: Date.now(),
  };
}

const firestoreDuelRepository: DuelRepository = {
  async getRoom(code) {
    const snap = await getDoc(doc(db, 'rooms', code));
    return snap.exists() ? (snap.data() as DuelRoom) : null;
  },
  async setRoom(code, room) {
    await setDoc(doc(db, 'rooms', code), room);
  },
  async patchRoom(code, patch) {
    await updateDoc(doc(db, 'rooms', code), patch as Record<string, unknown>);
  },
  async getPlayer(code, role) {
    const snap = await getDoc(doc(db, 'rooms', code, 'players', role));
    return snap.exists() ? (snap.data() as DuelPlayerState) : null;
  },
  async setPlayer(code, role, player) {
    await setDoc(doc(db, 'rooms', code, 'players', role), player);
  },
  async patchPlayer(code, role, patch) {
    await updateDoc(doc(db, 'rooms', code, 'players', role), patch as Record<string, unknown>);
  },
  subscribeRoom(code, cb) {
    const unsub: Unsubscribe = onSnapshot(
      doc(db, 'rooms', code),
      (snap) => cb(snap.exists() ? (snap.data() as DuelRoom) : null),
      () => cb(null),
    );
    return unsub;
  },
  subscribePlayer(code, role, cb) {
    const unsub: Unsubscribe = onSnapshot(
      doc(db, 'rooms', code, 'players', role),
      (snap) => cb(snap.exists() ? (snap.data() as DuelPlayerState) : null),
      () => cb(null),
    );
    return unsub;
  },
};

/**
 * Gerencia o ciclo completo de uma sessão de Duelo 1v1 Ao Vivo (Host ou Guest)
 * sincronizada em tempo real via Cloud Firestore.
 */
export class DuelRoomSession {
  private repo: DuelRepository;
  private code: string | null = null;
  private role: DuelRole | null = null;
  private snapshot: DuelSnapshot = { room: null, host: null, guest: null };
  private unsubscribers: Array<() => void> = [];
  private listeners = new Set<(snap: DuelSnapshot) => void>();
  private lastSyncSentMs = 0;

  constructor(repo: DuelRepository = firestoreDuelRepository) {
    this.repo = repo;
  }

  public getCode(): string | null {
    return this.code;
  }

  public getRole(): DuelRole | null {
    return this.role;
  }

  public getSnapshot(): DuelSnapshot {
    return this.snapshot;
  }

  public getLocalPlayer(): DuelPlayerState | null {
    if (!this.role) return null;
    return this.role === 'host' ? this.snapshot.host : this.snapshot.guest;
  }

  public getOpponentPlayer(): DuelPlayerState | null {
    if (!this.role) return null;
    return this.role === 'host' ? this.snapshot.guest : this.snapshot.host;
  }

  public subscribe(listener: (snap: DuelSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.snapshot);
    return () => {
      this.listeners.delete(listener);
    };
  }

  /**
   * Cria uma nova sala de duelo como Host e gera um código curto único de 5 caracteres.
   */
  public async createRoom(options: {
    rawPlayerName: string;
    athleteId: string;
    trackId: TrackId;
    athleteMode: DuelAthleteMode;
  }): Promise<DuelRoom> {
    const playerName = sanitizePlayerName(options.rawPlayerName);
    if (!playerName) {
      throw new Error('Digite um nome ou apelido com pelo menos 2 letras.');
    }

    this.leave();

    let code = generateRoomCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      const existing = await this.repo.getRoom(code);
      if (!existing) break;
      code = generateRoomCode();
    }

    const now = Date.now();
    const room: DuelRoom = {
      code,
      trackId: options.trackId,
      athleteMode: options.athleteMode,
      hostAthleteId: options.athleteId,
      status: 'waiting',
      round: 1,
      winnerRole: null,
      winnerReason: null,
      createdAtMs: now,
      updatedAtMs: now,
    };

    const hostPlayer = makeInitialPlayerState('host', playerName, options.athleteId, 1, true);

    await this.repo.setRoom(code, room);
    await this.repo.setPlayer(code, 'host', hostPlayer);
    setSavedPlayerName(playerName);

    this.code = code;
    this.role = 'host';
    this.snapshot = { room, host: hostPlayer, guest: null };
    this.attachRealtimeListeners(code);
    this.emit();
    return room;
  }

  /**
   * Entra em uma sala existente pelo código de 5 caracteres como Guest.
   */
  public async joinRoom(options: {
    rawCode: string;
    rawPlayerName: string;
    athleteId: string;
  }): Promise<DuelRoom> {
    const code = normalizeRoomCode(options.rawCode);
    if (!code) {
      throw new Error('Código de sala inválido. Use os 5 caracteres do convite (ex.: RN4K7).');
    }

    const playerName = sanitizePlayerName(options.rawPlayerName);
    if (!playerName) {
      throw new Error('Digite um nome ou apelido com pelo menos 2 letras.');
    }

    const room = await this.repo.getRoom(code);
    if (!room) {
      throw new Error('Sala não encontrada. Confira o código com seu amigo.');
    }
    if (room.status !== 'waiting') {
      throw new Error('Esta corrida já começou ou foi encerrada.');
    }

    const existingGuest = await this.repo.getPlayer(code, 'guest');
    if (existingGuest && Date.now() - existingGuest.updatedAtMs < 20 * 60 * 1000) {
      // Permite reconectar se for o mesmo apelido; bloqueia 3º jogador
      if (existingGuest.playerName.toLowerCase() !== playerName.toLowerCase()) {
        throw new Error('Esta sala já está cheia (2/2 jogadores).');
      }
    }

    this.leave();

    const chosenAthleteId = room.athleteMode === 'same' ? room.hostAthleteId : options.athleteId;
    const guestPlayer = makeInitialPlayerState(
      'guest',
      playerName,
      chosenAthleteId,
      room.round,
      true,
    );
    await this.repo.setPlayer(code, 'guest', guestPlayer);
    setSavedPlayerName(playerName);

    const hostPlayer = await this.repo.getPlayer(code, 'host');

    this.code = code;
    this.role = 'guest';
    this.snapshot = { room, host: hostPlayer, guest: guestPlayer };
    this.attachRealtimeListeners(code);
    this.emit();
    return room;
  }

  /**
   * Host altera o modo de atleta na sala antes da largada (`same` vs `free`).
   */
  public async setAthleteMode(mode: DuelAthleteMode): Promise<void> {
    if (!this.code || this.role !== 'host' || !this.snapshot.room) return;
    if (this.snapshot.room.status !== 'waiting') return;

    await this.repo.patchRoom(this.code, {
      athleteMode: mode,
      updatedAtMs: Date.now(),
    });
    if (mode === 'same' && this.snapshot.guest) {
      await this.repo.patchPlayer(this.code, 'guest', {
        athleteId: this.snapshot.room.hostAthleteId,
        updatedAtMs: Date.now(),
      });
    }
  }

  /**
   * Atualiza o atleta escolhido pelo jogador no lobby (Guest no modo Livre ou Host antes de largar).
   */
  public async updateMyAthlete(athleteId: string): Promise<void> {
    if (!this.code || !this.role || !this.snapshot.room) return;
    if (this.snapshot.room.status !== 'waiting') return;

    const now = Date.now();
    await this.repo.patchPlayer(this.code, this.role, {
      athleteId,
      updatedAtMs: now,
    });

    if (this.role === 'host') {
      await this.repo.patchRoom(this.code, {
        hostAthleteId: athleteId,
        updatedAtMs: now,
      });
      if (this.snapshot.room.athleteMode === 'same' && this.snapshot.guest) {
        await this.repo.patchPlayer(this.code, 'guest', {
          athleteId,
          updatedAtMs: now,
        });
      }
    }
  }

  /**
   * Alterna status de pronto no lobby.
   */
  public async setReady(ready: boolean): Promise<void> {
    if (!this.code || !this.role) return;
    await this.repo.patchPlayer(this.code, this.role, {
      ready,
      state: ready ? 'ready' : 'waiting',
      updatedAtMs: Date.now(),
    });
  }

  /**
   * Host dispara a contagem regressiva sincronizada (3... 2... 1... VAI!).
   */
  public async startCountdown(): Promise<void> {
    if (!this.code || this.role !== 'host' || !this.snapshot.room) return;
    if (!this.snapshot.guest) {
      throw new Error('Aguarde seu amigo entrar na sala para iniciar!');
    }

    const now = Date.now();
    await this.repo.patchRoom(this.code, {
      status: 'countdown',
      winnerRole: null,
      winnerReason: null,
      updatedAtMs: now,
    });
  }

  /**
   * Marca localmente no Firestore que a largada ocorreu (`racing`).
   */
  public async markRacing(): Promise<void> {
    if (!this.code || !this.role || !this.snapshot.room) return;
    const now = Date.now();
    await this.repo.patchPlayer(this.code, this.role, {
      state: 'racing',
      round: this.snapshot.room.round,
      progress: 0,
      currentLap: 1,
      elapsedRealSec: 0,
      dnfReason: null,
      grade: null,
      updatedAtMs: now,
    });
    if (this.role === 'host' && this.snapshot.room.status === 'countdown') {
      await this.repo.patchRoom(this.code, {
        status: 'running',
        updatedAtMs: now,
      });
    }
  }

  /**
   * Envia telemetria do corredor local com throttle (~145ms / ~6.8 Hz) para manter
   * o movimento fluido a 60fps via interpolação respeitando a cota gratuita do Firestore.
   */
  public sendRaceTelemetry(telemetry: DuelRaceTelemetry, force = false): void {
    if (!this.code || !this.role) return;
    const now = Date.now();
    if (!force && now - this.lastSyncSentMs < SYNC_INTERVAL_MS) return;
    this.lastSyncSentMs = now;

    void this.repo
      .patchPlayer(this.code, this.role, {
        state: 'racing',
        x: Math.round(telemetry.x * 10) / 10,
        y: Math.round(telemetry.y * 10) / 10,
        headingAngle: Math.round(telemetry.headingAngle * 1000) / 1000,
        speedMps: Math.round(telemetry.speedMps * 100) / 100,
        progress: Math.round(telemetry.progress * 10000) / 10000,
        currentLap: telemetry.currentLap,
        dashActive: telemetry.dashActive,
        zone: telemetry.zone,
        elapsedRealSec: Number(telemetry.elapsedRealSec.toFixed(2)),
        updatedAtMs: now,
      })
      .catch(() => {
        // Ignora falhas transitórias de rede durante o loop de telemetria
      });
  }

  /**
   * Reporta conclusão do percurso; o primeiro a cruzar a linha vence a sala.
   */
  public async reportFinish(stats: RaceStats): Promise<void> {
    if (!this.code || !this.role || !this.snapshot.room) return;
    const now = Date.now();

    await this.repo.patchPlayer(this.code, this.role, {
      state: 'finished',
      progress: 1,
      speedMps: 0,
      dashActive: false,
      elapsedRealSec: Number(stats.elapsedRealSec.toFixed(2)),
      averagePaceSec: stats.averagePaceSec ? Math.round(stats.averagePaceSec) : null,
      timeInIdealPercent: Math.round(stats.timeInIdealPercent),
      grade: stats.grade ?? 'C',
      updatedAtMs: now,
    });

    if (!this.snapshot.room.winnerRole) {
      await this.repo.patchRoom(this.code, {
        status: 'finished',
        winnerRole: this.role,
        winnerReason: 'finish',
        updatedAtMs: now,
      });
    }
  }

  /**
   * Reporta Game Over (quebrou no pace ou foi atropelado) -> vitória imediata do adversário!
   */
  public async reportDnf(stats: RaceStats): Promise<void> {
    if (!this.code || !this.role || !this.snapshot.room) return;
    const now = Date.now();
    const opponentRole: DuelRole = this.role === 'host' ? 'guest' : 'host';

    await this.repo.patchPlayer(this.code, this.role, {
      state: 'dnf',
      speedMps: 0,
      dashActive: false,
      elapsedRealSec: Number(stats.elapsedRealSec.toFixed(2)),
      averagePaceSec: stats.averagePaceSec ? Math.round(stats.averagePaceSec) : null,
      timeInIdealPercent: Math.round(stats.timeInIdealPercent),
      dnfReason: stats.gameOverReason ?? 'too_slow',
      updatedAtMs: now,
    });

    if (!this.snapshot.room.winnerRole) {
      await this.repo.patchRoom(this.code, {
        status: 'finished',
        winnerRole: opponentRole,
        winnerReason: 'opponent_dnf',
        updatedAtMs: now,
      });
    }
  }

  /**
   * Reporta abandono voluntário do duelo durante a corrida.
   */
  public async forfeitRace(): Promise<void> {
    if (!this.code || !this.role || !this.snapshot.room) return;
    const now = Date.now();
    const opponentRole: DuelRole = this.role === 'host' ? 'guest' : 'host';

    await this.repo.patchPlayer(this.code, this.role, {
      state: 'dnf',
      speedMps: 0,
      dashActive: false,
      updatedAtMs: now,
    });

    if (!this.snapshot.room.winnerRole) {
      await this.repo.patchRoom(this.code, {
        status: 'finished',
        winnerRole: opponentRole,
        winnerReason: 'opponent_left',
        updatedAtMs: now,
      });
    }
  }

  /**
   * Inicia uma Revanche na mesma sala (incrementa `round`, limpa vencedor e volta para contagem!).
   */
  public async requestRematch(): Promise<void> {
    if (!this.code || !this.role || !this.snapshot.room) return;
    const nextRound = this.snapshot.room.round + 1;
    const now = Date.now();

    const resetPatch: Partial<DuelPlayerState> = {
      ready: true,
      state: 'ready',
      round: nextRound,
      x: 0,
      y: 0,
      speedMps: 0,
      progress: 0,
      currentLap: 1,
      dashActive: false,
      zone: 'warmup',
      elapsedRealSec: 0,
      averagePaceSec: null,
      timeInIdealPercent: 0,
      grade: null,
      dnfReason: null,
      updatedAtMs: now,
    };

    await Promise.all([
      this.snapshot.host ? this.repo.patchPlayer(this.code, 'host', resetPatch) : Promise.resolve(),
      this.snapshot.guest
        ? this.repo.patchPlayer(this.code, 'guest', resetPatch)
        : Promise.resolve(),
    ]);

    await this.repo.patchRoom(this.code, {
      status: 'countdown',
      round: nextRound,
      winnerRole: null,
      winnerReason: null,
      updatedAtMs: now,
    });
  }

  public leave(): void {
    for (const unsub of this.unsubscribers) {
      try {
        unsub();
      } catch {
        // ignora erros ao desmontar listeners
      }
    }
    this.unsubscribers = [];
    this.code = null;
    this.role = null;
    this.lastSyncSentMs = 0;
    this.snapshot = { room: null, host: null, guest: null };
    this.emit();
  }

  private attachRealtimeListeners(code: string): void {
    this.unsubscribers.push(
      this.repo.subscribeRoom(code, (room) => {
        this.snapshot = { ...this.snapshot, room };
        this.emit();
      }),
    );
    this.unsubscribers.push(
      this.repo.subscribePlayer(code, 'host', (host) => {
        this.snapshot = { ...this.snapshot, host };
        this.emit();
      }),
    );
    this.unsubscribers.push(
      this.repo.subscribePlayer(code, 'guest', (guest) => {
        this.snapshot = { ...this.snapshot, guest };
        this.emit();
      }),
    );
  }

  private emit(): void {
    for (const listener of this.listeners) {
      listener(this.snapshot);
    }
  }
}
