import { ATHLETE_TRAITS, type Athlete } from '../data/athletes';
import { getTrackDefinition, TRACKS, type TrackDefinition } from '../data/tracks';
import { computePaceGaugeGeometry } from '../game/paceDynamics';
import { computeIdealTapIntervalSec, formatClock, formatPace } from '../game/physics';
import { soundManager } from '../game/sound';
import type { HudSnapshot, RaceStats, TrackId } from '../game/types';
import { trackLeaderboardSave } from '../services/analytics';
import {
  evaluateTop10Qualification,
  getSavedPlayerName,
  leaderboardService,
  type LeaderboardEntry,
} from '../services/leaderboard';
import { buildDuelSummary } from '../services/duelSummary';
import {
  buildRoomInviteUrl,
  type DuelAthleteMode,
  type DuelPlayerState,
  type DuelRole,
  type DuelSnapshot,
} from '../services/multiplayer';

export interface ScreenCallbacks {
  onSelectAthlete: (athlete: Athlete) => void;
  onSelectTrack: (track: TrackDefinition) => void;
  onStartRace: () => void;
  onRetryRace: () => void;
  onReturnToMenu: () => void;
  onReturnToTrackSelect: () => void;
  onTogglePause: () => void;
  onCreateDuelRoom: (options: {
    rawPlayerName: string;
    athleteMode: DuelAthleteMode;
  }) => Promise<void>;
  onJoinDuelRoom: (options: { rawCode: string; rawPlayerName: string }) => Promise<void>;
  onDuelChangeAthlete: (athleteId: string) => void;
  onDuelStartMatch: () => Promise<void>;
  onDuelRematch: () => Promise<void>;
  onDuelForfeit: () => void;
  onDuelLeaveRoom: () => void;
}

function getEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Elemento #${id} não encontrado no DOM.`);
  return el as T;
}

export class GameUI {
  private screenLanding = getEl<HTMLElement>('screen-landing');
  private screenSelect = getEl<HTMLElement>('screen-select');
  private screenTrackSelect = getEl<HTMLElement>('screen-track-select');
  private screenDuelEntry = getEl<HTMLElement>('screen-duel-entry');
  private screenDuelLobby = getEl<HTMLElement>('screen-duel-lobby');
  private screenDuelResult = getEl<HTMLElement>('screen-duel-result');
  private hudOverlay = getEl<HTMLElement>('hud-overlay');
  private screenFinish = getEl<HTMLElement>('screen-finish');
  private screenGameOver = getEl<HTMLElement>('screen-gameover');

  private landingLoader = getEl<HTMLElement>('landing-loader');
  private landingLoaderText = getEl<HTMLElement>('landing-loader-text');
  private landingLoaderPct = getEl<HTMLElement>('landing-loader-pct');
  private landingLoaderFill = getEl<HTMLElement>('landing-loader-fill');
  private btnLandingPlay = getEl<HTMLButtonElement>('btn-landing-play');
  private btnBackLanding = getEl<HTMLButtonElement>('btn-back-landing');
  private btnSelectMute = getEl<HTMLButtonElement>('btn-select-mute');
  private selectCounter = getEl<HTMLElement>('select-counter');
  private btnAthletePrev = getEl<HTMLButtonElement>('btn-athlete-prev');
  private btnAthleteNext = getEl<HTMLButtonElement>('btn-athlete-next');
  private athletePortraitBox = getEl<HTMLElement>('athlete-portrait-box');
  private selectPortraitStack = getEl<HTMLElement>('select-portrait-stack');
  private selectBadgeNumber = getEl<HTMLElement>('select-badge-number');
  private selectBadgeDiff = getEl<HTMLElement>('select-badge-diff');
  private selectBadgeSpecial = getEl<HTMLElement>('select-badge-special');
  private athleteDots = getEl<HTMLElement>('athlete-dots');
  private athleteFlipCard = getEl<HTMLElement>('athlete-flip-card');
  private athleteDetails = getEl<HTMLElement>('athlete-details');
  private btnFlipToRanking = getEl<HTMLButtonElement>('btn-flip-to-ranking');
  private btnFlipToDetails = getEl<HTMLButtonElement>('btn-flip-to-details');
  private selectRankingBack = getEl<HTMLElement>('select-ranking-back');
  private selectRankingTabs = getEl<HTMLElement>('select-ranking-tabs');
  private selectRankingTitle = getEl<HTMLElement>('select-ranking-title');
  private selectTop3List = getEl<HTMLElement>('select-top3-list');
  private selectAthleteName = getEl<HTMLElement>('select-athlete-name');
  private selectAthleteNick = getEl<HTMLElement>('select-athlete-nick');
  private selectAthletePace = getEl<HTMLElement>('select-athlete-pace');
  private selectAthleteTolerance = getEl<HTMLElement>('select-athlete-tolerance');
  private selectAthleteDifficulty = getEl<HTMLElement>('select-athlete-difficulty');
  private selectAthleteTrait = getEl<HTMLElement>('select-athlete-trait');
  private selectAthleteDesc = getEl<HTMLElement>('select-athlete-desc');
  private selectAthletePrs = getEl<HTMLElement>('select-athlete-prs');
  private btnChooseTrack = getEl<HTMLButtonElement>('btn-choose-track');
  private btnSelectJoinDuel = getEl<HTMLButtonElement>('btn-select-join-duel');

  // Seleção de Pista
  private btnBackAthlete = getEl<HTMLButtonElement>('btn-back-athlete');
  private btnTrackMute = getEl<HTMLButtonElement>('btn-track-mute');
  private trackCounter = getEl<HTMLElement>('track-counter');
  private trackAthleteSummary = getEl<HTMLElement>('track-athlete-summary');
  private btnTrackPrev = getEl<HTMLButtonElement>('btn-track-prev');
  private btnTrackNext = getEl<HTMLButtonElement>('btn-track-next');
  private trackPortraitBox = getEl<HTMLElement>('track-portrait-box');
  private trackPortraitStack = getEl<HTMLElement>('track-portrait-stack');
  private trackBadgeNumber = getEl<HTMLElement>('track-badge-number');
  private trackBadgeTag = getEl<HTMLElement>('track-badge-tag');
  private trackBadgeNew = getEl<HTMLElement>('track-badge-new');
  private trackDots = getEl<HTMLElement>('track-dots');
  private trackFlipCard = getEl<HTMLElement>('track-flip-card');
  private trackDetails = getEl<HTMLElement>('track-details');
  private btnTrackFlipToRanking = getEl<HTMLButtonElement>('btn-track-flip-to-ranking');
  private btnTrackFlipToDetails = getEl<HTMLButtonElement>('btn-track-flip-to-details');
  private trackRankingKicker = getEl<HTMLElement>('track-ranking-kicker');
  private trackRankingTitle = getEl<HTMLElement>('track-ranking-title');
  private trackTop3List = getEl<HTMLElement>('track-top3-list');
  private selectTrackName = getEl<HTMLElement>('select-track-name');
  private selectTrackSubtitle = getEl<HTMLElement>('select-track-subtitle');
  private selectTrackDistance = getEl<HTMLElement>('select-track-distance');
  private selectTrackFormat = getEl<HTMLElement>('select-track-format');
  private selectTrackChallenge = getEl<HTMLElement>('select-track-challenge');
  private selectTrackFeature = getEl<HTMLElement>('select-track-feature');
  private selectTrackDesc = getEl<HTMLElement>('select-track-desc');
  private selectTrackHighlights = getEl<HTMLElement>('select-track-highlights');
  private btnStartRace = getEl<HTMLButtonElement>('btn-start-race');
  private btnOpenCreateDuel = getEl<HTMLButtonElement>('btn-open-create-duel');
  private btnOpenJoinDuel = getEl<HTMLButtonElement>('btn-open-join-duel');

  // Duelo 1v1 — Entrada (Criar / Entrar)
  private btnDuelEntryBack = getEl<HTMLButtonElement>('btn-duel-entry-back');
  private duelEntryTitle = getEl<HTMLElement>('duel-entry-title');
  private duelEntrySubtitle = getEl<HTMLElement>('duel-entry-subtitle');
  private duelEntryContext = getEl<HTMLElement>('duel-entry-context');
  private duelEntryContextText = getEl<HTMLElement>('duel-entry-context-text');
  private duelEntryForm = getEl<HTMLFormElement>('duel-entry-form');
  private duelCodeField = getEl<HTMLElement>('duel-code-field');
  private duelCodeInput = getEl<HTMLInputElement>('duel-code-input');
  private duelNameInput = getEl<HTMLInputElement>('duel-name-input');
  private duelModeField = getEl<HTMLElement>('duel-mode-field');
  private btnDuelModeSame = getEl<HTMLButtonElement>('btn-duel-mode-same');
  private btnDuelModeFree = getEl<HTMLButtonElement>('btn-duel-mode-free');
  private duelEntryError = getEl<HTMLElement>('duel-entry-error');
  private btnDuelEntrySubmit = getEl<HTMLButtonElement>('btn-duel-entry-submit');

