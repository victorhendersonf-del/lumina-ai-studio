import React, { useState } from 'react';
import { Layers, Square, Circle, Triangle, Minus, Image as ImageIcon, Bookmark, Save } from 'lucide-react';
import { SHAPE_TEMPLATES } from '../../data/elements';
import type { CanvasElement } from '../../types/elementPreset';

interface ElementsPanelProps {
  elements: CanvasElement[];
  selectedElementId: string | null;
  clientLogoSrc?: string | null;
  stageSize: { width: number; height: number; scale: number };
  onAddElement: (el: CanvasElement) => void;
  onUpdateElement: (id: string, updates: Partial<CanvasElement>) => void;
  onDeleteElement: (id: string) => void;
  onSavePreset: () => void;
}

const SHAPE_ICONS: Record<string, React.ReactNode> = {
  rect: <Square className="w-5 h-5" />,
  circle: <Circle className="w-5 h-5" />,
  triangle: <Triangle className="w-5 h-5" />,
  line: <Minus className="w-5 h-5" />
};

export function ElementsPanel({
  elements,
  selectedElementId,
  clientLogoSrc,
  stageSize,
  onAddElement,
  onUpdateElement,
  onDeleteElement,
  onSavePreset
}: ElementsPanelProps) {
  const [activeCategory, setActiveCategory] = useState<'shapes' | 'watermark'>('shapes');
  const selectedEl = elements.find(e => e.id === selectedElementId);

  const addShape = (type: CanvasElement['type']) => {
    const template = SHAPE_TEMPLATES.find(s => s.type === type);
    if (!template) return;
    const w = stageSize.width / stageSize.scale;
    const h = stageSize.height / stageSize.scale;
    const el: CanvasElement = {
      id: `el_${Date.now()}`,
      type,
      x: w / 2 - template.defaults.width / 2,
      y: h / 2 - template.defaults.height / 2,
      width: template.defaults.width,
      height: template.defaults.height,
      fill: template.defaults.fill,
      stroke: template.defaults.stroke,
      strokeWidth: template.defaults.strokeWidth,
      opacity: template.defaults.opacity,
      cornerRadius: template.defaults.cornerRadius,
      rotation: 0
    };
    onAddElement(el);
  };

  const addWatermark = () => {
    if (!clientLogoSrc) return;
    const w = stageSize.width / stageSize.scale;
    const h = stageSize.height / stageSize.scale;
    const el: CanvasElement = {
      id: `el_wm_${Date.now()}`,
      type: 'image',
      src: clientLogoSrc,
      x: w * 0.72,
      y: h * 0.85,
      width: w * 0.18,
      height: h * 0.08,
      opacity: 0.4,
      rotation: 0
    };
    onAddElement(el);
  };

  const catBtnCls = (c: typeof activeCategory) =>
    `flex-1 py-1.5 text-xs font-medium rounded-lg transition-colors ${
      activeCategory === c
        ? 'bg-cyan-600 text-white'
        : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-700'
    }`;

  return (
    <div className="flex flex-col gap-4 p-4 h-full overflow-y-auto">
      <div className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
        <Layers className="w-4 h-4 text-cyan-400" />
        Elementos
      </div>

      {/* Category nav */}
      <div className="flex gap-1 bg-zinc-800 p-1 rounded-xl">
        <button className={catBtnCls('shapes')} onClick={() => setActiveCategory('shapes')}>Formas</button>
        <button className={catBtnCls('watermark')} onClick={() => setActiveCategory('watermark')}>Marca d'água</button>
      </div>

      {/* Shapes */}
      {activeCategory === 'shapes' && (
        <>
          <div className="grid grid-cols-4 gap-2">
            {SHAPE_TEMPLATES.map(shape => (
              <button
                key={shape.type}
                onClick={() => addShape(shape.type)}
                className="flex flex-col items-center gap-1 p-2 rounded-xl border border-zinc-700 hover:border-cyan-500 bg-zinc-800/50 hover:bg-cyan-500/10 transition-colors text-zinc-300"
              >
                {SHAPE_ICONS[shape.type]}
                <span className="text-xs">{shape.label}</span>
              </button>
            ))}
          </div>

          {/* Selected element controls */}
          {selectedEl && (
            <div className="space-y-3 border border-zinc-700 rounded-xl p-3">
              <p className="text-xs font-medium text-zinc-300">Estilo do elemento</p>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs text-zinc-500">Preenchimento</label>
                  <input
                    type="color"
                    value={selectedEl.fill || '#7c3aed'}
                    onChange={e => onUpdateElement(selectedEl.id, { fill: e.target.value })}
                    className="w-full h-8 rounded-lg border border-zinc-600 bg-zinc-800 cursor-pointer mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs text-zinc-500">Borda</label>
                  <input
                    type="color"
                    value={selectedEl.stroke || '#ffffff'}
                    onChange={e => onUpdateElement(selectedEl.id, { stroke: e.target.value })}
                    className="w-full h-8 rounded-lg border border-zinc-600 bg-zinc-800 cursor-pointer mt-1"
                  />
                </div>
              </div>

              <div>
                <label className="text-xs text-zinc-500">Opacidade: {Math.round((selectedEl.opacity ?? 1) * 100)}%</label>
                <input
                  type="range"
                  min="0"
                  max="1"
                  step="0.05"
                  value={selectedEl.opacity ?? 1}
                  onChange={e => onUpdateElement(selectedEl.id, { opacity: parseFloat(e.target.value) })}
                  className="w-full mt-1 accent-cyan-500"
                />
              </div>

              {selectedEl.type === 'rect' && (
                <div>
                  <label className="text-xs text-zinc-500">Arredondamento</label>
                  <input
                    type="range"
                    min="0"
                    max="50"
                    value={selectedEl.cornerRadius ?? 0}
                    onChange={e => onUpdateElement(selectedEl.id, { cornerRadius: parseInt(e.target.value) })}
                    className="w-full mt-1 accent-cyan-500"
                  />
                </div>
              )}

              <div>
                <label className="text-xs text-zinc-500">Espessura da borda</label>
                <input
                  type="range"
                  min="0"
                  max="10"
                  value={selectedEl.strokeWidth ?? 0}
                  onChange={e => onUpdateElement(selectedEl.id, { strokeWidth: parseInt(e.target.value) })}
                  className="w-full mt-1 accent-cyan-500"
                />
              </div>

              <button
                onClick={() => onDeleteElement(selectedEl.id)}
                className="w-full py-1.5 text-xs text-red-400 hover:text-red-300 border border-red-500/30 hover:bg-red-500/10 rounded-lg transition-colors"
              >
                Remover elemento
              </button>
            </div>
          )}

          {/* Elements list */}
          {elements.length > 0 && (
            <div className="space-y-1">
              <p className="text-xs text-zinc-500">Elementos no canvas ({elements.length})</p>
              {elements.map((el, i) => (
                <div key={el.id} className="flex items-center gap-2 text-xs text-zinc-400 py-1 border-b border-zinc-800">
                  <span className="capitalize">{el.type}</span>
                  <span className="ml-auto text-zinc-600">#{i + 1}</span>
                </div>
              ))}
            </div>
          )}
        </>
      )}

      {/* Watermark */}
      {activeCategory === 'watermark' && (
        <div className="space-y-3">
          {clientLogoSrc ? (
            <>
              <div className="bg-zinc-800 rounded-xl p-3 text-center">
                <img src={clientLogoSrc} alt="Logo" className="max-h-16 max-w-full object-contain mx-auto mb-2 opacity-40" />
                <p className="text-xs text-zinc-500">Logo do cliente (40% opacidade)</p>
              </div>
              <button
                onClick={addWatermark}
                className="w-full flex items-center justify-center gap-2 py-2.5 bg-cyan-600 hover:bg-cyan-700 text-white rounded-xl text-sm font-medium transition-colors"
              >
                <ImageIcon className="w-4 h-4" />
                Adicionar marca d'água
              </button>
              <p className="text-xs text-zinc-500 text-center">Posição padrão: canto inferior direito</p>
            </>
          ) : (
            <div className="text-center py-6 text-zinc-500 text-sm">
              <ImageIcon className="w-8 h-8 mx-auto mb-2 opacity-30" />
              <p>Selecione um cliente com logo para usar a marca d'água</p>
            </div>
          )}
        </div>
      )}

      {/* Save preset */}
      {elements.length > 0 && (
        <button
          onClick={onSavePreset}
          className="mt-auto flex items-center justify-center gap-2 py-2 border border-zinc-700 hover:border-zinc-500 text-zinc-400 hover:text-zinc-200 rounded-xl text-xs font-medium transition-colors"
        >
          <Save className="w-3.5 h-3.5" />
          Salvar preset de elementos
        </button>
      )}
    </div>
  );
}
