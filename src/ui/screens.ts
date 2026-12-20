import { ATHLETE_TRAITS, type Athlete } from '../data/athletes';
import { computePaceGaugeGeometry } from '../game/paceDynamics';
import { computeIdealTapIntervalSec, formatClock, formatPace } from '../game/physics';
import { soundManager } from '../game/sound';
import type { HudSnapshot, RaceStats } from '../game/types';
import { trackLeaderboardSave } from '../services/analytics';
import {
  evaluateTop10Qualification,
  getSavedPlayerName,
  leaderboardService,
  type LeaderboardEntry,
} from '../services/leaderboard';

export interface ScreenCallbacks {
  onSelectAthlete: (athlete: Athlete) => void;
  onStartRace: () => void;
  onRetryRace: () => void;
  onReturnToMenu: () => void;
  onTogglePause: () => void;
}

function getEl<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Elemento #${id} não encontrado no DOM.`);
  return el as T;
}

export class GameUI {
  private screenLanding = getEl<HTMLElement>('screen-landing');
  private screenSelect = getEl<HTMLElement>('screen-select');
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
  private btnStartRace = getEl<HTMLButtonElement>('btn-start-race');

  // HUD
  private hudDistance = getEl<HTMLElement>('hud-distance');
  private hudClock = getEl<HTMLElement>('hud-clock');
  private hudProgressFill = getEl<HTMLElement>('hud-progress-fill');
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
  private hudSurfaceHint = getEl<HTMLElement>('hud-surface-hint');
  private hudReadyBanner = getEl<HTMLElement>('hud-ready-banner');
  private hudPauseModal = getEl<HTMLElement>('hud-pause-modal');
  private mobileControls = getEl<HTMLElement>('mobile-controls');

  // Botões HUD / Pausa
  private btnPause = getEl<HTMLButtonElement>('btn-pause');
  private btnHudMute = getEl<HTMLButtonElement>('btn-hud-mute');
  private btnToggleTouch = getEl<HTMLButtonElement>('btn-toggle-touch');
  private btnResume = getEl<HTMLButtonElement>('btn-resume');
  private btnPauseRestart = getEl<HTMLButtonElement>('btn-pause-restart');
  private btnPauseMenu = getEl<HTMLButtonElement>('btn-pause-menu');

  // Finish
  private finishAthlete = getEl<HTMLElement>('finish-athlete');
  private finishGrade = getEl<HTMLElement>('finish-grade');
  private finishAvgPace = getEl<HTMLElement>('finish-avg-pace');
  private finishTargetPace = getEl<HTMLElement>('finish-target-pace');
  private finishIdealPct = getEl<HTMLElement>('finish-ideal-pct');
  private finishTime = getEl<HTMLElement>('finish-time');
  private finishStrides = getEl<HTMLElement>('finish-strides');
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
  private btnFinishMenu = getEl<HTMLButtonElement>('btn-finish-menu');

  // Game Over
  private gameoverHeadline = getEl<HTMLElement>('gameover-headline');
  private gameoverReason = getEl<HTMLElement>('gameover-reason');
  private gameoverDistance = getEl<HTMLElement>('gameover-distance');
  private gameoverAvgPace = getEl<HTMLElement>('gameover-avg-pace');
  private gameoverTargetPace = getEl<HTMLElement>('gameover-target-pace');
  private gameoverIdealPct = getEl<HTMLElement>('gameover-ideal-pct');
  private btnGameoverRetry = getEl<HTMLButtonElement>('btn-gameover-retry');
  private btnGameoverMenu = getEl<HTMLButtonElement>('btn-gameover-menu');

  private athletes: Athlete[];
  private selectedIndex: number;
  private callbacks: ScreenCallbacks;
  private touchControlsVisible: boolean;
  private lastCadenceKey: string | null = null;
  private swipeStartX: number | null = null;
  private portraitSlides: HTMLElement[] = [];
  private lastFinishedStats: RaceStats | null = null;
  private scoreSavedForCurrentRun = false;
  private selectTop3RequestToken = 0;
  private finishTop10RequestToken = 0;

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
    this.renderCarousel(false);
    this.syncMuteButtons();
    this.bindButtons();
    this.bindCarouselInteractions();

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

  public showLandingScreen(): void {
    this.screenLanding.classList.remove('hidden');
    this.screenSelect.classList.add('hidden');
    this.hudOverlay.classList.add('hidden');
    this.screenFinish.classList.add('hidden');
    this.screenGameOver.classList.add('hidden');
  }

