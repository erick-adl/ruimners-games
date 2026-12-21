import { GAME_CONFIG } from './config';
import {
  createAlphavilleTrack,
  sampleTrackAtS,
  type ParcaoBoulder,
  type ParcaoOuterCar,
  type ParcaoTrackDetails,
  type SceneryProp,
  type TrackData,
  type TrackLandmark,
} from './track';
import type {
  TrackId,
  TrackObstacle,
  TrackPoint,
  TrackPowerup,
  TrackSector,
  Vec2,
} from './types';

function resolveParcaoSectorInfo(fraction: number): {
  sector: TrackSector;
  streetLabel: string;
  isPaver: boolean;
} {
  // Sentido anti-horário partindo da esquina Parada 79 / R. Angelino Lorenzi (sul-leste):
  // 0.00..0.24 -> R. Angelino Lorenzi • Praça (reta leste, subindo)
  // 0.24..0.54 -> Lago do Parcão • Pedras & Fórum (curva nordeste + norte)
  // 0.54..0.82 -> R. Alfredo Soares Pitres (reta oeste, descendo)
  // 0.82..1.00 -> Av. Dorival • Parada 79 (curva sul fechando a volta)
  if (fraction < 0.24) {
    return {
      sector: 'angelino_lorenzi',
      streetLabel: 'R. Angelino Lorenzi',
      isPaver: false,
    };
  }
  if (fraction < 0.54) {
    return {
      sector: 'lago_parcao',
      streetLabel: 'Lago do Parcão',
      isPaver: fraction >= 0.42 && fraction < 0.54, // trecho de bloquete/paver com graminha atrás do Fórum!
    };
  }
  if (fraction < 0.82) {
    return {
      sector: 'alfredo_pitres',
      streetLabel: 'R. Alfredo Pitres',
      isPaver: fraction < 0.58,
    };
  }
  return {
    sector: 'parada_79',
    streetLabel: 'Av. Dorival • Parada 79',
    isPaver: false,
  };
}

/**
 * Constrói o circuito oval fechado do Parcão de Gravataí (Praça Juarez Soares de Vargas):
 * 3 voltas ovais na calçada estreita em sentido anti-horário totalizando 1.00 km (escala arcade).
 *
 * Convenção geométrica garantida pelo sentido anti-horário:
 * - lateralOffset < 0 (esquerda) = INTERIOR do Parcão (pedras, grama, lago, praça, parquinho, gazebo)
 * - lateralOffset > 0 (direita)  = EXTERIOR do Parcão (meio-fio, rua de asfalto, carros estacionados, prédios)
 */
