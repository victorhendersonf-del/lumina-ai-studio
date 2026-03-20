export interface SafeZone {
  label: string;
  x: number; // % canvas width
  y: number; // % canvas height
  w: number;
  h: number;
  color: string;
}

export interface SocialFormat {
  id: string;
  label: string;
  platform: string;
  aspectRatio: string;
  width: number;
  height: number;
  icon: string;
  tips: string[];
  safeZones: SafeZone[];
  geminiAspectRatio: string;
}

export const SOCIAL_FORMATS: SocialFormat[] = [
  {
    id: 'instagram-feed',
    label: 'Instagram Feed',
    platform: 'Instagram',
    aspectRatio: '1:1',
    width: 1080,
    height: 1080,
    icon: '📷',
    geminiAspectRatio: '1:1',
    tips: [
      'Mantenha texto acima de 150px da borda inferior para evitar corte no feed',
      'Evite brancos intensos nas bordas — causam sensação de "cortado" no scroll',
      'Use cores vibrantes nos primeiros 3 segundos de atenção',
      'Logo no canto superior esquerdo ou direito, máx 15% da área'
    ],
    safeZones: [
      { label: 'Área segura', x: 5, y: 5, w: 90, h: 75, color: 'rgba(99,102,241,0.3)' }
    ]
  },
  {
    id: 'stories-tiktok',
    label: 'Stories / TikTok',
    platform: 'Instagram Stories / TikTok',
    aspectRatio: '9:16',
    width: 1080,
    height: 1920,
    icon: '📱',
    geminiAspectRatio: '9:16',
    tips: [
      'Zona segura: evite os 14% superiores (notch/câmera) e os 20% inferiores (botões)',
      'CTAs e texto principal devem estar no centro da tela',
      'Use movimento visual (setas, animações estáticas) para sugerir interação',
      'Textos legíveis com fonte mínima 40sp equivalente'
    ],
    safeZones: [
      { label: 'Zona segura', x: 5, y: 14, w: 90, h: 66, color: 'rgba(99,102,241,0.3)' },
      { label: 'Evitar (topo)', x: 0, y: 0, w: 100, h: 14, color: 'rgba(239,68,68,0.2)' },
      { label: 'Evitar (base)', x: 0, y: 80, w: 100, h: 20, color: 'rgba(239,68,68,0.2)' }
    ]
  },
  {
    id: 'linkedin-banner',
    label: 'LinkedIn Banner',
    platform: 'LinkedIn',
    aspectRatio: '16:9',
    width: 1200,
    height: 628,
    icon: '💼',
    geminiAspectRatio: '16:9',
    tips: [
      'Tom profissional — evite linguagem casual ou emojis em excesso',
      'Logo e headline devem estar no lado esquerdo (varredura ocular natural)',
      'Use azul corporativo ou cores brand para transmitir confiabilidade',
      'CTA claro e direto — profissionais do LinkedIn tomam decisões rápidas'
    ],
    safeZones: [
      { label: 'Área principal', x: 5, y: 10, w: 90, h: 80, color: 'rgba(99,102,241,0.3)' }
    ]
  },
  {
    id: 'twitter-header',
    label: 'Twitter / X',
    platform: 'Twitter / X',
    aspectRatio: '16:9',
    width: 1500,
    height: 500,
    icon: '🐦',
    geminiAspectRatio: '16:9',
    tips: [
      'Formato extremamente horizontal — use um único elemento dominante',
      'Texto deve estar no centro horizontal, evite extremidades (cortadas em mobile)',
      'Fundo escuro tende a performar melhor no feed noturno',
      'Mensagem em 3 palavras ou menos para impacto imediato'
    ],
    safeZones: [
      { label: 'Zona segura', x: 15, y: 10, w: 70, h: 80, color: 'rgba(99,102,241,0.3)' }
    ]
  },
  {
    id: 'pinterest',
    label: 'Pinterest',
    platform: 'Pinterest',
    aspectRatio: '2:3',
    width: 1000,
    height: 1500,
    icon: '📌',
    geminiAspectRatio: '3:4',
    tips: [
      'Formato vertical alto — a primeira dobra (topo) é o mais importante',
      'Cores quentes e paletas ricas convertem melhor no Pinterest',
      'Inclua texto descritivo no próprio pin para SEO visual',
      'CTA no canto inferior com call-to-action claro ("Ver mais", "Saiba como")'
    ],
    safeZones: [
      { label: 'Área principal', x: 5, y: 5, w: 90, h: 85, color: 'rgba(99,102,241,0.3)' }
    ]
  },
  {
    id: 'carousel',
    label: 'Carrossel',
    platform: 'Instagram / LinkedIn Carrossel',
    aspectRatio: '4:5',
    width: 1080,
    height: 1350,
    icon: '🎠',
    geminiAspectRatio: '4:5',
    tips: [
      'Primeiro slide é o "gancho" — deve criar curiosidade para o próximo',
      'Use elementos que "saiam" da borda para sugerir que há mais slides',
      'Mantenha consistência visual entre slides (mesma paleta, mesma tipografia)',
      'Último slide deve ter CTA claro com conta/website/link'
    ],
    safeZones: [
      { label: 'Zona segura', x: 5, y: 5, w: 90, h: 82, color: 'rgba(99,102,241,0.3)' }
    ]
  }
];

export function getFormatById(id: string): SocialFormat | undefined {
  return SOCIAL_FORMATS.find(f => f.id === id);
}
