import type { FontPairing } from '../types/typographyPreset';

export const FONT_PAIRINGS: FontPairing[] = [
  {
    id: 'power-bold',
    label: 'Power + Bold',
    titleFont: 'Bebas Neue',
    bodyFont: 'Montserrat',
    googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Montserrat:wght@400;600;700&display=swap'
  },
  {
    id: 'urban-grotesk',
    label: 'Urban + Clean',
    titleFont: 'Space Grotesk',
    bodyFont: 'Inter',
    googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@700&family=Inter:wght@400;500&display=swap'
  },
  {
    id: 'elegant-serif',
    label: 'Elegante + Serif',
    titleFont: 'Playfair Display',
    bodyFont: 'Lato',
    googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700;900&family=Lato:wght@400;700&display=swap'
  },
  {
    id: 'tech-mono',
    label: 'Tech + Mono',
    titleFont: 'Orbitron',
    bodyFont: 'Roboto Mono',
    googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Orbitron:wght@700;900&family=Roboto+Mono:wght@400;500&display=swap'
  },
  {
    id: 'retro-slab',
    label: 'Retro + Slab',
    titleFont: 'Alfa Slab One',
    bodyFont: 'Source Sans 3',
    googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Alfa+Slab+One&family=Source+Sans+3:wght@400;600&display=swap'
  },
  {
    id: 'luxury-thin',
    label: 'Luxury + Thin',
    titleFont: 'Cormorant',
    bodyFont: 'Raleway',
    googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Cormorant:wght@600;700&family=Raleway:wght@300;400;600&display=swap'
  },
  {
    id: 'playful-round',
    label: 'Playful + Round',
    titleFont: 'Fredoka',
    bodyFont: 'Nunito',
    googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Fredoka:wght@600;700&family=Nunito:wght@400;600&display=swap'
  },
  {
    id: 'cinematic',
    label: 'Cinematic',
    titleFont: 'Anton',
    bodyFont: 'Open Sans',
    googleFontsUrl: 'https://fonts.googleapis.com/css2?family=Anton&family=Open+Sans:wght@400;600&display=swap'
  }
];

export function loadGoogleFont(url: string) {
  const existing = document.querySelector(`link[href="${url}"]`);
  if (!existing) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = url;
    document.head.appendChild(link);
  }
}
