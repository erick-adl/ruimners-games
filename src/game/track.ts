import { GAME_CONFIG } from './config';
import type {
  TrackId,
  TrackObstacle,
  TrackPoint,
  TrackPowerup,
  TrackProjection,
  TrackSector,
  Vec2,
} from './types';

export interface SceneryProp {
  kind: 'tree' | 'bush' | 'lamp' | 'house' | 'forest_canopy' | 'bench' | 'bin';
  x: number;
  y: number;
  radius: number;
  rotation: number;
  color: string;
  secondaryColor?: string;
  width?: number;
  height?: number;
}

export interface TrackLandmark {
  kind:
    | 'ruimners_flag'
    | 'start_easel'
    | 'sports_court'
    | 'ruimners_gazebo'
    | 'protesters'
    | 'kiosk'
    | 'crosswalk'
    | 'bus_stop_parada79'
    | 'public_restroom'
    | 'playground';
  x: number;
  y: number;
  s: number;
  rotation: number; // ângulo alinhado à normal direita ou tangente da pista
  side?: 'left' | 'right';
  label?: string;
}

export interface ParcaoBoulder {
  x: number;
  y: number;
  rx: number;
  ry: number;
  rotation: number;
  shade: string;
}

export interface ParcaoOuterCar {
  x: number;
  y: number;
  rotation: number;
  color: string;
  halfWidth: number;
  halfLength: number;
}

export interface ParcaoTrackDetails {
  lakeCenter: Vec2;
  lakePolygon: Vec2[];
  lilyPads: Array<{ x: number; y: number; rx: number; ry: number; rot: number }>;
  boulders: ParcaoBoulder[];
  saibroPlaza: { x: number; y: number; width: number; height: number };
  tunnelStartS: number;
  tunnelEndS: number;
  outerParkedCars: ParcaoOuterCar[];
  directionArrowsS: number[];
}

