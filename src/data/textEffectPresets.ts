import type { TextEffect } from '../types/typographyPreset';

export const TEXT_EFFECTS: TextEffect[] = [
  {
    id: 'neon-glow',
    label: 'Neon Glow',
    shadowColor: '#00f5ff',
    shadowBlur: 20,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    fill: '#ffffff'
  },
  {
    id: 'solid-shadow',
    label: 'Solid Shadow',
    shadowColor: 'rgba(0,0,0,0.8)',
    shadowBlur: 0,
    shadowOffsetX: 4,
    shadowOffsetY: 4,
    fill: '#ffffff'
  },
  {
    id: 'outline-only',
    label: 'Outline',
    stroke: '#ffffff',
    strokeWidth: 2,
    fill: 'transparent'
  },
  {
    id: 'gradient-fill',
    label: 'Gradient Fill',
    fillLinearGradientColorStops: [0, '#f59e0b', 0.5, '#ef4444', 1, '#8b5cf6']
  },
  {
    id: 'cut-out',
    label: 'Cut-Out',
    fill: '#ffffff',
    shadowColor: 'rgba(0,0,0,0.9)',
    shadowBlur: 8,
    shadowOffsetX: 2,
    shadowOffsetY: 2,
    stroke: 'rgba(0,0,0,0.5)',
    strokeWidth: 1
  }
];
