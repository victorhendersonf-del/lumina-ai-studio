import type { TextZoneTemplate } from '../types/typographyPreset';

export const TEXT_ZONE_TEMPLATES: TextZoneTemplate[] = [
  {
    id: 'bottom-bar',
    label: 'Bottom Bar',
    zones: [{ x: 5, y: 70, w: 90, h: 25 }]
  },
  {
    id: 'left-column',
    label: 'Left Column',
    zones: [{ x: 5, y: 10, w: 45, h: 80 }]
  },
  {
    id: 'top-banner',
    label: 'Top Banner',
    zones: [{ x: 5, y: 5, w: 90, h: 25 }]
  },
  {
    id: 'center-stage',
    label: 'Center Stage',
    zones: [{ x: 15, y: 30, w: 70, h: 40 }]
  },
  {
    id: 'corner-pin',
    label: 'Corner Pin',
    zones: [{ x: 60, y: 60, w: 35, h: 35 }]
  },
  {
    id: 'diagonal',
    label: 'Diagonal Split',
    zones: [
      { x: 5, y: 5, w: 50, h: 30 },
      { x: 45, y: 65, w: 50, h: 28 }
    ]
  }
];