export interface TrackData {
  id: TrackId;
  name: string;
  isLoop: boolean;
  totalLaps: number;
  lapLengthPx: number;
  points: TrackPoint[];
  startIndex: number;
  finishIndex: number;
  totalLengthPx: number;
  roadHalfWidthPx: number;
  maxLateralOffsetPx: number;
  obstacles: TrackObstacle[];
  powerups: TrackPowerup[];
  scenery: SceneryProp[];
  landmarks: TrackLandmark[];
  distanceMarkers: Array<{ label: string; s: number; point: TrackPoint }>;
  streetMarkings: Array<{ label: string; s: number; point: TrackPoint }>;
  parcaoDetails?: ParcaoTrackDetails;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Define o perfil de curvas suaves do percurso contínuo de Alphaville Gravataí.
 * Mantém largada e chegada retas e cria curvas naturais entre os 4 setores.
 */
function curveOffsetX(u: number): number {
  const envelope = smoothstep(0.03, 0.11, u) * (1 - smoothstep(0.9, 0.97, u));
  const wave1 = Math.sin(u * Math.PI * 2.0) * 250;
  const wave2 = Math.sin(u * Math.PI * 4.5 - 0.5) * 140;
  const wave3 = Math.cos(u * Math.PI * 3.0 + 0.3) * 85;
  return envelope * (wave1 + wave2 + wave3);
}

function resolveSectorInfo(progress: number): {
  sector: TrackSector;
  streetLabel: string;
  isPaver: boolean;
} {
  if (progress < 0.25) {
    return {
      sector: 'parana_oeste',
      streetLabel: 'R. Paraná',
      isPaver: progress < 0.13,
    };
  }
  if (progress < 0.5) {
    return {
      sector: 'av_alphaville',
      streetLabel: 'Av. Alphaville',
      isPaver: false,
    };
  }
  if (progress < 0.75) {
    return {
      sector: 'parana_leste',
      streetLabel: 'R. Paraná • Mata',
      isPaver: false,
    };
  }
  return {
    sector: 'sao_paulo',
    streetLabel: 'R. São Paulo',
    isPaver: true,
  };
}

/**
 * Constrói o percurso real de Alphaville Gravataí (1.0 km em escala arcade)
 * em 4 setores reconhecíveis: R. Paraná Oeste → Av. Alphaville → R. Paraná Leste → R. São Paulo.
 */
export function createAlphavilleTrack(): TrackData {
  const physicalMeters = (GAME_CONFIG.COURSE_DISTANCE_KM * 1000) / GAME_CONFIG.DISTANCE_SCALE;
  const targetCoursePx = physicalMeters * GAME_CONFIG.PIXELS_PER_METER;
  const roadHalfWidthPx = GAME_CONFIG.ROAD_HALF_WIDTH_PX;

  const stepY = 24;
  const leadInSteps = 18;
  const runoffSteps = 24;

  const rawCourseCoords: Vec2[] = [];
  let accumulatedS = 0;
  let y = 0;
  const approxVerticalSpan = targetCoursePx * 0.96;

  rawCourseCoords.push({ x: curveOffsetX(0), y: 0 });
  while (accumulatedS < targetCoursePx) {
    y -= stepY;
    const u = Math.min(1, Math.abs(y) / approxVerticalSpan);
    const x = curveOffsetX(u);
    const prev = rawCourseCoords[rawCourseCoords.length - 1];
    accumulatedS += Math.hypot(x - prev.x, y - prev.y);
    rawCourseCoords.push({ x, y });
  }

  const allCoords: Vec2[] = [];
  const startCoord = rawCourseCoords[0];
  for (let i = leadInSteps; i >= 1; i--) {
    allCoords.push({ x: startCoord.x, y: startCoord.y + i * stepY });
  }
  const startIndex = allCoords.length;
  for (const pt of rawCourseCoords) {
    allCoords.push(pt);
  }
  const finishIndex = allCoords.length - 1;
  const endCoord = rawCourseCoords[rawCourseCoords.length - 1];
  for (let i = 1; i <= runoffSteps; i++) {
    allCoords.push({ x: endCoord.x, y: endCoord.y - i * stepY });
  }

  const sValues: number[] = new Array(allCoords.length).fill(0);
  for (let i = startIndex + 1; i < allCoords.length; i++) {
    const prev = allCoords[i - 1];
    const curr = allCoords[i];
    sValues[i] = sValues[i - 1] + Math.hypot(curr.x - prev.x, curr.y - prev.y);
  }
  for (let i = startIndex - 1; i >= 0; i--) {
    const next = allCoords[i + 1];
    const curr = allCoords[i];
    sValues[i] = sValues[i + 1] - Math.hypot(next.x - curr.x, next.y - curr.y);
  }

  const totalLengthPx = sValues[finishIndex];
  const points: TrackPoint[] = allCoords.map((pt, i) => {
    const prev = allCoords[Math.max(0, i - 1)];
    const next = allCoords[Math.min(allCoords.length - 1, i + 1)];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;
    const nx = -ty;
    const ny = tx;
    const progress = Math.max(0, Math.min(1, sValues[i] / totalLengthPx));
    const sectorInfo = resolveSectorInfo(progress);

    return {
      x: pt.x,
      y: pt.y,
      s: sValues[i],
      tx,
      ty,
      nx,
      ny,
      sector: sectorInfo.sector,
      streetLabel: sectorInfo.streetLabel,
      isPaver: sectorInfo.isPaver,
    };
  });

  const obstacles = generateObstacles(points, totalLengthPx, roadHalfWidthPx);
  const powerups = generatePowerups(points, totalLengthPx, roadHalfWidthPx);
  const scenery = generateScenery(points, totalLengthPx, roadHalfWidthPx);
  const landmarks = generateLandmarks(points, totalLengthPx, roadHalfWidthPx);

  const distanceMarkers = [0.25, 0.5, 0.75].map((fraction) => {
    const targetS = fraction * totalLengthPx;
    const meters = Math.round(fraction * GAME_CONFIG.COURSE_DISTANCE_KM * 1000);
    return {
      label: `${meters}m`,
      s: targetS,
      point: sampleTrackAtS(points, targetS),
    };
  });

  const streetMarkings = [
    { fraction: 0.045, label: 'R. PARANÁ' },
    { fraction: 0.285, label: 'AV. ALPHAVILLE' },
    { fraction: 0.545, label: 'R. PARANÁ' },
    { fraction: 0.785, label: 'R. SÃO PAULO' },
  ].map((item) => {
    const targetS = item.fraction * totalLengthPx;
    return {
      label: item.label,
      s: targetS,
      point: sampleTrackAtS(points, targetS),
    };
  });

  return {
    id: 'alphaville',
    name: 'Alphaville Gravataí',
    isLoop: false,
    totalLaps: 1,
    lapLengthPx: totalLengthPx,
    points,
    startIndex,
    finishIndex,
    totalLengthPx,
    roadHalfWidthPx,
    maxLateralOffsetPx: GAME_CONFIG.MAX_LATERAL_OFFSET_PX,
    obstacles,
    powerups,
    scenery,
    landmarks,
    distanceMarkers,
    streetMarkings,
  };
}

/** Alias de compatibilidade com código/testes anteriores. */
export const createOrlaTrack = createAlphavilleTrack;

/**
 * Amostra um ponto interpolado ao longo da pista para uma distância s (px).
 */
export function sampleTrackAtS(points: TrackPoint[], targetS: number): TrackPoint {
  if (targetS <= points[0].s) return points[0];
  if (targetS >= points[points.length - 1].s) return points[points.length - 1];

  let lo = 0;
  let hi = points.length - 1;
  while (lo + 1 < hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid].s <= targetS) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const a = points[lo];
  const b = points[hi];
  const span = b.s - a.s || 1;
  const t = (targetS - a.s) / span;

