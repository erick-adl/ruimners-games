import { afterEach, describe, expect, it } from 'vitest';
import {
  clearPreloadCache,
  preloadImages,
  type PreloadProgress,
} from '../assetPreloader';

describe('assetPreloader', () => {
  const originalImage = globalThis.Image;

  afterEach(() => {
    clearPreloadCache();
    globalThis.Image = originalImage;
  });

  it('completa imediatamente com ratio = 1 quando não há imagens', async () => {
    const updates: PreloadProgress[] = [];
    await preloadImages([undefined, null, ''], (p) => updates.push(p));

    expect(updates).toHaveLength(1);
    expect(updates[0]).toEqual({ loaded: 0, total: 0, ratio: 1 });
  });

  it('deduplica URLs, chama decode() e reporta progresso incremental até 100%', async () => {
    let decodeCalls = 0;

    class MockImage {
      public decoding = '';
      public complete = false;
      public naturalWidth = 0;
      public onload: (() => void) | null = null;
      public onerror: (() => void) | null = null;

      public decode(): Promise<void> {
        decodeCalls += 1;
        return Promise.resolve();
      }

      set src(_value: string) {
        queueMicrotask(() => {
          this.complete = true;
          this.naturalWidth = 1024;
          this.onload?.();
        });
      }
    }

    globalThis.Image = MockImage as unknown as typeof Image;

    const updates: PreloadProgress[] = [];
    await preloadImages(['a.jpg', 'b.jpg', 'a.jpg', 'c.jpg'], (p) => updates.push(p));

    expect(decodeCalls).toBe(3);
    expect(updates[0]).toEqual({ loaded: 0, total: 3, ratio: 0 });
    expect(updates[updates.length - 1]).toEqual({ loaded: 3, total: 3, ratio: 1 });
  });

  it('não trava o carregamento quando uma imagem falha (onerror)', async () => {
    class FailingMockImage {
      public decoding = '';
      public complete = false;
      public naturalWidth = 0;
      public onload: (() => void) | null = null;
      public onerror: (() => void) | null = null;

      set src(value: string) {
        queueMicrotask(() => {
          if (value.includes('broken')) {
            this.onerror?.();
          } else {
            this.complete = true;
            this.naturalWidth = 100;
            this.onload?.();
          }
        });
      }
    }

    globalThis.Image = FailingMockImage as unknown as typeof Image;

    const updates: PreloadProgress[] = [];
    await preloadImages(['ok.jpg', 'broken.jpg'], (p) => updates.push(p));

    expect(updates[updates.length - 1]).toEqual({ loaded: 2, total: 2, ratio: 1 });
  });
});