export function createParcaoTrack(): TrackData {
  const totalLaps = GAME_CONFIG.PARCAO_TOTAL_LAPS;
  const physicalMeters = (GAME_CONFIG.COURSE_DISTANCE_KM * 1000) / GAME_CONFIG.DISTANCE_SCALE;
  const targetTotalPx = physicalMeters * GAME_CONFIG.PIXELS_PER_METER; // ~15600px
  const targetLapPx = targetTotalPx / totalLaps; // ~5200px por volta

  const roadHalfWidthPx = GAME_CONFIG.PARCAO_ROAD_HALF_WIDTH_PX;
  const maxLateralOffsetPx = GAME_CONFIG.PARCAO_MAX_LATERAL_OFFSET_PX;

  // Stadium oval suave: largura interna 880px (rx = 440px), retas leste/oeste proporcionais
  const radiusX = 440;
  const semiArcLen = Math.PI * radiusX;
  const straightLen = Math.max(820, (targetLapPx - 2 * semiArcLen) * 0.5);
  const halfStraight = straightLen * 0.5;

  // Largada na reta Leste indo para o Norte (logo após a esquina da Parada 79,
  // igual ao ponto verde da rota real do Strava!)
  const startOffsetOnEast = halfStraight * 0.55;
  const numSamples = 240;

  // Helper para parametrizar o stadium em sentido anti-horário com velocidade de arco constante
  const eastLen = straightLen;
  const northArcLen = semiArcLen;
  const westLen = straightLen;
  const southArcLen = semiArcLen;
  const exactPerimeter = eastLen + northArcLen + westLen + southArcLen;

  const sampleStadium = (dRaw: number): Vec2 => {
    const d = ((dRaw % exactPerimeter) + exactPerimeter) % exactPerimeter;
    if (d < eastLen) {
      // Reta Leste (R. Angelino Lorenzi): sobe de y = +halfStraight para y = -halfStraight
      return { x: radiusX, y: halfStraight - d };
    }
    if (d < eastLen + northArcLen) {
      // Curva Norte (Lago do Parcão / Fórum): ângulo de 0 para -PI (sentido anti-horário)
      const u = (d - eastLen) / northArcLen;
      const angle = -u * Math.PI;
      return {
        x: Math.cos(angle) * radiusX,
        y: -halfStraight + Math.sin(angle) * radiusX,
      };
    }
    if (d < eastLen + northArcLen + westLen) {
      // Reta Oeste (R. Alfredo Soares Pitres): desce de y = -halfStraight para y = +halfStraight
      const t = d - eastLen - northArcLen;
      return { x: -radiusX, y: -halfStraight + t };
    }
    // Curva Sul (Av. Dorival • Parada 79): ângulo de PI para 0 (passando por +PI/2)
    const u = (d - eastLen - northArcLen - westLen) / southArcLen;
    const angle = Math.PI - u * Math.PI;
    return {
      x: Math.cos(angle) * radiusX,
      y: halfStraight + Math.sin(angle) * radiusX,
    };
  };

  // Shift inicial para a largada ficar na reta leste (y = +halfStraight - startOffsetOnEast)
  const startShift = Math.max(0, halfStraight - startOffsetOnEast);

  const ringCoords: Vec2[] = [];
  for (let i = 0; i < numSamples; i++) {
    const d = startShift + (i / numSamples) * exactPerimeter;
    ringCoords.push(sampleStadium(d));
  }

  // Fecha o anel adicionando a cópia do ponto 0 no fim (s = lapLengthPx)
  const allCoords: Vec2[] = [...ringCoords, { ...ringCoords[0] }];
  const sValues: number[] = new Array(allCoords.length).fill(0);
  for (let i = 1; i < allCoords.length; i++) {
    const prev = allCoords[i - 1];
    const curr = allCoords[i];
    sValues[i] = sValues[i - 1] + Math.hypot(curr.x - prev.x, curr.y - prev.y);
  }
  const lapLengthPx = sValues[allCoords.length - 1];
  const totalLengthPx = lapLengthPx * totalLaps;

  const points: TrackPoint[] = allCoords.map((pt, i) => {
    const prevIdx = i === 0 ? numSamples - 1 : i - 1;
    const nextIdx = i === numSamples ? 1 : (i + 1) % numSamples;
    const prev = allCoords[prevIdx];
    const next = allCoords[nextIdx];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    const tx = dx / len;
    const ty = dy / len;
    const nx = -ty;
    const ny = tx;
    const fraction = (sValues[i] % lapLengthPx) / lapLengthPx;
    const info = resolveParcaoSectorInfo(fraction);

    return {
      x: pt.x,
      y: pt.y,
      s: sValues[i],
      tx,
      ty,
      nx,
      ny,
      sector: info.sector,
      streetLabel: info.streetLabel,
      isPaver: info.isPaver,
    };
  });

  // Garante costura exata entre primeiro e último ponto do anel
  points[points.length - 1] = {
    ...points[0],
    s: lapLengthPx,
  };

  // Poças d'água leves na calçada (o principal desafio do Parcão são os corredores e cachorros!)
  const obstacles = generateParcaoObstacles(points, lapLengthPx, roadHalfWidthPx);
  // 2 power-ups Raio RUIMNERS distribuídos em pontos livres da calçada
  const powerups = generateParcaoPowerups(points, lapLengthPx, roadHalfWidthPx);
  const scenery = generateParcaoScenery(points, lapLengthPx, roadHalfWidthPx, radiusX, halfStraight);
  const landmarks = generateParcaoLandmarks(points, lapLengthPx, roadHalfWidthPx, radiusX, halfStraight);
  const parcaoDetails = generateParcaoDetails(points, lapLengthPx, roadHalfWidthPx, radiusX, halfStraight);

  const streetMarkings = [
    { fraction: 0.08, label: 'R. ANGELINO LORENZI' },
    { fraction: 0.34, label: 'LAGO DO PARCÃO' },
    { fraction: 0.66, label: 'R. ALFREDO PITRES' },
    { fraction: 0.90, label: 'AV. DORIVAL • P79' },
  ].map((item) => {
    const targetS = item.fraction * lapLengthPx;
    return {
      label: item.label,
      s: targetS,
      point: sampleTrackAtS(points, targetS),
    };
  });

  return {
    id: 'parcao',
    name: 'Parcão de Gravataí',
    isLoop: true,
    totalLaps,
    lapLengthPx,
    points,
    startIndex: 0,
    finishIndex: points.length - 1,
    totalLengthPx,
    roadHalfWidthPx,
    maxLateralOffsetPx,
    obstacles,
    powerups,
    scenery,
    landmarks,
    distanceMarkers: [],
    streetMarkings,
    parcaoDetails,
  };
}