  // Duelo 1v1 — Lobby Ao Vivo
  private btnDuelLobbyLeave = getEl<HTMLButtonElement>('btn-duel-lobby-leave');
  private duelLobbyCode = getEl<HTMLElement>('duel-lobby-code');
  private btnDuelCopyCode = getEl<HTMLButtonElement>('btn-duel-copy-code');
  private btnDuelShareLink = getEl<HTMLButtonElement>('btn-duel-share-link');
  private duelShareFeedback = getEl<HTMLElement>('duel-share-feedback');
  private duelLobbyTrack = getEl<HTMLElement>('duel-lobby-track');
  private duelLobbyMode = getEl<HTMLElement>('duel-lobby-mode');
  private duelCardGuest = getEl<HTMLElement>('duel-card-guest');
  private duelHostName = getEl<HTMLElement>('duel-host-name');
  private duelHostAthlete = getEl<HTMLElement>('duel-host-athlete');
  private duelHostStatus = getEl<HTMLElement>('duel-host-status');
  private duelGuestName = getEl<HTMLElement>('duel-guest-name');
  private duelGuestAthlete = getEl<HTMLElement>('duel-guest-athlete');
  private duelGuestStatus = getEl<HTMLElement>('duel-guest-status');
  private duelFreePicker = getEl<HTMLElement>('duel-free-picker');
  private duelAthleteSelect = getEl<HTMLSelectElement>('duel-athlete-select');
  private duelLobbyStatus = getEl<HTMLElement>('duel-lobby-status');
  private btnDuelStart = getEl<HTMLButtonElement>('btn-duel-start');

  // Duelo 1v1 — Resultado & Revanche
  private duelResultTrack = getEl<HTMLElement>('duel-result-track');
  private duelResultBadge = getEl<HTMLElement>('duel-result-badge');
  private duelResultHeadline = getEl<HTMLElement>('duel-result-headline');
  private duelResultSubtitle = getEl<HTMLElement>('duel-result-subtitle');
  private duelResWinner = getEl<HTMLElement>('duel-res-winner');
  private duelResWinnerName = getEl<HTMLElement>('duel-res-winner-name');
  private duelResWinnerAthlete = getEl<HTMLElement>('duel-res-winner-athlete');
  private duelResWinnerTime = getEl<HTMLElement>('duel-res-winner-time');
  private duelResWinnerMeta = getEl<HTMLElement>('duel-res-winner-meta');
  private duelResLoser = getEl<HTMLElement>('duel-res-loser');
  private duelResLoserTag = getEl<HTMLElement>('duel-res-loser-tag');
  private duelResLoserName = getEl<HTMLElement>('duel-res-loser-name');
  private duelResLoserAthlete = getEl<HTMLElement>('duel-res-loser-athlete');
  private duelResLoserTime = getEl<HTMLElement>('duel-res-loser-time');
  private duelResLoserMeta = getEl<HTMLElement>('duel-res-loser-meta');
  private btnDuelShareResult = getEl<HTMLButtonElement>('btn-duel-share-result');
  private duelResultShareFeedback = getEl<HTMLElement>('duel-result-share-feedback');
  private btnDuelRematch = getEl<HTMLButtonElement>('btn-duel-rematch');
  private btnDuelExit = getEl<HTMLButtonElement>('btn-duel-exit');

  // HUD
  private hudDistance = getEl<HTMLElement>('hud-distance');
  private hudLapBadge = getEl<HTMLElement>('hud-lap-badge');
  private hudClock = getEl<HTMLElement>('hud-clock');
  private hudProgressFill = getEl<HTMLElement>('hud-progress-fill');
  private hudOpponentMarker = getEl<HTMLElement>('hud-opponent-marker');
  private hudDuelPill = getEl<HTMLElement>('hud-duel-pill');
  private hudCountdown = getEl<HTMLElement>('hud-countdown');
  private hudCountdownDigit = getEl<HTMLElement>('hud-countdown-digit');
  private hudPaceValue = getEl<HTMLElement>('hud-pace-value');
  private hudPaceTarget = getEl<HTMLElement>('hud-pace-target');
  private hudCadenceDot = getEl<HTMLElement>('hud-cadence-dot');
  private hudPaceGauge = getEl<HTMLElement>('hud-pace-gauge');
  private hudPaceIdealBand = getEl<HTMLElement>('hud-pace-ideal-band');
  private hudPaceNeedle = getEl<HTMLElement>('hud-pace-needle');
  private hudPaceEvent = getEl<HTMLElement>('hud-pace-event');
  private hudZoneStatus = getEl<HTMLElement>('hud-zone-status');
  private hudHealthPct = getEl<HTMLElement>('hud-health-pct');
  private hudHealthFill = getEl<HTMLElement>('hud-health-fill');
  private hudReadyBanner = getEl<HTMLElement>('hud-ready-banner');
  private hudPauseModal = getEl<HTMLElement>('hud-pause-modal');
  private mobileControls = getEl<HTMLElement>('mobile-controls');

  // Botões HUD / Pausa
  private btnPause = getEl<HTMLButtonElement>('btn-pause');
  private btnHudMute = getEl<HTMLButtonElement>('btn-hud-mute');
  private btnToggleTouch = getEl<HTMLButtonElement>('btn-toggle-touch');
  private btnResume = getEl<HTMLButtonElement>('btn-resume');
  private btnPauseRestart = getEl<HTMLButtonElement>('btn-pause-restart');
  private btnPauseTrack = getEl<HTMLButtonElement>('btn-pause-track');
  private btnPauseMenu = getEl<HTMLButtonElement>('btn-pause-menu');
  private btnPauseForfeit = getEl<HTMLButtonElement>('btn-pause-forfeit');

  // Finish
  private finishAthlete = getEl<HTMLElement>('finish-athlete');
  private finishTrackSubtitle = getEl<HTMLElement>('finish-track-subtitle');
  private finishGrade = getEl<HTMLElement>('finish-grade');
  private finishAvgPace = getEl<HTMLElement>('finish-avg-pace');
  private finishTargetPace = getEl<HTMLElement>('finish-target-pace');
  private finishIdealPct = getEl<HTMLElement>('finish-ideal-pct');
  private finishTime = getEl<HTMLElement>('finish-time');
  private finishStrides = getEl<HTMLElement>('finish-strides');
  private finishObstaclesLabel = getEl<HTMLElement>('finish-obstacles-label');
  private finishObstacles = getEl<HTMLElement>('finish-obstacles');
  private finishSaveForm = getEl<HTMLFormElement>('finish-save-form');
  private finishSaveLabel = getEl<HTMLElement>('finish-save-label');
  private finishSaveRow = getEl<HTMLElement>('finish-save-row');
  private finishPlayerName = getEl<HTMLInputElement>('finish-player-name');
  private btnSaveScore = getEl<HTMLButtonElement>('btn-save-score');
  private finishSaveFeedback = getEl<HTMLElement>('finish-save-feedback');
  private finishRankingTitle = getEl<HTMLElement>('finish-ranking-title');
  private finishTop10List = getEl<HTMLElement>('finish-top10-list');
  private btnFinishRetry = getEl<HTMLButtonElement>('btn-finish-retry');
  private btnFinishTrack = getEl<HTMLButtonElement>('btn-finish-track');
  private btnFinishMenu = getEl<HTMLButtonElement>('btn-finish-menu');

  // Game Over
  private gameoverHeadline = getEl<HTMLElement>('gameover-headline');
  private gameoverReason = getEl<HTMLElement>('gameover-reason');
  private gameoverDistance = getEl<HTMLElement>('gameover-distance');
  private gameoverAvgPace = getEl<HTMLElement>('gameover-avg-pace');
  private gameoverTargetPace = getEl<HTMLElement>('gameover-target-pace');
  private gameoverIdealPct = getEl<HTMLElement>('gameover-ideal-pct');
  private btnGameoverRetry = getEl<HTMLButtonElement>('btn-gameover-retry');
  private btnGameoverTrack = getEl<HTMLButtonElement>('btn-gameover-track');
  private btnGameoverMenu = getEl<HTMLButtonElement>('btn-gameover-menu');

  private athletes: Athlete[];
  private selectedIndex: number;
  private tracks: TrackDefinition[] = TRACKS;
  private selectedTrackIndex = 0;
  private rankingTrackIndex = 0;
  private callbacks: ScreenCallbacks;
  private touchControlsVisible: boolean;
  private lastCadenceKey: string | null = null;
  private swipeStartX: number | null = null;
  private trackSwipeStartX: number | null = null;
  private rankingSwipeStart: { x: number; y: number } | null = null;
  private portraitSlides: HTMLElement[] = [];
  private trackSlides: HTMLElement[] = [];
  private lastFinishedStats: RaceStats | null = null;
  private scoreSavedForCurrentRun = false;
  private selectTop3RequestToken = 0;
  private trackTop3RequestToken = 0;
  private finishTop10RequestToken = 0;
  private duelEntryMode: 'create' | 'join' = 'create';
  private duelEntryReturnTo: 'select' | 'track' = 'track';
  private duelAthleteMode: DuelAthleteMode = 'same';
  private activeLobbyCode = '';
  private pendingInviteCode: string | null = null;
  private lastDuelShareText = '';

