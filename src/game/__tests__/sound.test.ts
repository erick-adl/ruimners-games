import { describe, expect, it } from 'vitest';
import { SoundManager } from '../sound';

describe('SoundManager', () => {
  it('alterna estado de mudo corretamente e não falha sem AudioContext', () => {
    const sound = new SoundManager();
    expect(sound.isMuted()).toBe(false);

    expect(sound.toggleMute()).toBe(true);
    expect(sound.isMuted()).toBe(true);

    expect(sound.toggleMute()).toBe(false);
    expect(sound.isMuted()).toBe(false);

    // Deve ser completamente seguro chamar os efeitos em ambiente Node/headless
    expect(() => {
      sound.installUnlockListeners();
      sound.unlock();
      sound.startMusic('natal');
      expect(sound.getActiveMusicTheme()).toBe('natal');
      sound.startMusic('default');
      sound.unlock();
      expect(sound.getActiveMusicTheme()).toBe('default');
      sound.playFootstep('road', 'left');
      sound.playFootstep('puddle', 'right');
      sound.playFootstep('offroad', 'left');
      sound.playCarPassBy('near');
      sound.playCarPassBy('far');
      sound.playCarHorn();
      sound.playSantaSleighChime();
      sound.playPowerupDash();
      sound.playNitroEngineDash();
      sound.playConeHit();
      sound.playFinishFanfare();
      sound.playGameOverSound();
      sound.pauseMusic();
      sound.resumeMusic();
      sound.stopMusic();
    }).not.toThrow();
  });
});