  const tx = a.tx + (b.tx - a.tx) * t;
  const ty = a.ty + (b.ty - a.ty) * t;
  const tLen = Math.hypot(tx, ty) || 1;
  const ntx = tx / tLen;
  const nty = ty / tLen;

  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    s: targetS,
    tx: ntx,
    ty: nty,
    nx: -nty,
    ny: ntx,
    sector: t < 0.5 ? a.sector : b.sector,
    streetLabel: t < 0.5 ? a.streetLabel : b.streetLabel,
    isPaver: t < 0.5 ? a.isPaver : b.isPaver,
  };
}

function generateObstacles(
  points: TrackPoint[],
  totalLengthPx: number,
  roadHalfWidthPx: number,
): TrackObstacle[] {
  const obstacles: TrackObstacle[] = [];

  type ObstacleBlueprint =
    | { fraction: number; kind: 'cone' | 'puddle'; lane: number }
    | { fraction: number; kind: 'car'; side: 'left' | 'right'; color: string };

  const blueprint: ObstacleBlueprint[] = [
    // Setor 1: R. Paraná Oeste
    { fraction: 0.09, kind: 'cone', lane: -0.42 },
    { fraction: 0.135, kind: 'puddle', lane: 0.35 },
    { fraction: 0.185, kind: 'cone', lane: 0.45 },
    { fraction: 0.225, kind: 'cone', lane: -0.15 },

    // Setor 2: Av. Alphaville (carros estacionados próximos ao clube + cones + poças)
    { fraction: 0.275, kind: 'puddle', lane: -0.45 },
    { fraction: 0.315, kind: 'car', side: 'right', color: '#dc2626' }, // carro vermelho
    { fraction: 0.365, kind: 'cone', lane: -0.2 },
    { fraction: 0.405, kind: 'car', side: 'right', color: '#cbd5e1' }, // carro prata
    { fraction: 0.46, kind: 'puddle', lane: 0.15 },

    // Setor 3: R. Paraná Leste (Muro Ocre + Mata + carro vermelho na via como na foto!)
    { fraction: 0.515, kind: 'cone', lane: -0.48 },
    { fraction: 0.56, kind: 'car', side: 'right', color: '#ef4444' }, // sedan vermelho R. Paraná
    { fraction: 0.61, kind: 'puddle', lane: -0.25 },
    { fraction: 0.655, kind: 'car', side: 'left', color: '#f8fafc' }, // carro branco
    { fraction: 0.705, kind: 'cone', lane: 0.35 },
    { fraction: 0.735, kind: 'car', side: 'right', color: '#1e293b' }, // carro grafite

    // Setor 4: R. São Paulo (Paver + Muro Verde-Oliva + SUV branco no final!)
    { fraction: 0.79, kind: 'puddle', lane: -0.35 },
    { fraction: 0.83, kind: 'cone', lane: 0.32 },
    { fraction: 0.87, kind: 'car', side: 'right', color: '#e2e8f0' }, // SUV branco R. São Paulo
    { fraction: 0.915, kind: 'cone', lane: -0.42 },
    { fraction: 0.945, kind: 'cone', lane: 0.28 },
  ];

  const usableHalfWidth = roadHalfWidthPx - 28;
  const carCurbOffset = roadHalfWidthPx - GAME_CONFIG.CAR_HALF_WIDTH_PX - 6;

  blueprint.forEach((item, index) => {
    const s = item.fraction * totalLengthPx;
    const pt = sampleTrackAtS(points, s);

    if (item.kind === 'car') {
      const lateralOffset = item.side === 'right' ? carCurbOffset : -carCurbOffset;
      const x = pt.x + pt.nx * lateralOffset;
      const y = pt.y + pt.ny * lateralOffset;
      const heading = Math.atan2(pt.ty, pt.tx);

      obstacles.push({
        id: `obs-${index}`,
        kind: 'car',
        x,
        y,
        s,
        lateralOffset,
        radius: GAME_CONFIG.CAR_HALF_LENGTH_PX,
        rotation: heading,
        halfWidth: GAME_CONFIG.CAR_HALF_WIDTH_PX,
        halfLength: GAME_CONFIG.CAR_HALF_LENGTH_PX,
        color: item.color,
        hit: false,
      });
      return;
    }

    const lateralOffset = item.lane * usableHalfWidth;
    const x = pt.x + pt.nx * lateralOffset;
    const y = pt.y + pt.ny * lateralOffset;
    const radius =
      item.kind === 'cone'
        ? GAME_CONFIG.CONE_RADIUS_PX
        : (GAME_CONFIG.PUDDLE_RADIUS_X_PX + GAME_CONFIG.PUDDLE_RADIUS_Y_PX) * 0.5;

    obstacles.push({
      id: `obs-${index}`,
      kind: item.kind,
      x,
      y,
      s,
      lateralOffset,
      radius,
      rotation: ((index * 1.37) % Math.PI) - Math.PI / 2,
      hit: false,
    });
  });

  return obstacles;
}

