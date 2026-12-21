import alphavilleCardUrl from '../assets/images/alphaville.png';
import parcaoCardUrl from '../assets/images/parcao.png';
import type { TrackId } from '../game/types';

export interface TrackDefinition {
  id: TrackId;
  number: string;
  name: string;
  shortName: string;
  subtitle: string;
  location: string;
  distanceLabel: string;
  formatLabel: string;
  challengeLabel: string;
  badgeTag: string;
  accentColor: string;
  featureIcon: string;
  featureTitle: string;
  featureDesc: string;
  description: string;
  highlights: string[];
  cardImageUrl: string;
  totalLaps: number;
  isNew?: boolean;
}

export const TRACKS: TrackDefinition[] = [
  {
    id: 'alphaville',
    number: '01',
    name: 'Alphaville Gravataí',
    shortName: 'Alphaville',
    subtitle: 'Percurso Clássico em Linha',
    location: 'Alphaville • Gravataí/RS',
    distanceLabel: '1.00 km',
    formatLabel: '1 Trajeto',
    challengeLabel: 'Trânsito',
    badgeTag: 'Rua Aberta',
    accentColor: '#c8ff00',
    featureIcon: '🚗',
    featureTitle: 'Rua Duplicada & Carros',
    featureDesc: 'Desvie de cones, poças, carros estacionados e trânsito vindo por trás.',
    description:
      'Saindo da R. Paraná pelo Campinho e Gazebo RUIMNERS, cruzando a Av. Alphaville e a mata nativa até a chegada na R. São Paulo.',
    highlights: ['4 setores reais', '2 Raios RUIMNERS', 'Trânsito ativo'],
    cardImageUrl: alphavilleCardUrl,
    totalLaps: 1,
  },
  {
    id: 'parcao',
    number: '02',
    name: 'Parcão de Gravataí',
    shortName: 'Parcão',
    subtitle: 'Circuito Oval na Calçada',
    location: 'Parada 79 • Centro de Gravataí/RS',
    distanceLabel: '1.00 km',
    formatLabel: '3 Voltas',
    challengeLabel: 'Calçada Estreita',
    badgeTag: 'Circuito Oval',
    accentColor: '#38bdf8',
    featureIcon: '🐕',
    featureTitle: 'Corredores & Pets na Calçada',
    featureDesc:
      'Calçada estreita em volta do lago com outros corredores nos dois sentidos e pessoas passeando com cachorros.',
    description:
      'Dê 3 voltas completas ao redor do Parcão passando pela Parada 79, Praça, Túnel Metálico, Lago das Pedras, Fórum e R. Alfredo Pitres.',
    highlights: ['3 voltas ovais', 'Lago & Pedras', 'Pedestres & Dogs'],
    cardImageUrl: parcaoCardUrl,
    totalLaps: 3,
    isNew: true,
  },
];

export function getTrackDefinition(trackId: TrackId): TrackDefinition {
  return TRACKS.find((t) => t.id === trackId) ?? TRACKS[0];
}