function generateParcaoObstacles(
  points: TrackPoint[],
  lapLengthPx: number,
  roadHalfWidthPx: number,
): TrackObstacle[] {
  const usable = roadHalfWidthPx - 26;
  const blueprint: Array<{ fraction: number; kind: 'puddle' | 'cone'; lane: number }> = [
    { fraction: 0.22, kind: 'puddle', lane: -0.32 },
    { fraction: 0.46, kind: 'puddle', lane: 0.28 },
    { fraction: 0.72, kind: 'puddle', lane: -0.25 },
    { fraction: 0.85, kind: 'cone', lane: 0.42 },
  ];

  return blueprint.map((item, idx) => {
    const s = item.fraction * lapLengthPx;
    const pt = sampleTrackAtS(points, s);
    const lateralOffset = item.lane * usable;
    return {
      id: `parcao-obs-${idx}`,
      kind: item.kind,
      x: pt.x + pt.nx * lateralOffset,
      y: pt.y + pt.ny * lateralOffset,
      s,
      lateralOffset,
      radius:
        item.kind === 'cone'
          ? GAME_CONFIG.CONE_RADIUS_PX
          : (GAME_CONFIG.PUDDLE_RADIUS_X_PX + GAME_CONFIG.PUDDLE_RADIUS_Y_PX) * 0.5,
      rotation: Math.atan2(pt.ty, pt.tx) + (idx % 2 === 0 ? 0.2 : -0.2),
      hit: false,
    };
  });
}

