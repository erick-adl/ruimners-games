import './styles/main.css';
import './services/firebase';
import foraRuimnersImgUrl from './assets/images/avulso/fora-ruimners.png';
import { ATHLETES, type Athlete } from './data/athletes';
import { TRACKS, type TrackDefinition } from './data/tracks';
import { preloadImages } from './game/assetPreloader';
import { GameEngine } from './game/engine';
import { GameInput } from './game/input';
import { soundManager } from './game/sound';
import { installViewportZoomGuard } from './game/zoomGuard';
import { getThemeDecorator, THEME_REGISTRY, type SeasonTheme } from './game/themes';
import {
  trackRaceFinish,
  trackRaceGameOver,
  trackRaceStart,
} from './services/analytics';
import { isPreviewEnvironment } from './services/leaderboard';
import { DuelRoomSession, readRoomCodeFromUrl } from './services/multiplayer';
import { DEFAULT_THEME, loadThemeSettings, readThemeFromSearch } from './services/remoteConfig';
import { GameUI } from './ui/screens';

function applyLandingThemeVisuals(theme: SeasonTheme): string {
  const decorator = getThemeDecorator(theme);
  document.title = decorator.pageTitle;

  const landingArtImg = document.getElementById('landing-art-img') as HTMLImageElement | null;
  if (landingArtImg) {
    landingArtImg.src = decorator.landingImageUrl;
    landingArtImg.alt = `${decorator.pageTitle} — Largada`;
  }

  const landingScreen = document.getElementById('screen-landing');
  if (landingScreen) {
    landingScreen.style.setProperty('--landing-bg-url', `url("${decorator.landingImageUrl}")`);
  }

  return decorator.landingImageUrl;
}

