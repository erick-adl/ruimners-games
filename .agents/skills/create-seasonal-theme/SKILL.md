---
name: create-seasonal-theme
description: >-
  Use this skill when the user asks to create, configure, or customize a new seasonal
  theme (such as carnaval, festa_junina, halloween, or pascoa) for the RUIMNERS Web Game,
  including scenario decorations, themed wind-banners, soundtrack, special vehicles, or
  Firestore remote toggle.
---

# Criar Novo Tema Sazonal no RUIMNERS Web Game

O jogo usa uma arquitetura extensível de temas sazonais em `src/game/themes/` controlada remotamente pelo Firestore (`config/theme`), tendo **`default`** como tema base limpo.

## Convenções Obrigatórias

- **ID do tema sempre em português, minúsculo e sem acentos** (ex.: `'natal'`, `'carnaval'`, `'festa_junina'`, `'halloween'`).
- **Nunca alterar `DEFAULT_THEME = 'default'`** em `src/services/remoteConfig.ts`.
- Novas imagens temáticas (capa ou wind-banner) devem ser PNG/JPEG limpos em `src/assets/images/` e incluídas no pré-carregamento em `src/main.ts`.

## Passos

1. **Registrar o novo ID do tema:**
   - Em `src/game/themes/types.ts`, adicione o novo literal em `SeasonTheme` (ex.: `export type SeasonTheme = 'default' | 'natal' | 'carnaval';`).
   - Em `src/services/remoteConfig.ts`, atualize `normalizeTheme()` para reconhecer o novo ID (e eventuais aliases se necessário).

2. **Criar o decorador do cenário (`src/game/themes/<tema>Decorator.ts`):**
   - Implemente `ScenarioThemeDecorator` usando `natalDecorator.ts` como referência:
     - `id`, `pageTitle`, `landingImageUrl`, `windBannerImageUrl`.
     - Hooks opcionais de desenho 60fps: `decorateWall`, `decorateLamp`, `decorateTree`, `decorateGazebo`, `decorateStartFinish`, `decorateCone`, `decorateRunnerHead`.
   - Registre o decorador em `THEME_REGISTRY` dentro de `src/game/themes/index.ts`.
   - *(Como `src/main.ts` já mapeia `Object.values(THEME_REGISTRY).map((t) => t.windBannerImageUrl)`, o wind-banner temático será pré-carregado automaticamente!)*

3. **Adicionar trilha sonora do tema (`src/game/sound.ts`):**
   - Crie um método `begin<Tema>MusicLoop()` sintetizado em Web Audio API (seguindo o padrão de `beginNatalMusicLoop` / `beginDefaultBeatLoop`, incluindo a ressincronização `if (this.nextNoteTime < this.ctx.currentTime - 0.1) this.nextNoteTime = this.ctx.currentTime + 0.04;`).
   - Conecte o novo tema no dispatcher `beginMusicLoopForTheme(theme)` — nunca hardcode tema em `unlock()`.

4. **(Opcional) Veículo especial único por corrida (`src/game/traffic.ts`, `renderer.ts`, `engine.ts`, `screens.ts`):**
   - Se o tema tiver um veículo especial (como o Trenó do Papai Noel no `natal`), estenda `TrafficCar['vehicleType']` e `GameOverReason` em `src/game/types.ts`.
   - Controle aparição única por corrida em `TrafficState`, desenhe em `WorldRenderer.drawTrafficCar` + badge especial em `drawRearTrafficWarnings`, adicione efeito sonoro dedicado em `SoundManager` e mensagem exclusiva em `showGameOverScreen`.

5. **Atualizar testes e validar:**
   - Adicione casos para o novo tema em `src/services/__tests__/remoteConfig.test.ts` (e em `traffic.test.ts` / `sound.test.ts` se houver veículo/som novo).
   - Execute:
     ```bash
     npm test && npm run build
     ```

6. **Como testar e ativar remotamente:**
   - **Preview local imediato sem mexer no Firestore:** abra `http://localhost:5173/?theme=<tema>` (e confira também `?theme=default`).
   - **Ativação em produção:** no Firebase Console (`ruimners-games` → Firestore → coleção `config` → documento `theme`), defina `{ activeTheme: "<tema>" }`.
