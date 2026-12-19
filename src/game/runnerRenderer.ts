import type { Athlete } from '../data/athletes';
import { getThemeDecorator, type SeasonTheme } from './themes';
import type { PaceZone, RunnerState } from './types';

export interface RunnerRenderContext {
  runner: RunnerState;
  athlete: Athlete;
  zone: PaceZone;
  theme: SeasonTheme;
  timeSec: number;
}

/**
 * Interface desacoplada para renderização do corredor.
 * Na v2, basta criar um `SpriteRunnerRenderer` implementando esta interface
 * usando `runner.stridePhase` e `runner.headingAngle` sem alterar a física.
 */
export interface RunnerRenderer {
  draw(ctx: CanvasRenderingContext2D, rc: RunnerRenderContext): void;
}

function zoneRingColor(zone: PaceZone): string {
  switch (zone) {
    case 'ideal':
      return '#22c55e';
    case 'too_fast':
      return '#ef4444';
    case 'too_slow':
      return '#f59e0b';
    case 'warmup':
      return '#38bdf8';
  }
}

/**
 * Implementação v1: corredor top-down procedural estilizado,
 * animado pelo ciclo de passada e com anel indicador de pace ao redor dos pés.
 */
export class ProceduralRunnerRenderer implements RunnerRenderer {
  public draw(ctx: CanvasRenderingContext2D, rc: RunnerRenderContext): void {
    const { runner, athlete, zone, theme, timeSec } = rc;
    const decorator = getThemeDecorator(theme);

    ctx.save();
    ctx.translate(runner.x, runner.y);

    // Transformação especial do #16 Padre Walker: entra no icônico carrinho verde (Eclipse) durante o dash!
    const isDashing = runner.dashTimerSec > 0;
    if (isDashing && athlete.dashVisual === 'green_eclipse') {
      ctx.rotate(runner.headingAngle);
      this.drawGreenEclipse(ctx, timeSec);
      ctx.restore();
      return;
    }

    // 1. Anel indicador de zona de pace no chão (brilha em verde-limão elétrico durante o dash!)
    const ringColor = isDashing ? '#c8ff00' : zoneRingColor(zone);
    const pulse = isDashing
      ? 1.15 + Math.sin(timeSec * 26) * 0.1
      : zone === 'too_fast'
        ? 1 + Math.sin(timeSec * 16) * 0.1
        : 1 + runner.lastStrideFlash * 0.14;

    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, 26 * pulse, 0, Math.PI * 2);
    ctx.strokeStyle = ringColor;
    ctx.globalAlpha = isDashing
      ? 0.95
      : zone === 'too_fast'
        ? 0.82
        : 0.55 + runner.lastStrideFlash * 0.25;
    ctx.lineWidth = isDashing ? 4.5 : zone === 'ideal' ? 3.5 : 4;
    ctx.stroke();

    // Brilho suave de preenchimento do anel
    ctx.fillStyle = ringColor;
    ctx.globalAlpha = isDashing ? 0.26 : 0.12 + runner.lastStrideFlash * 0.1;
    ctx.fill();

    // Pequenos raios elétricos cintilando ao redor do corredor durante o dash!
    if (isDashing) {
      ctx.globalAlpha = 0.92;
      ctx.strokeStyle = '#f7fee7';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const a = timeSec * 14 + (i * Math.PI) / 2;
        const r1 = 22;
        const r2 = 34;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r1, Math.sin(a) * r1);
        ctx.lineTo(Math.cos(a + 0.16) * ((r1 + r2) * 0.5), Math.sin(a + 0.16) * ((r1 + r2) * 0.5));
        ctx.lineTo(Math.cos(a - 0.08) * r2, Math.sin(a - 0.08) * r2);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Rotaciona o corpo do corredor para a direção atual (+X no espaço local = frente do corredor)
    ctx.rotate(runner.headingAngle);

    // Oscilação de pernas e braços sincronizada com a velocidade
    const speedFactor = Math.min(1, runner.speedMps / 2.2);
    const swing = Math.sin(runner.stridePhase) * speedFactor;
    const armSwing = -swing;

