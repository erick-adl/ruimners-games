import type { SeasonTheme } from './themes';

export type FootstepSurface = 'road' | 'puddle' | 'offroad';

const MUTE_STORAGE_KEY = 'ruimners_sound_muted';

/**
 * Gera um micro WAV silencioso (0.1s, 8kHz, 8-bit PCM = ~844 bytes) em Data URI.
 * Tocar esse elemento <audio playsinline> no primeiro toque faz o iPhone (iOS 14-16 e WKWebView)
 * trocar a sessão de áudio de Ambient para Playback — liberando o som mesmo com a chave no silencioso!
 */
function buildSilentWavDataUri(): string | null {
  if (typeof globalThis.btoa !== 'function') return null;
  const sampleRate = 8000;
  const numSamples = 800; // 0.1s de silêncio
  const byteLength = 44 + numSamples;
  const buf = new ArrayBuffer(byteLength);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);

  const writeStr = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i++) {
      view.setUint8(offset + i, text.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);         // PCM header size
  view.setUint16(20, 1, true);          // PCM format
  view.setUint16(22, 1, true);          // 1 canal (mono)
  view.setUint32(24, sampleRate, true); // 8000 Hz
  view.setUint32(28, sampleRate, true); // byteRate (8-bit mono)
  view.setUint16(32, 1, true);          // blockAlign
  view.setUint16(34, 8, true);          // 8 bits per sample
  writeStr(36, 'data');
  view.setUint32(40, numSamples, true);
  bytes.fill(0x80, 44);                 // 0x80 = silêncio exato em PCM 8-bit unsigned

  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return `data:audio/wav;base64,${globalThis.btoa(binary)}`;
}

interface MelodyNote {
  freq: number; // 0 = pausa
  beats: number;
  bassFreq?: number;
}

// Melodia tradicional de domínio público: Jingle Bells (refrão alegre em Dó Maior)
const JINGLE_BELLS_MELODY: MelodyNote[] = [
  // Jin-gle bells, jin-gle bells
  { freq: 659.25, beats: 1, bassFreq: 130.81 }, // E5 / C3
  { freq: 659.25, beats: 1 },
  { freq: 659.25, beats: 2, bassFreq: 196.0 },  // E5 / G3
  { freq: 659.25, beats: 1, bassFreq: 130.81 }, // E5 / C3
  { freq: 659.25, beats: 1 },
  { freq: 659.25, beats: 2, bassFreq: 196.0 },  // E5 / G3
  // Jin-gle all the way
  { freq: 659.25, beats: 1, bassFreq: 130.81 }, // E5 / C3
  { freq: 783.99, beats: 1 },                   // G5
  { freq: 523.25, beats: 1.5, bassFreq: 196.0 }, // C5
  { freq: 587.33, beats: 0.5 },                  // D5
  { freq: 659.25, beats: 3, bassFreq: 130.81 },  // E5
  { freq: 0, beats: 1 },
  // Oh what fun it is to ride
  { freq: 698.46, beats: 1, bassFreq: 174.61 }, // F5 / F3
  { freq: 698.46, beats: 1 },
  { freq: 698.46, beats: 1.5, bassFreq: 174.61 },
  { freq: 698.46, beats: 0.5 },
  { freq: 698.46, beats: 1, bassFreq: 130.81 }, // F5 / C3
  { freq: 659.25, beats: 1 },                   // E5
  { freq: 659.25, beats: 1, bassFreq: 130.81 },
  { freq: 659.25, beats: 0.5 },
  { freq: 659.25, beats: 0.5 },
  // In a one-horse o-pen sleigh!
  { freq: 659.25, beats: 1, bassFreq: 146.83 }, // E5 / D3
  { freq: 587.33, beats: 1 },                   // D5
  { freq: 587.33, beats: 1, bassFreq: 196.0 },  // D5 / G3
  { freq: 659.25, beats: 1 },                   // E5
  { freq: 587.33, beats: 2, bassFreq: 196.0 },  // D5 / G3
  { freq: 783.99, beats: 2, bassFreq: 196.0 },  // G5 / G3
  // Segunda frase -> finalização em Dó Maior
  { freq: 659.25, beats: 1, bassFreq: 130.81 },
  { freq: 659.25, beats: 1 },
  { freq: 659.25, beats: 2, bassFreq: 196.0 },
  { freq: 659.25, beats: 1, bassFreq: 130.81 },
  { freq: 659.25, beats: 1 },
  { freq: 659.25, beats: 2, bassFreq: 196.0 },
  { freq: 659.25, beats: 1, bassFreq: 130.81 },
  { freq: 783.99, beats: 1 },
  { freq: 523.25, beats: 1.5, bassFreq: 196.0 },
  { freq: 587.33, beats: 0.5 },
  { freq: 659.25, beats: 3, bassFreq: 130.81 },
  { freq: 0, beats: 1 },
  { freq: 698.46, beats: 1, bassFreq: 174.61 },
  { freq: 698.46, beats: 1 },
  { freq: 698.46, beats: 1.5, bassFreq: 174.61 },
  { freq: 698.46, beats: 0.5 },
  { freq: 698.46, beats: 1, bassFreq: 130.81 },
  { freq: 659.25, beats: 1 },
  { freq: 659.25, beats: 1, bassFreq: 130.81 },
  { freq: 659.25, beats: 0.5 },
  { freq: 659.25, beats: 0.5 },
  { freq: 783.99, beats: 1, bassFreq: 196.0 },  // G5
  { freq: 783.99, beats: 1 },                   // G5
  { freq: 698.46, beats: 1, bassFreq: 196.0 },  // F5
  { freq: 587.33, beats: 1 },                   // D5
  { freq: 523.25, beats: 3, bassFreq: 130.81 }, // C5
  { freq: 0, beats: 1 },
];

