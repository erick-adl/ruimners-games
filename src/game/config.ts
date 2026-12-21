export const GAME_CONFIG = {
  // Física da passada (impulso mais macio + maior inércia para evitar "efeito gangorra")
  STRIDE_IMPULSE_MPS: 0.88,       // Impulso de velocidade por clique / Espaço
  DRAG_RATE: 0.78,                // Desaceleração exponencial (s^-1) -> ~2.83 cliques/s para 5:40
  LINEAR_STOP_DRAG: 0.2,          // Fricção suave perto de 0 para parar sem deslizar infinito
  MAX_SPEED_MPS: 6.2,             // Teto de velocidade (~2:41 /km)
  MIN_DISPLAY_SPEED_MPS: 0.85,    // Abaixo disso exibe "--:--" no pace (~19:36 /km)
  PACE_SMOOTH_TAU: 0.85,          // Constante de tempo (s) da suavização do pace (estilo relógio GPS)

  // Movimento & corpo do corredor
  PIXELS_PER_METER: 78,           // Escala visual na tela (px por metro físico)
  RUNNER_RADIUS_PX: 17,           // Raio de colisão do corredor
  TURN_SPEED_RAD_S: 8.5,          // Velocidade de giro suave do corredor (rad/s)

  // Percurso e escala arcade
  COURSE_DISTANCE_KM: 1.0,        // Distância exibida no HUD (1.00 km)
  DISTANCE_SCALE: 5.0,            // 1.0 km = 200m físicos (~68s no pace 5:40)
  ROAD_HALF_WIDTH_PX: 132,        // Metade da largura da pista de asfalto (264px total)
  MAX_LATERAL_OFFSET_PX: 215,     // Parede invisível (limite entre parque e areia)
  OFFROAD_DRAG_MULTIPLIER: 1.65,  // Penalidade de arrasto ao sair do asfalto

  // Obstáculos
  CONE_RADIUS_PX: 16,
  CONE_SPEED_RETENTION: 0.6,      // Bater no cone derruba 40% da velocidade (recuperável)
  CONE_HIT_COOLDOWN_S: 0.45,      // Pequena invulnerabilidade para não travar no cone
  PUDDLE_RADIUS_X_PX: 36,
  PUDDLE_RADIUS_Y_PX: 22,
  PUDDLE_DRAG_MULTIPLIER: 1.55,   // Poça d'água desacelera sem causar queda abrupta
  CAR_HALF_WIDTH_PX: 19,          // Largura total ~38px (estacionado encostado no meio-fio)
  CAR_HALF_LENGTH_PX: 37,         // Comprimento total ~74px
  CAR_SPEED_RETENTION: 0.45,      // Esbarrar no carro estacionado derruba 55% da velocidade
  CAR_HIT_COOLDOWN_S: 0.5,        // Evita prender o corredor na lataria

  // Pista Parcão de Gravataí (circuito oval na calçada estreita)
  PARCAO_TOTAL_LAPS: 3,           // 3 voltas ovais = 1.00 km total (~333m por volta)
  PARCAO_ROAD_HALF_WIDTH_PX: 74,  // Calçada mais estreita (148px total vs 264px de Alphaville)
  PARCAO_MAX_LATERAL_OFFSET_PX: 124, // Impede cortar pelo lago e mantém margem realista
  NPC_RUNNER_RADIUS_PX: 15,       // Raio de colisão de outros corredores na calçada
  NPC_DOG_RADIUS_PX: 10,          // Raio de colisão do cachorro na guia
  NPC_BUMP_SPEED_RETENTION: 0.68, // Esbarrão em corredor/pet derruba 32% do pace (sem Game Over)
  NPC_HIT_COOLDOWN_S: 0.55,       // Evita travar ao esbarrar em pedestres
  PARCAO_NPC_COUNT_BY_DIFFICULTY: {
    Fácil: 7,
    Médio: 8,
    Difícil: 10,
  },

  // Fluxo de trânsito (ultrapassagem por trás + contra-mão decorativa na pista esquerda)
  TRAFFIC_SPAWN_MIN_SEC: 4.5,
  TRAFFIC_SPAWN_MAX_SEC: 8.2,
  TRAFFIC_INTERVAL_BY_DIFFICULTY: {
    Fácil: { minSec: 4.8, maxSec: 8.4 },
    Médio: { minSec: 3.9, maxSec: 6.9 },
    Difícil: { minSec: 3.0, maxSec: 5.6 },
  },
  TRAFFIC_SPAWN_BEHIND_PX: 680,   // Surge ~680px atrás do corredor (~2s de alerta com faróis)
  TRAFFIC_MIN_SPEED_MPS: 4.9,
  TRAFFIC_OVERTAKE_BONUS_MPS: 1.55,
  ONCOMING_SPAWN_MIN_SEC: 2.2,
  ONCOMING_SPAWN_MAX_SEC: 4.8,
  ONCOMING_SPEED_MPS: 6.0,

  // Power-up: Raio RUIMNERS (dash / sprint elétrico para frente)
  BOLT_PICKUP_RADIUS_PX: 26,      // Raio generoso para coletar facilmente na corrida
  DASH_DURATION_SEC: 0.85,        // Duração do sprint elétrico
  DASH_SPEED_MPS: 9.5,            // Velocidade explosiva durante o dash (~40m de percurso)
  GREEN_ECLIPSE_DASH_DURATION_SEC: 2.0, // Padre Walker: 2s curtindo o carrinho verde na pista!
  GREEN_ECLIPSE_DASH_SPEED_MPS: 8.4,    // Velocidade ágil e gostosa de manobrar nas curvas

  // Escala global real da barra de pace no HUD (esquerda = devagar, direita = rápido)
  PACE_GAUGE_SLOWEST_SEC: 510,    // 8:30 /km -> 0% da barra
  PACE_GAUGE_FASTEST_SEC: 180,    // 3:00 /km -> 100% da barra

  // Passivas especiais por perfil de atleta
  TRAIT_MARATHON_DRAIN_MULTIPLIER: 0.82,      // Motor de Maratona: -18% dreno de fôlego
  TRAIT_TURBO_DASH_BONUS_SEC: 0.25,           // Turbo Estendido: +0.25s no Raio RUIMNERS
  TRAIT_TURBO_CONE_RETENTION: 0.72,           // Turbo Estendido: recupera melhor após cone
  TRAIT_AGILE_TURN_MULTIPLIER: 1.28,          // Desvio Ágil: +28% velocidade de giro
  TRAIT_AGILE_PUDDLE_DRAG_REDUCTION: 0.35,    // Desvio Ágil: -35% arrasto extra em poça

  // Ritmo / Fôlego / Game Over
  WARMUP_GRACE_SECONDS: 5.0,      // Tempo inicial para embalar sem perder fôlego
  MAX_RHYTHM_HEALTH: 100,
  RECOVERY_PER_SEC: 13.5,         // Recuperação de fôlego dentro da zona verde
  BASE_DRAIN_PER_SEC: 4.5,        // Dreno suave logo na borda da zona verde
  MAX_DRAIN_PER_SEC: 24.0,        // Dreno máximo quando muito rápido ou parado
  DRAIN_SCALE_PACE_SEC: 90.0,     // Quantos seg/km além da tolerância levam ao dreno máximo
} as const;
