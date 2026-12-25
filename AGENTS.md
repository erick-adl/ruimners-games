---
description: Regras de arquitetura, física, cenário de Alphaville Gravataí, temas sazonais, áudio iOS e Firebase do jogo RUIMNERS Web Game.
---

# RUIMNERS Web Game — Guia do Projeto

Jogo web arcade top-down (HTML5 Canvas + TypeScript + Vite) do grupo de corrida **RUIMNERS** em **Alphaville Gravataí (RS)** (`-29.911205, -51.022509`), hospedado no Firebase Hosting em `https://ruimners-games.web.app` (projeto Firebase: `ruimners-games`).

Comunique-se sempre em **Português do Brasil**, de forma clara e direta.

---

## Stack & Comandos

- **Stack:** Vite 6, TypeScript 5.8 (`strict`), Vitest 3, Firebase JS SDK (`npm`, Firestore + Analytics), Web Audio API (áudio 100% sintetizado, zero MP3 externo).
- **Desenvolvimento local:** `npm run dev` (ou `npm run dev -- --host` para testar no celular).
- **Validação obrigatória após qualquer alteração de código:**
  ```bash
  npm test && npm run build
  ```
- **Deploy produção (`firestore:rules` + `hosting`):** `npm run deploy` — **nunca execute deploy automaticamente**, apenas quando o usuário solicitar explicitamente.
- **Deploy preview (Firebase Hosting Preview Channel, 30 dias, ranking isolado `preview__...`):** `npm run deploy:preview` — também só executar quando solicitado.

---

## Mapa de Arquitetura

- `src/main.ts` — Bootstrap, aplicação do tema remoto (`loadThemeSettings`), `soundManager.installUnlockListeners()`, pré-carregamento + decodificação de imagens e conexão entre `GameUI`, `GameInput` e `GameEngine`.
- `src/data/athletes.ts` — Cadastro dos **19 atletas reais** (`atleta-01` a `atleta-19`, incluindo o especial `#16 Padre Walker` com `dashVisual: 'green_eclipse'`) com paces e RPs reais do Strava.
- `src/game/config.ts` — Constantes centralizadas de física, obstáculos, trânsito, power-up dash e ritmo.
- `src/game/types.ts` — Contratos de tipos (`RunnerState`, `PaceMeterState`, `TrackObstacle`, `TrackPowerup`, `TrafficCar`, `GameOverReason`, `HudSnapshot`, `RaceStats`).
- `src/game/physics.ts` — Impulso de passada + arrasto exponencial, suavização EMA, colisões (cones, poças, OBB de carros estacionados) e mecânica do **Raio RUIMNERS** (`dashTimerSec`).
- `src/game/paceMeter.ts` — Aquecimento (`5s`), classificação `ideal` / `too_fast` / `too_slow`, dreno curvo suave, proteção durante o dash e cálculo de nota (`S/A/B/C`).
- `src/game/track.ts` — `createAlphavilleTrack()`: 4 setores reais (`parana_oeste`, `av_alphaville`, `parana_leste`, `sao_paulo`), 20 obstáculos, **2 power-ups Raio RUIMNERS** (`34%` e `68%`), Gazebo RUIMNERS logo após o campinho, 9 wind-banners e 3 pontos de manifestantes `"FORA RUIMNERS"`.
- `src/game/traffic.ts` — Fluxo aleatório de carros ultrapassando por trás (Game Over imediato em colisão), contra-mão decorativa na pista duplicada esquerda e **Trenó do Papai Noel** (`vehicleType: 'santa_sleigh'`) 1x por corrida no tema `natal` após `42%`.
- `src/game/renderer.ts` & `src/game/runnerRenderer.ts` — Renderização top-down em 60fps (`drawRoadway` unificado para pista principal e pista duplicada esquerda) e `RunnerRenderer` desacoplado (pronto para sprites v2).
- `src/game/themes/` — Arquitetura extensível de temas (`types.ts`, `index.ts`, `natalDecorator.ts`).
- `src/game/sound.ts` — Motor de áudio sintetizado (`SoundManager`), compatível com iPhone/iOS.
- `src/game/assetPreloader.ts` — Pré-carregamento com `img.decode()` + cache de imagens (`getPreloadedImage`).
- `src/services/firebase.ts`, `leaderboard.ts`, `remoteConfig.ts` — Firebase, ranking Top 3 / Top 10 por atleta e leitura de tema remoto.
- `src/ui/screens.ts` & `src/styles/main.css` — Telas (Capa limpa com barra de loading, Carrossel com giro 3D Top 3, HUD, Chegada com pré-qualificação Top 10, Game Over).