/**
 * Gera 2 power-ups "Raio RUIMNERS" flutuantes em pontos estratégicos e livres
 * de obstáculos (~34% na Av. Alphaville e ~68% na R. Paraná • Mata).
 */
function generatePowerups(
  points: TrackPoint[],
  totalLengthPx: number,
  roadHalfWidthPx: number,
): TrackPowerup[] {
  const usableHalfWidth = roadHalfWidthPx - 36;
  const blueprint: Array<{ fraction: number; lane: number }> = [
    { fraction: 0.34, lane: 0.12 },  // meio da Av. Alphaville (livre de carros/cones)
    { fraction: 0.68, lane: -0.1 },  // R. Paraná • Mata rumo ao sprint final
  ];

  return blueprint.map((item, idx) => {
    const s = item.fraction * totalLengthPx;
    const pt = sampleTrackAtS(points, s);
    const lateralOffset = item.lane * usableHalfWidth;
    return {
      id: `bolt-${idx}`,
      kind: 'ruimners_bolt',
      x: pt.x + pt.nx * lateralOffset,
      y: pt.y + pt.ny * lateralOffset,
      s,
      lateralOffset,
      radius: GAME_CONFIG.BOLT_PICKUP_RADIUS_PX,
      collected: false,
    };
  });
}

