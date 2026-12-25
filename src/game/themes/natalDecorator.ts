import landPageNatal from '../../assets/images/land_page_natal.png';
import windBannerNatal from '../../assets/images/avulso/wind-banner-natal.png';
import type { TrackPoint } from '../types';
import type { ScenarioThemeDecorator } from './types';

const FAIRY_LIGHT_COLORS = ['#fef08a', '#ef4444', '#22c55e', '#38bdf8', '#f59e0b'];
const ORNAMENT_COLORS = ['#ef4444', '#facc15', '#38bdf8', '#f8fafc', '#ec4899'];

function drawRedBow(ctx: CanvasRenderingContext2D, x: number, y: number, scale = 1): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Laços esquerdo e direito
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.ellipse(-4.5, 0, 4.5, 2.8, -0.35, 0, Math.PI * 2);
  ctx.ellipse(4.5, 0, 4.5, 2.8, 0.35, 0, Math.PI * 2);
  ctx.fill();

  // Fitinhas caídas
  ctx.strokeStyle = '#b91c1c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-1.5, 1);
  ctx.lineTo(-4, 6);
  ctx.moveTo(1.5, 1);
  ctx.lineTo(4, 6);
  ctx.stroke();

  // Nó central
  ctx.fillStyle = '#ef4444';
  ctx.beginPath();
  ctx.arc(0, 0, 2.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawGiftBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  boxColor: string,
  ribbonColor: string,
  rotation = 0,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(rotation);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.3)';
  ctx.fillRect(-size / 2 + 2, -size / 2 + 2, size, size);

  ctx.fillStyle = boxColor;
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 1.2;
  ctx.fillRect(-size / 2, -size / 2, size, size);
  ctx.strokeRect(-size / 2, -size / 2, size, size);

  ctx.fillStyle = ribbonColor;
  ctx.fillRect(-2, -size / 2, 4, size);
  ctx.fillRect(-size / 2, -2, size, 4);

  ctx.restore();
}

