import atleta1Portrait from '../assets/images/atletas/atleta-1.jpeg';
import atleta2Portrait from '../assets/images/atletas/atleta-2.jpeg';
import atleta3Portrait from '../assets/images/atletas/atleta-3.jpeg';
import atleta4Portrait from '../assets/images/atletas/atleta-4.jpeg';
import atleta5Portrait from '../assets/images/atletas/atleta-5.jpeg';
import atleta6Portrait from '../assets/images/atletas/atleta-6.jpeg';
import atleta7Portrait from '../assets/images/atletas/atleta-07.jpeg';
import atleta8Portrait from '../assets/images/atletas/atleta-08.jpeg';
import atleta9Portrait from '../assets/images/atletas/atleta-09.jpeg';
import atleta10Portrait from '../assets/images/atletas/atleta-10.jpeg';
import atleta11Portrait from '../assets/images/atletas/atleta-11.jpeg';
import atleta12Portrait from '../assets/images/atletas/atleta-12.jpeg';
import atleta13Portrait from '../assets/images/atletas/atleta-13.jpeg';
import atleta14Portrait from '../assets/images/atletas/atleta-14.jpeg';
import atleta15Portrait from '../assets/images/atletas/atleta-15.jpeg';
import atleta16Portrait from '../assets/images/atletas/atleta-16.jpeg';
import atleta17Portrait from '../assets/images/atletas/atleta-17.jpeg';
import atleta18Portrait from '../assets/images/atletas/atleta-18.jpeg';
import atleta19Portrait from '../assets/images/atletas/atleta-19.jpeg';

export type AthleteTraitId = 'marathon_engine' | 'turbo_boost' | 'agile_stride';

export type AthleteDashVisual = 'electric' | 'green_eclipse';

export interface AthleteTraitMeta {
  id: AthleteTraitId;
  icon: string;
  label: string;
  summary: string;
}

export const ATHLETE_TRAITS: Record<AthleteTraitId, AthleteTraitMeta> = {
  marathon_engine: {
    id: 'marathon_engine',
    icon: '🛡️',
    label: 'Motor de Maratona',
    summary: 'Fôlego drena 18% mais devagar fora da zona verde',
  },
  turbo_boost: {
    id: 'turbo_boost',
    icon: '⚡',
    label: 'Turbo Estendido',
    summary: 'Raio RUIMNERS dura +0,25s e perde menos pace em cones',
  },
  agile_stride: {
    id: 'agile_stride',
    icon: '👟',
    label: 'Desvio Ágil',
    summary: 'Vira +28% mais rápido e sofre menos arrasto em poças',
  },
};

export interface Athlete {
  id: string;
  number: string;
  name: string;
  nickname: string;
  targetPaceSecPerKm: number; // pace alvo baseado no RP de 10K no Strava
  paceToleranceSec: number;   // margem para cima ou para baixo (s/km)
  difficulty: 'Fácil' | 'Médio' | 'Difícil';
  traitId: AthleteTraitId;    // atributo passivo especial inspirado no perfil real
  dashVisual?: AthleteDashVisual; // visual exclusivo ao ativar o dash do Raio RUIMNERS
  isSpecial?: boolean;        // destaca o retrato com moldura dourada especial no carrossel
  impulseMultiplier: number;  // sensibilidade de cada clique (peso da passada)
  dragMultiplier: number;     // inércia / desaceleração natural do corredor
  jerseyColor: string;
  accentColor: string;
  shortsColor: string;
  skinTone: string;
  hairColor: string;
  description: string;
  stravaHighlights: string[]; // melhores marcas reais extraídas do Strava
  portraitUrl?: string;       // imagem de apresentação do corredor na tela de seleção
  // Reservado para a v2 com sprites personalizados
  spriteSheetUrl?: string;
}