/**
 * Motor de áudio leve baseado na Web Audio API (zero latência e zero arquivos externos).
 * Suporta trilha sonora por tema (`natal`), passos por superfície, som Doppler de carros,
 * buzinadinha dupla de proximidade e controle de mudo salvo no localStorage.
 */
export class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private silentHtmlAudio: HTMLAudioElement | null = null;
  private iosAudioChannelUnlocked = false;
  private unlockListenersInstalled = false;
  private muted: boolean;

  private musicTimerId: ReturnType<typeof setInterval> | null = null;
  private musicTheme: SeasonTheme = 'default';
  private musicActive = false;
  private noteIndex = 0;
  private nextNoteTime = 0;
  private beatCounter = 0;

  constructor() {
    this.muted = this.readSavedMute();
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public getActiveMusicTheme(): SeasonTheme {
    return this.musicTheme;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    this.saveMute(muted);
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 0.85, this.ctx.currentTime, 0.02);
    }
    if (muted) {
      this.stopMusicLoop();
    } else if (this.musicActive) {
      this.startMusic(this.musicTheme);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  /**
   * Instala listeners globais de toque/clique (`touchstart`, `touchend`, `click`)
   * para garantir o desbloqueio do áudio no iPhone (Safari e navegador interno do WhatsApp).
   */
  public installUnlockListeners(): void {
    if (this.unlockListenersInstalled) return;
    const win = globalThis.window;
    if (!win || typeof win.addEventListener !== 'function') return;

    this.unlockListenersInstalled = true;
    const handleGesture = () => {
      this.unlock();
    };

    win.addEventListener('touchstart', handleGesture, { passive: true, capture: true });
    win.addEventListener('touchend', handleGesture, { passive: true, capture: true });
    win.addEventListener('click', handleGesture, { passive: true, capture: true });
    win.addEventListener('pageshow', handleGesture, { passive: true });
  }

  /**
   * Deve ser chamado no primeiro gesto do usuário (clique/toque) para liberar o áudio no mobile.
   * No iPhone, ativa o canal de mídia (`playback`), trata tanto `'suspended'` quanto `'interrupted'`
   * e dispara um buffer silencioso síncrono dentro do gesto.
   */
  public unlock(): void {
    this.enableIosPlaybackSession();

    const ctx = this.ensureContext();
    if (!ctx) return;

    // 1. Disparo síncrono de 1 sample silencioso dentro do gesto (exigido por versões do Safari/WKWebView)
    try {
      const silentBuf = ctx.createBuffer(1, 1, 22050);
      const src = ctx.createBufferSource();
      src.buffer = silentBuf;
      src.connect(ctx.destination);
      src.start(0);
    } catch {
      // Ignora caso o ambiente não suporte criação síncrona
    }

    // 2. No iOS, o estado pode ser 'suspended' OU 'interrupted' — ambos precisam de resume()!
    if ((ctx.state as string) !== 'running') {
      void ctx
        .resume()
        .then(() => {
          if (this.musicActive && !this.muted && this.musicTimerId === null) {
            this.beginMusicLoopForTheme(this.musicTheme);
          }
        })
        .catch(() => {});
    }

    if (this.musicActive && !this.muted && this.musicTimerId === null) {
      this.beginMusicLoopForTheme(this.musicTheme);
    }
  }

  /**
   * Inicia (ou troca) a trilha sonora correspondente ao tema ativo.
   */
  public startMusic(theme: SeasonTheme): void {
    this.musicTheme = theme;
    this.musicActive = true;
    this.stopMusicLoop();

    if (this.muted) return;

    this.enableIosPlaybackSession();

    const ctx = this.ensureContext();
    if (!ctx) return;
    if ((ctx.state as string) !== 'running') {
      void ctx.resume().catch(() => {});
    }
    this.beginMusicLoopForTheme(theme);
  }

  public stopMusic(): void {
    this.musicActive = false;
    this.stopMusicLoop();
  }

  public pauseMusic(): void {
    this.stopMusicLoop();
  }

  public resumeMusic(): void {
    if (this.musicActive && !this.muted) {
      this.startMusic(this.musicTheme);
    }
  }

  /**
   * Som de passada sincronizado com o pé tocando o chão (asfalto/paver, poça ou grama).
   */
  public playFootstep(surface: FootstepSurface, foot: 'left' | 'right'): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const pitchShift = foot === 'left' ? 1.0 : 1.09;

    if (surface === 'puddle') {
      // Splash aquoso suave na poça
      const src = this.createNoiseSource(ctx);
      if (!src) return;
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1950 * pitchShift, now);
      filter.frequency.exponentialRampToValueAtTime(900, now + 0.09);
      filter.Q.value = 1.4;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.16, now + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.11);
      return;
    }

    // Impacto curto de tênis no chão (mais seco no asfalto/paver, mais abafado na grama)
    const src = this.createNoiseSource(ctx);
    if (src) {
      const filter = ctx.createBiquadFilter();
      filter.type = surface === 'offroad' ? 'lowpass' : 'bandpass';
      filter.frequency.setValueAtTime((surface === 'offroad' ? 460 : 920) * pitchShift, now);
      filter.Q.value = 1.2;

      const gain = ctx.createGain();
      const peak = surface === 'offroad' ? 0.09 : 0.11;
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(peak, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.052);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(now);
      src.stop(now + 0.06);
    }

    // Sub-thump leve da pisada no asfalto
    if (surface === 'road') {
      const osc = ctx.createOscillator();
      const oscGain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(118 * pitchShift, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.045);

      oscGain.gain.setValueAtTime(0.08, now);
      oscGain.gain.exponentialRampToValueAtTime(0.001, now + 0.048);

      osc.connect(oscGain);
      oscGain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.055);
    }
  }

  /**
   * Som Doppler de carro passando (motor + deslocamento de ar).
   */
  public playCarPassBy(intensity: 'near' | 'far'): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const duration = intensity === 'near' ? 0.78 : 0.62;
    const peakGain = intensity === 'near' ? 0.17 : 0.075;

    // 1. Motor filtrado descendo de tom (Doppler)
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(intensity === 'near' ? 145 : 120, now);
    osc.frequency.exponentialRampToValueAtTime(intensity === 'near' ? 76 : 68, now + duration);

    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.setValueAtTime(420, now);
    engineFilter.frequency.exponentialRampToValueAtTime(180, now + duration);

    const engineGain = ctx.createGain();
    engineGain.gain.setValueAtTime(0.001, now);
    engineGain.gain.linearRampToValueAtTime(peakGain * 0.65, now + duration * 0.35);
    engineGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

    osc.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.02);

    // 2. Whoosh de ar / pneu no asfalto
    const noise = this.createNoiseSource(ctx);
    if (noise) {
      const airFilter = ctx.createBiquadFilter();
      airFilter.type = 'bandpass';
      airFilter.frequency.setValueAtTime(680, now);
      airFilter.frequency.exponentialRampToValueAtTime(240, now + duration);
      airFilter.Q.value = 0.85;

      const airGain = ctx.createGain();
      airGain.gain.setValueAtTime(0.001, now);
      airGain.gain.linearRampToValueAtTime(peakGain, now + duration * 0.38);
      airGain.gain.exponentialRampToValueAtTime(0.001, now + duration);

      noise.connect(airFilter);
      airFilter.connect(airGain);
      airGain.connect(this.masterGain);
      noise.start(now);
      noise.stop(now + duration + 0.02);
    }
  }

  /**
   * Buzinadinha automotiva dupla ("bi-bi!") quando um carro se aproxima por trás.
   */
  public playCarHorn(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    this.scheduleHornBlast(ctx, now, 0.11);
    this.scheduleHornBlast(ctx, now + 0.17, 0.16);
  }

  /**
   * Som mágico natalino (arpejo cintilante de sinos + guizos animados)
   * tocado quando o Trenó do Papai Noel entra na pista.
   */
  public playSantaSleighChime(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    // Arpejo festivo brilhante (C6 -> E6 -> G6 -> C7)
    const chimeNotes = [1046.5, 1318.51, 1567.98, 2093.0];
    chimeNotes.forEach((freq, idx) => {
      const start = now + idx * 0.085;
      const dur = idx === chimeNotes.length - 1 ? 0.45 : 0.24;

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.14, start + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    });

    // Sequência animada de guizos metálicos das renas
    for (let i = 0; i < 4; i++) {
      const t = now + i * 0.11;
      const src = this.createNoiseSource(ctx);
      if (!src) break;

      const filter = ctx.createBiquadFilter();
      filter.type = 'highpass';
      filter.frequency.value = 5400;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.085, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.095);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      src.start(t);
      src.stop(t + 0.11);
    }
  }

  /**
   * Feedback curto ao esbarrar em cone ou carro estacionado.
   */
  public playConeHit(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(85, now + 0.16);

    gain.gain.setValueAtTime(0.22, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.17);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  /**
   * Latidinho curto e simpático ("au-au!") ao esbarrar perto de um cachorro na calçada do Parcão.
   */
  public playDogBark(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const barks = [
      { offset: 0, startFreq: 520, peakFreq: 760, endFreq: 340, dur: 0.085 },
      { offset: 0.115, startFreq: 580, peakFreq: 840, endFreq: 370, dur: 0.095 },
    ];

    for (const bark of barks) {
      const t = now + bark.offset;
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(bark.startFreq, t);
      osc.frequency.exponentialRampToValueAtTime(bark.peakFreq, t + 0.025);
      osc.frequency.exponentialRampToValueAtTime(bark.endFreq, t + bark.dur);

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(980, t);
      filter.Q.value = 2.2;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.22, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t + bark.dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(t);
      osc.stop(t + bark.dur + 0.015);
    }
  }

  /**
   * Sinal sonoro vibrante ao fechar uma volta no circuito oval do Parcão.
   */
  public playLapComplete(isFinalLap: boolean): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const notes = isFinalLap ? [783.99, 987.77, 1318.51] : [659.25, 987.77];
    notes.forEach((freq, i) => {
      const t = now + i * 0.075;
      const dur = i === notes.length - 1 ? 0.26 : 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, t);

      gain.gain.setValueAtTime(0.001, t);
      gain.gain.linearRampToValueAtTime(0.16, t + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(t);
      osc.stop(t + dur + 0.02);
    });
  }

  /**
   * Efeito elétrico de turbo ao coletar o power-up Raio RUIMNERS.
   */
  public playPowerupDash(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    // 1. Arpejo ascendente vibrante (A4 -> C#5 -> E5 -> A5 -> E6)
    const notes = [440, 554.37, 659.25, 880, 1318.51];
    notes.forEach((freq, i) => {
      const start = now + i * 0.045;
      const dur = i === notes.length - 1 ? 0.28 : 0.11;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.16, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    });

    // 2. Whoosh elétrico de arranque rápido
    const noise = this.createNoiseSource(ctx);
    if (noise) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(620, now);
      filter.frequency.exponentialRampToValueAtTime(2800, now + 0.26);
      filter.Q.value = 1.8;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.15, now + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      noise.start(now);
      noise.stop(now + 0.36);
    }
  }

  /**
   * Som exclusivo do #16 Padre Walker ao entrar no carrinho verde (Eclipse):
   * ronco de motor esportivo acelerando com troca de marcha (1ª -> 2ª) + assobio de turbina/NOS!
   */
  public playNitroEngineDash(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;

    const now = ctx.currentTime;

    // 1. Ronco encorpado de motor esportivo acelerando com troca de marcha em 0.72s
    for (const mult of [1, 1.5]) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(88 * mult, now);
      osc.frequency.exponentialRampToValueAtTime(245 * mult, now + 0.68);
      // Troca de marcha (leve queda de RPM seguida de segunda puxada forte!)
      osc.frequency.setValueAtTime(165 * mult, now + 0.74);
      osc.frequency.exponentialRampToValueAtTime(325 * mult, now + 1.55);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(420, now);
      filter.frequency.exponentialRampToValueAtTime(1550, now + 0.68);
      filter.frequency.setValueAtTime(860, now + 0.74);
      filter.frequency.exponentialRampToValueAtTime(1750, now + 1.45);
      filter.frequency.exponentialRampToValueAtTime(620, now + 1.72);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(mult === 1 ? 0.16 : 0.08, now + 0.06);
      gain.gain.setValueAtTime(mult === 1 ? 0.14 : 0.07, now + 1.35);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 1.75);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 1.78);
    }

    // 2. Assobio de turbina / válvula blow-off na arrancada e na troca de marcha
    for (const burstStart of [now, now + 0.72]) {
      const noise = this.createNoiseSource(ctx);
      if (!noise) break;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(1550, burstStart);
      filter.frequency.exponentialRampToValueAtTime(4600, burstStart + 0.36);
      filter.Q.value = 3.2;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, burstStart);
      gain.gain.linearRampToValueAtTime(0.13, burstStart + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.001, burstStart + 0.44);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain);
      noise.start(burstStart);
      noise.stop(burstStart + 0.46);
    }
  }

  /**
   * Bipe de contagem regressiva sincronizada do Duelo 1v1 (`3... 2... 1... VAI!`).
   */
  public playCountdownBeep(isGo: boolean): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const dur = isGo ? 0.34 : 0.12;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = isGo ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(isGo ? 880 : 523.25, now);
    if (isGo) {
      osc.frequency.exponentialRampToValueAtTime(1046.5, now + 0.14);
    }

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(isGo ? 0.22 : 0.16, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  /**
   * Fanfarra curta de chegada concluída.
   */
  public playFinishFanfare(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5]; // C5 E5 G5 C6
    notes.forEach((freq, i) => {
      const start = now + i * 0.1;
      const dur = i === notes.length - 1 ? 0.42 : 0.14;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);

      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.18, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

      osc.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    });
  }

  /**
   * Som curto de fim de corrida (Game Over).
   */
  public playGameOverSound(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain || ctx.state !== 'running') return;

    const now = ctx.currentTime;
    const notes = [392.0, 349.23, 311.13, 261.63];
    notes.forEach((freq, i) => {
      const start = now + i * 0.12;
      const dur = i === notes.length - 1 ? 0.35 : 0.15;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 950;

      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.linearRampToValueAtTime(0.12, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + dur + 0.02);
    });
  }

  private scheduleHornBlast(ctx: AudioContext, start: number, duration: number): void {
    if (!this.masterGain) return;

    // Duas notas simultâneas (terça maior ~440Hz + 554Hz) características de buzina real
    const freqs = [440, 554.37];
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 980;
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.16, start + 0.015);
    gain.gain.setValueAtTime(0.15, start + Math.max(0.02, duration - 0.02));
    gain.gain.exponentialRampToValueAtTime(0.001, start + duration);

    filter.connect(gain);
    gain.connect(this.masterGain);

    for (const freq of freqs) {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, start);
      osc.connect(filter);
      osc.start(start);
      osc.stop(start + duration + 0.015);
    }
  }

  private beginMusicLoopForTheme(theme: SeasonTheme): void {
    if (theme === 'natal') {
      this.beginNatalMusicLoop();
      return;
    }
    this.beginDefaultBeatLoop();
  }

  /**
   * Batida esportiva leve (~124 BPM) para o tema padrão (default):
   * bumbo 4-on-the-floor suave, clap/snare nos tempos 2 e 4, hi-hat rítmico e groove de baixo.
   */
  private beginDefaultBeatLoop(): void {
    const ctx = this.ctx;
    if (!ctx) return;

    this.beatCounter = 0;
    this.nextNoteTime = ctx.currentTime + 0.08;

    const stepSec = 60 / 124 / 4; // semicolcheia a 124 BPM (~0.121s)
    const scheduleAheadSec = 0.24;

    // Linha de baixo esportiva em Lá Menor (progressão de 4 compassos = 64 semicolcheias)
    const bassPattern: Record<number, number> = {
      0: 110.0,  // A2
      6: 110.0,
      10: 130.81, // C3
      14: 146.83, // D3
      16: 87.31,  // F2
      22: 87.31,
      26: 110.0,  // A2
      30: 130.81, // C3
      32: 98.0,   // G2
      38: 98.0,
      42: 123.47, // B2
      46: 146.83, // D3
      48: 110.0,  // A2
      54: 130.81, // C3
      58: 146.83, // D3
      62: 164.81, // E3
    };

    const tick = () => {
      if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
      if (this.nextNoteTime < this.ctx.currentTime - 0.1) {
        this.nextNoteTime = this.ctx.currentTime + 0.04;
      }
      while (this.nextNoteTime < this.ctx.currentTime + scheduleAheadSec) {
        const stepInBar = this.beatCounter % 16;
        const stepInPhrase = this.beatCounter % 64;
        const t = this.nextNoteTime;

        // Kick 4-on-the-floor (tempos 1, 2, 3, 4)
        if (stepInBar % 4 === 0) {
          this.scheduleKick(this.ctx, t);
        }

        // Clap / Snare leve nos tempos 2 e 4
        if (stepInBar === 4 || stepInBar === 12) {
          this.scheduleClap(this.ctx, t);
        }

        // Hi-hat rítmico nas colcheias (com leve destaque no contratempo)
        if (stepInBar % 2 === 0) {
          this.scheduleHiHat(this.ctx, t, stepInBar % 4 === 2);
        }

        // Groove de baixo suave
        const bassFreq = bassPattern[stepInPhrase];
        if (bassFreq) {
          this.scheduleGrooveBass(this.ctx, bassFreq, t, stepSec * 2.2);
        }

        this.nextNoteTime += stepSec;
        this.beatCounter += 1;
      }
    };

    tick();
    this.musicTimerId = globalThis.setInterval(tick, 75);
  }

  private scheduleKick(ctx: AudioContext, start: number): void {
    if (!this.masterGain) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(125, start);
    osc.frequency.exponentialRampToValueAtTime(42, start + 0.11);

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.14, start + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.13);

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(start);
    osc.stop(start + 0.14);
  }

  private scheduleClap(ctx: AudioContext, start: number): void {
    if (!this.masterGain) return;
    const src = this.createNoiseSource(ctx);
    if (!src) return;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1450;
    filter.Q.value = 1.1;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.065, start + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.095);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(start);
    src.stop(start + 0.105);
  }

  private scheduleHiHat(ctx: AudioContext, start: number, accented: boolean): void {
    if (!this.masterGain) return;
    const src = this.createNoiseSource(ctx);
    if (!src) return;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 6800;

    const dur = accented ? 0.065 : 0.032;
    const peak = accented ? 0.032 : 0.018;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(peak, start + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(start);
    src.stop(start + dur + 0.01);
  }

  private scheduleGrooveBass(ctx: AudioContext, freq: number, start: number, dur: number): void {
    if (!this.masterGain) return;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, start);

    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(520, start);
    filter.frequency.exponentialRampToValueAtTime(240, start + dur);

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.075, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, start + dur);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  private beginNatalMusicLoop(): void {
    const ctx = this.ctx;
    if (!ctx) return;

    this.noteIndex = 0;
    this.beatCounter = 0;
    this.nextNoteTime = ctx.currentTime + 0.08;

    const beatDurationSec = 0.28; // ~214 colcheias/min = ritmo leve e animado!
    const scheduleAheadSec = 0.25;

    const tick = () => {
      if (!this.ctx || !this.masterGain || this.muted || this.ctx.state !== 'running') return;
      if (this.nextNoteTime < this.ctx.currentTime - 0.1) {
        this.nextNoteTime = this.ctx.currentTime + 0.04;
      }
      while (this.nextNoteTime < this.ctx.currentTime + scheduleAheadSec) {
        const note = JINGLE_BELLS_MELODY[this.noteIndex];
        const dur = note.beats * beatDurationSec;

        if (note.freq > 0) {
          this.scheduleBellNote(this.ctx, note.freq, this.nextNoteTime, dur * 0.9);
        }
        if (note.bassFreq) {
          this.scheduleBassNote(this.ctx, note.bassFreq, this.nextNoteTime, dur * 0.95);
        }

        // Guizos natalinos suaves marcando o pulso
        if (this.beatCounter % 2 === 0) {
          this.scheduleSleighBell(this.ctx, this.nextNoteTime);
        }

        this.nextNoteTime += dur;
        this.beatCounter += 1;
        this.noteIndex = (this.noteIndex + 1) % JINGLE_BELLS_MELODY.length;
      }
    };

    tick();
    this.musicTimerId = globalThis.setInterval(tick, 90);
  }

  private stopMusicLoop(): void {
    if (this.musicTimerId !== null) {
      globalThis.clearInterval(this.musicTimerId);
      this.musicTimerId = null;
    }
  }

  private scheduleBellNote(ctx: AudioContext, freq: number, start: number, dur: number): void {
    if (!this.masterGain) return;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = 'triangle';
    osc.frequency.setValueAtTime(freq, start);

    filter.type = 'lowpass';
    filter.frequency.value = 2600;

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.085, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, start + Math.max(0.08, dur));

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  private scheduleBassNote(ctx: AudioContext, freq: number, start: number, dur: number): void {
    if (!this.masterGain) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();

    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, start);

    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.06, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, start + Math.max(0.1, dur));

    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  private scheduleSleighBell(ctx: AudioContext, start: number): void {
    if (!this.masterGain) return;
    const src = this.createNoiseSource(ctx);
    if (!src) return;

    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 5800;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.001, start);
    gain.gain.linearRampToValueAtTime(0.024, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, start + 0.075);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(start);
    src.stop(start + 0.085);
  }

  /**
   * Solicita ao iOS (iPhone/iPad) o canal de áudio `playback` para que a Web Audio API
   * toque mesmo com a chave lateral do iPhone no modo silencioso.
   */
  private enableIosPlaybackSession(): void {
    // 1. iOS 17+ Safari Audio Session API oficial
    try {
      const nav = globalThis.navigator as unknown as {
        audioSession?: { type?: string };
      };
      if (nav?.audioSession && nav.audioSession.type !== 'playback') {
        nav.audioSession.type = 'playback';
      }
    } catch {
      // Ignora em navegadores sem audioSession
    }

    // 2. Fallback para iOS 14-16 e WKWebView (WhatsApp/Instagram): <audio playsinline> silencioso
    if (this.iosAudioChannelUnlocked) return;
    if (typeof globalThis.Audio !== 'function') return;

    try {
      if (!this.silentHtmlAudio) {
        const wavUri = buildSilentWavDataUri();
        if (!wavUri) return;
        const el = new globalThis.Audio(wavUri);
        el.preload = 'auto';
        (el as HTMLAudioElement & { playsInline?: boolean }).playsInline = true;
        el.setAttribute('playsinline', '');
        el.setAttribute('webkit-playsinline', '');
        this.silentHtmlAudio = el;
      }

      const playPromise = this.silentHtmlAudio.play();
      if (playPromise && typeof playPromise.then === 'function') {
        void playPromise
          .then(() => {
            this.iosAudioChannelUnlocked = true;
          })
          .catch(() => {
            // Tentará novamente no próximo toque do usuário
          });
      } else {
        this.iosAudioChannelUnlocked = true;
      }
    } catch {
      // Ignora em ambientes sem HTMLAudioElement
    }
  }

  private ensureContext(): AudioContext | null {
    if (this.ctx) return this.ctx;
    const AudioCtx =
      globalThis.AudioContext ??
      (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;

    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.85;
      this.masterGain.connect(this.ctx.destination);
      this.noiseBuffer = this.buildNoiseBuffer(this.ctx);
      return this.ctx;
    } catch {
      return null;
    }
  }

  private buildNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = Math.floor(ctx.sampleRate * 0.6);
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  private createNoiseSource(ctx: AudioContext): AudioBufferSourceNode | null {
    if (!this.noiseBuffer) return null;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    return src;
  }

  private readSavedMute(): boolean {
    try {
      return globalThis.localStorage?.getItem(MUTE_STORAGE_KEY) === '1';
    } catch {
      return false;
    }
  }

  private saveMute(muted: boolean): void {
    try {
      globalThis.localStorage?.setItem(MUTE_STORAGE_KEY, muted ? '1' : '0');
    } catch {
      // Ignora em ambientes sem localStorage
    }
  }
}

export const soundManager = new SoundManager();