function drawChristmasTreeWithGifts(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  timeSec: number,
): void {
  ctx.save();
  ctx.translate(x, y);

  // Sombra
  ctx.fillStyle = 'rgba(15, 23, 42, 0.32)';
  ctx.beginPath();
  ctx.arc(4, 5, radius, 0, Math.PI * 2);
  ctx.fill();

  // Presentinhos ao redor da base
  drawGiftBox(ctx, -radius * 0.85, radius * 0.45, 11, '#ef4444', '#facc15', 0.2);
  drawGiftBox(ctx, radius * 0.78, radius * 0.55, 10, '#22c55e', '#f8fafc', -0.25);
  drawGiftBox(ctx, -radius * 0.3, radius * 0.95, 9, '#3b82f6', '#fef08a', 0.1);

  // Camadas de pinheiro top-down (3 níveis)
  const layers = [
    { r: radius, color: '#14532d' },
    { r: radius * 0.74, color: '#15803d' },
    { r: radius * 0.48, color: '#16a34a' },
  ];
  for (const layer of layers) {
    ctx.fillStyle = layer.color;
    ctx.beginPath();
    const spikes = 12;
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i * Math.PI) / spikes;
      const dist = i % 2 === 0 ? layer.r : layer.r * 0.78;
      const px = Math.cos(a) * dist;
      const py = Math.sin(a) * dist;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Bolinhas + pisca-pisca na árvore de Natal
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI * 2) / 10 + 0.3;
    const dist = i % 2 === 0 ? radius * 0.68 : radius * 0.42;
    const bx = Math.cos(a) * dist;
    const by = Math.sin(a) * dist;
    const blink = 0.55 + 0.45 * Math.sin(timeSec * 5 + i * 1.4);

    ctx.fillStyle = ORNAMENT_COLORS[i % ORNAMENT_COLORS.length];
    ctx.globalAlpha = blink;
    ctx.beginPath();
    ctx.arc(bx, by, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  // Estrela dourada brilhante no topo!
  const starPulse = 1 + Math.sin(timeSec * 4.5) * 0.12;
  ctx.save();
  ctx.scale(starPulse, starPulse);
  ctx.fillStyle = 'rgba(250, 204, 21, 0.35)';
  ctx.beginPath();
  ctx.arc(0, 0, 11, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#fde047';
  ctx.strokeStyle = '#ca8a04';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const r = i % 2 === 0 ? 7.5 : 3.4;
    const sx = Math.cos(a) * r;
    const sy = Math.sin(a) * r;
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

/**
 * Decorador oficial do tema "natal" (RUIMNERS Christmas Games):
 * festões verdes + laços vermelhos + pisca-pisca nos muros, guirlandas nos postes,
 * árvores decoradas com bolinhas, pinheiros com estrela e presentes, cones com laço
 * e gorro de Papai Noel no corredor e na galera do gazebo!
 */
export const natalThemeDecorator: ScenarioThemeDecorator = {
  id: 'natal',
  label: 'Natal',
  pageTitle: 'RUIMNERS — Christmas Games',
  landingImageUrl: landPageNatal,
  windBannerImageUrl: windBannerNatal,

  decorateWall(ctx: CanvasRenderingContext2D, points: TrackPoint[], midOffset: number, timeSec: number) {
    if (points.length < 2) return;

    // 1. Cordinha verde decorativa (festão ondulado) ao longo do muro
    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const sway = Math.sin(i * 0.85) * 6;
      const x = p.x + p.nx * (midOffset + sway);
      const y = p.y + p.ny * (midOffset + sway);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([4, 6]);
    ctx.stroke();
    ctx.setLineDash([]);

    // 2. Pisca-pisca animado ao longo do festão + laços vermelhos nas pilastras
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (i % 4 === 0) {
        const bx = p.x + p.nx * midOffset;
        const by = p.y + p.ny * midOffset;
        drawRedBow(ctx, bx, by, 1.05);
      } else if (i % 2 === 1) {
        const sway = Math.sin(i * 0.85) * 6;
        const lx = p.x + p.nx * (midOffset + sway);
        const ly = p.y + p.ny * (midOffset + sway);
        const blink = 0.45 + 0.55 * Math.sin(timeSec * 5.2 + i * 1.3);
        const color = FAIRY_LIGHT_COLORS[i % FAIRY_LIGHT_COLORS.length];

        ctx.globalAlpha = blink * 0.45;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(lx, ly, 6.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.globalAlpha = blink;
        ctx.beginPath();
        ctx.arc(lx, ly, 2.6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  },

  decorateTree(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, timeSec: number) {
    // Adiciona bolinhas natalinas + luzinhas piscando nas árvores do boulevard
    ctx.save();
    ctx.translate(x, y);
    const seed = Math.abs(Math.floor(x * 0.13 + y * 0.17));
    const count = radius > 26 ? 6 : 4;
    for (let i = 0; i < count; i++) {
      const a = (i * Math.PI * 2) / count + (seed % 5) * 0.4;
      const dist = radius * (i % 2 === 0 ? 0.58 : 0.34);
      const ox = Math.cos(a) * dist;
      const oy = Math.sin(a) * dist;
      const blink = 0.55 + 0.45 * Math.sin(timeSec * 4.5 + seed + i * 1.7);

      ctx.fillStyle = ORNAMENT_COLORS[(seed + i) % ORNAMENT_COLORS.length];
      ctx.globalAlpha = blink;
      ctx.beginPath();
      ctx.arc(ox, oy, 3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  },

  decorateLamp(ctx: CanvasRenderingContext2D, x: number, y: number, timeSec: number) {
    // Guirlanda verde + laço vermelho + brilho pisca-pisca ao redor do poste
    ctx.save();
    ctx.translate(x, y);

    ctx.strokeStyle = '#15803d';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 11, 0, Math.PI * 2);
    ctx.stroke();

    // 4 luzinhas piscando na guirlanda
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + 0.4;
      const blink = 0.5 + 0.5 * Math.sin(timeSec * 6 + i * 1.5);
      ctx.globalAlpha = blink;
      ctx.fillStyle = FAIRY_LIGHT_COLORS[i % FAIRY_LIGHT_COLORS.length];
      ctx.beginPath();
      ctx.arc(Math.cos(a) * 11, Math.sin(a) * 11, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    drawRedBow(ctx, 0, 11, 0.85);
    ctx.restore();
  },

  decorateCone(ctx: CanvasRenderingContext2D, x: number, y: number) {
    // Laço vermelho natalino no topo dos cones verde-limão (igual à capa!)
    drawRedBow(ctx, x, y - 5, 0.9);
  },

  decorateGazebo(ctx: CanvasRenderingContext2D, timeSec: number) {
    // 1. Pisca-pisca contornando toda a tenda preta RUIMNERS
    const gx = 10;
    const gy = 8;
    const half = 43;
    const steps = 6;
    ctx.save();
    for (let i = 0; i < steps; i++) {
      const t = -half + (i / steps) * (half * 2);
      const borderPts = [
        { x: gx + t, y: gy - half },
        { x: gx + half, y: gy + t },
        { x: gx - t, y: gy + half },
        { x: gx - half, y: gy - t },
      ];
      borderPts.forEach((pt, sideIdx) => {
        const idx = i * 4 + sideIdx;
        const blink = 0.45 + 0.55 * Math.sin(timeSec * 6.5 + idx * 0.9);
        const color = FAIRY_LIGHT_COLORS[idx % FAIRY_LIGHT_COLORS.length];
        ctx.globalAlpha = blink;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 2.7, 0, Math.PI * 2);
        ctx.fill();
      });
    }
    ctx.globalAlpha = 1;

    // 2. Pinheiro de Natal com estrela e presentes ao lado do gazebo!
    drawChristmasTreeWithGifts(ctx, 20, 74, 24, timeSec);

    // 3. Gorros de Papai Noel na galera torcendo na frente do gazebo
    const crewHeads = [
      { x: -47, y: -36 },
      { x: -50, y: -18 },
      { x: -49, y: 0 },
      { x: -51, y: 18 },
      { x: -47, y: 36 },
      { x: -39, y: 54 },
      { x: -41, y: -56 },
    ];
    for (const h of crewHeads) {
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(h.x, h.y, 4.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(h.x + 2.6, h.y, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  },

  decorateStartFinish(
    ctx: CanvasRenderingContext2D,
    pt: TrackPoint,
    roadHalfWidth: number,
    isFinish: boolean,
    timeSec: number,
  ) {
    // Árvores de Natal com estrela e presentes flanqueando Largada e Chegada!
    const offset = roadHalfWidth + 56;
    const shiftS = isFinish ? -12 : 12;
    const lx = pt.x - pt.nx * offset + pt.tx * shiftS;
    const ly = pt.y - pt.ny * offset + pt.ty * shiftS;
    const rx = pt.x + pt.nx * offset + pt.tx * shiftS;
    const ry = pt.y + pt.ny * offset + pt.ty * shiftS;

    drawChristmasTreeWithGifts(ctx, lx, ly, 23, timeSec);
    drawChristmasTreeWithGifts(ctx, rx, ry, 23, timeSec + 1.2);
  },

  decorateRunnerHead(ctx: CanvasRenderingContext2D) {
    // Gorro de Papai Noel sobre a cabeça do corredor (+X = frente, -X = ponta do gorro para trás)
    ctx.save();
    // Cone vermelho do gorro apontando ligeiramente para trás (-X)
    ctx.fillStyle = '#dc2626';
    ctx.strokeStyle = '#7f1d1d';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(2.5, 0, 8.6, -Math.PI * 0.55, Math.PI * 0.55);
    ctx.lineTo(-10, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Faixa branca felpuda na testa
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.ellipse(6.5, 0, 3.2, 7.6, 0, 0, Math.PI * 2);
    ctx.fill();

    // Pompom branco balançando na ponta traseira
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-10.5, 2, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  },
};