function generateLandmarks(
  points: TrackPoint[],
  totalLengthPx: number,
  roadHalfWidthPx: number,
): TrackLandmark[] {
  const landmarks: TrackLandmark[] = [];

  // Wind-banners RUIMNERS na largada (par esquerdo e direito)
  const startS = -22;
  const startPt = sampleTrackAtS(points, startS);
  const startAngle = Math.atan2(startPt.ny, startPt.nx);
  landmarks.push({
    kind: 'ruimners_flag',
    x: startPt.x - startPt.nx * (roadHalfWidthPx + 24),
    y: startPt.y - startPt.ny * (roadHalfWidthPx + 24),
    s: startS,
    rotation: startAngle,
    side: 'left',
  });
  landmarks.push({
    kind: 'ruimners_flag',
    x: startPt.x + startPt.nx * (roadHalfWidthPx + 24),
    y: startPt.y + startPt.ny * (roadHalfWidthPx + 24),
    s: startS,
    rotation: startAngle,
    side: 'right',
  });

  // Wind-banners adicionais ao longo das laterais da pista (Gazebo, Av. Alphaville, 500m, R. São Paulo)
  const extraBanners: Array<{ fraction: number; side: 'left' | 'right' }> = [
    { fraction: 0.195, side: 'right' }, // antes do Gazebo RUIMNERS
    { fraction: 0.235, side: 'right' }, // depois do Gazebo RUIMNERS
    { fraction: 0.30, side: 'right' },  // entrada da Av. Alphaville
    { fraction: 0.50, side: 'right' },  // marca dos 500m
    { fraction: 0.77, side: 'left' },   // entrada da R. São Paulo
  ];
  for (const banner of extraBanners) {
    const s = banner.fraction * totalLengthPx;
    const pt = sampleTrackAtS(points, s);
    const sign = banner.side === 'right' ? 1 : -1;
    const offset = roadHalfWidthPx + 26;
    landmarks.push({
      kind: 'ruimners_flag',
      x: pt.x + pt.nx * offset * sign,
      y: pt.y + pt.ny * offset * sign,
      s,
      rotation: Math.atan2(pt.ny, pt.nx),
      side: banner.side,
    });
  }

  // Chatos com placas "FORA RUIMNERS" em 3 pontos estratégicos na beira da pista
  const protesterSpots: Array<{ fraction: number; side: 'left' | 'right'; offset: number }> = [
    { fraction: 0.36, side: 'right', offset: roadHalfWidthPx + 76 }, // Av. Alphaville (gramado direito)
    { fraction: 0.63, side: 'left', offset: roadHalfWidthPx + 42 },  // R. Paraná Leste (canteiro)
    { fraction: 0.86, side: 'left', offset: roadHalfWidthPx + 58 },  // R. São Paulo (junto ao muro verde)
  ];
  for (const spot of protesterSpots) {
    const s = spot.fraction * totalLengthPx;
    const pt = sampleTrackAtS(points, s);
    const sign = spot.side === 'right' ? 1 : -1;
    landmarks.push({
      kind: 'protesters',
      x: pt.x + pt.nx * spot.offset * sign,
      y: pt.y + pt.ny * spot.offset * sign,
      s,
      rotation: 0,
      side: spot.side,
    });
  }

  const easelS = 12;
  const easelPt = sampleTrackAtS(points, easelS);
  landmarks.push({
    kind: 'start_easel',
    x: easelPt.x + easelPt.nx * (roadHalfWidthPx + 42),
    y: easelPt.y + easelPt.ny * (roadHalfWidthPx + 42),
    s: easelS,
    rotation: Math.atan2(easelPt.ny, easelPt.nx),
    label: 'LARGADA',
  });

  // Campinho de futebol cercado na R. Paraná Oeste (gramado direito, bem visível no PC e celular)
  const courtS = 0.165 * totalLengthPx;
  const courtPt = sampleTrackAtS(points, courtS);
  landmarks.push({
    kind: 'sports_court',
    x: courtPt.x + courtPt.nx * (roadHalfWidthPx + 88),
    y: courtPt.y + courtPt.ny * (roadHalfWidthPx + 88),
    s: courtS,
    rotation: Math.atan2(courtPt.ny, courtPt.nx),
  });

  // Gazebo oficial dos RUIMNERS logo depois do campinho (tenda preta + banner + galera torcendo!)
  const gazeboS = 0.215 * totalLengthPx;
  const gazeboPt = sampleTrackAtS(points, gazeboS);
  landmarks.push({
    kind: 'ruimners_gazebo',
    x: gazeboPt.x + gazeboPt.nx * (roadHalfWidthPx + 74),
    y: gazeboPt.y + gazeboPt.ny * (roadHalfWidthPx + 74),
    s: gazeboS,
    rotation: Math.atan2(gazeboPt.ny, gazeboPt.nx),
  });

  // Faixas de pedestre + Quiosque redondo de sapê na Av. Alphaville (Clube)
  for (const f of [0.42, 0.485]) {
    const cwS = f * totalLengthPx;
    const cwPt = sampleTrackAtS(points, cwS);
    landmarks.push({
      kind: 'crosswalk',
      x: cwPt.x,
      y: cwPt.y,
      s: cwS,
      rotation: Math.atan2(cwPt.ny, cwPt.nx),
    });
  }

  const kioskS = 0.45 * totalLengthPx;
  const kioskPt = sampleTrackAtS(points, kioskS);
  landmarks.push({
    kind: 'kiosk',
    x: kioskPt.x + kioskPt.nx * (roadHalfWidthPx + 148),
    y: kioskPt.y + kioskPt.ny * (roadHalfWidthPx + 148),
    s: kioskS,
    rotation: 0,
  });

  // Bandeiras RUIMNERS na linha de chegada (R. São Paulo)
  const finishS = totalLengthPx + 18;
  const finishPt = sampleTrackAtS(points, finishS);
  const finishAngle = Math.atan2(finishPt.ny, finishPt.nx);
  landmarks.push({
    kind: 'ruimners_flag',
    x: finishPt.x - finishPt.nx * (roadHalfWidthPx + 24),
    y: finishPt.y - finishPt.ny * (roadHalfWidthPx + 24),
    s: finishS,
    rotation: finishAngle,
  });
  landmarks.push({
    kind: 'ruimners_flag',
    x: finishPt.x + finishPt.nx * (roadHalfWidthPx + 24),
    y: finishPt.y + finishPt.ny * (roadHalfWidthPx + 24),
    s: finishS,
    rotation: finishAngle,
  });

  return landmarks;
}

