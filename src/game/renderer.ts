import foraRuimnersImgUrl from '../assets/images/avulso/fora-ruimners.png';
import type { Athlete } from '../data/athletes';
import { getPreloadedImage } from './assetPreloader';
import { GAME_CONFIG } from './config';
import type { RemoteRunnerRenderData } from './remoteRunner';
import { ProceduralRunnerRenderer, type RunnerRenderer } from './runnerRenderer';
import { getThemeDecorator, type ScenarioThemeDecorator, type SeasonTheme } from './themes';
import { sampleTrackAtS, type SceneryProp, type TrackData, type TrackLandmark } from './track';
import type {
  FloatingCallout,
  PaceZone,
  Particle,
  RunnerState,
  SidewalkNpc,
  TrackObstacle,
  TrackPoint,
  TrackPowerup,
  TrafficCar,
} from './types';

export interface RenderFrameState {
  track: TrackData;
  runner: RunnerState;
  runnerS: number;
  athlete: Athlete;
  zone: PaceZone;
  theme: SeasonTheme;
  trafficCars: TrafficCar[];
  pedestrians?: SidewalkNpc[];
  remoteRunner?: RemoteRunnerRenderData | null;
  particles: Particle[];
  callouts: FloatingCallout[];
  timeSec: number;
  cameraX: number;
  cameraY: number;
}

/**
 * Renderizador top-down do percurso real de Alphaville Gravataí (RS):
 * R. Paraná (Paver + Quadra + Muro Ocre) → Av. Alphaville (Canteiro Pedrinha + Pista + Quiosque)
 * → R. Paraná Leste (Muro Ocre + Mata Nativa) → R. São Paulo (Paver + Faixa Amarela + Muro Verde-Oliva).
 */
export class WorldRenderer {
  private runnerRenderer: RunnerRenderer;

  constructor(runnerRenderer: RunnerRenderer = new ProceduralRunnerRenderer()) {
    this.runnerRenderer = runnerRenderer;
  }

  public setRunnerRenderer(renderer: RunnerRenderer): void {
    this.runnerRenderer = renderer;
  }

  public render(
    ctx: CanvasRenderingContext2D,
    viewportWidth: number,
    viewportHeight: number,
    state: RenderFrameState,
  ): void {
    const {
      track,
      runner,
      runnerS,
      athlete,
      zone,
      theme,
      trafficCars,
      pedestrians = [],
      remoteRunner = null,
      particles,
      callouts,
      timeSec,
      cameraX,
      cameraY,
    } = state;
    const decorator = getThemeDecorator(theme);

    // Fundo base: gramado amplo
    ctx.fillStyle = '#5a8a28';
    ctx.fillRect(0, 0, viewportWidth, viewportHeight);

    ctx.save();
    const screenAnchorX = viewportWidth * 0.5;
    const screenAnchorY = track.isLoop ? viewportHeight * 0.5 : viewportHeight * 0.64;
    ctx.translate(screenAnchorX - cameraX, screenAnchorY - cameraY);

    const visibleMargin = Math.max(viewportWidth, viewportHeight) + 340;
    const minX = cameraX - visibleMargin;
    const maxX = cameraX + visibleMargin;
    const minY = cameraY - visibleMargin;
    const maxY = cameraY + visibleMargin;
    const isInView = (x: number, y: number): boolean =>
      x >= minX && x <= maxX && y >= minY && y <= maxY;

    if (track.id === 'parcao' && track.parcaoDetails) {
      this.drawParcaoEnvironment(ctx, track, decorator, timeSec);
    } else {
      const visiblePoints = this.getVisibleSlice(track.points, minY, maxY);

      if (visiblePoints.length >= 2) {
        const halfRoad = track.roadHalfWidthPx;
        const sectorRuns = this.splitVisibleBySector(visiblePoints);

        // 1. Elementos laterais por setor (canteiro, pista de corrida, mata e muros)
        for (const run of sectorRuns) {
          this.drawSectorEnvironment(ctx, run, halfRoad, track.totalLengthPx, decorator, timeSec);
        }

        // 2. Pista principal + pista duplicada esquerda (100% idênticas nos trechos duplicados!)
        const duplicatedCenterOffset = -(halfRoad * 2 + 54);
        const surfaceRuns = this.splitVisibleBySurface(visiblePoints);
        for (const run of surfaceRuns) {
          const isPaver = run[0].isPaver;
          const isSaoPaulo = run[0].sector === 'sao_paulo';

          // Pista duplicada esquerda (nos 3 setores duplicados: R. Paraná Oeste, Av. Alphaville e R. Paraná Leste)
          if (!isSaoPaulo) {
            this.drawRoadway(ctx, run, duplicatedCenterOffset, halfRoad, isPaver, false);
          }

          // Pista principal onde o jogador corre
          this.drawRoadway(ctx, run, 0, halfRoad, isPaver, isSaoPaulo);
        }
      }
    }

    // 3. Faixas de pedestre e pontos de referência no chão (quadra, parquinho, banheiro, Parada 79)
    for (const lm of track.landmarks) {
      if (!isInView(lm.x, lm.y)) continue;
      if (
        lm.kind === 'crosswalk' ||
        lm.kind === 'sports_court' ||
        lm.kind === 'playground' ||
        lm.kind === 'public_restroom' ||
        lm.kind === 'bus_stop_parada79'
      ) {
        this.drawLandmark(ctx, lm, track.roadHalfWidthPx);
      }
    }

    // 4. Nomes das ruas pintados no piso
    for (const mark of track.streetMarkings) {
      if (isInView(mark.point.x, mark.point.y)) {
        this.drawStreetPainting(ctx, mark.point, mark.label);
      }
    }

    // 5. Largada, Chegada e marcações 250m / 500m / 750m
    const startPt = track.points[track.startIndex];
    const finishPt = track.points[track.finishIndex];
    if (track.isLoop) {
      if (isInView(startPt.x, startPt.y)) {
        this.drawStartFinishLine(ctx, startPt, track.roadHalfWidthPx, 'LARGADA / VOLTA', true);
        decorator.decorateStartFinish?.(ctx, startPt, track.roadHalfWidthPx, true, timeSec);
      }
    } else {
      this.drawStartFinishLine(ctx, startPt, track.roadHalfWidthPx, 'LARGADA', false);
      this.drawStartFinishLine(ctx, finishPt, track.roadHalfWidthPx, 'CHEGADA', true);
      if (isInView(startPt.x, startPt.y)) {
        decorator.decorateStartFinish?.(ctx, startPt, track.roadHalfWidthPx, false, timeSec);
      }
      if (isInView(finishPt.x, finishPt.y)) {
        decorator.decorateStartFinish?.(ctx, finishPt, track.roadHalfWidthPx, true, timeSec);
      }
    }
    for (const marker of track.distanceMarkers) {
      if (isInView(marker.point.x, marker.point.y)) {
        this.drawDistanceMarker(ctx, marker.point, marker.label);
      }
    }

    // 6. Poças d'água (no chão, abaixo do corredor)
    for (const obs of track.obstacles) {
      if (obs.kind !== 'puddle') continue;
      if (!isInView(obs.x, obs.y)) continue;
      this.drawPuddle(ctx, obs, timeSec);
    }

    // 7. Partículas (respingos, poeira, faíscas, suor)
    this.drawParticles(ctx, particles);

    // 8. Cones RUIMNERS e Carros estacionados
    for (const obs of track.obstacles) {
      if (!isInView(obs.x, obs.y)) continue;
      if (obs.kind === 'cone') {
        this.drawCone(ctx, obs, decorator);
      } else if (obs.kind === 'car') {
        this.drawCar(ctx, obs);
      }
    }

    // 8a. Power-ups flutuantes na pista (Raio RUIMNERS — ativo em todos os temas!)
    for (const powerup of track.powerups) {
      if (powerup.collected) continue;
      if (!isInView(powerup.x, powerup.y)) continue;
      this.drawRuimnersBolt(ctx, powerup, timeSec);
    }

    // 8b. Fluxo de carros em movimento (Alphaville) com faróis acesos
    for (const car of trafficCars) {
      if (!isInView(car.x, car.y)) continue;
      this.drawTrafficCar(ctx, car, timeSec);
    }

    // 8c. Corredores e tutores com cachorros na calçada (Parcão de Gravataí!)
    for (const npc of pedestrians) {
      if (!isInView(npc.x, npc.y)) continue;
      this.drawSidewalkNpc(ctx, npc, timeSec);
    }

    // 8d. Adversário online ao vivo (Duelo 1v1) com plaquinha de nome flutuante!
    if (remoteRunner && isInView(remoteRunner.runner.x, remoteRunner.runner.y)) {
      this.drawRemoteOpponent(ctx, remoteRunner, theme, timeSec);
    }

    // 9. Corredor (desacoplado via RunnerRenderer)
    this.runnerRenderer.draw(ctx, { runner, athlete, zone, theme, timeSec });

    // 9b. Túnel metálico / Túnel de Luzes de Natal do Parcão (desenhado POR CIMA do corredor!)
    if (track.id === 'parcao' && track.parcaoDetails) {
      this.drawParcaoTunnel(ctx, track, theme, timeSec);
    }

    // 10. Elementos elevados de cenário (casas, árvores, mata, arbustos, postes, bancos, lixeiras)
    for (const prop of track.scenery) {
      if (!isInView(prop.x, prop.y)) continue;
      this.drawSceneryProp(ctx, prop, decorator, timeSec);
    }

    // 11. Landmarks elevados (Gazebo RUIMNERS, Quiosque, Manifestantes FORA RUIMNERS, Wind-Banners, Cavalete)
    for (const lm of track.landmarks) {
      if (!isInView(lm.x, lm.y)) continue;
      if (
        lm.kind === 'ruimners_gazebo' ||
        lm.kind === 'kiosk' ||
        lm.kind === 'protesters' ||
        lm.kind === 'ruimners_flag' ||
        lm.kind === 'start_easel'
      ) {
        this.drawLandmark(ctx, lm, track.roadHalfWidthPx, decorator, timeSec);
      }
    }

    // 12. Avisos flutuantes
    this.drawCallouts(ctx, callouts);

    ctx.restore();

    // 13. Alerta em espaço de tela na borda inferior para carros vindo por trás (Alphaville)
    if (!track.isLoop) {
      this.drawRearTrafficWarnings(
        ctx,
        viewportWidth,
        viewportHeight,
        screenAnchorX,
        cameraX,
        runnerS,
        trafficCars,
        timeSec,
      );
    }
  }