    // 2. Sombra projetada no chão
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
    ctx.beginPath();
    ctx.ellipse(-3, 3, 15, 19, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 3. Tênis / Pés alternando na passada
    const leftFootX = swing * 12;
    const rightFootX = -swing * 12;
    this.drawShoe(ctx, leftFootX, -7, athlete.accentColor);
    this.drawShoe(ctx, rightFootX, 7, athlete.accentColor);

    // 4. Braços balançando em oposição às pernas
    this.drawArm(ctx, armSwing * 9, -14, athlete.skinTone);
    this.drawArm(ctx, -armSwing * 9, 14, athlete.skinTone);

    // 5. Tronco / Camisa do atleta (visão de cima dos ombros)
    ctx.fillStyle = athlete.jerseyColor;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-10, -14, 19, 28, 9);
    ctx.fill();
    ctx.stroke();

    // Faixa esportiva nos ombros (no Padre Walker, destaque para a gola branca clerical!)
    if (athlete.dashVisual === 'green_eclipse') {
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(6, -3.6, 3.4, 7.2);
    } else {
      ctx.fillStyle = athlete.accentColor;
      ctx.globalAlpha = 0.9;
      ctx.fillRect(-3, -12, 4, 24);
      ctx.globalAlpha = 1;
    }

    // 6. Número de peito/costas estilizado
    ctx.save();
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 9px ui-monospace, SFMono-Regular, Menlo, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(athlete.number, 0, 5);
    ctx.restore();

    // 7. Cabeça e boné/viseira apontando para a frente (+X)
    ctx.fillStyle = athlete.skinTone;
    ctx.beginPath();
    ctx.arc(3, 0, 8.5, 0, Math.PI * 2);
    ctx.fill();

    // Cabelo / topo da cabeça
    ctx.fillStyle = athlete.hairColor;
    ctx.beginPath();
    ctx.arc(1.5, 0, 8.2, Math.PI * 0.45, Math.PI * 1.55);
    ctx.fill();

    // Viseira/boné esportivo na cor da camisa apontando para frente (ajuda muito a ler a direção!)
    ctx.fillStyle = athlete.jerseyColor;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(9.5, 0, 5.5, 6.2, 0, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.fill();
    ctx.stroke();

    // Acessório temático opcional na cabeça (ex: gorro de Papai Noel no tema Christmas)
    decorator.decorateRunnerHead?.(ctx, timeSec);

    // 8. Indicador de piscada se bateu no cone recentemente
    if (runner.coneHitCooldown > 0) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = Math.sin(timeSec * 40) * 0.5 + 0.5;
      ctx.beginPath();
      ctx.arc(0, 0, 20, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.restore();
  }

  private drawShoe(ctx: CanvasRenderingContext2D, x: number, y: number, trimColor: string): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#f8fafc';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, 0, 6.5, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = trimColor;
    ctx.fillRect(-1.5, -2.2, 3.5, 4.4);
    ctx.restore();
  }