  constructor(athletes: Athlete[], initialAthlete: Athlete, callbacks: ScreenCallbacks) {
    this.athletes = athletes;
    const foundIdx = athletes.findIndex((a) => a.id === initialAthlete.id);
    this.selectedIndex = foundIdx >= 0 ? foundIdx : 0;
    this.callbacks = callbacks;

    // Auto-ativa controles mobile se for tela touch/coarse pointer
    this.touchControlsVisible =
      window.matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    this.applyTouchControlsVisibility();

    this.initPortraitStack();
    this.initTrackStack();
    this.initDuelAthleteSelect();
    this.renderCarousel(false);
    this.renderTrackCarousel(false);
    this.syncMuteButtons();
    this.bindButtons();
    this.bindCarouselInteractions();
    this.bindTrackCarouselInteractions();
    this.bindRankingSwipeInteractions();
    this.renderSelectRankingTabs();

    // Se detectar primeiro toque em qualquer lugar, habilita controles mobile automaticamente
    window.addEventListener(
      'touchstart',
      () => {
        if (!this.touchControlsVisible) {
          this.touchControlsVisible = true;
          this.applyTouchControlsVisibility();
        }
      },
      { once: true, passive: true },
    );
  }

  public getMobileControlElements() {
    return {
      joystickZone: getEl<HTMLElement>('joystick-zone'),
      joystickKnob: getEl<HTMLElement>('joystick-knob'),
      strideButton: getEl<HTMLElement>('mobile-stride-btn'),
    };
  }

  private hideAllScreens(): void {
    this.screenLanding.classList.add('hidden');
    this.screenSelect.classList.add('hidden');
    this.screenTrackSelect.classList.add('hidden');
    this.screenDuelEntry.classList.add('hidden');
    this.screenDuelLobby.classList.add('hidden');
    this.screenDuelResult.classList.add('hidden');
    this.hudOverlay.classList.add('hidden');
    this.screenFinish.classList.add('hidden');
    this.screenGameOver.classList.add('hidden');
  }

  public setPendingInviteCode(code: string | null): void {
    this.pendingInviteCode = code;
  }

  public showLandingScreen(): void {
    this.hideAllScreens();
    this.screenLanding.classList.remove('hidden');
  }

  public setLandingLoadingProgress(loaded: number, total: number): void {
    const pct = total <= 0 ? 100 : Math.min(100, Math.round((loaded / total) * 100));
    this.landingLoaderFill.style.width = `${pct}%`;
    this.landingLoaderPct.textContent = `${pct}%`;

    if (total > 0 && loaded < total) {
      this.landingLoaderText.textContent = `Carregando atletas e pistas (${loaded}/${total})...`;
      this.landingLoader.classList.remove('hidden');
      this.btnLandingPlay.classList.add('hidden');
      this.btnLandingPlay.disabled = true;
    } else {
      this.landingLoader.classList.add('hidden');
      this.btnLandingPlay.disabled = false;
      this.btnLandingPlay.classList.remove('hidden');
      this.btnLandingPlay.classList.add('landing-cta-reveal');
    }
  }

  public showSelectScreen(): void {
    this.hideAllScreens();
    this.screenSelect.classList.remove('hidden');
  }

  public showTrackSelectScreen(): void {
    this.hideAllScreens();
    this.screenTrackSelect.classList.remove('hidden');
    this.trackFlipCard.classList.remove('is-flipped');
    this.renderTrackCarousel(false);
  }

  public showDuelEntryScreen(
    mode: 'create' | 'join',
    returnTo: 'select' | 'track' = 'track',
    prefillCode = '',
  ): void {
    this.duelEntryMode = mode;
    this.duelEntryReturnTo = returnTo;
    this.hideAllScreens();
    this.screenDuelEntry.classList.remove('hidden');

    const athlete = this.athletes[this.selectedIndex];
    const track = this.tracks[this.selectedTrackIndex];
    this.duelNameInput.value = this.duelNameInput.value || getSavedPlayerName();
    this.duelEntryError.classList.add('hidden');
    this.duelEntryError.textContent = '';
    this.btnDuelEntrySubmit.disabled = false;

    if (mode === 'create') {
      this.duelEntryTitle.textContent = 'Desafiar Amigo (1v1)';
      this.duelEntrySubtitle.textContent =
        'Crie uma sala e envie o link ou código para correrem ao vivo lado a lado!';
      this.duelEntryContext.classList.remove('hidden');
      this.duelEntryContextText.textContent = `${track.name} • ${athlete.name} (${formatPace(athlete.targetPaceSecPerKm)}/km)`;
      this.duelCodeField.classList.add('hidden');
      this.duelModeField.classList.remove('hidden');
      this.btnDuelEntrySubmit.textContent = 'GERAR SALA 1v1';
    } else {
      this.duelEntryTitle.textContent = 'Entrar em Sala 1v1';
      this.duelEntrySubtitle.textContent =
        'Digite o código de 5 caracteres enviado pelo seu amigo para aceitar o desafio!';
      this.duelEntryContext.classList.add('hidden');
      this.duelCodeField.classList.remove('hidden');
      this.duelModeField.classList.add('hidden');
      if (prefillCode) {
        this.duelCodeInput.value = prefillCode.toUpperCase();
      }
      this.btnDuelEntrySubmit.textContent = 'ENTRAR NA SALA';
    }
  }

  public showDuelLobbyScreen(snap: DuelSnapshot, localRole: DuelRole): void {
    const room = snap.room;
    if (!room) return;
    this.hideAllScreens();
    this.screenDuelLobby.classList.remove('hidden');

    this.activeLobbyCode = room.code;
    this.duelLobbyCode.textContent = room.code;
    const trackDef = getTrackDefinition(room.trackId);
    this.duelLobbyTrack.textContent = `📍 ${trackDef.name} (${trackDef.formatLabel})`;
    this.duelLobbyMode.textContent =
      room.athleteMode === 'same' ? '⚖️ Mesmo Atleta' : '🎭 Atleta Livre';

    const formatAthleteShort = (athleteId: string): string => {
      const a = this.athletes.find((item) => item.id === athleteId);
      return a ? `${a.name} • ${formatPace(a.targetPaceSecPerKm)}/km` : athleteId;
    };

    if (snap.host) {
      this.duelHostName.textContent =
        localRole === 'host' ? `${snap.host.playerName} (Você)` : snap.host.playerName;
      this.duelHostAthlete.textContent = formatAthleteShort(snap.host.athleteId);
      this.duelHostStatus.textContent = '✅ Pronto';
      this.duelHostStatus.className = 'duel-player-card__status duel-player-card__status--ready';
    }

    if (snap.guest) {
      this.duelCardGuest.classList.remove('duel-player-card--waiting');
      this.duelGuestName.textContent =
        localRole === 'guest' ? `${snap.guest.playerName} (Você)` : snap.guest.playerName;
      this.duelGuestAthlete.textContent = formatAthleteShort(snap.guest.athleteId);
      this.duelGuestStatus.textContent = '✅ Pronto';
      this.duelGuestStatus.className = 'duel-player-card__status duel-player-card__status--ready';
    } else {
      this.duelCardGuest.classList.add('duel-player-card--waiting');
      this.duelGuestName.textContent = 'Aguardando...';
      this.duelGuestAthlete.textContent = 'Envie o código ou convite';
      this.duelGuestStatus.textContent = '⏳ Esperando';
      this.duelGuestStatus.className = 'duel-player-card__status';
    }

    // No modo Atleta Livre, permite trocar de atleta direto no lobby
    const localPlayer = localRole === 'host' ? snap.host : snap.guest;
    if (room.athleteMode === 'free' && localPlayer) {
      this.duelFreePicker.classList.remove('hidden');
      this.duelAthleteSelect.value = localPlayer.athleteId;
    } else {
      this.duelFreePicker.classList.add('hidden');
    }

    if (localRole === 'host') {
      this.btnDuelStart.classList.remove('hidden');
      if (snap.guest) {
        this.btnDuelStart.disabled = false;
        this.btnDuelStart.textContent = '🔥 INICIAR DUELO!';
        this.duelLobbyStatus.textContent = `${snap.guest.playerName} entrou na sala! Clique para largarem juntos.`;
      } else {
        this.btnDuelStart.disabled = true;
        this.btnDuelStart.textContent = 'AGUARDANDO AMIGO...';
        this.duelLobbyStatus.textContent = 'Envie o convite acima para seu amigo entrar na sala!';
      }
    } else {
      this.btnDuelStart.classList.add('hidden');
      this.duelLobbyStatus.textContent = `Conectado na sala! Aguardando ${snap.host?.playerName ?? 'o desafiante'} dar a largada...`;
    }
  }

