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

    // 1. Anel indicador de zona de pace no chão (brilha em verde-limão elétrico durante o dash!)
    const isDashing = runner.dashTimerSec > 0;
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

    // Faixa esportiva nos ombros
    ctx.fillStyle = athlete.accentColor;
    ctx.globalAlpha = 0.9;
    ctx.fillRect(-3, -12, 4, 24);
    ctx.globalAlpha = 1;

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
}
