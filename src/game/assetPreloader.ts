export interface PreloadProgress {
  loaded: number;
  total: number;
  ratio: number; // 0..1
}

export interface PreloadOptions {
  /** Tempo máximo (ms) aguardando cada imagem antes de seguir sem travar a tela. */
  perImageTimeoutMs?: number;
}

// Mantém referência em memória para evitar descarte precoce pelo GC no mobile
const decodedImageCache = new Map<string, HTMLImageElement>();

function loadAndDecodeSingleImage(url: string, timeoutMs: number): Promise<void> {
  if (decodedImageCache.has(url)) {
    return Promise.resolve();
  }

  return new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      globalThis.clearTimeout(timerId);
      resolve();
    };

    const timerId = globalThis.setTimeout(finish, timeoutMs);

    const img = new globalThis.Image();
    img.decoding = 'async';

    img.onload = () => {
      decodedImageCache.set(url, img);
      if (typeof img.decode === 'function') {
        img.decode().then(finish, finish);
      } else {
        finish();
      }
    };

    img.onerror = () => {
      finish();
    };

    img.src = url;

    // Caso já esteja instantaneamente pronto no cache do navegador
    if (img.complete && img.naturalWidth > 0) {
      decodedImageCache.set(url, img);
      if (typeof img.decode === 'function') {
        img.decode().then(finish, finish);
      } else {
        finish();
      }
    }
  });
}

/**
 * Pré-carrega e decodifica em paralelo uma lista de URLs de imagem,
 * reportando o progresso incremental até 100%.
 */
export async function preloadImages(
  rawUrls: Array<string | undefined | null>,
  onProgress?: (progress: PreloadProgress) => void,
  options: PreloadOptions = {},
): Promise<void> {
  const uniqueUrls = Array.from(
    new Set(rawUrls.filter((u): u is string => typeof u === 'string' && u.length > 0)),
  );
  const total = uniqueUrls.length;

  if (total === 0) {
    onProgress?.({ loaded: 0, total: 0, ratio: 1 });
    return;
  }

  const timeoutMs = options.perImageTimeoutMs ?? 8000;
  let loaded = 0;
  onProgress?.({ loaded: 0, total, ratio: 0 });

  await Promise.all(
    uniqueUrls.map((url) =>
      loadAndDecodeSingleImage(url, timeoutMs).then(() => {
        loaded += 1;
        onProgress?.({
          loaded,
          total,
          ratio: loaded / total,
        });
      }),
    ),
  );
}

/**
 * Retorna a imagem já pré-carregada e decodificada em cache (ou null se ainda carregando).
 */
export function getPreloadedImage(url: string): HTMLImageElement | null {
  return decodedImageCache.get(url) ?? null;
}

/**
 * Utilitário para testes limparem o cache em memória entre casos.
 */
export function clearPreloadCache(): void {
  decodedImageCache.clear();
}
