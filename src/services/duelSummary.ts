import { formatClock } from '../game/physics';
import type { DuelPlayerState, DuelRole, DuelSnapshot } from './multiplayer';

export interface DuelSummary {
  winnerRole: DuelRole;
  winnerPlayer: DuelPlayerState | null;
  loserPlayer: DuelPlayerState | null;
  winnerName: string;
  loserName: string;
  iWon: boolean;
  perspectiveBadge: string;
  headline: string;
  banterLine: string;
  shareText: string;
}

/**
 * Monta manchete ("Fulano venceu Ciclano!"), frase zoeira contextual e texto
 * pronto para compartilhamento no WhatsApp a partir do estado final da sala 1v1.
 */
export function buildDuelSummary(
  snap: DuelSnapshot,
  localRole: DuelRole,
  trackName: string,
  shareUrl = 'https://ruimners-games.web.app',
): DuelSummary {
  const room = snap.room;
  const winnerRole: DuelRole = room?.winnerRole ?? localRole;
  const loserRole: DuelRole = winnerRole === 'host' ? 'guest' : 'host';

  const winnerPlayer = winnerRole === 'host' ? snap.host : snap.guest;
  const loserPlayer = loserRole === 'host' ? snap.host : snap.guest;

  const winnerName = winnerPlayer?.playerName ?? 'Vencedor';
  const loserName = loserPlayer?.playerName ?? 'Rival';
  const iWon = winnerRole === localRole;
  const perspectiveBadge = iWon ? '🏆 VITÓRIA SUA!' : '🔥 REVANCHE NELE!';
  const headline = `${winnerName} venceu ${loserName}!`;

  let banterLine: string;
  const reason = room?.winnerReason ?? 'finish';

  if (reason === 'opponent_left') {
    banterLine = `${loserName} arregou no meio da corrida e entregou a vitória pra ${winnerName}! 🏳️😂`;
  } else if (reason === 'opponent_dnf') {
    const dnfReason = loserPlayer?.dnfReason;
    if (dnfReason === 'too_fast') {
      banterLine = `${loserName} largou igual foguete, quebrou no pace e ${winnerName} só agradeceu! 🚀😂`;
    } else if (dnfReason === 'hit_by_santa') {
      banterLine = `O Papai Noel passou por cima de ${loserName}! Ho-ho-ops — vitória de ${winnerName}! 🎅😂`;
    } else if (dnfReason === 'hit_by_car') {
      banterLine = `${loserName} esqueceu de olhar o retrovisor em ${trackName} e foi atropelado! 🚗😂`;
    } else {
      banterLine = `${loserName} perdeu o pelotão no caminho — faltou treino de tiro! 😅`;
    }
  } else {
    const bothFinished =
      winnerPlayer?.state === 'finished' &&
      loserPlayer?.state === 'finished' &&
      winnerPlayer.elapsedRealSec > 0 &&
      loserPlayer.elapsedRealSec > 0;
    const diffSec = bothFinished
      ? Math.max(0.01, loserPlayer.elapsedRealSec - winnerPlayer.elapsedRealSec)
      : null;

    if (diffSec !== null && diffSec < 1.5) {
      banterLine = `Foto finish em ${trackName}! ${winnerName} bateu ${loserName} por apenas ${diffSec.toFixed(2)}s! 💨🔥`;
    } else {
      banterLine = `${winnerName} sobrou no pace em ${trackName} e deixou ${loserName} no cheirinho! 🔥`;
    }
  }

  const timeInfo =
    winnerPlayer?.state === 'finished' && winnerPlayer.elapsedRealSec > 0
      ? `\n⏱️ Tempo: ${formatClock(winnerPlayer.elapsedRealSec, 2)}${winnerPlayer.grade ? ` (Nota ${winnerPlayer.grade})` : ''}`
      : '';

  const shareText =
    `🏆 ${winnerName} venceu ${loserName} no RUIMNERS 1v1! 🏃‍♂️⚡\n` +
    `📍 ${trackName}${timeInfo}\n` +
    `💬 ${banterLine}\n\n` +
    `Bora encarar o desafio? 👉 ${shareUrl}`;

  return {
    winnerRole,
    winnerPlayer,
    loserPlayer,
    winnerName,
    loserName,
    iWon,
    perspectiveBadge,
    headline,
    banterLine,
    shareText,
  };
}
