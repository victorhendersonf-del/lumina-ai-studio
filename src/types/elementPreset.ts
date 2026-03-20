export type ElementType = 'rect' | 'circle' | 'triangle' | 'line' | 'image' | 'icon';

export interface CanvasElement {
  id: string;
  type: ElementType;
  x: number;
  y: number;
  width: number;
  height: number;
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  opacity?: number;
  rotation?: number;
  cornerRadius?: number;
  // For image/icon elements
  src?: string;
  iconName?: string;
}

export interface ElementPreset {
  id: string;
  name: string;
  elements: CanvasElement[];
  createdAt: number;
}