  public setLandingLoadingProgress(loaded: number, total: number): void {
    const pct = total <= 0 ? 100 : Math.min(100, Math.round((loaded / total) * 100));
    this.landingLoaderFill.style.width = `${pct}%`;
    this.landingLoaderPct.textContent = `${pct}%`;

    if (total > 0 && loaded < total) {
      this.landingLoaderText.textContent = `Carregando atletas (${loaded}/${total})...`;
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
    this.screenLanding.classList.add('hidden');
    this.screenSelect.classList.remove('hidden');
    this.hudOverlay.classList.add('hidden');
    this.screenFinish.classList.add('hidden');
    this.screenGameOver.classList.add('hidden');
  }

  public showHud(): void {
    this.screenLanding.classList.add('hidden');
    this.screenSelect.classList.add('hidden');
    this.hudOverlay.classList.remove('hidden');
    this.screenFinish.classList.add('hidden');
    this.screenGameOver.classList.add('hidden');
    this.hudPauseModal.classList.add('hidden');
  }

  public setPaused(paused: boolean): void {
    this.hudPauseModal.classList.toggle('hidden', !paused);
  }

  public updateHud(snapshot: HudSnapshot): void {
    this.hudDistance.textContent = `${snapshot.distanceKm.toFixed(2)} / ${snapshot.courseDistanceKm.toFixed(2)} km`;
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

    // Alerta de terreno (poça / fora da pista) ou rua atual de Alphaville Gravataí
    if (snapshot.inPuddle) {
      this.hudSurfaceHint.textContent = '💧 Na poça! Arrasto alto';
      this.hudSurfaceHint.className = 'surface-hint surface-hint--warn';
    } else if (snapshot.isOffRoad) {
      this.hudSurfaceHint.textContent = '⚠️ Fora da pista!';
      this.hudSurfaceHint.className = 'surface-hint surface-hint--warn';
    } else {
      this.hudSurfaceHint.textContent = `📍 ${snapshot.currentStreet}`;
      this.hudSurfaceHint.className = 'surface-hint';
    }

    // Banner inicial só aparece na fase "ready"
    this.hudReadyBanner.classList.toggle('hidden', snapshot.phase !== 'ready');
  }

  public showFinishScreen(stats: RaceStats): void {
    this.hudOverlay.classList.add('hidden');
    this.screenFinish.classList.remove('hidden');

    this.lastFinishedStats = stats;
    this.scoreSavedForCurrentRun = false;

    this.finishAthlete.textContent = stats.athleteName;
    this.finishGrade.textContent = stats.grade ?? 'A';
    this.finishAvgPace.textContent = `${formatPace(stats.averagePaceSec)} /km`;
    this.finishTargetPace.textContent = `${formatPace(stats.targetPaceSec)} /km`;
    this.finishIdealPct.textContent = `${stats.timeInIdealPercent}%`;
    this.finishTime.textContent = formatClock(stats.elapsedRealSec, 2);
    this.finishStrides.textContent = String(stats.strideCount);
    this.finishObstacles.textContent = `${stats.coneHits} / ${stats.puddleHits} / ${stats.carHits}`;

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
    this.finishRankingTitle.textContent = `🏆 Top 10 — ${shortName}`;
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
      this.showSelectScreen();
    });
    this.btnBackLanding.addEventListener('click', () => this.showLandingScreen());
    this.btnStartRace.addEventListener('click', () => {
      soundManager.unlock();
      this.callbacks.onStartRace();
    });

    const handleMuteClick = () => {
      soundManager.unlock();
      soundManager.toggleMute();
      this.syncMuteButtons();
    };
    this.btnSelectMute.addEventListener('click', handleMuteClick);
    this.btnHudMute.addEventListener('click', handleMuteClick);

    // Giro 3D do cartão de atleta (Frente: Dados <-> Verso: Top 3 Melhores Tempos)
    this.btnFlipToRanking.addEventListener('click', () => {
      this.athleteFlipCard.classList.add('is-flipped');
      const athlete = this.athletes[this.selectedIndex];
      if (athlete) {
        void this.loadSelectTop3(athlete.id);
      }
    });
    this.btnFlipToDetails.addEventListener('click', () => {
      this.athleteFlipCard.classList.remove('is-flipped');
    });

    // Salvar tempo no ranking Firestore ao concluir corrida
    this.finishSaveForm.addEventListener('submit', (e) => {
      e.preventDefault();
      void this.handleSaveFinishScore();
    });

    this.btnPause.addEventListener('click', () => this.callbacks.onTogglePause());
    this.btnResume.addEventListener('click', () => this.callbacks.onTogglePause());
    this.btnPauseRestart.addEventListener('click', () => this.callbacks.onRetryRace());
    this.btnPauseMenu.addEventListener('click', () => this.callbacks.onReturnToMenu());
    this.btnFinishRetry.addEventListener('click', () => this.callbacks.onRetryRace());
    this.btnFinishMenu.addEventListener('click', () => this.callbacks.onReturnToMenu());
    this.btnGameoverRetry.addEventListener('click', () => this.callbacks.onRetryRace());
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

  private syncMuteButtons(): void {
    const label = soundManager.isMuted() ? '🔇 Mudo' : '🔊 Som';
    this.btnSelectMute.textContent = label;
    this.btnHudMute.textContent = label;
  }

  private async loadSelectTop3(athleteId: string): Promise<void> {
    const token = ++this.selectTop3RequestToken;
    this.selectTop3List.innerHTML = `<div class="ranking-empty">Carregando melhores tempos...</div>`;

    try {
      const top3 = await leaderboardService.getTopRuns(athleteId, 3);
      if (token !== this.selectTop3RequestToken) return;
      this.renderRankingList(this.selectTop3List, top3, null, 'Nenhum tempo salvo ainda — seja o 1º!');
    } catch {
      if (token !== this.selectTop3RequestToken) return;
      this.selectTop3List.innerHTML = `<div class="ranking-empty">Ranking indisponível no momento.</div>`;
    }
  }

  private async loadFinishTop10(
    stats: RaceStats,
    highlightId: string | null,
  ): Promise<void> {
    const token = ++this.finishTop10RequestToken;
    this.finishTop10List.innerHTML = `<div class="ranking-empty">Carregando Top 10...</div>`;

    try {
      const top10 = await leaderboardService.getTopRuns(stats.athleteId, 10, true);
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
