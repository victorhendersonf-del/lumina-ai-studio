export interface FontPairing {
  id: string;
  label: string;
  titleFont: string;
  bodyFont: string;
  googleFontsUrl?: string;
}

export interface TextZone {
  x: number; // % of canvas width
  y: number; // % of canvas height
  w: number; // % of canvas width
  h: number; // % of canvas height
}

export interface TextZoneTemplate {
  id: string;
  label: string;
  zones: TextZone[];
}

export type TextEffectId = 'neon-glow' | 'solid-shadow' | 'outline-only' | 'gradient-fill' | 'cut-out';

export interface TextEffect {
  id: TextEffectId;
  label: string;
  shadowColor?: string;
  shadowBlur?: number;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
  stroke?: string;
  strokeWidth?: number;
  fillLinearGradientColorStops?: (number | string)[];
  fill?: string;
}

export interface TypographyPreset {
  id: string;
  name: string;
  fontPairingId: string;
  textZoneTemplateId: string;
  textEffectId?: TextEffectId;
  createdAt: number;
}