function generateScenery(
  points: TrackPoint[],
  totalLengthPx: number,
  roadHalfWidthPx: number,
): SceneryProp[] {
  const scenery: SceneryProp[] = [];
  const houseRoofs = ['#475569', '#64748b', '#78716c', '#57534e', '#334155'];
  // Distância até a borda externa da pista duplicada esquerda (canteiro 46px + pista 2*roadHalfWidthPx + meio-fio 8px)
  const leftDuplicatedOuter = roadHalfWidthPx * 3 + 54;

  for (let i = 4; i < points.length - 4; i += 4) {
    const pt = points[i];
    const u = pt.s / totalLengthPx;

    // Postes de luz espaçados no canteiro central (setores 1-3) ou lateral direita (setor 4)
    if (i % 16 === 4) {
      const lampOffset =
        pt.sector === 'sao_paulo' ? roadHalfWidthPx + 36 : -(roadHalfWidthPx + 27);
      scenery.push({
        kind: 'lamp',
        x: pt.x + pt.nx * lampOffset,
        y: pt.y + pt.ny * lampOffset,
        radius: 6,
        rotation: 0,
        color: '#e2e8f0',
      });
    }

    if (pt.sector === 'parana_oeste') {
      // Casas modernas atrás do muro ocre (recuadas quando passa pela praça do campinho + gazebo)
      if (i % 20 === 8) {
        const inPlaza = u >= 0.125 && u <= 0.245;
        const houseOffset = inPlaza ? roadHalfWidthPx + 240 : roadHalfWidthPx + 148;
        scenery.push({
          kind: 'house',
          x: pt.x + pt.nx * houseOffset,
          y: pt.y + pt.ny * houseOffset,
          radius: 42,
          rotation: Math.atan2(pt.ny, pt.nx),
          color: houseRoofs[i % houseRoofs.length],
          secondaryColor: '#cbd5e1',
          width: 78,
          height: 92,
        });
      }
      // Árvores jovens no canteiro central + além da pista duplicada esquerda
      if (i % 16 === 12) {
        const treeOffset = -(leftDuplicatedOuter + 44);
        scenery.push({
          kind: 'tree',
          x: pt.x + pt.nx * treeOffset,
          y: pt.y + pt.ny * treeOffset,
          radius: 22 + ((i * 5) % 10),
          rotation: (i * 0.7) % (Math.PI * 2),
          color: '#3f7d20',
        });
      }
    } else if (pt.sector === 'av_alphaville') {
      // Arbustos/mudas no canteiro central de pedrinha rosada
      if (i % 12 === 4) {
        const bushOffset = -(roadHalfWidthPx + 27);
        scenery.push({
          kind: 'bush',
          x: pt.x + pt.nx * bushOffset,
          y: pt.y + pt.ny * bushOffset,
          radius: 10 + (i % 4),
          rotation: i,
          color: i % 24 === 4 ? '#ec4899' : '#4d7c0f',
        });
      }
      // Árvores ornamentais ao lado da pista de corrida (evitando sobrepor o quiosque em ~45%)
      if (i % 12 === 8 && Math.abs(u - 0.45) > 0.04) {
        const treeOffset = roadHalfWidthPx + 144 + ((i * 11) % 35);
        scenery.push({
          kind: 'tree',
          x: pt.x + pt.nx * treeOffset,
          y: pt.y + pt.ny * treeOffset,
          radius: 24 + ((i * 7) % 12),
          rotation: (i * 0.9) % (Math.PI * 2),
          color: '#2f6f1e',
        });
      }
    } else if (pt.sector === 'parana_leste') {
      // Mata nativa densa do Arroio Barnabé à direita
      if (i % 4 === 0) {
        const forestOffset = roadHalfWidthPx + 66 + ((i * 17) % 85);
        scenery.push({
          kind: 'forest_canopy',
          x: pt.x + pt.nx * forestOffset,
          y: pt.y + pt.ny * forestOffset,
          radius: 30 + ((i * 13) % 22),
          rotation: (i * 0.5) % (Math.PI * 2),
          color: i % 8 === 0 ? '#14532d' : '#166534',
        });
      }
      // Casas modernas atrás do muro ocre (além da pista duplicada esquerda!)
      if (i % 20 === 12) {
        const houseOffset = -(leftDuplicatedOuter + 110);
        scenery.push({
          kind: 'house',
          x: pt.x + pt.nx * houseOffset,
          y: pt.y + pt.ny * houseOffset,
          radius: 42,
          rotation: Math.atan2(pt.ny, pt.nx),
          color: houseRoofs[(i + 2) % houseRoofs.length],
          secondaryColor: '#e2e8f0',
          width: 82,
          height: 96,
        });
      }
    } else {
      // R. São Paulo: casas atrás do muro verde-oliva à esquerda + mata nativa à direita
      if (i % 20 === 8) {
        const houseOffset = -(roadHalfWidthPx + 138);
        scenery.push({
          kind: 'house',
          x: pt.x + pt.nx * houseOffset,
          y: pt.y + pt.ny * houseOffset,
          radius: 40,
          rotation: Math.atan2(pt.ny, pt.nx),
          color: houseRoofs[(i + 1) % houseRoofs.length],
          secondaryColor: '#d6d3d1',
          width: 76,
          height: 88,
        });
      }
      if (i % 4 === 0) {
        const forestOffset = roadHalfWidthPx + 74 + ((i * 19) % 75);
        scenery.push({
          kind: 'forest_canopy',
          x: pt.x + pt.nx * forestOffset,
          y: pt.y + pt.ny * forestOffset,
          radius: 26 + ((i * 11) % 20),
          rotation: (i * 0.6) % (Math.PI * 2),
          color: i % 8 === 0 ? '#1e5627' : '#2d6a2e',
        });
      }
    }
  }

  return scenery;
}