  /**
   * Renderiza o cenário completo do circuito oval do Parcão de Gravataí:
   * rua de asfalto externa, calçada estreita (lajotas bege + paver com graminha atrás do Fórum),
   * gramado interno, Praça de Saibro, Lago do Parcão com vegetação aquática e fileira de pedras rústicas.
   */
  private drawParcaoEnvironment(
    ctx: CanvasRenderingContext2D,
    track: TrackData,
    _decorator: ScenarioThemeDecorator,
    timeSec: number,
  ): void {
    const details = track.parcaoDetails;
    if (!details) return;
    const pts = track.points;
    const halfW = track.roadHalfWidthPx;

    // 1. Calçada externa (além da avenida) + Avenida perimetral de asfalto ao redor de todo o Parcão
    this.drawRibbon(ctx, pts, halfW + 8, halfW + 188, '#3a404a');
    this.drawRibbon(ctx, pts, halfW + 188, halfW + 224, '#c8bfb0');
    this.drawOffsetLine(ctx, pts, halfW + 98, '#eab308', [20, 22], 3);
    this.drawOffsetLine(ctx, pts, halfW + 182, 'rgba(248, 250, 252, 0.72)', [], 2.2);

    // 2. Interior completo do parque (gramado contínuo preenchendo todo o miolo do oval)
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const ix = p.x - p.nx * (halfW + 4);
      const iy = p.y - p.ny * (halfW + 4);
      if (i === 0) ctx.moveTo(ix, iy);
      else ctx.lineTo(ix, iy);
    }
    ctx.closePath();
    ctx.fillStyle = '#63972c';
    ctx.fill();