export const ATHLETES: Athlete[] = [
  {
    id: 'atleta-01',
    number: '01',
    name: 'Rafael Cunha',
    nickname: 'Pace Clássico',
    targetPaceSecPerKm: 311, // 5:11 /km (10K em 51:53)
    paceToleranceSec: 18,
    difficulty: 'Médio',
    traitId: 'turbo_boost',
    impulseMultiplier: 1.0,
    dragMultiplier: 1.0,
    jerseyColor: '#334155',
    accentColor: '#f8fafc',
    shortsColor: '#0f172a',
    skinTone: '#e0ac84',
    hairColor: '#1e1b18',
    description: 'Forte nos 5K e super consistente nos 10K. Cadência firme do começo ao fim.',
    stravaHighlights: ['10K 51:53', '5K 22:14', '20K 2:05:52'],
    portraitUrl: atleta1Portrait,
  },
  {
    id: 'atleta-02',
    number: '02',
    name: 'Diego Leite',
    nickname: 'Ultramaratonista',
    targetPaceSecPerKm: 257, // 4:17 /km (10K em 42:48)
    paceToleranceSec: 15,
    difficulty: 'Fácil',
    traitId: 'marathon_engine',
    impulseMultiplier: 1.05,
    dragMultiplier: 1.08,
    jerseyColor: '#a3e635',
    accentColor: '#111827',
    shortsColor: '#0f172a',
    skinTone: '#d9a074',
    hairColor: '#3f3f46',
    description: 'Motor de maratona e 80K! Pace alto perfeito para soltar o dedinho rápido e embalar fácil.',
    stravaHighlights: ['10K 42:48', '42K 3:28:23', '80K 7:07:04'],
    portraitUrl: atleta2Portrait,
  },
  {
    id: 'atleta-03',
    number: '03',
    name: 'Peterson',
    nickname: 'Foguetinho',
    targetPaceSecPerKm: 229, // 3:49 /km (10K em 38:08)
    paceToleranceSec: 14,
    difficulty: 'Fácil',
    traitId: 'turbo_boost',
    impulseMultiplier: 1.05,
    dragMultiplier: 1.08,
    jerseyColor: '#f97316',
    accentColor: '#fef3c7',
    shortsColor: '#1e3a8a',
    skinTone: '#b07249',
    hairColor: '#18181b',
    description: 'Sub-39 nos 10K! Só soltar o dedinho nervoso nos cliques e desviar dos cones em alta velocidade.',
    stravaHighlights: ['10K 38:08', '15K 1:02:01', '20K 1:22:30'],
    portraitUrl: atleta3Portrait,
  },
  {
    id: 'atleta-04',
    number: '04',
    name: 'Bruna Peres',
    nickname: 'Ritmo Constante',
    targetPaceSecPerKm: 370, // 6:10 /km (10K em 1:01:40)
    paceToleranceSec: 21,
    difficulty: 'Difícil',
    traitId: 'agile_stride',
    impulseMultiplier: 1.07,
    dragMultiplier: 0.92,
    jerseyColor: '#7c2d12',
    accentColor: '#f472b6',
    shortsColor: '#f472b6',
    skinTone: '#e2a87d',
    hairColor: '#d4a359',
    description: 'Regularidade absurda do 5K aos 20K! Desafio de sangue frio: segure o dedo para não estourar o pace.',
    stravaHighlights: ['10K 1:01:40', '5K 26:16', '20K 2:09:24'],
    portraitUrl: atleta4Portrait,
  },
  {
    id: 'atleta-05',
    number: '05',
    name: 'Rodrigo Bereta',
    nickname: 'Resenha RUIMNERS',
    targetPaceSecPerKm: 383, // 6:23 /km (10K em 1:03:53)
    paceToleranceSec: 22,
    difficulty: 'Difícil',
    traitId: 'agile_stride',
    impulseMultiplier: 1.07,
    dragMultiplier: 0.92,
    jerseyColor: '#22c55e',
    accentColor: '#0f172a',
    shortsColor: '#0f172a',
    skinTone: '#dfa57a',
    hairColor: '#52525b',
    description: 'Estilo RUIMNERS raiz de boné e óculos. Controle a ansiedade nos cliques para não quebrar!',
    stravaHighlights: ['10K 1:03:53', '1K 4:17', '2 mi 14:38'],
    portraitUrl: atleta5Portrait,
  },
  {
    id: 'atleta-06',
    number: '06',
    name: 'Nutri Talia',
    nickname: 'Meia Maratonista',
    targetPaceSecPerKm: 388, // 6:28 /km (10K em 1:04:44)
    paceToleranceSec: 22,
    difficulty: 'Difícil',
    traitId: 'marathon_engine',
    impulseMultiplier: 1.07,
    dragMultiplier: 0.92,
    jerseyColor: '#84cc16',
    accentColor: '#0f172a',
    shortsColor: '#0f172a',
    skinTone: '#d99e73',
    hairColor: '#451a03',
    description: 'Energia calculada até a Meia Maratona! Exige cliques controlados e paciência para não acelerar demais.',
    stravaHighlights: ['10K 1:04:44', '5K 31:05', '21K 2:29:37'],
    portraitUrl: atleta6Portrait,
  },
  {
    id: 'atleta-07',
    number: '07',
    name: 'Vini Staudt',
    nickname: 'Coach & Assessor',
    targetPaceSecPerKm: 290, // 4:50 /km (10K em 48:15)
    paceToleranceSec: 17,
    difficulty: 'Médio',
    traitId: 'marathon_engine',
    impulseMultiplier: 1.0,
    dragMultiplier: 1.0,
    jerseyColor: '#18181b',
    accentColor: '#c8ff00',
    shortsColor: '#0f172a',
    skinTone: '#e0a67c',
    hairColor: '#27272a',
    description: 'Nosso coach e assessor de corrida! Planilha afiada, sub-49 nos 10K e ritmo forte até os 30K.',
    stravaHighlights: ['10K 48:15', '21K 1:57:01', '30K 3:12:12'],
    portraitUrl: atleta7Portrait,
  },
  {
    id: 'atleta-08',
    number: '08',
    name: 'Carol Kalkmann',
    nickname: 'Motor Sub-49',
    targetPaceSecPerKm: 289, // 4:49 /km (10K em 48:12)
    paceToleranceSec: 17,
    difficulty: 'Médio',
    traitId: 'turbo_boost',
    impulseMultiplier: 1.0,
    dragMultiplier: 1.0,
    jerseyColor: '#dc2626',
    accentColor: '#22d3ee',
    shortsColor: '#785143',
    skinTone: '#dfa479',
    hairColor: '#d4a359',
    description: 'Sorriso no rosto e pace voando baixo! Sub-49 nos 10K com regularidade impecável até os 20K.',
    stravaHighlights: ['10K 48:12', '5K 23:08', '20K 1:50:31'],
    portraitUrl: atleta8Portrait,
  },
  {
    id: 'atleta-09',
    number: '09',
    name: 'Crispim',
    nickname: 'Clube dos 1.000 km',
    targetPaceSecPerKm: 339, // 5:39 /km (10K em 56:30)
    paceToleranceSec: 19,
    difficulty: 'Médio',
    traitId: 'agile_stride',
    impulseMultiplier: 1.0,
    dragMultiplier: 1.0,
    jerseyColor: '#dc2626',
    accentColor: '#f97316',
    shortsColor: '#f1f5f9',
    skinTone: '#dca177',
    hairColor: '#5c3a21',
    description: 'Mais de 1.000 km rodados no Strava! Ritmo firme e consistente sem medo de chuva ou vento.',
    stravaHighlights: ['10K 56:30', '5K 27:05', '20K 2:08:13'],
    portraitUrl: atleta9Portrait,
  },
  {
    id: 'atleta-10',
    number: '10',
    name: 'Erica Rigo',
    nickname: 'CrossFit & Corrida',
    targetPaceSecPerKm: 430, // 7:10 /km (5K em 35:52)
    paceToleranceSec: 24,
    difficulty: 'Difícil',
    traitId: 'agile_stride',
    impulseMultiplier: 1.07,
    dragMultiplier: 0.92,
    jerseyColor: '#4b7355',
    accentColor: '#f97316',
    shortsColor: '#0f172a',
    skinTone: '#d69364',
    hairColor: '#3f2818',
    description: 'Energia lá em cima do box para o asfalto! Nível chefe do autocontrole: cliques bem espaçados sem afobar!',
    stravaHighlights: ['5K 35:52', '2 mi 22:58', '1K 6:27'],
    portraitUrl: atleta10Portrait,
  },
  {
    id: 'atleta-11',
    number: '11',
    name: 'Mari fisio',
    nickname: 'Adventure Runner',
    targetPaceSecPerKm: 429, // 7:09 /km (10K em 1:11:32)
    paceToleranceSec: 24,
    difficulty: 'Difícil',
    traitId: 'agile_stride',
    impulseMultiplier: 1.07,
    dragMultiplier: 0.92,
    jerseyColor: '#1d4ed8',
    accentColor: '#38bdf8',
    shortsColor: '#0f172a',
    skinTone: '#e0a57c',
    hairColor: '#5c3a21',
    description: 'Espírito de aventura e sorriso na chegada! Exige controle fino nos cliques para segurar o pace 7:09.',
    stravaHighlights: ['10K 1:11:32', '5K 30:33', '1K 5:34'],
    portraitUrl: atleta11Portrait,
  },
  {
    id: 'atleta-12',
    number: '12',
    name: 'Lara Valim',
    nickname: 'Foco Total',
    targetPaceSecPerKm: 372, // 6:12 /km (10K em 1:01:58)
    paceToleranceSec: 21,
    difficulty: 'Difícil',
    traitId: 'marathon_engine',
    impulseMultiplier: 1.07,
    dragMultiplier: 0.92,
    jerseyColor: '#18181b',
    accentColor: '#c8ff00',
    shortsColor: '#0f172a',
    skinTone: '#dea174',
    hairColor: '#4a2c18',
    description: 'Foco absoluto do 5K à Meia Maratona! Pace equilibrado e constante para desviar de tudo na pista.',
    stravaHighlights: ['10K 1:01:58', '5K 24:50', '21K 2:43:56'],
    portraitUrl: atleta12Portrait,
  },
  {
    id: 'atleta-13',
    number: '13',
    name: 'Gui Marquezzotti',
    nickname: 'Tiro de 3:16',
    targetPaceSecPerKm: 327, // 5:27 /km (10K em 54:25)
    paceToleranceSec: 19,
    difficulty: 'Médio',
    traitId: 'marathon_engine',
    impulseMultiplier: 1.0,
    dragMultiplier: 1.0,
    jerseyColor: '#3f3828',
    accentColor: '#a3e635',
    shortsColor: '#0f172a',
    skinTone: '#dba074',
    hairColor: '#1e1b18',
    description: 'Explosão de 3:16 no 1K com fôlego de Meia Maratona! Mantenha a mão firme para segurar o ritmo.',
    stravaHighlights: ['10K 54:25', '1K 3:16', '21K 2:11:07'],
    portraitUrl: atleta13Portrait,
  },
  {
    id: 'atleta-14',
    number: '14',
    name: 'Vitor Mateus',
    nickname: 'Maratonista Sub-43',
    targetPaceSecPerKm: 258, // 4:18 /km (10K em 42:57)
    paceToleranceSec: 15,
    difficulty: 'Fácil',
    traitId: 'marathon_engine',
    impulseMultiplier: 1.05,
    dragMultiplier: 1.08,
    jerseyColor: '#18181b',
    accentColor: '#3b82f6',
    shortsColor: '#1e293b',
    skinTone: '#dda275',
    hairColor: '#18181b',
    description: 'Colete de hidratação no peito e motor de maratona! Ritmo forte de 4:18 ideal para mandar ver nos cliques.',
    stravaHighlights: ['10K 42:57', '21K 1:36:23', '42K 4:08:50'],
    portraitUrl: atleta14Portrait,
  },
  {
    id: 'atleta-15',
    number: '15',
    name: 'Jaíne de Oliveira',
    nickname: 'Sub-56 nos 10K',
    targetPaceSecPerKm: 334, // 5:34 /km (10K em 55:43)
    paceToleranceSec: 19,
    difficulty: 'Médio',
    traitId: 'turbo_boost',
    impulseMultiplier: 1.0,
    dragMultiplier: 1.0,
    jerseyColor: '#18181b',
    accentColor: '#a3e635',
    shortsColor: '#1e293b',
    skinTone: '#dfa275',
    hairColor: '#4a2c18',
    description: '80 corridas no Strava, tiro de 3:16 no 1K e sub-56 nos 10K! Meião neon no pé e cadência firme até os 15K.',
    stravaHighlights: ['10K 55:43', '5K 26:13', '15K 1:42:56'],
    portraitUrl: atleta15Portrait,
  },
  {
    id: 'atleta-16',
    number: '16',
    name: 'Padre Walker',
    nickname: 'Velozes & Abençoados',
    targetPaceSecPerKm: 316, // 5:16 /km (Meia Maratona real em 1:51:06)
    paceToleranceSec: 18,
    difficulty: 'Médio',
    traitId: 'turbo_boost',
    dashVisual: 'green_eclipse',
    isSpecial: true,
    impulseMultiplier: 1.0,
    dragMultiplier: 1.0,
    jerseyColor: '#18181b',
    accentColor: '#22c55e',
    shortsColor: '#09090b',
    skinTone: '#d99c6e',
    hairColor: '#b48a4e',
    description: 'Padre, maratonista, ultra 80K e crossfiteiro! No Raio RUIMNERS, ativa o modo Velozes & Abençoados no icônico carrinho verde!',
    stravaHighlights: ['21K 1:51:06', '42K 4:10:02', '80K 7:09:01'],
    portraitUrl: atleta16Portrait,
  },
  {
    id: 'atleta-17',
    number: '17',
    name: 'Eduardo Tomaz',
    nickname: 'Sub-3h33 Maratona',
    targetPaceSecPerKm: 270, // 4:30 /km (Meia Maratona real em 1:34:56)
    paceToleranceSec: 17,
    difficulty: 'Médio',
    traitId: 'marathon_engine',
    impulseMultiplier: 1.0,
    dragMultiplier: 1.0,
    jerseyColor: '#1d4ed8',
    accentColor: '#fbbf24',
    shortsColor: '#18181b',
    skinTone: '#dda074',
    hairColor: '#18181b',
    description: 'Três medalhas no peito e motor de sobra! Meia em 1:34 e Maratona em 3:32 — cadência forte e constante.',
    stravaHighlights: ['21K 1:34:56', '30K 2:24:40', '42K 3:32:45'],
    portraitUrl: atleta17Portrait,
  },
  {
    id: 'atleta-18',
    number: '18',
    name: 'Ana Gabrieli',
    nickname: 'Sub-30 nos 5K',
    targetPaceSecPerKm: 359, // 5:59 /km (5K em 29:56)
    paceToleranceSec: 21,
    difficulty: 'Difícil',
    traitId: 'agile_stride',
    impulseMultiplier: 1.07,
    dragMultiplier: 0.92,
    jerseyColor: '#18181b',
    accentColor: '#a3e635',
    shortsColor: '#09090b',
    skinTone: '#d8976a',
    hairColor: '#2c1b12',
    description: 'Sub-30 cravado nos 5K e energia lá em cima! Exige dedo calmo e bem controlado para segurar o pace 5:59.',
    stravaHighlights: ['5K 29:56', '1K 5:02', '2 mi 17:36'],
    portraitUrl: atleta18Portrait,
  },
  {
    id: 'atleta-19',
    number: '19',
    name: 'Aquila',
    nickname: 'Sub-49 nos 10K',
    targetPaceSecPerKm: 294, // 4:54 /km (10K em 48:56)
    paceToleranceSec: 18,
    difficulty: 'Médio',
    traitId: 'turbo_boost',
    impulseMultiplier: 1.0,
    dragMultiplier: 1.0,
    jerseyColor: '#18181b',
    accentColor: '#c8ff00',
    shortsColor: '#09090b',
    skinTone: '#d69766',
    hairColor: '#18181b',
    description: 'Sub-4 no 1K, 5K em 23:19 e sub-49 cravado nos 10K! Uniforme preto e neon no corpo e explosão forte até os 15K.',
    stravaHighlights: ['10K 48:56', '5K 23:19', '15K 1:19:46'],
    portraitUrl: atleta19Portrait,
  },
];