/**
 * Normaliza uma distância `s` ao longo de uma pista fechada para o intervalo [0, lapLengthPx).
 */
export function wrapLoopS(s: number, lapLengthPx: number): number {
  if (lapLengthPx <= 0) return 0;
  return ((s % lapLengthPx) + lapLengthPx) % lapLengthPx;
}

/**
 * Calcula a menor diferença assinada entre duas posições `s` em uma pista fechada,
 * retornando valor em [-lapLengthPx/2, +lapLengthPx/2].
 */
export function shortestLoopDeltaS(fromS: number, toS: number, lapLengthPx: number): number {
  if (lapLengthPx <= 0) return toS - fromS;
  let delta = wrapLoopS(toS - fromS, lapLengthPx);
  if (delta > lapLengthPx * 0.5) {
    delta -= lapLengthPx;
  }
  return delta;
}

/**
 * Amostra um ponto ao longo da pista respeitando wrap-around caso seja um circuito fechado.
 */
export function sampleTrackPoint(track: TrackData, rawS: number): TrackPoint {
  const targetS = track.isLoop ? wrapLoopS(rawS, track.lapLengthPx) : rawS;
  return sampleTrackAtS(track.points, targetS);
}

/**
 * Projeta a posição (x, y) do corredor sobre a linha central da pista.
 */