  private drawArm(ctx: CanvasRenderingContext2D, x: number, y: number, skinTone: string): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = skinTone;
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(2, 0, 6.5, 3.6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  /**
   * Traça a silhueta aerodinâmica com curvas acentuadas do Mitsubishi Eclipse 2G (1995):
   * nariz afilado e arredondado (+X), para-lamas abaulados com cintura esportiva e traseira fastback curva (-X).
   */
  private traceEclipseBody(ctx: CanvasRenderingContext2D, ox = 0, oy = 0): void {
    ctx.beginPath();
    ctx.moveTo(41 + ox, oy);
    // Nariz dianteiro super curvo até o para-lama dianteiro esquerdo
    ctx.bezierCurveTo(40 + ox, -11.5 + oy, 30 + ox, -20.5 + oy, 16 + ox, -20.5 + oy);
    // Cintura esportiva esculpida até o para-lama traseiro abaulado
    ctx.bezierCurveTo(6 + ox, -19.2 + oy, -4 + ox, -17.8 + oy, -14 + ox, -20.2 + oy);
    // Traseira fastback arredondada
    ctx.bezierCurveTo(-27 + ox, -20.6 + oy, -38 + ox, -14 + oy, -39 + ox, oy);
    // Lado simétrico direito (+Y)
    ctx.bezierCurveTo(-38 + ox, 14 + oy, -27 + ox, 20.6 + oy, -14 + ox, 20.2 + oy);
    ctx.bezierCurveTo(-4 + ox, 17.8 + oy, 6 + ox, 19.2 + oy, 16 + ox, 20.5 + oy);
    ctx.bezierCurveTo(30 + ox, 20.5 + oy, 40 + ox, 11.5 + oy, 41 + ox, oy);
    ctx.closePath();
  }

  /**
   * Easter egg exclusivo do #16 Padre Walker: Mitsubishi Eclipse 2G verde-limão curvilíneo
   * estilo Velozes & Furiosos (capô preto em gota, faixas azuis laterais, vidro fastback curvo,
   * aerofólio prateado arqueado, underglow neon verde e chamas azuis de NITRO!).
   */
  private drawGreenEclipse(ctx: CanvasRenderingContext2D, timeSec: number): void {
    const flameFlicker = 0.8 + Math.sin(timeSec * 52) * 0.25;

    // 1. Underglow neon verde estilo tuning brilhando no asfalto!
    const underglow = ctx.createRadialGradient(0, 0, 8, 0, 0, 48);
    underglow.addColorStop(0, 'rgba(74, 222, 128, 0.62)');
    underglow.addColorStop(0.65, 'rgba(34, 197, 94, 0.26)');
    underglow.addColorStop(1, 'rgba(34, 197, 94, 0)');
    ctx.fillStyle = underglow;
    ctx.beginPath();
    ctx.ellipse(0, 0, 50, 32, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Faróis acesos iluminando a frente (+X)
    const beamGrad = ctx.createLinearGradient(38, 0, 152, 0);
    beamGrad.addColorStop(0, 'rgba(224, 242, 254, 0.52)');
    beamGrad.addColorStop(1, 'rgba(224, 242, 254, 0)');
    ctx.fillStyle = beamGrad;
    for (const side of [-1, 1]) {
      const ly = side * 11;
      ctx.beginPath();
      ctx.moveTo(37, ly - 3);
      ctx.lineTo(152, ly - 22);
      ctx.lineTo(152, ly + 22);
      ctx.lineTo(37, ly + 3);
      ctx.closePath();
      ctx.fill();
    }

    // 3. Chamas duplas azuis/ciano de NITRO (NOS) disparando pelo escapamento (-X)!
    for (const side of [-1, 1]) {
      const ey = side * 7.5;
      const flameLen = (22 + Math.sin(timeSec * 44 + side) * 5) * flameFlicker;

      ctx.fillStyle = 'rgba(56, 189, 248, 0.86)';
      ctx.beginPath();
      ctx.moveTo(-37, ey - 4.2);
      ctx.lineTo(-37 - flameLen, ey);
      ctx.lineTo(-37, ey + 4.2);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#f0f9ff';
      ctx.beginPath();
      ctx.moveTo(-37, ey - 2);
      ctx.lineTo(-37 - flameLen * 0.58, ey);
      ctx.lineTo(-37, ey + 2);
      ctx.closePath();
      ctx.fill();
    }

    // 4. Sombra aerodinâmica no asfalto
    ctx.fillStyle = 'rgba(15, 23, 42, 0.46)';
    this.traceEclipseBody(ctx, 3, 4.5);
    ctx.fill();

    // 5. Retrovisores esportivos arredondados em formato de gota
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.ellipse(9, -20.8, 4.2, 2.4, -0.25, 0, Math.PI * 2);
    ctx.ellipse(9, 20.8, 4.2, 2.4, 0.25, 0, Math.PI * 2);
    ctx.fill();

    // 6. Carroceria verde-limão curvilínea com gradiente suave de relevo
    ctx.save();
    this.traceEclipseBody(ctx);
    const bodyGrad = ctx.createLinearGradient(0, -21, 0, 21);
    bodyGrad.addColorStop(0, '#22c55e');
    bodyGrad.addColorStop(0.28, '#4ade80');
    bodyGrad.addColorStop(0.5, '#86efac');
    bodyGrad.addColorStop(0.72, '#4ade80');
    bodyGrad.addColorStop(1, '#16a34a');
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Recorta grafismos internos exatamente dentro da silhueta curva do Eclipse!
    ctx.clip();

    // 7. Faixas esportivas azul-celeste orgânicas seguindo os para-lamas
    ctx.fillStyle = '#0ea5e9';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-36, side * 19.5);
      ctx.bezierCurveTo(-18, side * 12.5, 2, side * 13.5, 16, side * 18.5);
      ctx.lineTo(10, side * 22);
      ctx.lineTo(-36, side * 22);
      ctx.closePath();
      ctx.fill();

      // Friso claro destacando o desenho lateral
      ctx.strokeStyle = 'rgba(224, 242, 254, 0.72)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-30, side * 16.5);
      ctx.quadraticCurveTo(-6, side * 13.5, 12, side * 17.5);
      ctx.stroke();
    }

    // 8. Capô preto estilo fibra de carbono acompanhando a curva do nariz (+X)
    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.moveTo(35, 0);
    ctx.bezierCurveTo(34, -9.5, 25, -14.5, 14, -14.2);
    ctx.quadraticCurveTo(17, 0, 14, 14.2);
    ctx.bezierCurveTo(25, 14.5, 34, 9.5, 35, 0);
    ctx.closePath();
    ctx.fill();

    // Entrada de ar esportiva ovalada no capô
    ctx.fillStyle = '#27272a';
    ctx.beginPath();
    ctx.ellipse(23.5, 0, 5.2, 4.8, 0, 0, Math.PI * 2);
    ctx.fill();

    // 9. Faróis dianteiros moldados na curva do nariz (+X)
    ctx.fillStyle = '#e0f2fe';
    ctx.beginPath();
    ctx.ellipse(34.5, -10.5, 4.6, 2.3, 0.52, 0, Math.PI * 2);
    ctx.ellipse(34.5, 10.5, 4.6, 2.3, -0.52, 0, Math.PI * 2);
    ctx.fill();

    // Lanterna traseira contínua vermelha típica do Eclipse 2G (-X)
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-34.5, -11.5);
    ctx.quadraticCurveTo(-38.5, 0, -34.5, 11.5);
    ctx.stroke();