function bootstrap(): void {
  const canvas = document.getElementById('game-canvas') as HTMLCanvasElement | null;
  if (!canvas) {
    throw new Error('Canvas #game-canvas não encontrado.');
  }

  const bootTheme: SeasonTheme =
    readThemeFromSearch(window.location.search) ?? DEFAULT_THEME;
  const initialLandingUrl = applyLandingThemeVisuals(bootTheme);
  soundManager.installUnlockListeners();
  installViewportZoomGuard();

  // Exibe badge discreta quando aberto em um Firebase Preview Channel (--preview) ou ?preview=1
  const previewBadge = document.getElementById('preview-env-badge');
  if (previewBadge && isPreviewEnvironment()) {
    previewBadge.classList.remove('hidden');
  }

  let selectedAthlete: Athlete = ATHLETES[0];
  let selectedTrack: TrackDefinition = TRACKS[0];
  let currentTheme: SeasonTheme = bootTheme;
  let engine: GameEngine | null = null;

  // Sessão de Duelo 1v1 Ao Vivo via Cloud Firestore
  const duelSession = new DuelRoomSession();
  let duelRoundStarted = 0;
  let duelResultShownRound = 0;
  let lastLocalDuelStats: import('./game/types').RaceStats | undefined;

  const findAthlete = (id: string): Athlete =>
    ATHLETES.find((a) => a.id === id) ?? ATHLETES[0];

  const ui = new GameUI(ATHLETES, selectedAthlete, {
    onSelectAthlete: (athlete) => {
      selectedAthlete = athlete;
      engine?.renderPreview(selectedAthlete, selectedTrack.id);
    },
    onSelectTrack: (track) => {
      selectedTrack = track;
      engine?.renderPreview(selectedAthlete, selectedTrack.id);
    },
    onStartRace: () => {
      ui.showHud();
      trackRaceStart(selectedAthlete, currentTheme, false, selectedTrack.id);
      engine?.startRace(selectedAthlete, selectedTrack.id);
    },
    onRetryRace: () => {
      ui.showHud();
      trackRaceStart(selectedAthlete, currentTheme, true, selectedTrack.id);
      engine?.startRace(selectedAthlete, selectedTrack.id);
    },
    onReturnToMenu: () => {
      engine?.stop();
      engine?.renderPreview(selectedAthlete, selectedTrack.id);
      ui.showSelectScreen();
    },
    onReturnToTrackSelect: () => {
      engine?.stop();
      engine?.renderPreview(selectedAthlete, selectedTrack.id);
      ui.showTrackSelectScreen();
    },
    onTogglePause: () => {
      engine?.togglePause();
    },
    onCreateDuelRoom: async ({ rawPlayerName, athleteMode }) => {
      duelRoundStarted = 0;
      duelResultShownRound = 0;
      lastLocalDuelStats = undefined;
      await duelSession.createRoom({
        rawPlayerName,
        athleteId: selectedAthlete.id,
        trackId: selectedTrack.id,
        athleteMode,
      });
    },
    onJoinDuelRoom: async ({ rawCode, rawPlayerName }) => {
      duelRoundStarted = 0;
      duelResultShownRound = 0;
      lastLocalDuelStats = undefined;
      await duelSession.joinRoom({
        rawCode,
        rawPlayerName,
        athleteId: selectedAthlete.id,
      });
    },
    onDuelChangeAthlete: (athleteId) => {
      void duelSession.updateMyAthlete(athleteId);
    },
    onDuelStartMatch: async () => {
      await duelSession.startCountdown();
    },
    onDuelRematch: async () => {
      lastLocalDuelStats = undefined;
      await duelSession.requestRematch();
    },
    onDuelForfeit: () => {
      ui.setPaused(false);
      void duelSession.forfeitRace();
    },
    onDuelLeaveRoom: () => {
      duelSession.leave();
      duelRoundStarted = 0;
      duelResultShownRound = 0;
      lastLocalDuelStats = undefined;
      engine?.stop();
      engine?.renderPreview(selectedAthlete, selectedTrack.id);
      ui.showTrackSelectScreen();
    },
  });

  // Se o jogador abriu o jogo por um link de convite (?sala=RN4K7), prepara entrada direta após a Capa
  const inviteCode = readRoomCodeFromUrl();
  if (inviteCode) {
    ui.setPendingInviteCode(inviteCode);
  }

  const input = new GameInput(canvas, ui.getMobileControlElements(), {
    onStride: () => {
      engine?.handleStrideAction();
    },
    onTogglePause: () => {
      engine?.togglePause();
    },
  });

  engine = new GameEngine(canvas, input, selectedAthlete, {
    onHudUpdate: (snapshot) => ui.updateHud(snapshot),
    onFinish: (stats) => {
      trackRaceFinish(stats, selectedAthlete, currentTheme);
      if (engine?.isDuelMode()) {
        lastLocalDuelStats = stats;
        void duelSession.reportFinish(stats);
        return;
      }
      ui.showFinishScreen(stats);
    },
    onGameOver: (stats) => {
      trackRaceGameOver(stats, selectedAthlete, currentTheme);
      if (engine?.isDuelMode()) {
        lastLocalDuelStats = stats;
        void duelSession.reportDnf(stats);
        return;
      }
      ui.showGameOverScreen(stats);
    },
    onPauseChange: (paused) => ui.setPaused(paused),
  });

  // Sincronização em tempo real do estado da sala de Duelo 1v1
  duelSession.subscribe((snap) => {
    const room = snap.room;
    const localRole = duelSession.getRole();
    if (!room || !localRole) return;

    const localPlayer = localRole === 'host' ? snap.host : snap.guest;
    const opponentPlayer = localRole === 'host' ? snap.guest : snap.host;

    if (room.status === 'waiting') {
      ui.showDuelLobbyScreen(snap, localRole);
      return;
    }

    if (
      (room.status === 'countdown' || room.status === 'running') &&
      duelRoundStarted !== room.round &&
      localPlayer &&
      opponentPlayer
    ) {
      duelRoundStarted = room.round;
      duelResultShownRound = 0;
      lastLocalDuelStats = undefined;

      const localAthlete = findAthlete(localPlayer.athleteId);
      const opponentAthlete = findAthlete(opponentPlayer.athleteId);
      selectedAthlete = localAthlete;

      ui.setPauseModalDuelMode(true);
      ui.showHud();
      trackRaceStart(localAthlete, currentTheme, room.round > 1, room.trackId);

      engine?.startDuelRace(localAthlete, room.trackId, {
        roomCode: room.code,
        localRole,
        opponentName: opponentPlayer.playerName,
        opponentAthlete,
        onTelemetry: (telemetry, force) => duelSession.sendRaceTelemetry(telemetry, force),
        onDuelGo: () => {
          void duelSession.markRacing();
        },
      });
    }

    if ((room.status === 'countdown' || room.status === 'running') && opponentPlayer) {
      engine?.updateRemoteRunner(opponentPlayer, findAthlete(opponentPlayer.athleteId));
    }

    if (room.status === 'finished') {
      if (duelResultShownRound !== room.round) {
        duelResultShownRound = room.round;
        if (!lastLocalDuelStats && engine?.isDuelMode()) {
          lastLocalDuelStats = engine.getCurrentRaceStats(localPlayer?.state === 'finished');
        }
        engine?.stop();
        const iWon = room.winnerRole === localRole;
        if (iWon) {
          soundManager.playFinishFanfare();
        } else {
          soundManager.playGameOverSound();
        }
      }
      ui.showDuelResultScreen(snap, localRole, lastLocalDuelStats);
    }
  });

  // Deixa o preview pronto em segundo plano e abre pela Capa
  engine.renderPreview(selectedAthlete, selectedTrack.id);
  ui.showLandingScreen();

  // Carrega tema remoto (Firestore config/theme ou ?theme=...) em paralelo ao pré-carregamento
  void loadThemeSettings().then(({ activeTheme }) => {
    currentTheme = activeTheme;
    engine?.setTheme(activeTheme);
    const themeLandingUrl = applyLandingThemeVisuals(activeTheme);
    if (themeLandingUrl !== initialLandingUrl) {
      void preloadImages([themeLandingUrl]);
    }
  });

  // Pré-carrega e decodifica capa + retratos dos atletas + cards das pistas + wind-banners + manifestantes
  const themeWindBanners = Object.values(THEME_REGISTRY).map((t) => t.windBannerImageUrl);
  const preloadUrls = [
    initialLandingUrl,
    ...ATHLETES.map((a) => a.portraitUrl),
    ...TRACKS.map((t) => t.cardImageUrl),
    ...themeWindBanners,
    foraRuimnersImgUrl,
  ];
  void preloadImages(preloadUrls, ({ loaded, total }) => {
    ui.setLandingLoadingProgress(loaded, total);
    if (loaded === total) {
      engine?.renderPreview(selectedAthlete, selectedTrack.id);
    }
  });
}

bootstrap();
