---
name: add-ruimners-athlete
description: >-
  Use this skill when the user asks to add, update, or import new RUIMNERS athletes
  using portrait images in src/assets/images/atletas/ and Strava RP screenshots in
  src/assets/images/atletas-data/.
---

# Adicionar ou Atualizar Atletas RUIMNERS

Este procedimento garante que novos corredores sejam integrados com paces reais do Strava, cores fiéis ao uniforme do retrato, pré-carregamento automático e testes atualizados.

## Passos

1. **Listar e conferir os arquivos novos:**
   - Rode `ls -la src/assets/images/atletas src/assets/images/atletas-data` para identificar os nomes exatos dos arquivos novos (ex.: `atleta-15.jpeg` e `atleta-15-data.jpeg` / `.png`).
   - Confirme o mapeamento 1-para-1 entre os nomes informados pelo usuário e a numeração dos arquivos.

2. **Ler todas as imagens (dados do Strava + retratos):**
   - Use `read_file` nos prints em `src/assets/images/atletas-data/` para extrair as **Melhores Marcas** reais.
   - Use `read_file` nos retratos em `src/assets/images/atletas/` para observar roupa, acessórios, tom de pele e cabelo (e validar detalhes visuais como nome na camiseta/número de peito).

3. **Calcular Pace Alvo, Margem e Dificuldade:**
   - **Prioridade do pace alvo:** use o **RP de 10 km** (`totalSegundos / 10`, arredondado para inteiro). Se o atleta ainda não tiver marca de 10 km no print, use o **RP de 5 km** (`totalSegundos / 5`) e informe o usuário.
   - **Tabela de referência para `paceToleranceSec`, `difficulty`, `impulseMultiplier` e `dragMultiplier`:** *(no jogo, cliques rápidos "dedinho nervoso" são mais fáceis do que segurar cliques espaçados!)*
     - `< 265 s/km` (`< 4:25 /km`): margem `14–15s`, nível `'Fácil'`, `impulseMultiplier: 1.05`, `dragMultiplier: 1.08`
     - `265–345 s/km` (`4:25–5:45 /km`): margem `17–19s`, nível `'Médio'`, `impulseMultiplier: 1.0`, `dragMultiplier: 1.0`
     - `> 345 s/km` (`> 5:45 /km`): margem `21–24s`, nível `'Difícil'`, `impulseMultiplier: 1.07`, `dragMultiplier: 0.92`
   - **Passiva (`traitId`):** escolha a mais fiel às marcas reais do atleta (`'marathon_engine'` para quem tem 21K/30K/42K/50K, `'turbo_boost'` para velocistas/5K-10K forte, `'agile_stride'` para CrossFit/Adventure/volume consistente).
   - **Validação de jogabilidade e Firestore:**
     - `1000 / targetPaceSecPerKm` deve ficar entre `GAME_CONFIG.MIN_DISPLAY_SPEED_MPS` (`0.85`) e `GAME_CONFIG.MAX_SPEED_MPS` (`6.2`).
     - Tempo esperado de 1.0 km arcade (`targetPaceSecPerKm / 5`) deve ficar confortavelmente dentro de `30s..600s` (regra de `firestore.rules`).
   - Selecione **3 `stravaHighlights`** representativos (ex.: `['10K 48:15', '21K 1:57:01', '30K 3:12:12']`).

4. **Atualizar `src/data/athletes.ts`:**
   - Importe **apenas** os retratos de `src/assets/images/atletas/` (nunca importe prints de `atletas-data/`, que devem ficar fora do bundle!).
   - Siga o padrão `id: 'atleta-XX'` e `number: 'XX'` (dois dígitos, únicos).
   - Preencha `jerseyColor`, `accentColor`, `shortsColor`, `skinTone` e `hairColor` combinando com o retrato.
   - *(Pré-carregamento na Capa, carrossel pré-montado e ranking Top 3 / Top 10 no Firestore funcionam automaticamente a partir do array `ATHLETES`.)*

5. **Atualizar testes e validar:**
   - Atualize a contagem esperada `expect(ATHLETES).toHaveLength(<total>)` em `src/game/__tests__/paceMeter.test.ts`.
   - Execute:
     ```bash
     npm test && npm run build
     ```
   - Confirme na saída do `vite build` que todos os retratos entraram em `dist/assets/` e nenhum print de `atletas-data/` foi empacotado.