  public showDuelResultScreen(
    snap: DuelSnapshot,
    localRole: DuelRole,
    fallbackLocalStats?: RaceStats,
  ): void {
    const room = snap.room;
    if (!room) return;
    this.hideAllScreens();
    this.screenDuelResult.classList.remove('hidden');

    const trackDef = getTrackDefinition(room.trackId);
    const summary = buildDuelSummary(
      snap,
      localRole,
      trackDef.name,
      globalThis.window?.location?.origin ?? 'https://ruimners-games.web.app',
    );
    this.lastDuelShareText = summary.shareText;
    this.duelResultShareFeedback.classList.add('hidden');

    this.duelResultTrack.textContent = `📍 ${trackDef.name}`;
    this.duelResultBadge.textContent = summary.perspectiveBadge;
    this.duelResultBadge.className = `result-badge ${summary.iWon ? 'result-badge--win' : 'result-badge--loss'}`;
    this.duelResultHeadline.textContent = `🏆 ${summary.headline}`;
    this.duelResultSubtitle.textContent = summary.banterLine;

    const getAthleteName = (athleteId?: string): string => {
      if (!athleteId) return '';
      const a = this.athletes.find((item) => item.id === athleteId);
      return a ? `#${a.number} ${a.name}` : athleteId;
    };

    const fillCard = (
      cardEl: HTMLElement,
      nameEl: HTMLElement,
      athleteEl: HTMLElement,
      timeEl: HTMLElement,
      metaEl: HTMLElement,
      player: DuelPlayerState | null,
      isWinner: boolean,
      fallback?: RaceStats,
    ) => {
      cardEl.classList.toggle('duel-res-card--winner', isWinner);
      nameEl.textContent = player?.playerName ?? 'Corredor';
      athleteEl.textContent = getAthleteName(player?.athleteId ?? fallback?.athleteId);

      const state = player?.state;
      const elapsed = player?.elapsedRealSec ?? fallback?.elapsedRealSec ?? 0;
      const avgPace = player?.averagePaceSec ?? fallback?.averagePaceSec ?? null;
      const idealPct = player?.timeInIdealPercent ?? fallback?.timeInIdealPercent ?? 0;
      const grade = player?.grade ?? fallback?.grade;

      if (state === 'dnf') {
        timeEl.textContent = 'DNF';
        metaEl.textContent = `${Math.round((player?.progress ?? 0) * 100)}% do percurso`;
      } else if (state === 'finished' || (isWinner && room.winnerReason === 'finish')) {
        timeEl.textContent = formatClock(elapsed, 2);
        metaEl.textContent = `${formatPace(avgPace)}/km • ${idealPct}%${grade ? ` • Nota ${grade}` : ''}`;
      } else {
        timeEl.textContent = `${Math.round((player?.progress ?? 0) * 100)}%`;
        metaEl.textContent = elapsed > 0 ? `Tempo: ${formatClock(elapsed, 1)}` : 'Em corrida';
      }
    };

    const winnerFallback = summary.iWon ? fallbackLocalStats : undefined;
    const loserFallback = !summary.iWon ? fallbackLocalStats : undefined;

    this.duelResLoserTag.textContent =
      summary.loserPlayer?.state === 'dnf' ? '💀 DNF' : '🥈 2º LUGAR';

    fillCard(
      this.duelResWinner,
      this.duelResWinnerName,
      this.duelResWinnerAthlete,
      this.duelResWinnerTime,
      this.duelResWinnerMeta,
      summary.winnerPlayer,
      true,
      winnerFallback,
    );
    fillCard(
      this.duelResLoser,
      this.duelResLoserName,
      this.duelResLoserAthlete,
      this.duelResLoserTime,
      this.duelResLoserMeta,
      summary.loserPlayer,
      false,
      loserFallback,
    );

    this.btnDuelRematch.disabled = false;
    this.btnDuelRematch.textContent = '🔥 REVANCHE!';
  }

  public setPauseModalDuelMode(isDuel: boolean): void {
    this.btnPauseRestart.classList.toggle('hidden', isDuel);
    this.btnPauseTrack.classList.toggle('hidden', isDuel);
    this.btnPauseMenu.classList.toggle('hidden', isDuel);
    this.btnPauseForfeit.classList.toggle('hidden', !isDuel);
  }

  public showHud(): void {
    this.hideAllScreens();
    this.hudOverlay.classList.remove('hidden');
    this.hudPauseModal.classList.add('hidden');
  }

  public setPaused(paused: boolean): void {
    this.hudPauseModal.classList.toggle('hidden', !paused);
  }

  public updateHud(snapshot: HudSnapshot): void {
    this.hudDistance.textContent = `${snapshot.distanceKm.toFixed(2)} / ${snapshot.courseDistanceKm.toFixed(2)} km`;
    if (snapshot.totalLaps > 1) {
      this.hudLapBadge.textContent = `VOLTA ${snapshot.currentLap}/${snapshot.totalLaps}`;
      this.hudLapBadge.classList.remove('hidden');
    } else {
      this.hudLapBadge.classList.add('hidden');
    }
    this.hudClock.textContent = formatClock(snapshot.elapsedRealSec, true);
    this.hudProgressFill.style.width = `${Math.round(snapshot.progress * 100)}%`;

    this.hudPaceValue.textContent = formatPace(snapshot.currentPaceSec);
    this.hudPaceTarget.textContent = `${formatPace(snapshot.effectiveTargetPaceSec)} /km`;

    const cadenceKey = `${snapshot.effectiveTargetPaceSec}:${snapshot.impulseMultiplier}:${snapshot.dragMultiplier}`;
    if (this.lastCadenceKey !== cadenceKey) {
      this.lastCadenceKey = cadenceKey;
      const intervalSec = computeIdealTapIntervalSec(
        snapshot.effectiveTargetPaceSec,
        snapshot.impulseMultiplier,
        snapshot.dragMultiplier,
      );
      this.hudCadenceDot.style.setProperty('--cadence-interval', `${intervalSec.toFixed(3)}s`);
    }
    this.hudCadenceDot.classList.toggle('cadence-dot--paused', snapshot.phase === 'paused');

    // Escala global real da barra (8:30 /km na esquerda -> 3:00 /km na direita)
    // com posição + largura dinâmicas da faixa verde e agulha sincronizadas!
    const gauge = computePaceGaugeGeometry(
      snapshot.effectiveTargetPaceSec,
      snapshot.paceToleranceSec,
      snapshot.currentPaceSec,
    );
    this.hudPaceGauge.style.setProperty('--green-start', `${gauge.greenLeftPct.toFixed(2)}%`);
    this.hudPaceGauge.style.setProperty('--green-end', `${gauge.greenRightPct.toFixed(2)}%`);
    this.hudPaceIdealBand.style.left = `${gauge.greenLeftPct.toFixed(2)}%`;
    this.hudPaceIdealBand.style.width = `${gauge.greenWidthPct.toFixed(2)}%`;
    this.hudPaceNeedle.style.left = `${gauge.needlePct.toFixed(2)}%`;

    // Aviso dinâmico de trecho ("Subidinha" / "Progressivo") em atletas Médio/Difícil
    if (snapshot.paceEventLabel && snapshot.paceEventKind) {
      this.hudPaceEvent.textContent = snapshot.paceEventLabel;
      this.hudPaceEvent.className = `pace-event-banner pace-event-banner--${snapshot.paceEventKind}`;
    } else {
      this.hudPaceEvent.className = 'pace-event-banner hidden';
    }

    // Badge da zona (destaque neon especial durante o dash — ou modo NITRO no Padre Walker!)
    if (snapshot.dashActive) {
      if (snapshot.dashVisual === 'green_eclipse') {
        this.hudZoneStatus.className = 'zone-pill zone-pill--nitro';
        this.hudZoneStatus.textContent = '🏎️ NITRO!';
      } else {
        this.hudZoneStatus.className = 'zone-pill zone-pill--dash';
        this.hudZoneStatus.textContent = '⚡ TURBO!';
      }
    } else {
      this.hudZoneStatus.className = `zone-pill zone-pill--${snapshot.zone}`;
      if (snapshot.zone === 'warmup') {
        const rem = Math.ceil(snapshot.warmupRemainingSec);
        this.hudZoneStatus.textContent =
          snapshot.phase === 'ready' ? 'LARGADA' : `AQUECENDO (${rem}s)`;
      } else if (snapshot.zone === 'ideal') {
        this.hudZoneStatus.textContent = 'NO PACE!';
      } else if (snapshot.zone === 'too_fast') {
        this.hudZoneStatus.textContent = 'SEGURA! RÁPIDO';
      } else {
        this.hudZoneStatus.textContent = 'ACELERA!';
      }
    }

    // Barra de fôlego / ritmo
    const roundedHealth = Math.round(snapshot.health);
    this.hudHealthPct.textContent = `${roundedHealth}%`;
    this.hudHealthFill.style.width = `${roundedHealth}%`;
    if (roundedHealth > 55) {
      this.hudHealthFill.style.backgroundColor = '#22c55e';
    } else if (roundedHealth > 28) {
      this.hudHealthFill.style.backgroundColor = '#f59e0b';
    } else {
      this.hudHealthFill.style.backgroundColor = '#ef4444';
    }

    // Banner inicial só aparece na fase "ready" (solo)
    this.hudReadyBanner.classList.toggle('hidden', snapshot.phase !== 'ready');

    // Elementos de HUD exclusivos do Duelo 1v1 Ao Vivo
    if (snapshot.duel) {
      this.hudOpponentMarker.classList.remove('hidden');
      this.hudOpponentMarker.style.left = `${Math.round(snapshot.duel.opponentProgress * 100)}%`;

      if (snapshot.phase === 'countdown') {
        this.hudCountdown.classList.remove('hidden');
        this.hudCountdownDigit.textContent = String(
          Math.max(1, Math.ceil(snapshot.duel.countdownRemainingSec)),
        );
        this.hudDuelPill.classList.add('hidden');
      } else {
        this.hudCountdown.classList.add('hidden');
        this.hudDuelPill.classList.remove('hidden');
        const gapAbs = Math.abs(snapshot.duel.gapMeters);
        if (snapshot.duel.isLeading) {
          this.hudDuelPill.className = 'hud-duel-pill';
          this.hudDuelPill.textContent = `🏆 1º (+${gapAbs}m) vs ${snapshot.duel.opponentName}`;
        } else {
          this.hudDuelPill.className = 'hud-duel-pill hud-duel-pill--behind';
          this.hudDuelPill.textContent = `⚡ 2º (-${gapAbs}m) vs ${snapshot.duel.opponentName}`;
        }
      }
    } else {
      this.hudOpponentMarker.classList.add('hidden');
      this.hudDuelPill.classList.add('hidden');
      this.hudCountdown.classList.add('hidden');
    }
  }