---

## Regras de Ouro & Lições Aprendidas (Não Quebrar!)

### 1. Física, Personalidade dos Atletas & HUD de Pace
- **Barra de pace em escala global real (`8:30 /km` → `3:00 /km`):** calculada via `computePaceGaugeGeometry` em `src/game/paceDynamics.ts`. A posição e a largura da faixa verde refletem `effectiveTargetPaceSec ± paceToleranceSec` e deslizam suavemente durante eventos dinâmicos (`⛰️ Subidinha` / `🔥 Progressivo`).
- **3 Passivas reais por atleta (`ATHLETE_TRAITS`):** `marathon_engine` (-18% dreno), `turbo_boost` (+0.25s dash + retenção 0.72 em cones) e `agile_stride` (+28% giro + -35% arrasto extra em poça), além de `impulseMultiplier` / `dragMultiplier` por perfil e trânsito escalado por dificuldade (`TRAFFIC_INTERVAL_BY_DIFFICULTY`).
- **Raio RUIMNERS (todos os temas):** 2 raios na pista (`~34%` e `~68%`). Durante o dash (`0.85s` base / `1.10s` com `turbo_boost`, `9.5 m/s`), manter `smoothedSpeedMps` congelado, `stepPaceMeter(..., true)` protegido contra `too_fast`, escudo contra obstáculos/trânsito e retorno suave a `preDashSpeedMps`.

### 2. Cenário Alphaville & Assets
- **Nunca espelhar texto dos wind-banners** (não usar `ctx.scale(-1, 1)` nas bandeiras da esquerda) para que `"RUIMNERS"` seja sempre legível.
- **Assets que NÃO entram no bundle de produção:** nunca importar `src/assets/images/atletas-data/*`, `src/assets/images/maps/*` ou `src/assets/images/avulso/vite-env.d.jpeg`.
- **Pré-carregamento obrigatório:** qualquer nova imagem usada em tela ou canvas deve ser incluída em `preloadUrls` em `src/main.ts` para pré-carregar na barra da Capa (`0% → 100%`) e evitar delay/piscada no mobile.

### 3. Temas Sazonais
- **IDs sempre em português** (`'default'`, `'natal'`, futuros `'carnaval'`, `'festa_junina'`, etc.).
- **Fallback padrão é sempre `'default'`** (Alphaville limpo). Controle remoto via Firestore `config/theme` (`{ activeTheme: "natal" | "default" }`) ou preview na URL (`?theme=natal` / `?theme=default`).

### 4. Áudio & Compatibilidade com iPhone (iOS Safari / WhatsApp)
- A música começa **assim que o jogador entra na tela da corrida (`startRace` / `phase === 'ready'`)** e segue contínua na primeira passada (não reiniciar em `handleStrideAction`). Não tocar música na Capa ou Seleção (`this.rafId !== null` protege `setTheme` e `visibilitychange`).
- **Nunca remover a compatibilidade iOS em `SoundManager`:**
  - `navigator.audioSession.type = 'playback'` (iOS 17+) + fallback `<audio playsinline>` com micro WAV silencioso (iOS 14–16 / WKWebView) para tocar mesmo com o iPhone no modo silencioso.
  - Verificar `(ctx.state as string) !== 'running'` (trata tanto `'suspended'` quanto `'interrupted'` do iOS) + 1 sample silencioso síncrono dentro do gesto + listeners globais `touchstart`/`touchend`/`click`.
  - Manter o guard `if (this.nextNoteTime < this.ctx.currentTime - 0.1)` nos loops musicais e despachar sempre via `beginMusicLoopForTheme(this.musicTheme)` (nunca hardcodar música de Natal no `unlock()`).

### 5. Firestore & Ranking
- Coleção: `leaderboards/{athleteId}/runs/{runId}` (regras em `firestore.rules`: leitura pública, criação validada com `elapsedRealSec` entre `30s` e `600s`, sem update/delete).
- Sempre rodar `evaluateTop10Qualification` na chegada antes de liberar o formulário de salvar nome.

---

## Projeto Irmão (`../ruimners-check-in/`)

- O site de check-in do grupo fica em `../ruimners-check-in/` (HTML estático no GitHub Pages com Firebase próprio `ruimners-check-in`).
- O acesso ao jogo (`https://ruimners-games.web.app`) fica fixo no card `#btn-ruimners-game` (**`ENTRE NO JOGO DOS RUIMNERS.`**) logo acima da seção **Nossos Parceiros** em `../ruimners-check-in/index.html` (a surpresa temporária de Natal `christmas-gift.js` já foi removida).
