import './styles/main.css';
import './services/firebase';
import foraRuimnersImgUrl from './assets/images/avulso/fora-ruimners.png';
import { ATHLETES, type Athlete } from './data/athletes';
import { preloadImages } from './game/assetPreloader';
import { GameEngine } from './game/engine';
import { GameInput } from './game/input';
import { soundManager } from './game/sound';
import { getThemeDecorator, THEME_REGISTRY, type SeasonTheme } from './game/themes';
import {
  trackRaceFinish,
  trackRaceGameOver,
  trackRaceStart,
} from './services/analytics';
import { DEFAULT_THEME, loadThemeSettings } from './services/remoteConfig';
import { GameUI } from './ui/screens';

function applyLandingThemeVisuals(theme: SeasonTheme): string {
  const decorator = getThemeDecorator(theme);
  document.title = decorator.pageTitle;

  const landingArtImg = document.getElementById('landing-art-img') as HTMLImageElement | null;
  if (landingArtImg) {
    landingArtImg.src = decorator.landingImageUrl;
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

  const initialLandingUrl = applyLandingThemeVisuals(DEFAULT_THEME);
  soundManager.installUnlockListeners();

  let selectedAthlete: Athlete = ATHLETES[0];
  let currentTheme: SeasonTheme = DEFAULT_THEME;
  let engine: GameEngine | null = null;

  const ui = new GameUI(ATHLETES, selectedAthlete, {
    onSelectAthlete: (athlete) => {
      selectedAthlete = athlete;
      engine?.renderPreview(selectedAthlete);
    },
    onStartRace: () => {
      ui.showHud();
      trackRaceStart(selectedAthlete, currentTheme, false);
      engine?.startRace(selectedAthlete);
    },
    onRetryRace: () => {
      ui.showHud();
      trackRaceStart(selectedAthlete, currentTheme, true);
      engine?.startRace(selectedAthlete);
    },
    onReturnToMenu: () => {
      engine?.stop();
      engine?.renderPreview(selectedAthlete);
      ui.showSelectScreen();
    },
    onTogglePause: () => {
      engine?.togglePause();
    },
  });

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
      ui.showFinishScreen(stats);
    },
    onGameOver: (stats) => {
      trackRaceGameOver(stats, selectedAthlete, currentTheme);
      ui.showGameOverScreen(stats);
    },
    onPauseChange: (paused) => ui.setPaused(paused),
  });

  // Deixa o preview de Alphaville pronto em segundo plano e abre pela Capa
  engine.renderPreview(selectedAthlete);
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

  // Pré-carrega e decodifica capa + retratos dos 6 atletas + wind-banners + manifestantes antes de liberar CORRER!
  const themeWindBanners = Object.values(THEME_REGISTRY).map((t) => t.windBannerImageUrl);
  const preloadUrls = [
    initialLandingUrl,
    ...ATHLETES.map((a) => a.portraitUrl),
    ...themeWindBanners,
    foraRuimnersImgUrl,
  ];
  void preloadImages(preloadUrls, ({ loaded, total }) => {
    ui.setLandingLoadingProgress(loaded, total);
    if (loaded === total) {
      engine?.renderPreview(selectedAthlete);
    }
  });
}

bootstrap();