  public showFinishScreen(stats: RaceStats): void {
    this.hudOverlay.classList.add('hidden');
    this.screenFinish.classList.remove('hidden');

    this.lastFinishedStats = stats;
    this.scoreSavedForCurrentRun = false;

    const trackDef = getTrackDefinition(stats.trackId);
    this.finishAthlete.textContent = stats.athleteName;
    this.finishTrackSubtitle.textContent =
      stats.totalLaps > 1
        ? `Você completou as ${stats.totalLaps} voltas no ${trackDef.name}!`
        : `Você completou o percurso de ${trackDef.name}!`;
    this.finishGrade.textContent = stats.grade ?? 'A';
    this.finishAvgPace.textContent = `${formatPace(stats.averagePaceSec)} /km`;
    this.finishTargetPace.textContent = `${formatPace(stats.targetPaceSec)} /km`;
    this.finishIdealPct.textContent = `${stats.timeInIdealPercent}%`;
    this.finishTime.textContent = formatClock(stats.elapsedRealSec, 2);
    this.finishStrides.textContent = String(stats.strideCount);
    if (stats.trackId === 'parcao') {
      this.finishObstaclesLabel.textContent = 'Corredores / Pets / Poças';
      this.finishObstacles.textContent = `${stats.pedestrianHits} / ${stats.dogHits} / ${stats.puddleHits}`;
    } else {
      this.finishObstaclesLabel.textContent = 'Cones / Poças / Carros';
      this.finishObstacles.textContent = `${stats.coneHits} / ${stats.puddleHits} / ${stats.carHits}`;
    }

    // Resetar área de salvar enquanto verifica se o tempo entrou no Top 10
    this.finishPlayerName.value = getSavedPlayerName();
    this.finishPlayerName.disabled = false;
    this.btnSaveScore.disabled = false;
    this.btnSaveScore.textContent = 'Salvar';
    this.finishSaveLabel.textContent = 'Verificando sua posição no Top 10...';
    this.finishSaveRow.classList.add('hidden');
    this.finishSaveFeedback.className = 'save-score-feedback hidden';
    this.finishSaveFeedback.textContent = '';

    const athleteObj = this.athletes.find((a) => a.id === stats.athleteId);
    const shortName = athleteObj ? athleteObj.name : stats.athleteName;
    this.finishRankingTitle.textContent = `🏆 Top 10 — ${shortName} (${trackDef.shortName})`;
    void this.loadFinishTop10(stats, null);
  }

  public showGameOverScreen(stats: RaceStats): void {
    this.hudOverlay.classList.add('hidden');
    this.screenGameOver.classList.remove('hidden');

    if (stats.gameOverReason === 'hit_by_santa') {
      this.gameoverHeadline.textContent = 'Atropelado pelo Papai Noel! 🎅';
      this.gameoverReason.textContent =
        'Ho-ho-ops! O trenó das renas passou voando baixo na pista — da próxima vez abre passagem pro bom velhinho!';
    } else if (stats.gameOverReason === 'hit_by_car') {
      this.gameoverHeadline.textContent = 'Atingido pelo Trânsito!';
      this.gameoverReason.textContent =
        'Faltou olhar pelo retrovisor! Um carro vindo por trás te pegou na pista — fique ligado no alerta ⚠️ CARRO na parte de baixo da tela.';
    } else if (stats.gameOverReason === 'too_fast') {
      this.gameoverHeadline.textContent = 'Quebrou no Pace!';
      this.gameoverReason.textContent =
        'Foi com muita sede ao pote! Correu rápido demais para o ritmo do atleta e o fôlego acabou.';
    } else {
      this.gameoverHeadline.textContent = 'Perdeu o Pelotão!';
      this.gameoverReason.textContent =
        'O pace caiu abaixo da faixa ideal por tempo demais. Mantenha a cadência constante!';
    }

    this.gameoverDistance.textContent = `${stats.distanceKm.toFixed(2)} / ${stats.courseDistanceKm.toFixed(2)} km`;
    this.gameoverAvgPace.textContent = `${formatPace(stats.averagePaceSec)} /km`;
    this.gameoverTargetPace.textContent = `${formatPace(stats.targetPaceSec)} /km`;
    this.gameoverIdealPct.textContent = `${stats.timeInIdealPercent}%`;
  }

  /**
   * Pré-monta todas as camadas de retrato no DOM uma única vez para que
   * a troca de atleta no carrossel seja instantânea (zero redecodificação no mobile).
   */
  private initPortraitStack(): void {
    this.selectPortraitStack.innerHTML = '';
    this.portraitSlides = this.athletes.map((athlete) => {
      const slide = document.createElement('div');
      slide.className = 'portrait-slide';

      if (athlete.portraitUrl) {
        const img = document.createElement('img');
        img.className = 'athlete-portrait__img';
        img.src = athlete.portraitUrl;
        img.alt = `${athlete.name} — ${athlete.nickname}`;
        img.decoding = 'async';
        img.loading = 'eager';
        slide.appendChild(img);
      } else {
        const placeholder = document.createElement('div');
        placeholder.className = 'athlete-placeholder';
        placeholder.style.setProperty('--athlete-color', athlete.jerseyColor);
        placeholder.innerHTML = `
          <span class="athlete-placeholder__num">#${athlete.number}</span>
          <span class="athlete-placeholder__icon" aria-hidden="true">🏃</span>
          <span class="athlete-placeholder__tag">Foto em breve</span>
        `;
        slide.appendChild(placeholder);
      }

      this.selectPortraitStack.appendChild(slide);
      return slide;
    });
  }

  private selectAthleteAt(index: number, animate = true): void {
    const count = this.athletes.length;
    if (count === 0) return;
    this.selectedIndex = ((index % count) + count) % count;
    const athlete = this.athletes[this.selectedIndex];
    // Ao trocar de atleta, retorna o cartão 3D para a face frontal (dados)
    this.athleteFlipCard.classList.remove('is-flipped');
    this.callbacks.onSelectAthlete(athlete);
    this.renderCarousel(animate);
  }