export function projectPointToTrack(track: TrackData, x: number, y: number): TrackProjection {
  const { points, lapLengthPx, roadHalfWidthPx, isLoop } = track;
  const searchCount = isLoop ? Math.max(1, points.length - 1) : points.length;
  let bestIdx = 0;
  let bestDistSq = Number.POSITIVE_INFINITY;

  for (let i = 0; i < searchCount; i++) {
    const dx = x - points[i].x;
    const dy = y - points[i].y;
    const distSq = dx * dx + dy * dy;
    if (distSq < bestDistSq) {
      bestDistSq = distSq;
      bestIdx = i;
    }
  }

  const base = points[bestIdx];
  const relX = x - base.x;
  const relY = y - base.y;
  const along = relX * base.tx + relY * base.ty;
  const rawS = base.s + along;
  const s = isLoop ? wrapLoopS(rawS, lapLengthPx) : rawS;
  const closestPoint = sampleTrackAtS(points, s);
  const lateralOffset = (x - closestPoint.x) * closestPoint.nx + (y - closestPoint.y) * closestPoint.ny;
  const progress = Math.max(0, Math.min(1, s / lapLengthPx));
  const isOffRoad = Math.abs(lateralOffset) > roadHalfWidthPx;

  return {
    closestPoint,
    s,
    progress,
    lateralOffset,
    isOffRoad,
  };
}

/**
 * Reseta o estado `hit` dos obstáculos e `collected` dos power-ups para uma nova corrida.
 */
export function resetTrackObstacles(track: TrackData): void {
  for (const obs of track.obstacles) {
    obs.hit = false;
  }
  for (const powerup of track.powerups) {
    powerup.collected = false;
  }
}