function generateParcaoPowerups(
  points: TrackPoint[],
  lapLengthPx: number,
  roadHalfWidthPx: number,
): TrackPowerup[] {
  const usable = roadHalfWidthPx - 28;
  const blueprint: Array<{ fraction: number; lane: number }> = [
    { fraction: 0.30, lane: 0.08 },  // Curva do Lago do Parcão
    { fraction: 0.68, lane: -0.06 }, // Reta da R. Alfredo Soares Pitres
  ];

  return blueprint.map((item, idx) => {
    const s = item.fraction * lapLengthPx;
    const pt = sampleTrackAtS(points, s);
    const lateralOffset = item.lane * usable;
    return {
      id: `parcao-bolt-${idx}`,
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

function generateParcaoLandmarks(
  points: TrackPoint[],
  lapLengthPx: number,
  roadHalfWidthPx: number,
  radiusX: number,
  halfStraight: number,
): TrackLandmark[] {
  const landmarks: TrackLandmark[] = [];

  // Par de wind-banners RUIMNERS na largada/chegada
  const startPt = sampleTrackAtS(points, 0);
  const startAngle = Math.atan2(startPt.ny, startPt.nx);
  landmarks.push({
    kind: 'ruimners_flag',
    x: startPt.x - startPt.nx * (roadHalfWidthPx + 24),
    y: startPt.y - startPt.ny * (roadHalfWidthPx + 24),
    s: 0,
    rotation: startAngle,
    side: 'left',
  });
  landmarks.push({
    kind: 'ruimners_flag',
    x: startPt.x + startPt.nx * (roadHalfWidthPx + 20),
    y: startPt.y + startPt.ny * (roadHalfWidthPx + 20),
    s: 0,
    rotation: startAngle,
    side: 'right',
  });

  // Cavalete LARGADA RUIMNERS na grama interna perto da largada
  const easelPt = sampleTrackAtS(points, lapLengthPx * 0.012);
  landmarks.push({
    kind: 'start_easel',
    x: easelPt.x - easelPt.nx * (roadHalfWidthPx + 42),
    y: easelPt.y - easelPt.ny * (roadHalfWidthPx + 42),
    s: lapLengthPx * 0.012,
    rotation: Math.atan2(easelPt.ny, easelPt.nx),
    label: 'LARGADA',
  });

  // Gazebo RUIMNERS no gramado interno da Praça (R. Angelino Lorenzi)
  const gazeboS = lapLengthPx * 0.085;
  const gazeboPt = sampleTrackAtS(points, gazeboS);
  landmarks.push({
    kind: 'ruimners_gazebo',
    x: gazeboPt.x - gazeboPt.nx * (roadHalfWidthPx + 84),
    y: gazeboPt.y - gazeboPt.ny * (roadHalfWidthPx + 84),
    s: gazeboS,
    rotation: Math.atan2(gazeboPt.ny, gazeboPt.nx) + Math.PI, // faixa virada para a calçada!
  });

  // Wind-banners ao longo do parque
  for (const frac of [0.23, 0.56, 0.78]) {
    const s = lapLengthPx * frac;
    const pt = sampleTrackAtS(points, s);
    landmarks.push({
      kind: 'ruimners_flag',
      x: pt.x - pt.nx * (roadHalfWidthPx + 28),
      y: pt.y - pt.ny * (roadHalfWidthPx + 28),
      s,
      rotation: Math.atan2(pt.ny, pt.nx),
      side: 'left',
    });
  }

  // Manifestantes "FORA RUIMNERS" em 2 pontos icônicos do gramado
  for (const spot of [
    { frac: 0.40, offset: -(roadHalfWidthPx + 62) },
    { frac: 0.74, offset: -(roadHalfWidthPx + 66) },
  ]) {
    const s = lapLengthPx * spot.frac;
    const pt = sampleTrackAtS(points, s);
    landmarks.push({
      kind: 'protesters',
      x: pt.x + pt.nx * spot.offset,
      y: pt.y + pt.ny * spot.offset,
      s,
      rotation: 0,
      side: 'left',
    });
  }

  // Parquinho infantil na Praça de Saibro (interior sul-leste)
  landmarks.push({
    kind: 'playground',
    x: radiusX * 0.28,
    y: halfStraight * 0.42,
    s: lapLengthPx * 0.06,
    rotation: 0,
  });

  // Banheiro Público (interior centro-oeste, igual ao Google Maps!)
  landmarks.push({
    kind: 'public_restroom',
    x: -radiusX * 0.42,
    y: halfStraight * 0.14,
    s: lapLengthPx * 0.68,
    rotation: 0,
  });

  // Parada 79 — icônico abrigo azul curvado de ônibus na Av. Dorival (borda externa sul!)
  const busS = lapLengthPx * 0.895;
  const busPt = sampleTrackAtS(points, busS);
  landmarks.push({
    kind: 'bus_stop_parada79',
    x: busPt.x + busPt.nx * (roadHalfWidthPx + 36),
    y: busPt.y + busPt.ny * (roadHalfWidthPx + 36),
    s: busS,
    rotation: Math.atan2(busPt.ty, busPt.tx),
  });

  return landmarks;
}

function generateParcaoScenery(
  points: TrackPoint[],
  lapLengthPx: number,
  roadHalfWidthPx: number,
  radiusX: number,
  halfStraight: number,
): SceneryProp[] {
  const scenery: SceneryProp[] = [];
  const buildingRoofs = ['#475569', '#64748b', '#78716c', '#57534e', '#334155'];
  const outerStreetOuter = roadHalfWidthPx + 188;

  for (let i = 0; i < points.length - 1; i += 3) {
    const pt = points[i];
    const frac = pt.s / lapLengthPx;

    // Postes de iluminação na borda externa da calçada
    if (i % 12 === 0) {
      const lampOffset = roadHalfWidthPx + 14;
      scenery.push({
        kind: 'lamp',
        x: pt.x + pt.nx * lampOffset,
        y: pt.y + pt.ny * lampOffset,
        radius: 5.5,
        rotation: 0,
        color: '#e2e8f0',
      });
    }

    // Bancos azuis/verdes e lixeiras verdes ao longo da borda interna da praça e R. Alfredo Pitres
    if (
      (pt.sector === 'angelino_lorenzi' || pt.sector === 'alfredo_pitres' || pt.sector === 'parada_79') &&
      i % 15 === 6 &&
      Math.abs(frac - 0.085) > 0.03
    ) {
      const benchOffset = -(roadHalfWidthPx + 24);
      scenery.push({
        kind: i % 30 === 6 ? 'bin' : 'bench',
        x: pt.x + pt.nx * benchOffset,
        y: pt.y + pt.ny * benchOffset,
        radius: 10,
        rotation: Math.atan2(pt.ty, pt.tx),
        color: i % 30 === 6 ? '#15803d' : '#2563eb',
      });
    }

    // Árvores frondosas no interior do parque (evitando o lago e a praça de saibro)
    if (i % 9 === 3) {
      const inLakeStretch = frac >= 0.24 && frac <= 0.54;
      const inGazeboArea = Math.abs(frac - 0.085) < 0.045;
      if (!inLakeStretch && !inGazeboArea) {
        const treeOff = -(roadHalfWidthPx + 66 + ((i * 11) % 36));
        scenery.push({
          kind: 'tree',
          x: pt.x + pt.nx * treeOff,
          y: pt.y + pt.ny * treeOff,
          radius: 24 + ((i * 7) % 14),
          rotation: (i * 0.8) % (Math.PI * 2),
          color: i % 18 === 3 ? '#2f6f1e' : '#3f7d20',
        });
      }
    }

    // Prédios comerciais, Fórum (tijolinho vermelho no norte!) e árvores do outro lado da avenida
    if (i % 12 === 6) {
      const isForum = frac >= 0.42 && frac <= 0.52;
      const bOffset = outerStreetOuter + (isForum ? 96 : 86);
      scenery.push({
        kind: 'house',
        x: pt.x + pt.nx * bOffset,
        y: pt.y + pt.ny * bOffset,
        radius: 46,
        rotation: Math.atan2(pt.ny, pt.nx),
        color: isForum ? '#991b1b' : buildingRoofs[i % buildingRoofs.length],
        secondaryColor: isForum ? '#f1f5f9' : '#cbd5e1',
        width: isForum ? 104 : 84,
        height: isForum ? 126 : 96,
      });
    }

    if (i % 12 === 0) {
      const outerTreeOff = outerStreetOuter + 24;
      scenery.push({
        kind: 'tree',
        x: pt.x + pt.nx * outerTreeOff,
        y: pt.y + pt.ny * outerTreeOff,
        radius: 20 + ((i * 5) % 10),
        rotation: (i * 0.6) % (Math.PI * 2),
        color: '#2d6a2e',
      });
    }
  }

  // Bosquinho extra no miolo verde entre o Lago e o Banheiro Público (igual à foto de drone!)
  const innerGroves: Array<{ x: number; y: number; r: number; c: string }> = [
    { x: -radiusX * 0.36, y: -halfStraight * 0.08, r: 34, c: '#166534' },
    { x: -radiusX * 0.22, y: halfStraight * 0.56, r: 30, c: '#2f6f1e' },
    { x: -radiusX * 0.06, y: halfStraight * 0.72, r: 28, c: '#ec4899' }, // ipê rosa da foto do drone!
    { x: -radiusX * 0.48, y: halfStraight * 0.52, r: 32, c: '#15803d' },
    { x: radiusX * 0.08, y: halfStraight * 0.82, r: 26, c: '#3f7d20' },
  ];
  for (const grove of innerGroves) {
    scenery.push({
      kind: 'tree',
      x: grove.x,
      y: grove.y,
      radius: grove.r,
      rotation: 0,
      color: grove.c,
    });
  }

  return scenery;
}

function generateParcaoDetails(
  points: TrackPoint[],
  lapLengthPx: number,
  roadHalfWidthPx: number,
  radiusX: number,
  halfStraight: number,
): ParcaoTrackDetails {
  // 1. Lago do Parcão (metade norte do parque interior)
  const lakeCenter: Vec2 = { x: 14, y: -halfStraight * 0.46 };
  const lakePolygon: Vec2[] = [];
  const lakePts = 28;
  for (let i = 0; i < lakePts; i++) {
    const a = (i / lakePts) * Math.PI * 2;
    const wobble =
      1 + Math.sin(a * 3 + 0.5) * 0.09 + Math.cos(a * 2 - 0.3) * 0.06;
    const rx = (radiusX - roadHalfWidthPx - 96) * wobble;
    const ry = (halfStraight * 0.72) * wobble;
    lakePolygon.push({
      x: lakeCenter.x + Math.cos(a) * rx,
      y: lakeCenter.y + Math.sin(a) * ry,
    });
  }

  // Manchas de vegetação aquática (igual às fotos reais do lago!)
  const lilyPads = [
    { x: lakeCenter.x - 95, y: lakeCenter.y - 120, rx: 52, ry: 34, rot: 0.4 },
    { x: lakeCenter.x + 80, y: lakeCenter.y - 80, rx: 46, ry: 28, rot: -0.3 },
    { x: lakeCenter.x - 40, y: lakeCenter.y + 90, rx: 64, ry: 32, rot: 0.2 },
    { x: lakeCenter.x + 95, y: lakeCenter.y + 50, rx: 38, ry: 24, rot: 0.6 },
  ];

  // 2. Fileira contínua das icônicas PEDRAS GRANDES RÚSTICAS margeando a calçada do Lago!
  const boulders: ParcaoBoulder[] = [];
  const rockShades = ['#57534e', '#44403c', '#6b645c', '#524b44'];
  const startRockFrac = 0.20;
  const endRockFrac = 0.52;
  const rockCount = 46;
  for (let i = 0; i < rockCount; i++) {
    const frac = startRockFrac + (i / (rockCount - 1)) * (endRockFrac - startRockFrac);
    const pt = sampleTrackAtS(points, frac * lapLengthPx);
    const offset = -(roadHalfWidthPx + 14 + ((i * 5) % 6));
    boulders.push({
      x: pt.x + pt.nx * offset,
      y: pt.y + pt.ny * offset,
      rx: 15 + ((i * 7) % 6),
      ry: 11 + ((i * 5) % 5),
      rotation: Math.atan2(pt.ty, pt.tx) + (((i % 3) - 1) * 0.14),
      shade: rockShades[i % rockShades.length],
    });
  }

  // 3. Praça de saibro avermelhado (metade sul-leste do interior)
  const saibroPlaza = {
    x: radiusX * 0.24,
    y: halfStraight * 0.36,
    width: 220,
    height: 310,
  };

  // 4. Túnel de Arcos Metálicos sobre a calçada (R. Angelino Lorenzi — vira Túnel de Natal no tema natal!)
  const tunnelStartS = lapLengthPx * 0.135;
  const tunnelEndS = lapLengthPx * 0.185;

  // 5. Carros estacionados na rua externa (decorativos, fora da calçada!)
  const carColors = ['#f8fafc', '#cbd5e1', '#dc2626', '#1e293b', '#334155', '#3b82f6'];
  const outerParkedCars: ParcaoOuterCar[] = [];
  const parkedFracs = [
    0.05, 0.11, 0.17, 0.27, 0.35, 0.44, 0.57, 0.63, 0.69, 0.76,
  ];
  parkedFracs.forEach((frac, idx) => {
    const pt = sampleTrackAtS(points, frac * lapLengthPx);
    const offset = roadHalfWidthPx + 30;
    outerParkedCars.push({
      x: pt.x + pt.nx * offset,
      y: pt.y + pt.ny * offset,
      rotation: Math.atan2(pt.ty, pt.tx),
      color: carColors[idx % carColors.length],
      halfWidth: 17,
      halfLength: 34,
    });
  });

  // 6. Setas sutis pintadas na calçada indicando o sentido anti-horário nas curvas
  const directionArrowsS = [0.03, 0.25, 0.38, 0.51, 0.62, 0.80, 0.93].map(
    (f) => f * lapLengthPx,
  );

  return {
    lakeCenter,
    lakePolygon,
    lilyPads,
    boulders,
    saibroPlaza,
    tunnelStartS,
    tunnelEndS,
    outerParkedCars,
    directionArrowsS,
  };
}

/**
 * Fábrica unificada de pistas por ID.
 */
export function createTrackById(trackId: TrackId): TrackData {
  if (trackId === 'parcao') {
    return createParcaoTrack();
  }
  return createAlphavilleTrack();
}
