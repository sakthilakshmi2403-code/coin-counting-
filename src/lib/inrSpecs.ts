import type { InrDenomination, MetallicFinish, SeriesEra } from './hundiTypes';

export interface InrDenominationMeta {
  denomination: InrDenomination;
  value: number;
  label: string;
  shortLabel: string;
  nominalDiameterMm: number;
  minDiameterMm: number;
  maxDiameterMm: number;
  finish: MetallicFinish;
  shapeNote: string;
  supportedEras: SeriesEra[];
  // Colorblind-safe Okabe-Ito-inspired distinct semantic accents
  badgeBgClass: string;
  badgeTextClass: string;
  strokeHex: string;
}

export const INR_DENOMINATIONS: InrDenomination[] = ['20', '10', '5', '2', '1', '0.50'];

export const INR_SPECS: Record<InrDenomination, InrDenominationMeta> = {
  '20': {
    denomination: '20',
    value: 20,
    label: '20 Rupees',
    shortLabel: '₹20',
    nominalDiameterMm: 27.0,
    minDiameterMm: 26.2,
    maxDiameterMm: 27.8,
    finish: 'bimetallic',
    shapeNote: '12-edged (dodecagonal) bi-metallic nickel-brass ring & nickel-silver center',
    supportedEras: ['2019–Present Grain Motif Series'],
    badgeBgClass: 'bg-violet-700 dark:bg-violet-600',
    badgeTextClass: 'text-white',
    strokeHex: '#7c3aed',
  },
  '10': {
    denomination: '10',
    value: 10,
    label: '10 Rupees',
    shortLabel: '₹10',
    nominalDiameterMm: 27.0,
    minDiameterMm: 26.0,
    maxDiameterMm: 27.8,
    finish: 'bimetallic',
    shapeNote: 'Circular bi-metallic bronze outer ring & cupronickel center',
    supportedEras: [
      '2019–Present Grain Motif Series',
      '2011–2018 Rupee Symbol Series',
      '2007–2011 Hasta Mudra Series',
    ],
    badgeBgClass: 'bg-teal-700 dark:bg-teal-600',
    badgeTextClass: 'text-white',
    strokeHex: '#0d9488',
  },
  '5': {
    denomination: '5',
    value: 5,
    label: '5 Rupees',
    shortLabel: '₹5',
    nominalDiameterMm: 23.0,
    minDiameterMm: 22.2,
    maxDiameterMm: 25.4,
    finish: 'brass',
    shapeNote: 'Circular nickel-brass (2009+) or thick cupronickel legacy',
    supportedEras: [
      '2019–Present Grain Motif Series',
      '2011–2018 Rupee Symbol Series',
      '2007–2011 Hasta Mudra Series',
      'Early 2000s & Legacy Series',
    ],
    badgeBgClass: 'bg-amber-700 dark:bg-amber-600',
    badgeTextClass: 'text-white',
    strokeHex: '#d97706',
  },
  '2': {
    denomination: '2',
    value: 2,
    label: '2 Rupees',
    shortLabel: '₹2',
    nominalDiameterMm: 23.6,
    minDiameterMm: 22.4,
    maxDiameterMm: 27.2,
    finish: 'steel_cupronickel',
    shapeNote: 'Circular stainless steel (2011+) or 11-sided/circular cupronickel legacy',
    supportedEras: [
      '2019–Present Grain Motif Series',
      '2011–2018 Rupee Symbol Series',
      '2007–2011 Hasta Mudra Series',
      'Early 2000s & Legacy Series',
    ],
    badgeBgClass: 'bg-blue-700 dark:bg-blue-600',
    badgeTextClass: 'text-white',
    strokeHex: '#2563eb',
  },
  '1': {
    denomination: '1',
    value: 1,
    label: '1 Rupee',
    shortLabel: '₹1',
    nominalDiameterMm: 21.4,
    minDiameterMm: 19.6,
    maxDiameterMm: 25.2,
    finish: 'steel_cupronickel',
    shapeNote: 'Circular ferritic stainless steel across modern and legacy series',
    supportedEras: [
      '2019–Present Grain Motif Series',
      '2011–2018 Rupee Symbol Series',
      '2007–2011 Hasta Mudra Series',
      'Early 2000s & Legacy Series',
    ],
    badgeBgClass: 'bg-slate-700 dark:bg-slate-600',
    badgeTextClass: 'text-white',
    strokeHex: '#475569',
  },
  '0.50': {
    denomination: '0.50',
    value: 0.5,
    label: '50 Paise',
    shortLabel: '50p',
    nominalDiameterMm: 19.0,
    minDiameterMm: 17.8,
    maxDiameterMm: 22.0,
    finish: 'steel_cupronickel',
    shapeNote: 'Small circular ferritic stainless steel legacy coin',
    supportedEras: ['Early 2000s & Legacy Series', '2007–2011 Hasta Mudra Series'],
    badgeBgClass: 'bg-pink-700 dark:bg-pink-600',
    badgeTextClass: 'text-white',
    strokeHex: '#db2777',
  },
};

export interface HundiSampleTray {
  id: string;
  title: string;
  subtitle: string;
  imagePath: string;
}

export const HUNDI_SAMPLE_TRAYS: HundiSampleTray[] = [
  {
    id: 'modern_hundi',
    title: 'Modern Steel Hundi Tray',
    subtitle: '9 coins · ₹20 (12-sided), ₹10, ₹5, ₹2, ₹1, 50p',
    imagePath: '/src/assets/images/hundi_tray_modern_1796543464334.jpg',
  },
  {
    id: 'tarnished_hundi',
    title: 'Tarnished & Mixed-Era Tray',
    subtitle: '8 coins · Oxidized obverse/reverse legacy & modern',
    imagePath: '/src/assets/images/hundi_tray_tarnished_1796543464102.jpg',
  },
  {
    id: 'studio_inr',
    title: 'Clean Reference INR Tray',
    subtitle: '7 coins · ₹10, ₹5, ₹2, ₹1 studio baseline',
    imagePath: '/src/assets/images/sample_inr_coins_1796288438955.jpg',
  },
];

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe);
}