  private renderCarousel(animate: boolean): void {
    const athlete = this.athletes[this.selectedIndex];
    if (!athlete) return;

    this.selectCounter.textContent = `ATLETA ${this.selectedIndex + 1} / ${this.athletes.length}`;

    // Borda e destaque sutis na cor da camisa (ou moldura dourada lendária para personagens especiais!)
    const isSpecial = Boolean(athlete.isSpecial);
    this.athletePortraitBox.style.setProperty('--athlete-color', athlete.jerseyColor);
    this.athletePortraitBox.classList.toggle('athlete-portrait-box--special', isSpecial);
    this.selectBadgeSpecial.classList.toggle('hidden', !isSpecial);

    // Apenas alterna a camada já decodificada no DOM (troca instantânea em 1 frame)
    this.portraitSlides.forEach((slide, idx) => {
      slide.classList.toggle('portrait-slide--active', idx === this.selectedIndex);
    });

    this.selectBadgeNumber.textContent = `#${athlete.number}`;
    this.selectBadgeNumber.style.borderColor = isSpecial ? '#fbbf24' : athlete.jerseyColor;
    this.selectBadgeDiff.textContent = athlete.difficulty;

    this.selectAthleteName.textContent = athlete.name;
    this.selectRankingTitle.textContent = `🏆 Top 3 — ${athlete.name}`;
    this.selectAthleteNick.textContent = athlete.nickname;
    this.selectAthletePace.textContent = `${formatPace(athlete.targetPaceSecPerKm)} /km`;
    this.selectAthleteTolerance.textContent = `±${athlete.paceToleranceSec}s`;
    this.selectAthleteDifficulty.textContent = athlete.difficulty;

    const trait = ATHLETE_TRAITS[athlete.traitId];
    this.selectAthleteTrait.innerHTML = `
      <span class="athlete-trait-pill__title">${trait.icon} ${trait.label}</span>
      <span class="athlete-trait-pill__desc">${trait.summary}</span>
    `;

    this.selectAthleteDesc.textContent = athlete.description;

    this.selectAthletePrs.innerHTML = '';
    for (const pr of athlete.stravaHighlights) {
      const chip = document.createElement('span');
      chip.className = 'pr-chip';
      chip.textContent = `🏅 ${pr}`;
      this.selectAthletePrs.appendChild(chip);
    }

    if (animate) {
      this.athleteDetails.classList.remove('carousel-swap');
      void this.athleteDetails.offsetWidth;
      this.athleteDetails.classList.add('carousel-swap');
    }

    // Renderizar bolinhas de paginação
    this.athleteDots.innerHTML = '';
    this.athletes.forEach((item, idx) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = `carousel-dot${idx === this.selectedIndex ? ' carousel-dot--active' : ''}${item.isSpecial ? ' carousel-dot--special' : ''}`;
      dot.setAttribute('role', 'tab');
      dot.setAttribute('aria-selected', String(idx === this.selectedIndex));
      dot.setAttribute('aria-label', `Ver ${item.name}`);
      dot.addEventListener('click', () => {
        if (idx !== this.selectedIndex) {
          this.selectAthleteAt(idx, true);
        }
      });
      this.athleteDots.appendChild(dot);
    });
  }

  private bindCarouselInteractions(): void {
    this.btnAthletePrev.addEventListener('click', () => {
      this.selectAthleteAt(this.selectedIndex - 1, true);
    });
    this.btnAthleteNext.addEventListener('click', () => {
      this.selectAthleteAt(this.selectedIndex + 1, true);
    });

    // Swipe horizontal no retrato (mobile/touch e arrasto de mouse)
    this.athletePortraitBox.addEventListener('pointerdown', (e) => {
      this.swipeStartX = e.clientX;
    });
    this.athletePortraitBox.addEventListener('pointerup', (e) => {
      if (this.swipeStartX === null) return;
      const dx = e.clientX - this.swipeStartX;
      this.swipeStartX = null;
      if (Math.abs(dx) >= 36) {
        if (dx < 0) {
          this.selectAthleteAt(this.selectedIndex + 1, true);
        } else {
          this.selectAthleteAt(this.selectedIndex - 1, true);
        }
      }
    });
    this.athletePortraitBox.addEventListener('pointercancel', () => {
      this.swipeStartX = null;
    });

    // Setas do teclado (ou A/D) quando a tela de escolha estiver aberta
    window.addEventListener('keydown', (e) => {
      if (this.screenSelect.classList.contains('hidden')) return;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        this.selectAthleteAt(this.selectedIndex + 1, true);
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        this.selectAthleteAt(this.selectedIndex - 1, true);
      }
    });
  }

  private bindButtons(): void {
    this.btnLandingPlay.addEventListener('click', () => {
      soundManager.unlock();
      if (this.pendingInviteCode) {
        const code = this.pendingInviteCode;
        this.pendingInviteCode = null;
        this.showDuelEntryScreen('join', 'select', code);
        return;
      }
      this.showSelectScreen();
    });
    this.btnBackLanding.addEventListener('click', () => this.showLandingScreen());
    this.btnChooseTrack.addEventListener('click', () => {
      soundManager.unlock();
      this.showTrackSelectScreen();
    });
    this.btnSelectJoinDuel.addEventListener('click', () => {
      soundManager.unlock();
      this.showDuelEntryScreen('join', 'select');
    });
    this.btnBackAthlete.addEventListener('click', () => this.showSelectScreen());
    this.btnStartRace.addEventListener('click', () => {
      soundManager.unlock();
      this.setPauseModalDuelMode(false);
      this.callbacks.onStartRace();
    });
    this.btnOpenCreateDuel.addEventListener('click', () => {
      soundManager.unlock();
      this.showDuelEntryScreen('create', 'track');
    });
    this.btnOpenJoinDuel.addEventListener('click', () => {
      soundManager.unlock();
      this.showDuelEntryScreen('join', 'track');
    });

    // Duelo 1v1 — Formulário Criar / Entrar
    this.btnDuelEntryBack.addEventListener('click', () => {
      if (this.duelEntryReturnTo === 'track') {
        this.showTrackSelectScreen();
      } else {
        this.showSelectScreen();
      }
    });

    this.btnDuelModeSame.addEventListener('click', () => {
      this.duelAthleteMode = 'same';
      this.btnDuelModeSame.classList.add('duel-mode-btn--active');
      this.btnDuelModeFree.classList.remove('duel-mode-btn--active');
    });
    this.btnDuelModeFree.addEventListener('click', () => {
      this.duelAthleteMode = 'free';
      this.btnDuelModeFree.classList.add('duel-mode-btn--active');
      this.btnDuelModeSame.classList.remove('duel-mode-btn--active');
    });

    this.duelEntryForm.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.handleDuelEntrySubmit();
    });

    // Duelo 1v1 — Lobby Ao Vivo
    this.btnDuelLobbyLeave.addEventListener('click', () => {
      this.callbacks.onDuelLeaveRoom();
    });
    this.btnDuelCopyCode.addEventListener('click', () => {
      void this.copyTextWithFeedback(this.activeLobbyCode, `Código ${this.activeLobbyCode} copiado!`);
    });
    this.btnDuelShareLink.addEventListener('click', () => {
      void this.shareDuelInviteLink(this.activeLobbyCode);
    });
    this.duelAthleteSelect.addEventListener('change', () => {
      this.callbacks.onDuelChangeAthlete(this.duelAthleteSelect.value);
    });
    this.btnDuelStart.addEventListener('click', () => {
      soundManager.unlock();
      this.btnDuelStart.disabled = true;
      this.btnDuelStart.textContent = 'INICIANDO...';
      void this.callbacks.onDuelStartMatch().catch((err) => {
        this.btnDuelStart.disabled = false;
        this.btnDuelStart.textContent = '🔥 INICIAR DUELO!';
        this.duelLobbyStatus.textContent =
          err instanceof Error ? err.message : 'Não foi possível iniciar o duelo.';
      });
    });

    // Duelo 1v1 — Pausa / Abandono / Resultado / Revanche
    this.btnPauseForfeit.addEventListener('click', () => {
      this.callbacks.onDuelForfeit();
    });
    this.btnDuelShareResult.addEventListener('click', () => {
      void this.shareDuelResultText();
    });
    this.btnDuelRematch.addEventListener('click', () => {
      soundManager.unlock();
      this.btnDuelRematch.disabled = true;
      this.btnDuelRematch.textContent = 'PREPARANDO REVANCHE...';
      void this.callbacks.onDuelRematch().catch(() => {
        this.btnDuelRematch.disabled = false;
        this.btnDuelRematch.textContent = '🔥 REVANCHE!';
      });
    });
    this.btnDuelExit.addEventListener('click', () => {
      this.callbacks.onDuelLeaveRoom();
    });

    const handleMuteClick = () => {
      soundManager.unlock();
      soundManager.toggleMute();
      this.syncMuteButtons();
    };
    this.btnSelectMute.addEventListener('click', handleMuteClick);
    this.btnTrackMute.addEventListener('click', handleMuteClick);
    this.btnHudMute.addEventListener('click', handleMuteClick);

    // Giro 3D do cartão de atleta (Frente: Dados <-> Verso: Top 3 Melhores Tempos por Pista)
    this.btnFlipToRanking.addEventListener('click', () => {
      this.athleteFlipCard.classList.add('is-flipped');
      this.rankingTrackIndex = this.selectedTrackIndex;
      this.renderSelectRankingTabs();
      const athlete = this.athletes[this.selectedIndex];
      const track = this.tracks[this.rankingTrackIndex];
      if (athlete && track) {
        void this.loadSelectTop3(athlete.id, track.id);
        // Pré-aquece as demais pistas no cache em background para o swipe ser instantâneo
        for (const other of this.tracks) {
          if (other.id !== track.id) {
            void leaderboardService.getTopRuns(athlete.id, 3, false, other.id).catch(() => {});
          }
        }
      }
    });
    this.btnFlipToDetails.addEventListener('click', () => {
      this.athleteFlipCard.classList.remove('is-flipped');
    });

    // Giro 3D do cartão de pista (Frente: Dados da Pista <-> Verso: Top 3 do Atleta na Pista)
    this.btnTrackFlipToRanking.addEventListener('click', () => {
      this.trackFlipCard.classList.add('is-flipped');
      const athlete = this.athletes[this.selectedIndex];
      const track = this.tracks[this.selectedTrackIndex];
      if (athlete && track) {
        void this.loadTrackTop3(athlete.id, track.id);
      }
    });
    this.btnTrackFlipToDetails.addEventListener('click', () => {
      this.trackFlipCard.classList.remove('is-flipped');
    });

    // Salvar tempo no ranking Firestore ao concluir corrida
    this.finishSaveForm.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.handleSaveFinishScore();
    });

    this.btnPause.addEventListener('click', () => this.callbacks.onTogglePause());
    this.btnResume.addEventListener('click', () => this.callbacks.onTogglePause());
    this.btnPauseRestart.addEventListener('click', () => this.callbacks.onRetryRace());
    this.btnPauseTrack.addEventListener('click', () => this.callbacks.onReturnToTrackSelect());
    this.btnPauseMenu.addEventListener('click', () => this.callbacks.onReturnToMenu());
    this.btnFinishRetry.addEventListener('click', () => this.callbacks.onRetryRace());
    this.btnFinishTrack.addEventListener('click', () => this.callbacks.onReturnToTrackSelect());
    this.btnFinishMenu.addEventListener('click', () => this.callbacks.onReturnToMenu());
    this.btnGameoverRetry.addEventListener('click', () => this.callbacks.onRetryRace());
    this.btnGameoverTrack.addEventListener('click', () => this.callbacks.onReturnToTrackSelect());
    this.btnGameoverMenu.addEventListener('click', () => this.callbacks.onReturnToMenu());

    this.btnToggleTouch.addEventListener('click', () => {
      this.touchControlsVisible = !this.touchControlsVisible;
      this.applyTouchControlsVisibility();
    });
  }

  private applyTouchControlsVisibility(): void {
    this.mobileControls.classList.toggle('hidden', !this.touchControlsVisible);
    this.btnToggleTouch.textContent = this.touchControlsVisible ? '📱 Touch: ON' : '📱 Touch: OFF';
  }

  private initDuelAthleteSelect(): void {
    this.duelAthleteSelect.innerHTML = '';
    for (const athlete of this.athletes) {
      const opt = document.createElement('option');
      opt.value = athlete.id;
      opt.textContent = `#${athlete.number} ${athlete.name} (${formatPace(athlete.targetPaceSecPerKm)}/km • ${athlete.difficulty})`;
      this.duelAthleteSelect.appendChild(opt);
    }
  }

  private async handleDuelEntrySubmit(): Promise<void> {
    this.duelEntryError.classList.add('hidden');
    this.btnDuelEntrySubmit.disabled = true;
    const prevLabel = this.btnDuelEntrySubmit.textContent;
    this.btnDuelEntrySubmit.textContent =
      this.duelEntryMode === 'create' ? 'CRIANDO SALA...' : 'ENTRANDO...';

    try {
      if (this.duelEntryMode === 'create') {
        await this.callbacks.onCreateDuelRoom({
          rawPlayerName: this.duelNameInput.value,
          athleteMode: this.duelAthleteMode,
        });
      } else {
        await this.callbacks.onJoinDuelRoom({
          rawCode: this.duelCodeInput.value,
          rawPlayerName: this.duelNameInput.value,
        });
      }
    } catch (err) {
      this.duelEntryError.textContent =
        err instanceof Error ? err.message : 'Não foi possível conectar à sala.';
      this.duelEntryError.classList.remove('hidden');
      this.btnDuelEntrySubmit.disabled = false;
      this.btnDuelEntrySubmit.textContent = prevLabel;
    }
  }

  private async copyTextWithFeedback(text: string, message: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback silencioso
    }
    this.duelShareFeedback.textContent = `✔ ${message}`;
    this.duelShareFeedback.classList.remove('hidden');
    window.setTimeout(() => {
      this.duelShareFeedback.classList.add('hidden');
    }, 2600);
  }

  private async shareDuelInviteLink(code: string): Promise<void> {
    const inviteUrl = buildRoomInviteUrl(code);
    const shareText = `⚔️ Bora um duelo ao vivo no RUIMNERS Web Game! Entre na sala ${code}:`;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'RUIMNERS — Desafio 1v1 Ao Vivo',
          text: shareText,
          url: inviteUrl,
        });
        return;
      } catch {
        // Se o usuário cancelar ou falhar, cai no fallback de copiar o link
      }
    }
    await this.copyTextWithFeedback(inviteUrl, 'Link de convite copiado! Cole no WhatsApp.');
  }

  private async shareDuelResultText(): Promise<void> {
    if (!this.lastDuelShareText) return;
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'RUIMNERS — Resultado do Duelo 1v1',
          text: this.lastDuelShareText,
        });
        return;
      } catch {
        // Fallback para copiar texto caso cancele ou não suporte
      }
    }
    try {
      await navigator.clipboard.writeText(this.lastDuelShareText);
    } catch {
      // Ignora erro de permissão de clipboard
    }
    this.duelResultShareFeedback.textContent = '✔ Placar copiado! Agora é só colar no grupo 😄';
    this.duelResultShareFeedback.classList.remove('hidden');
    window.setTimeout(() => {
      this.duelResultShareFeedback.classList.add('hidden');
    }, 2800);
  }

  private syncMuteButtons(): void {
    const label = soundManager.isMuted() ? '🔇 Mudo' : '🔊 Som';
    this.btnSelectMute.textContent = label;
    this.btnTrackMute.textContent = label;
    this.btnHudMute.textContent = label;
  }

  private initTrackStack(): void {
    this.trackPortraitStack.innerHTML = '';
    this.trackSlides = this.tracks.map((track) => {
      const slide = document.createElement('div');
      slide.className = 'portrait-slide';

      const img = document.createElement('img');
      img.className = 'athlete-portrait__img';
      img.src = track.cardImageUrl;
      img.alt = `${track.name} — ${track.subtitle}`;
      img.decoding = 'async';
      img.loading = 'eager';
      slide.appendChild(img);

      this.trackPortraitStack.appendChild(slide);
      return slide;
    });
  }

  private selectTrackAt(index: number, animate = true): void {
    const count = this.tracks.length;
    if (count === 0) return;
    this.selectedTrackIndex = ((index % count) + count) % count;
    const track = this.tracks[this.selectedTrackIndex];
    this.trackFlipCard.classList.remove('is-flipped');
    this.callbacks.onSelectTrack(track);
    this.renderTrackCarousel(animate);
  }

  private renderTrackCarousel(animate: boolean): void {
    const track = this.tracks[this.selectedTrackIndex];
    const athlete = this.athletes[this.selectedIndex];
    if (!track) return;

    this.trackCounter.textContent = `PISTA ${this.selectedTrackIndex + 1} / ${this.tracks.length}`;
    if (athlete) {
      this.trackAthleteSummary.textContent = `#${athlete.number} ${athlete.name} • ${formatPace(athlete.targetPaceSecPerKm)} /km`;
      this.trackRankingKicker.textContent = `RANKING — ${track.name.toUpperCase()}`;
      this.trackRankingTitle.textContent = `🏆 Top 3 — ${athlete.name}`;
    }

    this.trackPortraitBox.style.setProperty('--athlete-color', track.accentColor);
    this.trackBadgeNew.classList.toggle('hidden', !track.isNew);

    this.trackSlides.forEach((slide, idx) => {
      slide.classList.toggle('portrait-slide--active', idx === this.selectedTrackIndex);
    });

    this.trackBadgeNumber.textContent = `#${track.number}`;
    this.trackBadgeNumber.style.borderColor = track.accentColor;
    this.trackBadgeTag.textContent = track.badgeTag;

    this.selectTrackName.textContent = track.name;
    this.selectTrackSubtitle.textContent = track.subtitle;
    this.selectTrackDistance.textContent = track.distanceLabel;
    this.selectTrackFormat.textContent = track.formatLabel;
    this.selectTrackChallenge.textContent = track.challengeLabel;

    this.selectTrackFeature.innerHTML = `
      <span class="athlete-trait-pill__title">${track.featureIcon} ${track.featureTitle}</span>
      <span class="athlete-trait-pill__desc">${track.featureDesc}</span>
    `;
    this.selectTrackDesc.textContent = track.description;

    this.selectTrackHighlights.innerHTML = '';
    for (const item of track.highlights) {
      const chip = document.createElement('span');
      chip.className = 'pr-chip';
      chip.textContent = `📍 ${item}`;
      this.selectTrackHighlights.appendChild(chip);
    }

    if (animate) {
      this.trackDetails.classList.remove('carousel-swap');
      void this.trackDetails.offsetWidth;
      this.trackDetails.classList.add('carousel-swap');
    }

    this.trackDots.innerHTML = '';
    this.tracks.forEach((item, idx) => {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = `carousel-dot${idx === this.selectedTrackIndex ? ' carousel-dot--active' : ''}`;
      dot.setAttribute('role', 'tab');
      dot.setAttribute('aria-selected', String(idx === this.selectedTrackIndex));
      dot.setAttribute('aria-label', `Ver ${item.name}`);
      dot.addEventListener('click', () => {
        if (idx !== this.selectedTrackIndex) {
          this.selectTrackAt(idx, true);
        }
      });
      this.trackDots.appendChild(dot);
    });
  }

  private bindTrackCarouselInteractions(): void {
    this.btnTrackPrev.addEventListener('click', () => {
      this.selectTrackAt(this.selectedTrackIndex - 1, true);
    });
    this.btnTrackNext.addEventListener('click', () => {
      this.selectTrackAt(this.selectedTrackIndex + 1, true);
    });

    this.trackPortraitBox.addEventListener('pointerdown', (e) => {
      this.trackSwipeStartX = e.clientX;
    });
    this.trackPortraitBox.addEventListener('pointerup', (e) => {
      if (this.trackSwipeStartX === null) return;
      const dx = e.clientX - this.trackSwipeStartX;
      this.trackSwipeStartX = null;
      if (Math.abs(dx) >= 36) {
        if (dx < 0) {
          this.selectTrackAt(this.selectedTrackIndex + 1, true);
        } else {
          this.selectTrackAt(this.selectedTrackIndex - 1, true);
        }
      }
    });
    this.trackPortraitBox.addEventListener('pointercancel', () => {
      this.trackSwipeStartX = null;
    });

    window.addEventListener('keydown', (e) => {
      if (this.screenTrackSelect.classList.contains('hidden')) return;
      if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        this.selectTrackAt(this.selectedTrackIndex + 1, true);
      } else if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        this.selectTrackAt(this.selectedTrackIndex - 1, true);
      }
    });
  }

  private renderSelectRankingTabs(): void {
    this.selectRankingTabs.innerHTML = '';
    this.tracks.forEach((track, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ranking-track-tab${idx === this.rankingTrackIndex ? ' ranking-track-tab--active' : ''}`;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(idx === this.rankingTrackIndex));
      btn.textContent = `${track.featureIcon} ${track.shortName}`;
      btn.addEventListener('click', () => {
        if (idx !== this.rankingTrackIndex) {
          const dir = idx > this.rankingTrackIndex ? 'left' : 'right';
          this.switchSelectRankingTrack(idx, dir);
        }
      });
      this.selectRankingTabs.appendChild(btn);
    });
  }

  private switchSelectRankingTrack(index: number, slideDir: 'left' | 'right'): void {
    const count = this.tracks.length;
    if (count === 0) return;
    this.rankingTrackIndex = ((index % count) + count) % count;
    this.renderSelectRankingTabs();

    const athlete = this.athletes[this.selectedIndex];
    const track = this.tracks[this.rankingTrackIndex];
    if (athlete && track) {
      void this.loadSelectTop3(athlete.id, track.id, slideDir);
    }
  }

  private bindRankingSwipeInteractions(): void {
    this.selectRankingBack.addEventListener('pointerdown', (e) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('button')) return;
      this.rankingSwipeStart = { x: e.clientX, y: e.clientY };
    });

    this.selectRankingBack.addEventListener('pointerup', (e) => {
      if (!this.rankingSwipeStart) return;
      const dx = e.clientX - this.rankingSwipeStart.x;
      const dy = e.clientY - this.rankingSwipeStart.y;
      this.rankingSwipeStart = null;

      if (Math.abs(dx) >= 32 && Math.abs(dx) > Math.abs(dy)) {
        if (dx < 0) {
          this.switchSelectRankingTrack(this.rankingTrackIndex + 1, 'left');
        } else {
          this.switchSelectRankingTrack(this.rankingTrackIndex - 1, 'right');
        }
      }
    });

    this.selectRankingBack.addEventListener('pointercancel', () => {
      this.rankingSwipeStart = null;
    });
  }

  private async loadSelectTop3(
    athleteId: string,
    trackId: TrackId = 'alphaville',
    slideDir?: 'left' | 'right',
  ): Promise<void> {
    const token = ++this.selectTop3RequestToken;
    const trackDef = getTrackDefinition(trackId);
    const athlete = this.athletes.find((a) => a.id === athleteId);
    if (athlete) {
      this.selectRankingTitle.textContent = `🏆 Top 3 — ${athlete.name}`;
    }

    const applySlideAnimation = () => {
      if (!slideDir) return;
      this.selectTop3List.classList.remove('ranking-slide-left', 'ranking-slide-right');
      void this.selectTop3List.offsetWidth;
      this.selectTop3List.classList.add(
        slideDir === 'left' ? 'ranking-slide-left' : 'ranking-slide-right',
      );
    };

    this.selectTop3List.innerHTML = `<div class="ranking-empty">Carregando ${trackDef.shortName}...</div>`;

    try {
      const top3 = await leaderboardService.getTopRuns(athleteId, 3, false, trackId);
      if (token !== this.selectTop3RequestToken) return;
      this.renderRankingList(
        this.selectTop3List,
        top3,
        null,
        `Nenhum tempo em ${trackDef.shortName} ainda — seja o 1º!`,
      );
      applySlideAnimation();
    } catch {
      if (token !== this.selectTop3RequestToken) return;
      this.selectTop3List.innerHTML = `<div class="ranking-empty">Ranking indisponível no momento.</div>`;
    }
  }

  private async loadTrackTop3(athleteId: string, trackId: TrackId): Promise<void> {
    const token = ++this.trackTop3RequestToken;
    this.trackTop3List.innerHTML = `<div class="ranking-empty">Carregando melhores tempos...</div>`;

    try {
      const top3 = await leaderboardService.getTopRuns(athleteId, 3, false, trackId);
      if (token !== this.trackTop3RequestToken) return;
      this.renderRankingList(
        this.trackTop3List,
        top3,
        null,
        'Nenhum tempo salvo nesta pista ainda — seja o 1º!',
      );
    } catch {
      if (token !== this.trackTop3RequestToken) return;
      this.trackTop3List.innerHTML = `<div class="ranking-empty">Ranking indisponível no momento.</div>`;
    }
  }

  private async loadFinishTop10(
    stats: RaceStats,
    highlightId: string | null,
  ): Promise<void> {
    const token = ++this.finishTop10RequestToken;
    this.finishTop10List.innerHTML = `<div class="ranking-empty">Carregando Top 10...</div>`;

    try {
      const top10 = await leaderboardService.getTopRuns(stats.athleteId, 10, true, stats.trackId);
      if (token !== this.finishTop10RequestToken) return;

      this.renderRankingList(
        this.finishTop10List,
        top10,
        highlightId,
        'Nenhum tempo registrado ainda. Salve o seu acima!',
      );

      // Avalia se o tempo concluído entra no Top 10 antes de liberar o botão Salvar
      if (!this.scoreSavedForCurrentRun) {
        const qual = evaluateTop10Qualification(stats.elapsedRealSec, top10);
        if (qual.qualifies && qual.provisionalRank !== null) {
          this.finishSaveLabel.textContent =
            qual.provisionalRank === 1
              ? '🥇 NOVO RECORDE (#1)! Salve seu nome no Top 10:'
              : `🔥 Você entrou no Top 10 (posição provisória #${qual.provisionalRank})! Salve seu nome:`;
          this.finishSaveRow.classList.remove('hidden');
        } else {
          const cutoffText = qual.cutoffSec !== null ? formatClock(qual.cutoffSec, 2) : '--:--';
          this.finishSaveLabel.textContent = 'Fora do Top 10 nesta corrida';
          this.finishSaveRow.classList.add('hidden');
          this.finishSaveFeedback.textContent = `Faltaram ${qual.gapSeconds.toFixed(2)}s para entrar no Top 10 (corte atual: ${cutoffText}). Bora tentar de novo!`;
          this.finishSaveFeedback.className = 'save-score-feedback save-score-feedback--muted';
        }
      }
    } catch {
      if (token !== this.finishTop10RequestToken) return;
      this.finishTop10List.innerHTML = `<div class="ranking-empty">Não foi possível carregar o ranking agora.</div>`;
      // Fallback: permite tentar salvar mesmo se a leitura inicial falhar
      this.finishSaveLabel.textContent = 'Salvar seu tempo no Top 10 deste atleta';
      this.finishSaveRow.classList.remove('hidden');
    }
  }

  private async handleSaveFinishScore(): Promise<void> {
    if (!this.lastFinishedStats || this.scoreSavedForCurrentRun) return;

    const rawName = this.finishPlayerName.value;
    this.btnSaveScore.disabled = true;
    this.btnSaveScore.textContent = 'Salvando...';
    this.finishSaveFeedback.className = 'save-score-feedback hidden';

    try {
      const result = await leaderboardService.saveRun(rawName, this.lastFinishedStats);
      trackLeaderboardSave(
        this.lastFinishedStats.athleteId,
        result.rankPosition,
        this.lastFinishedStats.elapsedRealSec,
        this.lastFinishedStats.trackId,
      );
      this.scoreSavedForCurrentRun = true;
      this.finishPlayerName.disabled = true;
      this.btnSaveScore.textContent = 'Salvo ✔';

      const posMsg =
        result.rankPosition !== null
          ? `✔ Tempo salvo! Você ficou em #${result.rankPosition} no Top 10!`
          : '✔ Tempo salvo no histórico!';
      this.finishSaveFeedback.textContent = posMsg;
      this.finishSaveFeedback.className = 'save-score-feedback';

      this.renderRankingList(
        this.finishTop10List,
        result.topRuns,
        result.savedEntryId,
        'Nenhum tempo registrado ainda.',
      );
    } catch (err) {
      this.btnSaveScore.disabled = false;
      this.btnSaveScore.textContent = 'Salvar';
      const msg =
        err instanceof Error && err.message.includes('pelo menos 2 letras')
          ? err.message
          : 'Não foi possível salvar agora (verifique sua conexão ou se o Firestore está ativo).';
      this.finishSaveFeedback.textContent = msg;
      this.finishSaveFeedback.className = 'save-score-feedback save-score-feedback--error';
    }
  }

  private renderRankingList(
    container: HTMLElement,
    entries: LeaderboardEntry[],
    highlightId: string | null,
    emptyText: string,
  ): void {
    container.innerHTML = '';
    if (entries.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'ranking-empty';
      empty.textContent = emptyText;
      container.appendChild(empty);
      return;
    }

    const medals = ['🥇', '🥈', '🥉'];
    entries.forEach((entry, index) => {
      const row = document.createElement('div');
      row.className = `ranking-row${entry.id === highlightId ? ' ranking-row--highlight' : ''}`;

      const pos = document.createElement('span');
      pos.className = 'ranking-pos';
      pos.textContent = index < 3 ? medals[index] : `#${index + 1}`;

      const name = document.createElement('span');
      name.className = 'ranking-player';
      name.textContent = entry.playerName;

      const meta = document.createElement('div');
      meta.className = 'ranking-meta';

      const time = document.createElement('span');
      time.className = 'ranking-time';
      time.textContent = formatClock(entry.elapsedRealSec, 2);

      const pace = document.createElement('span');
      pace.className = 'ranking-pace';
      pace.textContent = `${formatPace(entry.averagePaceSec)}/km • ${entry.timeInIdealPercent}%`;

      meta.appendChild(time);
      meta.appendChild(pace);

      const grade = document.createElement('span');
      grade.className = 'ranking-grade';
      grade.textContent = entry.grade;

      row.appendChild(pos);
      row.appendChild(name);
      row.appendChild(meta);
      row.appendChild(grade);
      container.appendChild(row);
    });
  }
}