    ctx.restore();

    // Contorno nítido ao redor da silhueta curva
    this.traceEclipseBody(ctx);
    ctx.strokeStyle = '#052e16';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 10. Cabine em gota (para-brisa panorâmico + teto + vidro fastback super curvados)
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(16.5, 0);
    ctx.bezierCurveTo(15.5, -10.5, 8, -14, -3, -13.4);
    ctx.bezierCurveTo(-15, -12.6, -24.5, -9, -27, 0);
    ctx.bezierCurveTo(-24.5, 9, -15, 12.6, -3, 13.4);
    ctx.bezierCurveTo(8, 14, 15.5, 10.5, 16.5, 0);
    ctx.closePath();
    ctx.fill();

    // Reflexo suave no para-brisa dianteiro
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.35)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(12.5, -7.5);
    ctx.quadraticCurveTo(15, 0, 12.5, 7.5);
    ctx.stroke();

    // Teto verde curvo em gota sobre a cabine + tomada de ar esportiva
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.moveTo(5, 0);
    ctx.bezierCurveTo(4.5, -8.8, -1, -10.5, -8, -9.8);
    ctx.bezierCurveTo(-14, -9.2, -17.5, -5.5, -18, 0);
    ctx.bezierCurveTo(-17.5, 5.5, -14, 9.2, -8, 9.8);
    ctx.bezierCurveTo(-1, 10.5, 4.5, 8.8, 5, 0);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#18181b';
    ctx.beginPath();
    ctx.ellipse(-4.5, 0, 4.2, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // 11. Aerofólio esportivo prateado levemente arqueado na traseira (-X)
    ctx.fillStyle = '#e2e8f0';
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-31, -19.5);
    ctx.quadraticCurveTo(-34.5, 0, -31, 19.5);
    ctx.lineTo(-36.5, 18.5);
    ctx.quadraticCurveTo(-40, 0, -36.5, -18.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}
