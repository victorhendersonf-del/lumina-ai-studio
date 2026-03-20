export type ShapeType = 'rect' | 'circle' | 'triangle' | 'line';

export interface ShapeTemplate {
  type: ShapeType;
  label: string;
  icon: string;
  defaults: {
    width: number;
    height: number;
    fill: string;
    stroke: string;
    strokeWidth: number;
    opacity: number;
    cornerRadius?: number;
  };
}

export const SHAPE_TEMPLATES: ShapeTemplate[] = [
  {
    type: 'rect',
    label: 'Retângulo',
    icon: '▬',
    defaults: { width: 200, height: 100, fill: '#7c3aed', stroke: 'transparent', strokeWidth: 0, opacity: 0.8, cornerRadius: 8 }
  },
  {
    type: 'circle',
    label: 'Círculo',
    icon: '●',
    defaults: { width: 100, height: 100, fill: '#06b6d4', stroke: 'transparent', strokeWidth: 0, opacity: 0.8 }
  },
  {
    type: 'triangle',
    label: 'Triângulo',
    icon: '▲',
    defaults: { width: 100, height: 100, fill: '#f59e0b', stroke: 'transparent', strokeWidth: 0, opacity: 0.8 }
  },
  {
    type: 'line',
    label: 'Linha',
    icon: '—',
    defaults: { width: 200, height: 4, fill: 'transparent', stroke: '#ffffff', strokeWidth: 3, opacity: 1 }
  }
];

// Curated Lucide icon names for social media design
export const DESIGN_ICONS = [
  'Star', 'Heart', 'Zap', 'Award', 'Target', 'TrendingUp',
  'Crown', 'Flame', 'Diamond', 'Shield', 'Rocket', 'CheckCircle2',
  'ArrowRight', 'ChevronRight', 'Play', 'Percent', 'Tag', 'Gift',
  'Globe', 'Sparkles'
];