    // 3. Praça de Saibro avermelhado (metade sul-leste)
    const plaza = details.saibroPlaza;
    ctx.save();
    ctx.fillStyle = '#c89268';
    ctx.strokeStyle = '#a36f48';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(
      plaza.x - plaza.width * 0.5,
      plaza.y - plaza.height * 0.5,
      plaza.width,
      plaza.height,
      26,
    );
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 4. Lago do Parcão (metade norte) com barranco sombreado, água esmeralda e vegetação aquática!
    const poly = details.lakePolygon;
    if (poly.length >= 3) {
      // Barranco verde-escuro úmido ao redor do lago
      ctx.save();
      ctx.beginPath();
      poly.forEach((p, idx) => {
        const bx = details.lakeCenter.x + (p.x - details.lakeCenter.x) * 1.07;
        const by = details.lakeCenter.y + (p.y - details.lakeCenter.y) * 1.07;
        if (idx === 0) ctx.moveTo(bx, by);
        else ctx.lineTo(bx, by);
      });
      ctx.closePath();
      ctx.fillStyle = '#487622';
      ctx.fill();

      // Corpo d'água do lago
      ctx.beginPath();
      poly.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x, p.y);
        else ctx.lineTo(p.x, p.y);
      });
      ctx.closePath();
      const grad = ctx.createRadialGradient(
        details.lakeCenter.x - 40,
        details.lakeCenter.y - 50,
        30,
        details.lakeCenter.x,
        details.lakeCenter.y,
        340,
      );
      grad.addColorStop(0, '#2a6b62');
      grad.addColorStop(0.65, '#1e4f4b');
      grad.addColorStop(1, '#193b37');
      ctx.fillStyle = grad;
      ctx.fill();

      // Vegetação aquática característica (macrófitas verdes como nas fotos reais!)
      for (const pad of details.lilyPads) {
        ctx.fillStyle = 'rgba(77, 124, 15, 0.52)';
        ctx.beginPath();
        ctx.ellipse(pad.x, pad.y, pad.rx, pad.ry, pad.rot, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(132, 204, 22, 0.28)';
        ctx.beginPath();
        ctx.ellipse(pad.x - 6, pad.y - 4, pad.rx * 0.55, pad.ry * 0.52, pad.rot, 0, Math.PI * 2);
        ctx.fill();
      }

      // Reflexos suaves de água ondulando
      ctx.strokeStyle = 'rgba(186, 230, 253, 0.22)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const rx = details.lakeCenter.x - 105 + ((i * 53) % 210);
        const ry = details.lakeCenter.y - 130 + i * 52;
        const drift = Math.sin(timeSec * 1.8 + i) * 8;
        ctx.beginPath();
        ctx.moveTo(rx - 18 + drift, ry);
        ctx.lineTo(rx + 18 + drift, ry);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 5. Meios-fios da calçada estreita do Parcão (borda externa amarela na Parada 79 / branca no resto)
    this.drawRibbon(ctx, pts, -(halfW + 7), -halfW, '#cbd5e1');
    this.drawRibbon(ctx, pts, halfW, halfW + 8, '#e2e8f0');

    // Meio-fio amarelo característico na Av. Dorival / Parada 79
    const paradaRun = pts.filter((p) => p.sector === 'parada_79');
    if (paradaRun.length >= 2) {
      this.drawRibbon(ctx, paradaRun, halfW, halfW + 8, '#eab308');
    }

    // Meio-fio interno colorido na Praça da R. Angelino Lorenzi (igual às fotos do Street View!)
    const plazaColors = ['#ef4444', '#facc15', '#3b82f6', '#22c55e'];
    for (let i = 0; i < pts.length - 1; i++) {
      if (pts[i].sector !== 'angelino_lorenzi') continue;
      const a = pts[i];
      const b = pts[i + 1];
      ctx.strokeStyle = plazaColors[i % plazaColors.length];
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(a.x - a.nx * (halfW + 3.5), a.y - a.ny * (halfW + 3.5));
      ctx.lineTo(b.x - b.nx * (halfW + 3.5), b.y - b.ny * (halfW + 3.5));
      ctx.stroke();
    }

    // 6. Piso da Calçada do Parcão (lajotas quadradas bege/areia + trecho de bloquete/paver atrás do Fórum!)
    const surfaceRuns = this.splitVisibleBySurface(pts);
    for (const run of surfaceRuns) {
      const isPaver = run[0].isPaver;
      this.drawRibbon(ctx, run, -halfW, halfW, isPaver ? '#968978' : '#cfc2ae');

      // Rejunte transversal e longitudinal das lajotas/bloquetes
      ctx.save();
      ctx.strokeStyle = isPaver ? 'rgba(63, 98, 18, 0.24)' : 'rgba(100, 88, 72, 0.24)';
      ctx.lineWidth = 1.4;
      for (let i = 0; i < run.length; i++) {
        const p = run[i];
        ctx.beginPath();
        ctx.moveTo(p.x - p.nx * (halfW - 2), p.y - p.ny * (halfW - 2));
        ctx.lineTo(p.x + p.nx * (halfW - 2), p.y + p.ny * (halfW - 2));
        ctx.stroke();
      }
      // Linhas longitudinais dividindo as fileiras de lajotas (3 fileiras visuais como na foto!)
      for (const latFrac of [-0.5, 0, 0.5]) {
        this.drawOffsetLine(
          ctx,
          run,
          latFrac * halfW,
          isPaver ? 'rgba(63, 98, 18, 0.18)' : 'rgba(100, 88, 72, 0.22)',
          [],
          1.2,
        );
      }
      ctx.restore();
    }

    // 7. Setas direcionais sutis pintadas na calçada indicando o sentido anti-horário
    for (const arrowS of details.directionArrowsS) {
      const pt = sampleTrackAtS(pts, arrowS);
      ctx.save();
      ctx.translate(pt.x, pt.y);
      ctx.rotate(Math.atan2(pt.ty, pt.tx));
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      for (const shift of [-10, 6]) {
        ctx.beginPath();
        ctx.moveTo(shift - 8, -11);
        ctx.lineTo(shift + 5, 0);
        ctx.lineTo(shift - 8, 11);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 8. Fileira icônica das PEDRAS RÚSTICAS GRANDES margeando o Lago do Parcão!
    for (const rock of details.boulders) {
      ctx.save();
      ctx.translate(rock.x, rock.y);
      ctx.rotate(rock.rotation);

      // Sombra projetada da pedra sobre a calçada/grama
      ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
      ctx.beginPath();
      ctx.ellipse(4, 4, rock.rx, rock.ry, 0, 0, Math.PI * 2);
      ctx.fill();

      // Polígono facetado rústico da pedra
      ctx.fillStyle = rock.shade;
      ctx.strokeStyle = '#292524';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-rock.rx, -rock.ry * 0.35);
      ctx.lineTo(-rock.rx * 0.4, -rock.ry);
      ctx.lineTo(rock.rx * 0.55, -rock.ry * 0.85);
      ctx.lineTo(rock.rx, 0);
      ctx.lineTo(rock.rx * 0.5, rock.ry * 0.92);
      ctx.lineTo(-rock.rx * 0.6, rock.ry * 0.85);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Face superior mais clara (luz do sol)
      ctx.fillStyle = 'rgba(214, 211, 209, 0.24)';
      ctx.beginPath();
      ctx.ellipse(-rock.rx * 0.15, -rock.ry * 0.18, rock.rx * 0.45, rock.ry * 0.38, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 9. Carros estacionados na rua externa (decorativos, fora da calçada!)
    for (const car of details.outerParkedCars) {
      this.drawCarBody(
        ctx,
        car.x,
        car.y,
        car.rotation,
        car.halfLength,
        car.halfWidth,
        car.color,
        false,
      );
    }
  }

  /**
   * Desenha o icônico Túnel de Arcos Metálicos sobre a calçada da R. Angelino Lorenzi.
   * No tema `natal`, acende inteiro em centenas de luzinhas cintilantes ("É Natal no Parcão de Gravataí!").
   */
  private drawParcaoTunnel(
    ctx: CanvasRenderingContext2D,
    track: TrackData,
    theme: SeasonTheme,
    timeSec: number,
  ): void {
    const details = track.parcaoDetails;
    if (!details) return;

    const halfW = track.roadHalfWidthPx + 6;
    const isNatal = theme === 'natal';
    const archCount = 9;

    ctx.save();
    for (let i = 0; i < archCount; i++) {
      const t = i / (archCount - 1);
      const s = details.tunnelStartS + t * (details.tunnelEndS - details.tunnelStartS);
      const pt = sampleTrackAtS(track.points, s);
      const lx = pt.x - pt.nx * halfW;
      const ly = pt.y - pt.ny * halfW;
      const rx = pt.x + pt.nx * halfW;
      const ry = pt.y + pt.ny * halfW;

      // Sombra projetada do arco
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(lx + 4, ly + 4);
      ctx.lineTo(rx + 4, ry + 4);
      ctx.stroke();

      // Arco metálico principal
      ctx.strokeStyle = isNatal ? 'rgba(226, 232, 240, 0.85)' : '#57534e';
      ctx.lineWidth = isNatal ? 3 : 2.6;
      ctx.beginPath();
      ctx.moveTo(lx, ly);
      ctx.lineTo(rx, ry);
      ctx.stroke();

      // No tema Natal: pisca-pisca branco/dourado cintilante por cima de todo o túnel!
      if (isNatal) {
        const bulbSteps = 8;
        for (let b = 0; b <= bulbSteps; b++) {
          const frac = b / bulbSteps;
          const bx = lx + (rx - lx) * frac;
          const by = ly + (ry - ly) * frac;
          const twinkle = 0.55 + Math.sin(timeSec * 7.5 + i * 1.1 + b * 0.9) * 0.45;

          ctx.fillStyle = `rgba(224, 242, 254, ${0.32 * twinkle})`;
          ctx.beginPath();
          ctx.arc(bx, by, 6.5, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = (i + b) % 3 === 0 ? '#fef08a' : '#ffffff';
          ctx.beginPath();
          ctx.arc(bx, by, 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // Longarinas laterais ligando os arcos do túnel
    const startPt = sampleTrackAtS(track.points, details.tunnelStartS);
    const endPt = sampleTrackAtS(track.points, details.tunnelEndS);
    ctx.strokeStyle = isNatal ? 'rgba(248, 250, 252, 0.65)' : 'rgba(87, 83, 78, 0.75)';
    ctx.lineWidth = 2;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(startPt.x + startPt.nx * halfW * side, startPt.y + startPt.ny * halfW * side);
      ctx.lineTo(endPt.x + endPt.nx * halfW * side, endPt.y + endPt.ny * halfW * side);
      ctx.stroke();
    }
    ctx.restore();
  }

  /**
   * Desenha outros corredores (mesmo sentido ou contrário) e pessoas passeando com cachorros na guia
   * na calçada estreita do Parcão de Gravataí.
   */
  private drawSidewalkNpc(ctx: CanvasRenderingContext2D, npc: SidewalkNpc, timeSec: number): void {
    // 1. Se for tutor com cachorro, desenha a guia e o cachorrinho primeiro!
    if (
      npc.kind === 'dog_walker' &&
      npc.dogX !== undefined &&
      npc.dogY !== undefined &&
      npc.dogColor
    ) {
      // Guia/coleira curvada ligando a mão da pessoa à coleira do cachorro
      const midX = (npc.x + npc.dogX) * 0.5;
      const midY = (npc.y + npc.dogY) * 0.5 + 3;
      ctx.save();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(npc.x, npc.y);
      ctx.quadraticCurveTo(midX, midY, npc.dogX, npc.dogY);
      ctx.stroke();
      ctx.restore();

      // Cachorrinho top-down animado (corpinho, orelhas caídas, focinho, patinhas e rabo abanando!)
      ctx.save();
      ctx.translate(npc.dogX, npc.dogY);
      ctx.rotate(npc.rotation);

      const wag = Math.sin(timeSec * 14 + npc.stridePhase) * 4;
      const step = Math.sin(npc.stridePhase * 1.8) * 2.5;

      // Sombra
      ctx.fillStyle = 'rgba(15, 23, 42, 0.3)';
      ctx.beginPath();
      ctx.ellipse(2, 3, 11, 6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Rabinho abanando (-X)
      ctx.strokeStyle = npc.dogColor;
      ctx.lineWidth = 2.6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-9, 0);
      ctx.lineTo(-14.5, wag);
      ctx.stroke();

      // Patinhas trotando
      ctx.fillStyle = '#451a03';
      ctx.beginPath();
      ctx.arc(5 + step, -4.8, 2, 0, Math.PI * 2);
      ctx.arc(5 - step, 4.8, 2, 0, Math.PI * 2);
      ctx.arc(-5 - step, -4.8, 2, 0, Math.PI * 2);
      ctx.arc(-5 + step, 4.8, 2, 0, Math.PI * 2);
      ctx.fill();

      // Corpo do cachorro
      ctx.fillStyle = npc.dogColor;
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.ellipse(-1, 0, 9, 4.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Coleira vermelha no pescoço
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(5.5, -4.2);
      ctx.lineTo(5.5, 4.2);
      ctx.stroke();

      // Cabeça + orelhinhas caídas + focinho (+X)
      ctx.fillStyle = npc.dogColor;
      ctx.beginPath();
      ctx.ellipse(9, 0, 4.8, 4.1, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#451a03';
      ctx.beginPath();
      ctx.ellipse(7.5, -4.2, 2.6, 1.5, -0.3, 0, Math.PI * 2);
      ctx.ellipse(7.5, 4.2, 2.6, 1.5, 0.3, 0, Math.PI * 2);
      ctx.fill();

      // Focinho preto
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.arc(13.2, 0, 1.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();
    }

    // 2. Desenha a pessoa (corredor ou tutor caminhando) em top-down
    ctx.save();
    ctx.translate(npc.x, npc.y);
    ctx.rotate(npc.rotation);

    const swing = Math.sin(npc.stridePhase) * (npc.kind === 'dog_walker' ? 4 : 8);

    // Sombra
    ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
    ctx.beginPath();
    ctx.ellipse(2, 3, 12, 14, 0, 0, Math.PI * 2);
    ctx.fill();

    // Tênis alternando na passada
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(swing, -5.5, 4.5, 2.8, 0, 0, Math.PI * 2);
    ctx.ellipse(-swing, 5.5, 4.5, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Braços balançando
    ctx.strokeStyle = npc.skinTone;
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -9.5);
    ctx.lineTo(-swing * 0.75, -10.5);
    ctx.moveTo(0, 9.5);
    ctx.lineTo(swing * 0.75, 10.5);
    ctx.stroke();

    // Tronco / camiseta esportiva
    ctx.fillStyle = npc.shirtColor;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, 0, 7.5, 10.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cabeça + cabelo
    ctx.fillStyle = npc.skinTone;
    ctx.beginPath();
    ctx.arc(2, 0, 5.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = npc.hairColor;
    ctx.beginPath();
    ctx.arc(0.8, 0, 5, Math.PI * 0.45, Math.PI * 1.55);
    ctx.fill();

    ctx.restore();
  }

  /**
   * Renderiza uma faixa completa de rua (meio-fio, asfalto/paver, textura de blocos,
   * faixas laterais e linha tracejada central). Reutilizada de forma idêntica na pista
   * principal e na pista duplicada esquerda.
   */
  private drawRoadway(
    ctx: CanvasRenderingContext2D,
    run: TrackPoint[],
    centerOffset: number,
    halfRoad: number,
    isPaver: boolean,
    isYellowCenter: boolean,
  ): void {
    // Meios-fios claros nos dois lados
    this.drawRibbon(ctx, run, centerOffset - halfRoad - 8, centerOffset - halfRoad, '#e2e8f0');
    this.drawRibbon(ctx, run, centerOffset + halfRoad, centerOffset + halfRoad + 8, '#e2e8f0');

    // Piso principal (paver bege ou asfalto cinza)
    this.drawRibbon(
      ctx,
      run,
      centerOffset - halfRoad,
      centerOffset + halfRoad,
      isPaver ? '#aba192' : '#3a404a',
    );

    if (isPaver) {
      this.drawPaverTexture(ctx, run, centerOffset, halfRoad);
    }

    // Faixas laterais e tracejado central
    const edgeColor = isPaver ? 'rgba(248, 250, 252, 0.55)' : 'rgba(248, 250, 252, 0.72)';
    this.drawOffsetLine(ctx, run, centerOffset - (halfRoad - 8), edgeColor, [], 2.5);
    this.drawOffsetLine(ctx, run, centerOffset + (halfRoad - 8), edgeColor, [], 2.5);
    this.drawOffsetLine(
      ctx,
      run,
      centerOffset,
      isYellowCenter ? '#eab308' : 'rgba(248, 250, 252, 0.85)',
      [22, 22],
      3.5,
    );
  }

  private drawSectorEnvironment(
    ctx: CanvasRenderingContext2D,
    run: TrackPoint[],
    halfRoad: number,
    totalLengthPx: number,
    decorator: ScenarioThemeDecorator,
    timeSec: number,
  ): void {
    const sector = run[0].sector;
    // Borda externa da pista duplicada esquerda (canteiro 46px + pista 2*halfRoad + meio-fio 8px)
    const leftOuter = halfRoad * 3 + 54;

    if (sector === 'parana_oeste') {
      // Esquerda: canteiro central gramado + calçada além da pista duplicada
      this.drawRibbon(ctx, run, -(halfRoad + 46), -(halfRoad + 8), '#4d7c1f');
      this.drawRibbon(ctx, run, -(leftOuter + 24), -leftOuter, '#c8bfb0');

      // Direita: gramado + Muro Ocre (recuado no trecho do Campinho + Gazebo RUIMNERS!)
      const beforePlaza = run.filter((p) => p.s / totalLengthPx <= 0.132);
      const plazaRun = run.filter((p) => {
        const u = p.s / totalLengthPx;
        return u >= 0.125 && u <= 0.252;
      });

      this.drawRibbon(ctx, run, halfRoad + 8, halfRoad + 185, '#65942d');
      if (beforePlaza.length >= 2) {
        this.drawWallRibbon(ctx, beforePlaza, halfRoad + 82, halfRoad + 100, '#c9893b', '#a1621d', decorator, timeSec);
      }
      if (plazaRun.length >= 2) {
        this.drawRibbon(ctx, plazaRun, halfRoad + 8, halfRoad + 185, '#689b2f');
        this.drawWallRibbon(ctx, plazaRun, halfRoad + 175, halfRoad + 193, '#c9893b', '#a1621d', decorator, timeSec);
      }
      this.drawRibbon(ctx, run, halfRoad + 193, halfRoad + 560, '#4f7a26');
    } else if (sector === 'av_alphaville') {
      // Esquerda: canteiro central de PEDRINHA/CASCALHO ROSADO + gramado amplo além da pista duplicada
      this.drawRibbon(ctx, run, -(halfRoad + 46), -(halfRoad + 8), '#b98a73');
      this.drawGravelDots(ctx, run, -(halfRoad + 27));
      this.drawRibbon(ctx, run, -(leftOuter + 320), -leftOuter, '#689f2e');

      // Direita: gramado amplo + pista paralela escura de corrida/caminhada + muro ocre ao fundo
      this.drawRibbon(ctx, run, halfRoad + 8, halfRoad + 236, '#6aa02f');
      this.drawRibbon(ctx, run, halfRoad + 52, halfRoad + 86, '#3d3a39');
      this.drawWallRibbon(ctx, run, halfRoad + 236, halfRoad + 252, '#c9893b', '#a1621d', decorator, timeSec);
    } else if (sector === 'parana_leste') {
      // Esquerda: canteiro gramado + barranco verde + Muro Ocre contínuo além da pista duplicada
      this.drawRibbon(ctx, run, -(halfRoad + 46), -(halfRoad + 8), '#4f8220');
      this.drawRibbon(ctx, run, -(leftOuter + 36), -leftOuter, '#608c2b');
      this.drawWallRibbon(ctx, run, -(leftOuter + 54), -(leftOuter + 36), '#c9893b', '#a1621d', decorator, timeSec);
      this.drawRibbon(ctx, run, -(leftOuter + 340), -(leftOuter + 54), '#4c7524');

      // Direita: mata fechada nativa do Arroio Barnabé
      this.drawRibbon(ctx, run, halfRoad + 8, halfRoad + 52, '#507d24');
      this.drawRibbon(ctx, run, halfRoad + 52, halfRoad + 520, '#1f4d20');
    } else {
      // R. São Paulo: pista simples de paver + calçadas + Muro Verde-Oliva (e tapume azul) à esquerda + mata à direita
      this.drawRibbon(ctx, run, -(halfRoad + 36), -(halfRoad + 8), '#b5ab9c');
      this.drawRibbon(ctx, run, -(halfRoad + 64), -(halfRoad + 36), '#65942d');

      const tapumeRun = run.filter((p) => {
        const u = p.s / totalLengthPx;
        return u >= 0.755 && u <= 0.825;
      });
      this.drawWallRibbon(ctx, run, -(halfRoad + 82), -(halfRoad + 64), '#8fa365', '#6e8147', decorator, timeSec);
      if (tapumeRun.length >= 2) {
        this.drawWallRibbon(ctx, tapumeRun, -(halfRoad + 74), -(halfRoad + 64), '#6b95a8', '#4d7385');
      }
      this.drawRibbon(ctx, run, -(halfRoad + 520), -(halfRoad + 82), '#4e7826');

      this.drawRibbon(ctx, run, halfRoad + 8, halfRoad + 34, '#b5ab9c');
      this.drawRibbon(ctx, run, halfRoad + 34, halfRoad + 520, '#2a5c28');
    }
  }

  private drawWallRibbon(
    ctx: CanvasRenderingContext2D,
    points: TrackPoint[],
    leftOffset: number,
    rightOffset: number,
    wallColor: string,
    capColor: string,
    decorator?: ScenarioThemeDecorator,
    timeSec = 0,
  ): void {
    // Sombra projetada do muro
    this.drawRibbon(ctx, points, leftOffset + 6, rightOffset + 8, 'rgba(15, 23, 42, 0.22)');
    // Corpo principal do muro
    this.drawRibbon(ctx, points, leftOffset, rightOffset, wallColor);
    // Linha de topo / rufo
    const mid = (leftOffset + rightOffset) * 0.5;
    this.drawOffsetLine(ctx, points, mid, capColor, [], 2);

    // Pilastras quadradas periódicas ao longo do muro
    ctx.fillStyle = capColor;
    for (let i = 0; i < points.length; i += 4) {
      const p = points[i];
      const wx = p.x + p.nx * mid;
      const wy = p.y + p.ny * mid;
      ctx.save();
      ctx.translate(wx, wy);
      ctx.rotate(Math.atan2(p.ny, p.nx));
      ctx.fillRect(-10, -5, 20, 10);
      ctx.restore();
    }

    // Decoração sazonal opcional no muro (ex: festões + laços + pisca-pisca no Natal)
    decorator?.decorateWall?.(ctx, points, mid, timeSec);
  }

  private drawPaverTexture(
    ctx: CanvasRenderingContext2D,
    points: TrackPoint[],
    centerOffset: number,
    halfRoad: number,
  ): void {
    ctx.save();
    ctx.strokeStyle = 'rgba(71, 63, 52, 0.14)';
    ctx.lineWidth = 1.5;
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      ctx.beginPath();
      ctx.moveTo(
        p.x + p.nx * (centerOffset - (halfRoad - 6)),
        p.y + p.ny * (centerOffset - (halfRoad - 6)),
      );
      ctx.lineTo(
        p.x + p.nx * (centerOffset + (halfRoad - 6)),
        p.y + p.ny * (centerOffset + (halfRoad - 6)),
      );
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawGravelDots(ctx: CanvasRenderingContext2D, points: TrackPoint[], centerOffset: number): void {
    ctx.save();
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      for (let j = -1; j <= 1; j++) {
        const jitter = ((i * 13 + j * 7) % 11) - 5;
        const x = p.x + p.nx * (centerOffset + j * 9 + jitter * 0.4);
        const y = p.y + p.ny * (centerOffset + j * 9 + jitter * 0.4);
        ctx.fillStyle = (i + j) % 2 === 0 ? 'rgba(254, 226, 206, 0.45)' : 'rgba(120, 53, 15, 0.25)';
        ctx.fillRect(x, y, 3, 3);
      }
    }
    ctx.restore();
  }

  private splitVisibleBySector(points: TrackPoint[]): TrackPoint[][] {
    const groups: TrackPoint[][] = [];
    let current: TrackPoint[] = [points[0]];
    for (let i = 1; i < points.length; i++) {
      if (points[i].sector !== current[0].sector) {
        current.push(points[i]); // 1 ponto de sobreposição para costura perfeita
        groups.push(current);
        current = [points[i]];
      } else {
        current.push(points[i]);
      }
    }
    if (current.length >= 2) groups.push(current);
    return groups;
  }

  private splitVisibleBySurface(points: TrackPoint[]): TrackPoint[][] {
    const groups: TrackPoint[][] = [];
    let current: TrackPoint[] = [points[0]];
    for (let i = 1; i < points.length; i++) {
      const sameSurface =
        points[i].isPaver === current[0].isPaver &&
        (points[i].sector === 'sao_paulo') === (current[0].sector === 'sao_paulo');
      if (!sameSurface) {
        current.push(points[i]);
        groups.push(current);
        current = [points[i]];
      } else {
        current.push(points[i]);
      }
    }
    if (current.length >= 2) groups.push(current);
    return groups;
  }

  private getVisibleSlice(points: TrackPoint[], minY: number, maxY: number): TrackPoint[] {
    let first = 0;
    let last = points.length - 1;

    for (let i = 0; i < points.length; i++) {
      if (points[i].y <= maxY) {
        first = Math.max(0, i - 2);
        break;
      }
    }
    for (let i = first; i < points.length; i++) {
      if (points[i].y < minY) {
        last = Math.min(points.length - 1, i + 2);
        break;
      }
    }

    return points.slice(first, last + 1);
  }

  private drawRibbon(
    ctx: CanvasRenderingContext2D,
    points: TrackPoint[],
    leftOffset: number,
    rightOffset: number,
    fillStyle: string,
  ): void {
    ctx.beginPath();
    const first = points[0];
    ctx.moveTo(first.x + first.nx * leftOffset, first.y + first.ny * leftOffset);
    for (let i = 1; i < points.length; i++) {
      const p = points[i];
      ctx.lineTo(p.x + p.nx * leftOffset, p.y + p.ny * leftOffset);
    }
    for (let i = points.length - 1; i >= 0; i--) {
      const p = points[i];
      ctx.lineTo(p.x + p.nx * rightOffset, p.y + p.ny * rightOffset);
    }
    ctx.closePath();
    ctx.fillStyle = fillStyle;
    ctx.fill();
  }

  private drawOffsetLine(
    ctx: CanvasRenderingContext2D,
    points: TrackPoint[],
    lateralOffset: number,
    strokeStyle: string,
    dash: number[],
    lineWidth: number,
  ): void {
    ctx.save();
    ctx.beginPath();
    const first = points[0];
    ctx.moveTo(first.x + first.nx * lateralOffset, first.y + first.ny * lateralOffset);
    for (let i = 1; i < points.length; i++) {
      const p = points[i];
      ctx.lineTo(p.x + p.nx * lateralOffset, p.y + p.ny * lateralOffset);
    }
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.setLineDash(dash);
    ctx.stroke();
    ctx.restore();
  }

  private drawLandmark(
    ctx: CanvasRenderingContext2D,
    lm: TrackLandmark,
    roadHalfWidth: number,
    decorator?: ScenarioThemeDecorator,
    timeSec = 0,
  ): void {
    ctx.save();
    ctx.translate(lm.x, lm.y);
    ctx.rotate(lm.rotation);

    if (lm.kind === 'crosswalk') {
      const stripes = 9;
      const totalW = roadHalfWidth * 2 - 22;
      const stripeW = totalW / (stripes * 2 - 1);
      ctx.fillStyle = 'rgba(248, 250, 252, 0.82)';
      for (let i = 0; i < stripes; i++) {
        const x = -totalW / 2 + i * stripeW * 2;
        ctx.fillRect(x, -16, stripeW, 32);
      }
    } else if (lm.kind === 'sports_court') {
      // Campinho de futebol cercado da R. Paraná (azul + verde + marcações + alambrado)
      const w = 114;
      const h = 196;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.fillRect(-w / 2 + 6, -h / 2 + 6, w, h);

      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(-w / 2, -h / 2, w, h);

      ctx.fillStyle = '#15803d';
      ctx.fillRect(-w / 2 + 10, -h / 2 + 14, w - 20, h - 28);

      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2;
      ctx.strokeRect(-w / 2 + 10, -h / 2 + 14, w - 20, h - 28);
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 10, 0);
      ctx.lineTo(w / 2 - 10, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, Math.PI * 2);
      ctx.stroke();

      // Áreas das traves
      ctx.strokeRect(-22, -h / 2 + 14, 44, 18);
      ctx.strokeRect(-22, h / 2 - 32, 44, 18);

      // Alambrado escuro ao redor
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 4;
      ctx.strokeRect(-w / 2, -h / 2, w, h);
    } else if (lm.kind === 'ruimners_gazebo') {
      this.drawRuimnersGazebo(ctx, decorator, timeSec);
    } else if (lm.kind === 'kiosk') {
      // Quiosque redondo de sapê/palha do Clube Alphaville (visto em 14.02.22)
      ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.beginPath();
      ctx.arc(8, 10, 62, 0, Math.PI * 2);
      ctx.fill();

      // Piso circular de pedra ao redor
      ctx.fillStyle = '#d6d3d1';
      ctx.beginPath();
      ctx.arc(0, 0, 68, 0, Math.PI * 2);
      ctx.fill();

      // Telhado cônico de sapê marrom-dourado
      ctx.fillStyle = '#8b6f47';
      ctx.beginPath();
      ctx.arc(0, 0, 56, 0, Math.PI * 2);
      ctx.fill();

      // Linhas radiais da palha
      ctx.strokeStyle = 'rgba(69, 45, 20, 0.48)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 16; i++) {
        const a = (i * Math.PI * 2) / 16;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * 55, Math.sin(a) * 55);
        ctx.stroke();
      }
      ctx.fillStyle = '#5c4023';
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
    } else if (lm.kind === 'ruimners_flag') {
      // Desenha em pé (sem girar pela curva) para o texto RUIMNERS ficar sempre legível!
      ctx.rotate(-lm.rotation);
      const bannerImg = decorator ? getPreloadedImage(decorator.windBannerImageUrl) : null;
      const sway = Math.sin(timeSec * 3.1 + lm.s * 0.01) * 0.045;

      // Sombra no gramado/meio-fio
      ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
      ctx.beginPath();
      ctx.ellipse(4, 2, 18, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      if (bannerImg && bannerImg.complete && bannerImg.naturalWidth > 0) {
        const w = 60;
        const h = 90; // proporção exata 2:3 de wind-banner.png (1024x1536)
        ctx.save();
        ctx.rotate(sway);
        ctx.drawImage(bannerImg, -w * 0.42, -h + 10, w, h);
        ctx.restore();
      } else {
        // Fallback procedural discreto se a imagem ainda não terminou de decodificar
        ctx.fillStyle = '#0f172a';
        ctx.strokeStyle = '#c8ff00';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(-14, -34, 28, 36, 8);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#c8ff00';
        ctx.font = '900 10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('RN', 0, -16);
      }
    } else if (lm.kind === 'protesters') {
      // Trio "FORA RUIMNERS" chacoalhando as placas na beira da pista!
      ctx.rotate(-lm.rotation);
      const protestersImg = getPreloadedImage(foraRuimnersImgUrl);
      const bounce = Math.abs(Math.sin(timeSec * 7.5 + lm.s * 0.02)) * 3.5;
      const tilt = Math.sin(timeSec * 7.5 + lm.s * 0.02) * 0.03;

      // Sombra sob o grupo
      ctx.fillStyle = 'rgba(15, 23, 42, 0.3)';
      ctx.beginPath();
      ctx.ellipse(0, 6, 56, 16, 0, 0, Math.PI * 2);
      ctx.fill();

      if (protestersImg && protestersImg.complete && protestersImg.naturalWidth > 0) {
        const w = 138;
        const h = 92; // proporção exata 3:2 de fora-ruimners.png (1536x1024)
        ctx.save();
        ctx.translate(0, -bounce);
        ctx.rotate(tilt);
        ctx.drawImage(protestersImg, -w / 2, -h + 14, w, h);
        ctx.restore();
      }
    } else if (lm.kind === 'start_easel') {
      // Placa cavalete preta "LARGADA RUIMNERS" no ponto de encontro
      ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.fillRect(-30, -14, 64, 34);

      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#c8ff00';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-34, -18, 68, 36, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('LARGADA', 0, -5);

      ctx.fillStyle = '#c8ff00';
      ctx.font = '900 8.5px system-ui, sans-serif';
      ctx.fillText('RUIMNERS', 0, 7);
    } else if (lm.kind === 'bus_stop_parada79') {
      // Abrigo azul curvado clássico da Parada 79 (Av. Dorival)
      ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
      ctx.beginPath();
      ctx.roundRect(-64, -15, 134, 34, 8);
      ctx.fill();

      // Piso cinza de embarque
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-68, -18, 136, 36);

      // Cobertura azul translúcida curvada
      ctx.fillStyle = '#1d4ed8';
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.roundRect(-62, -13, 124, 24, 7);
      ctx.fill();
      ctx.stroke();

      // Costelas estruturais do teto
      ctx.strokeStyle = 'rgba(219, 234, 254, 0.55)';
      ctx.lineWidth = 1.6;
      for (let x = -42; x <= 42; x += 21) {
        ctx.beginPath();
        ctx.moveTo(x, -13);
        ctx.lineTo(x, 11);
        ctx.stroke();
      }

      ctx.fillStyle = '#f8fafc';
      ctx.font = '900 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('PARADA 79', 0, -1);
    } else if (lm.kind === 'public_restroom') {
      // Pavilhão do Banheiro Público do Parcão (centro-oeste do gramado)
      ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.beginPath();
      ctx.roundRect(-42, -26, 90, 58, 6);
      ctx.fill();

      ctx.fillStyle = '#e2e8f0';
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-46, -30, 92, 60, 6);
      ctx.fill();
      ctx.stroke();

      // Telhado cinza-azulado em duas águas
      ctx.fillStyle = '#475569';
      ctx.fillRect(-40, -24, 80, 48);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-40, 0);
      ctx.lineTo(40, 0);
      ctx.stroke();

      ctx.fillStyle = '#f8fafc';
      ctx.font = '800 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('WC PARCÃO', 0, 0);
    } else if (lm.kind === 'playground') {
      // Parquinho infantil colorido sobre a Praça de Saibro
      ctx.strokeStyle = '#3b82f6';
      ctx.lineWidth = 3;
      ctx.strokeRect(-54, -46, 108, 92);

      // Escorregador amarelo/vermelho + casinha azul
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-38, -28, 28, 22);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-10, -23, 24, 12);

      // Balanço verde
      ctx.strokeStyle = '#16a34a';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.moveTo(22, -32);
      ctx.lineTo(22, 16);
      ctx.stroke();
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(16, -18, 12, 6);
      ctx.fillRect(16, -2, 12, 6);

      // Gira-gira colorido
      ctx.fillStyle = '#0ea5e9';
      ctx.beginPath();
      ctx.arc(-18, 22, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-30, 22);
      ctx.lineTo(-6, 22);
      ctx.moveTo(-18, 10);
      ctx.lineTo(-18, 34);
      ctx.stroke();
    }

    ctx.restore();
  }

  /**
   * Desenha o Gazebo oficial dos RUIMNERS logo após o campinho:
   * tenda piramidal preta (com banner RUIMNERS +VONTADE -DESCULPA voltado para a pista),
   * tenda azul de apoio ao lado e corredores da galera torcendo!
   */
  private drawRuimnersGazebo(
    ctx: CanvasRenderingContext2D,
    decorator?: ScenarioThemeDecorator,
    timeSec = 0,
  ): void {
    // 1. Tenda azul auxiliar ao lado (como nas fotos da galera)
    const auxSize = 54;
    const auxX = 12;
    const auxY = -68;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.fillRect(auxX - auxSize / 2 + 5, auxY - auxSize / 2 + 6, auxSize, auxSize);

    ctx.fillStyle = '#1d4ed8';
    ctx.strokeStyle = '#1e3a8a';
    ctx.lineWidth = 2;
    ctx.fillRect(auxX - auxSize / 2, auxY - auxSize / 2, auxSize, auxSize);
    ctx.strokeRect(auxX - auxSize / 2, auxY - auxSize / 2, auxSize, auxSize);

    ctx.strokeStyle = 'rgba(219, 234, 254, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(auxX - auxSize / 2, auxY - auxSize / 2);
    ctx.lineTo(auxX + auxSize / 2, auxY + auxSize / 2);
    ctx.moveTo(auxX + auxSize / 2, auxY - auxSize / 2);
    ctx.lineTo(auxX - auxSize / 2, auxY + auxSize / 2);
    ctx.stroke();

    // 2. Tenda piramidal PRETA oficial RUIMNERS (principal)
    const size = 84;
    const half = size / 2;
    const gx = 10;
    const gy = 8;

    // Sombra projetada
    ctx.fillStyle = 'rgba(15, 23, 42, 0.38)';
    ctx.fillRect(gx - half + 6, gy - half + 7, size, size);

    // 4 águas do teto piramidal preto/grafite
    ctx.fillStyle = '#18181b';
    ctx.fillRect(gx - half, gy - half, size, size);

    // Água esquerda (mais iluminada)
    ctx.fillStyle = '#27272a';
    ctx.beginPath();
    ctx.moveTo(gx - half, gy - half);
    ctx.lineTo(gx, gy);
    ctx.lineTo(gx - half, gy + half);
    ctx.closePath();
    ctx.fill();

    // Água superior
    ctx.fillStyle = '#222227';
    ctx.beginPath();
    ctx.moveTo(gx - half, gy - half);
    ctx.lineTo(gx + half, gy - half);
    ctx.lineTo(gx, gy);
    ctx.closePath();
    ctx.fill();

    // Vincos da estrutura piramidal em X + borda neon
    ctx.strokeStyle = '#3f3f46';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(gx - half, gy - half);
    ctx.lineTo(gx + half, gy + half);
    ctx.moveTo(gx + half, gy - half);
    ctx.lineTo(gx - half, gy + half);
    ctx.stroke();

    ctx.strokeStyle = '#c8ff00';
    ctx.lineWidth = 2;
    ctx.strokeRect(gx - half, gy - half, size, size);

    // Topo central da tenda
    ctx.fillStyle = '#09090b';
    ctx.beginPath();
    ctx.arc(gx, gy, 4, 0, Math.PI * 2);
    ctx.fill();

    // 3. Faixa oficial "RUIMNERS • +VONTADE -DESCULPA" voltada para a pista (lado -X)
    ctx.save();
    ctx.translate(gx - half - 4, gy);
    ctx.rotate(-Math.PI / 2);
    ctx.fillStyle = '#09090b';
    ctx.strokeStyle = '#c8ff00';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-36, -11, 72, 22, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#c8ff00';
    ctx.font = '900 9px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('RUIMNERS', 0, -2.5);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '700 5.5px system-ui, sans-serif';
    ctx.fillText('+VONTADE -DESCULPA', 0, 6);
    ctx.restore();

    // 4. Galera do grupo reunida na frente do gazebo torcendo! (mini corredores top-down)
    const crew = [
      { x: -46, y: -36, shirt: '#111827', hair: '#1e1b18' },
      { x: -49, y: -18, shirt: '#ec4899', hair: '#5c3a21' },
      { x: -48, y: 0, shirt: '#a3e635', hair: '#27272a' },
      { x: -50, y: 18, shirt: '#0ea5e9', hair: '#18181b' },
      { x: -46, y: 36, shirt: '#111827', hair: '#d4a359' },
      { x: -38, y: 54, shirt: '#f97316', hair: '#1e1b18' },
      { x: -40, y: -56, shirt: '#22c55e', hair: '#3f3f46' },
    ];

    for (const member of crew) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.3)';
      ctx.beginPath();
      ctx.ellipse(member.x + 2, member.y + 2, 7, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = member.shirt;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(member.x, member.y, 6, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = member.hair;
      ctx.beginPath();
      ctx.arc(member.x - 1, member.y, 4.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Decoração sazonal no gazebo (ex: pisca-pisca + pinheiro com presentes + gorros no Natal)
    decorator?.decorateGazebo?.(ctx, timeSec);
  }

  private drawStreetPainting(ctx: CanvasRenderingContext2D, pt: TrackPoint, label: string): void {
    ctx.save();
    ctx.translate(pt.x, pt.y);
    const angle = Math.atan2(pt.ny, pt.nx);
    ctx.rotate(angle);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
    ctx.beginPath();
    ctx.roundRect(-84, -14, 168, 28, 8);
    ctx.fill();

    ctx.fillStyle = 'rgba(248, 250, 252, 0.88)';
    ctx.font = '800 14px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 0);
    ctx.restore();
  }

  private drawStartFinishLine(
    ctx: CanvasRenderingContext2D,
    pt: TrackPoint,
    halfWidth: number,
    label: string,
    checkered: boolean,
  ): void {
    ctx.save();
    ctx.translate(pt.x, pt.y);
    const angle = Math.atan2(pt.ny, pt.nx);
    ctx.rotate(angle);

    const squares = 12;
    const sqW = (halfWidth * 2) / squares;
    const sqH = 14;

    if (checkered) {
      for (let row = 0; row < 2; row++) {
        for (let col = 0; col < squares; col++) {
          ctx.fillStyle = (row + col) % 2 === 0 ? '#f8fafc' : '#0f172a';
          ctx.fillRect(-halfWidth + col * sqW, -sqH + row * sqH, sqW, sqH);
        }
      }
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-halfWidth, -9, halfWidth * 2, 18);
      ctx.fillStyle = '#c8ff00';
      ctx.fillRect(-halfWidth, -3, halfWidth * 2, 6);
    }

    ctx.fillStyle = checkered ? '#c8ff00' : '#f8fafc';
    ctx.font = '900 18px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.8)';
    ctx.strokeText(label, 0, checkered ? -32 : 30);
    ctx.fillText(label, 0, checkered ? -32 : 30);

    ctx.restore();
  }

  private drawDistanceMarker(ctx: CanvasRenderingContext2D, pt: TrackPoint, label: string): void {
    ctx.save();
    ctx.translate(pt.x, pt.y);
    const angle = Math.atan2(pt.ny, pt.nx);
    ctx.rotate(angle);

    ctx.fillStyle = 'rgba(248, 250, 252, 0.28)';
    ctx.fillRect(
      -GAME_CONFIG.ROAD_HALF_WIDTH_PX + 14,
      -2,
      (GAME_CONFIG.ROAD_HALF_WIDTH_PX - 14) * 2,
      4,
    );

    ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
    ctx.font = '800 15px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, -16);
    ctx.restore();
  }

  private drawPuddle(ctx: CanvasRenderingContext2D, obs: TrackObstacle, timeSec: number): void {
    ctx.save();
    ctx.translate(obs.x, obs.y);
    ctx.rotate(obs.rotation);

    const rx = GAME_CONFIG.PUDDLE_RADIUS_X_PX;
    const ry = GAME_CONFIG.PUDDLE_RADIUS_Y_PX;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
    ctx.beginPath();
    ctx.ellipse(0, 0, rx + 4, ry + 3, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(56, 189, 248, 0.68)';
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    const shimmer = Math.sin(timeSec * 3.5 + obs.s * 0.01) * 2;
    ctx.fillStyle = 'rgba(224, 242, 254, 0.58)';
    ctx.beginPath();
    ctx.ellipse(-rx * 0.22 + shimmer, -ry * 0.22, rx * 0.42, ry * 0.26, -0.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawCone(
    ctx: CanvasRenderingContext2D,
    obs: TrackObstacle,
    decorator: ScenarioThemeDecorator,
  ): void {
    ctx.save();
    ctx.translate(obs.x, obs.y);

    // Sombra
    ctx.fillStyle = 'rgba(15, 23, 42, 0.36)';
    ctx.beginPath();
    ctx.arc(3, 4, GAME_CONFIG.CONE_RADIUS_PX, 0, Math.PI * 2);
    ctx.fill();

    // Base quadrada preta estilo RUIMNERS
    const base = GAME_CONFIG.CONE_RADIUS_PX * 1.45;
    ctx.fillStyle = '#18181b';
    ctx.strokeStyle = '#09090b';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(-base / 2, -base / 2, base, base, 4);
    ctx.fill();
    ctx.stroke();

    // Cone verde-limão neon (combinando com os cones da capa!)
    ctx.fillStyle = '#a3e635';
    ctx.beginPath();
    ctx.arc(0, 0, GAME_CONFIG.CONE_RADIUS_PX * 0.78, 0, Math.PI * 2);
    ctx.fill();

    // Faixa refletiva branca
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, GAME_CONFIG.CONE_RADIUS_PX * 0.46, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#65a30d';
    ctx.beginPath();
    ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
    decorator.decorateCone?.(ctx, obs.x, obs.y);
  }

  /**
   * Desenha o power-up flutuante "Raio RUIMNERS" (inspirado exatamente no raio
   * verde-limão neon abaixo da logo RUIMNERS), visível em todos os temas.
   */
  private drawRuimnersBolt(
    ctx: CanvasRenderingContext2D,
    powerup: TrackPowerup,
    timeSec: number,
  ): void {
    const phase = timeSec * 4.6 + powerup.s * 0.01;
    const bob = Math.sin(phase) * 5;
    const pulse = 0.88 + Math.sin(timeSec * 6.2 + powerup.s * 0.01) * 0.14;
    const tilt = Math.sin(timeSec * 3.1 + powerup.s * 0.01) * 0.08;

    ctx.save();
    ctx.translate(powerup.x, powerup.y);

    // 1. Halo brilhante + anel de energia verde-limão no asfalto
    const halo = ctx.createRadialGradient(0, 0, 4, 0, 0, 34 * pulse);
    halo.addColorStop(0, 'rgba(200, 255, 0, 0.42)');
    halo.addColorStop(0.6, 'rgba(200, 255, 0, 0.14)');
    halo.addColorStop(1, 'rgba(200, 255, 0, 0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(0, 0, 34 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // Anel tracejado girando no piso
    ctx.save();
    ctx.rotate(timeSec * 1.9);
    ctx.strokeStyle = 'rgba(200, 255, 0, 0.85)';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, 24 * pulse, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    // 2. Sombra no asfalto (encolhe suavemente conforme o raio sobe)
    const shadowScale = 1 - bob * 0.025;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
    ctx.beginPath();
    ctx.ellipse(0, 8, 22 * shadowScale, 7 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. Raiozinho icônico dos RUIMNERS flutuando acima da pista!
    ctx.save();
    ctx.translate(0, -10 - bob);
    ctx.rotate(tilt);

    // Brilho externo suave atrás do raio
    ctx.shadowColor = '#c8ff00';
    ctx.shadowBlur = 14;

    // Silhueta exata do raio horizontal afiado abaixo da logo RUIMNERS
    ctx.beginPath();
    ctx.moveTo(-29, 4);
    ctx.lineTo(5, -9);
    ctx.lineTo(-1, -1);
    ctx.lineTo(29, -5);
    ctx.lineTo(-4, 10);
    ctx.lineTo(1, 1.5);
    ctx.closePath();

    ctx.fillStyle = '#c8ff00';
    ctx.fill();
    ctx.shadowBlur = 0;

    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Filete de brilho interno branco-limão
    ctx.beginPath();
    ctx.moveTo(-18, 2);
    ctx.lineTo(1.5, -5);
    ctx.lineTo(-2.5, 0);
    ctx.lineTo(18, -3);
    ctx.strokeStyle = 'rgba(247, 254, 231, 0.85)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // 3 faíscas elétricas orbitando ao redor do raio
    for (let i = 0; i < 3; i++) {
      const a = timeSec * 3.8 + (i * Math.PI * 2) / 3;
      const sx = Math.cos(a) * 24;
      const sy = Math.sin(a) * 12;
      ctx.fillStyle = i % 2 === 0 ? '#f7fee7' : '#c8ff00';
      ctx.beginPath();
      ctx.arc(sx, sy, 2.2, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
    ctx.restore();
  }

  private drawCar(ctx: CanvasRenderingContext2D, obs: TrackObstacle): void {
    const halfL = obs.halfLength ?? GAME_CONFIG.CAR_HALF_LENGTH_PX;
    const halfW = obs.halfWidth ?? GAME_CONFIG.CAR_HALF_WIDTH_PX;
    const bodyColor = obs.color ?? '#dc2626';
    this.drawCarBody(ctx, obs.x, obs.y, obs.rotation, halfL, halfW, bodyColor, false);
  }

  private drawTrafficCar(ctx: CanvasRenderingContext2D, car: TrafficCar, timeSec: number): void {
    if (car.vehicleType === 'santa_sleigh') {
      this.drawSantaSleigh(ctx, car, timeSec);
      return;
    }
    this.drawCarBody(
      ctx,
      car.x,
      car.y,
      car.rotation,
      car.halfLength,
      car.halfWidth,
      car.color,
      true,
    );
  }

  /**
   * Desenha o veículo especial de Natal: Trenó vermelho e dourado do Papai Noel
   * com saco de presentes, puxado por 2 renas galopando (incluindo o Rudolph de nariz vermelho!).
   */
  private drawSantaSleigh(ctx: CanvasRenderingContext2D, car: TrafficCar, timeSec: number): void {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.rotation); // +X aponta para frente (renas na dianteira, trenó atrás)

    // 1. Halo mágico dourado projetado à frente do trenó e das renas
    const glowGrad = ctx.createLinearGradient(22, 0, 155, 0);
    glowGrad.addColorStop(0, 'rgba(254, 240, 138, 0.48)');
    glowGrad.addColorStop(0.5, 'rgba(251, 191, 36, 0.18)');
    glowGrad.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = glowGrad;
    ctx.beginPath();
    ctx.moveTo(22, -16);
    ctx.lineTo(155, -52);
    ctx.lineTo(155, 52);
    ctx.lineTo(22, 16);
    ctx.closePath();
    ctx.fill();

    // 2. Sombra suave do trenó no asfalto
    ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
    ctx.beginPath();
    ctx.roundRect(-50, -16, 56, 36, 10);
    ctx.fill();

    // 3. Patins metálicos dourados laterais do trenó
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const ry = side * 18;
      ctx.beginPath();
      ctx.moveTo(-51, ry);
      ctx.lineTo(6, ry);
      ctx.quadraticCurveTo(13, ry, 11, ry - side * 4);
      ctx.stroke();
    }

    // 4. Rédeas ligando o Papai Noel às duas renas
    const reinWave = Math.sin(timeSec * 15) * 1.2;
    ctx.strokeStyle = '#fde68a';
    ctx.lineWidth = 1.6;
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-6, side * 6);
      ctx.quadraticCurveTo(10, side * 9 + reinWave * side, 26, side * 11);
      ctx.stroke();
    }

    // 5. Carroceria do trenó (vermelho natalino + acabamento dourado)
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = '#fbbf24';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(-50, -15, 54, 30, 8);
    ctx.fill();
    ctx.stroke();

    // Assento interno escuro
    ctx.fillStyle = '#450a0a';
    ctx.beginPath();
    ctx.roundRect(-24, -11, 21, 22, 5);
    ctx.fill();

    // 6. Saco marrom cheio de presentes coloridos na traseira (-X)
    ctx.fillStyle = '#92400e';
    ctx.strokeStyle = '#451a03';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(-37, 0, 11, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Mini caixas de presente saindo do saco
    const gifts = [
      { x: -42, y: -6, w: 7, h: 7, box: '#22c55e', ribbon: '#fef08a' },
      { x: -34, y: 4, w: 7, h: 7, box: '#38bdf8', ribbon: '#ffffff' },
      { x: -43, y: 4, w: 6, h: 6, box: '#fbbf24', ribbon: '#dc2626' },
    ];
    for (const g of gifts) {
      ctx.fillStyle = g.box;
      ctx.fillRect(g.x, g.y, g.w, g.h);
      ctx.fillStyle = g.ribbon;
      ctx.fillRect(g.x + g.w * 0.4, g.y, 1.4, g.h);
      ctx.fillRect(g.x, g.y + g.h * 0.4, g.w, 1.4);
    }

    // 7. Papai Noel conduzindo o trenó (top-down)
    // Braços estendidos segurando as rédeas
    ctx.strokeStyle = '#b91c1c';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-14, -8);
    ctx.lineTo(-5, -6);
    ctx.moveTo(-14, 8);
    ctx.lineTo(-5, 6);
    ctx.stroke();

    // Luvas escuras
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.arc(-4.5, -6, 2.4, 0, Math.PI * 2);
    ctx.arc(-4.5, 6, 2.4, 0, Math.PI * 2);
    ctx.fill();

    // Casaco vermelho com gola/ombros largos
    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(-15, 0, 7.5, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Barba branca fofa apontando para frente
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(-9, 0, 4.5, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Gorro vermelho de Natal + pompom balançando ao vento
    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.arc(-14.5, 0, 6, 0, Math.PI * 2);
    ctx.fill();

    const pomSwing = Math.sin(timeSec * 12) * 2;
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(-15, 0);
    ctx.lineTo(-22, pomSwing);
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-23, pomSwing, 2.7, 0, Math.PI * 2);
    ctx.fill();

    // 8. Duas Renas galopando na frente (+X), com o Rudolph à esquerda!
    const reindeerList = [
      { y: -11, phase: 0, isRudolph: true },
      { y: 11, phase: Math.PI * 0.85, isRudolph: false },
    ];

    for (const deer of reindeerList) {
      const gallop = Math.sin(timeSec * 15 + deer.phase);
      const bx = 34 + gallop * 2.4;
      const by = deer.y;

      // Sombra da rena
      ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
      ctx.beginPath();
      ctx.ellipse(bx + 2, by + 3, 13, 5.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Patas galopando (dianteiras e traseiras)
      ctx.strokeStyle = '#5c3317';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(bx + 6, by - 3);
      ctx.lineTo(bx + 12 + gallop * 4, by - 4);
      ctx.moveTo(bx + 6, by + 3);
      ctx.lineTo(bx + 12 - gallop * 4, by + 4);
      ctx.moveTo(bx - 7, by - 3);
      ctx.lineTo(bx - 13 - gallop * 4, by - 4);
      ctx.moveTo(bx - 7, by + 3);
      ctx.lineTo(bx - 13 + gallop * 4, by + 4);
      ctx.stroke();

      // Corpo marrom castanho da rena
      ctx.fillStyle = '#92400e';
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(bx, by, 11.5, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Coleira / arreio vermelho com guizo dourado
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(bx + 4, by - 5);
      ctx.lineTo(bx + 4, by + 5);
      ctx.stroke();

      ctx.fillStyle = '#fbbf24';
      ctx.beginPath();
      ctx.arc(bx + 4, by, 1.8, 0, Math.PI * 2);
      ctx.fill();

      // Cabeça da rena (+X)
      const hx = bx + 13;
      ctx.fillStyle = '#78350f';
      ctx.beginPath();
      ctx.ellipse(hx, by, 5.2, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();

      // Galhadas (chifres) ramificadas
      ctx.strokeStyle = '#d6b47a';
      ctx.lineWidth = 1.5;
      for (const hornSide of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(hx - 1, by + hornSide * 2.5);
        ctx.lineTo(hx - 3, by + hornSide * 8.5);
        ctx.moveTo(hx - 2, by + hornSide * 5.5);
        ctx.lineTo(hx + 1.5, by + hornSide * 7.5);
        ctx.stroke();
      }

      // Nariz vermelho brilhante do Rudolph!
      if (deer.isRudolph) {
        const nosePulse = 0.65 + Math.sin(timeSec * 14) * 0.35;
        ctx.fillStyle = `rgba(239, 68, 68, ${0.42 * nosePulse})`;
        ctx.beginPath();
        ctx.arc(hx + 5.5, by, 6.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(hx + 5.2, by, 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  private drawCarBody(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    rotation: number,
    halfL: number,
    halfW: number,
    bodyColor: string,
    withHeadlightBeams: boolean,
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation); // +X aponta para frente do carro

    // Cones de luz dos faróis para carros em movimento
    if (withHeadlightBeams) {
      const grad = ctx.createLinearGradient(halfL, 0, halfL + 125, 0);
      grad.addColorStop(0, 'rgba(254, 249, 195, 0.42)');
      grad.addColorStop(1, 'rgba(254, 249, 195, 0)');
      ctx.fillStyle = grad;

      // Farol esquerdo e direito
      for (const side of [-1, 1]) {
        const ly = side * (halfW - 6);
        ctx.beginPath();
        ctx.moveTo(halfL - 2, ly - 3);
        ctx.lineTo(halfL + 125, ly - 24);
        ctx.lineTo(halfL + 125, ly + 24);
        ctx.lineTo(halfL - 2, ly + 3);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Sombra projetada no asfalto
    ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
    ctx.beginPath();
    ctx.roundRect(-halfL + 4, -halfW + 5, halfL * 2, halfW * 2, 10);
    ctx.fill();

    // Retrovisores
    ctx.fillStyle = bodyColor;
    ctx.fillRect(6, -halfW - 3, 6, 4);
    ctx.fillRect(6, halfW - 1, 6, 4);

    // Lataria principal
    ctx.fillStyle = bodyColor;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-halfL, -halfW, halfL * 2, halfW * 2, 9);
    ctx.fill();
    ctx.stroke();

    // Para-brisa dianteiro (+X) e vidro traseiro (-X)
    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.roundRect(6, -halfW + 4, 13, (halfW - 4) * 2, 4);
    ctx.fill();

    ctx.beginPath();
    ctx.roundRect(-24, -halfW + 5, 9, (halfW - 5) * 2, 3);
    ctx.fill();

    // Teto com brilho sutil
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.beginPath();
    ctx.roundRect(-14, -halfW + 5, 20, (halfW - 5) * 2, 4);
    ctx.fill();

    // Faróis dianteiros (+X) e lanternas traseiras vermelhas (-X)
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(halfL - 4, -halfW + 3, 3.5, 6);
    ctx.fillRect(halfL - 4, halfW - 9, 3.5, 6);

    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-halfL + 1, -halfW + 3, 3.5, 6);
    ctx.fillRect(-halfL + 1, halfW - 9, 3.5, 6);

    ctx.restore();
  }

  /**
   * Exibe um alerta pulsante na borda inferior da tela alinhado exatamente
   * à faixa do carro que está se aproximando por trás do corredor.
   */
  private drawRearTrafficWarnings(
    ctx: CanvasRenderingContext2D,
    viewportWidth: number,
    viewportHeight: number,
    screenAnchorX: number,
    cameraX: number,
    runnerS: number,
    trafficCars: TrafficCar[],
    timeSec: number,
  ): void {
    for (const car of trafficCars) {
      if (car.role !== 'overtaking') continue;
      const distBehind = runnerS - car.s;
      if (distBehind < 40 || distBehind > 760) continue;

      const rawScreenX = screenAnchorX + (car.x - cameraX);
      const clampedX = Math.max(64, Math.min(viewportWidth - 64, rawScreenX));
      const y = viewportHeight - 36;
      const pulse = 0.72 + Math.sin(timeSec * 16) * 0.28;

      const isSanta = car.vehicleType === 'santa_sleigh';
      const pillHalfW = isSanta ? 54 : 48;

      ctx.save();
      ctx.translate(clampedX, y);
      ctx.globalAlpha = pulse;

      // Pílula de alerta com seta apontando para cima (festiva dourada pro Trenó!)
      ctx.fillStyle = isSanta ? 'rgba(185, 28, 28, 0.96)' : 'rgba(220, 38, 38, 0.92)';
      ctx.strokeStyle = isSanta ? '#fbbf24' : '#fef08a';
      ctx.lineWidth = isSanta ? 3 : 2.5;
      ctx.beginPath();
      ctx.roundRect(-pillHalfW, -18, pillHalfW * 2, 34, 12);
      ctx.fill();
      ctx.stroke();

      // Seta apontando para cima acima do badge
      ctx.fillStyle = isSanta ? '#fbbf24' : '#fef08a';
      ctx.beginPath();
      ctx.moveTo(0, -28);
      ctx.lineTo(-9, -18);
      ctx.lineTo(9, -18);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 12px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isSanta ? '🎅 TRENÓ!' : '⚠️ CARRO', 0, -1);

      ctx.restore();
    }
  }

  private drawSceneryProp(
    ctx: CanvasRenderingContext2D,
    prop: SceneryProp,
    decorator: ScenarioThemeDecorator,
    timeSec: number,
  ): void {
    ctx.save();
    ctx.translate(prop.x, prop.y);
    ctx.rotate(prop.rotation);

    if (prop.kind === 'house') {
      const w = prop.width ?? 76;
      const h = prop.height ?? 90;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.fillRect(-w / 2 + 6, -h / 2 + 6, w, h);

      // Platibanda moderna do condomínio
      ctx.fillStyle = prop.secondaryColor ?? '#cbd5e1';
      ctx.fillRect(-w / 2, -h / 2, w, h);

      ctx.fillStyle = prop.color;
      ctx.fillRect(-w / 2 + 6, -h / 2 + 6, w - 12, h - 12);

      // Detalhe arquitetônico / claraboia
      ctx.fillStyle = 'rgba(15, 23, 42, 0.35)';
      ctx.fillRect(-w / 4, -h / 4, w * 0.5, h * 0.34);
    } else if (prop.kind === 'tree' || prop.kind === 'forest_canopy') {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
      ctx.beginPath();
      ctx.arc(5, 6, prop.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = prop.color;
      ctx.beginPath();
      ctx.arc(0, 0, prop.radius, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(134, 239, 172, 0.2)';
      ctx.beginPath();
      ctx.arc(-prop.radius * 0.22, -prop.radius * 0.22, prop.radius * 0.58, 0, Math.PI * 2);
      ctx.fill();
    } else if (prop.kind === 'bush') {
      ctx.fillStyle = prop.color;
      ctx.beginPath();
      ctx.arc(0, 0, prop.radius, 0, Math.PI * 2);
      ctx.fill();
    } else if (prop.kind === 'lamp') {
      ctx.fillStyle = 'rgba(254, 240, 138, 0.14)';
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#475569';
      ctx.beginPath();
      ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
      ctx.fill();
    } else if (prop.kind === 'bench') {
      // Banco de praça top-down (azul/madeira como nas fotos do Parcão)
      ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.fillRect(-14, -4, 30, 11);
      ctx.fillStyle = prop.color;
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 1.2;
      ctx.fillRect(-15, -5, 30, 10);
      ctx.strokeRect(-15, -5, 30, 10);
    } else if (prop.kind === 'bin') {
      // Lixeira verde grande de reciclagem do Parcão
      ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.fillRect(-8, -7, 19, 17);
      ctx.fillStyle = '#15803d';
      ctx.strokeStyle = '#052e16';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(-9, -8, 18, 16, 4);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-5, -3, 10, 4);
    }

    ctx.restore();

    if (prop.kind === 'tree') {
      decorator.decorateTree?.(ctx, prop.x, prop.y, prop.radius, timeSec);
    } else if (prop.kind === 'lamp') {
      decorator.decorateLamp?.(ctx, prop.x, prop.y, timeSec);
    }
  }

  /**
   * Renderiza o corredor adversário no Duelo 1v1 ao vivo usando o mesmo RunnerRenderer
   * (incluindo o carrinho verde do Padre Walker!) + plaquinha flutuante com o nome do rival.
   */
  private drawRemoteOpponent(
    ctx: CanvasRenderingContext2D,
    remote: RemoteRunnerRenderData,
    theme: SeasonTheme,
    timeSec: number,
  ): void {
    ctx.save();
    ctx.globalAlpha = 0.92;
    this.runnerRenderer.draw(ctx, {
      runner: remote.runner,
      athlete: remote.athlete,
      zone: remote.zone,
      theme,
      timeSec,
    });
    ctx.restore();

    // Plaquinha flutuante com o nome do rival acima do boneco
    ctx.save();
    ctx.translate(remote.runner.x, remote.runner.y - 38);
    const label = `⚔️ ${remote.playerName}`;
    ctx.font = '800 11px system-ui, -apple-system, sans-serif';
    const textW = ctx.measureText(label).width;
    const pillW = Math.max(54, textW + 14);

    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-pillW / 2, -11, pillW, 20, 999);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#e0f2fe';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, -0.5);
    ctx.restore();
  }

  private drawParticles(ctx: CanvasRenderingContext2D, particles: Particle[]): void {
    for (const p of particles) {
      const alpha = Math.max(0, p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  private drawCallouts(ctx: CanvasRenderingContext2D, callouts: FloatingCallout[]): void {
    for (const c of callouts) {
      const alpha = Math.max(0, Math.min(1, (c.life / c.maxLife) * 1.4));
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '800 15px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.85)';
      ctx.strokeText(c.text, c.x, c.y);
      ctx.fillStyle = c.color;
      ctx.fillText(c.text, c.x, c.y);
      ctx.restore();
    }
  }
}
