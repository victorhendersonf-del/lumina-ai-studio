import React, { useState } from 'react';
import { Download, Type } from 'lucide-react';
import { FONT_PAIRINGS, loadGoogleFont } from '../../data/fontPairings';
import { TEXT_ZONE_TEMPLATES } from '../../data/textZoneTemplates';
import { TEXT_EFFECTS } from '../../data/textEffectPresets';
import type { TextEffect } from '../../types/typographyPreset';

interface TextNode {
  id: string;
  text: string;
  x: number;
  y: number;
  fontSize: number;
  fontFamily: string;
  fill: string;
  rotation: number;
  scaleX: number;
  scaleY: number;
  fontStyle?: string;
  align?: string;
  shadowColor?: string;
  shadowBlur?: number;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
  stroke?: string;
  strokeWidth?: number;
  fillLinearGradientStartPoint?: { x: number; y: number };
  fillLinearGradientEndPoint?: { x: number; y: number };
  fillLinearGradientColorStops?: (number | string)[];
  fillPriority?: string;
}

interface TypographyPanelProps {
  texts: TextNode[];
  selectedId: string | null;
  stageSize: { width: number; height: number; scale: number };
  onUpdateSelected: (updates: Partial<TextNode>, saveToHistory?: boolean) => void;
  onApplyToAll: (updates: Partial<TextNode>) => void;
  onApplyZoneTemplate: (zones: Array<{ x: number; y: number; w: number; h: number }>, stageSize: { width: number; height: number }) => void;
}

export function TypographyPanel({
  texts,
  selectedId,
  stageSize,
  onUpdateSelected,
  onApplyToAll,
  onApplyZoneTemplate
}: TypographyPanelProps) {
  const [activeSection, setActiveSection] = useState<'pairings' | 'zones' | 'effects' | 'export'>('pairings');
  const [appliedPairingId, setAppliedPairingId] = useState<string | null>(null);
  const [appliedZoneId, setAppliedZoneId] = useState<string | null>(null);
  const [appliedEffectId, setAppliedEffectId] = useState<string | null>(null);

  const handleApplyPairing = (pairingId: string) => {
    const pairing = FONT_PAIRINGS.find(p => p.id === pairingId);
    if (!pairing) return;
    if (pairing.googleFontsUrl) loadGoogleFont(pairing.googleFontsUrl);

    // Apply titleFont to all texts via onApplyToAll.
    // Full title/body differentiation (first text = titleFont, rest = bodyFont) requires
    // an onUpdateByIndex prop — tracked as tech debt REQ-003.
    onApplyToAll({ fontFamily: pairing.titleFont });
    setAppliedPairingId(pairingId);
  };

  const handleApplyZone = (templateId: string) => {
    const template = TEXT_ZONE_TEMPLATES.find(t => t.id === templateId);
    if (!template) return;
    onApplyZoneTemplate(template.zones, stageSize);
    setAppliedZoneId(templateId);
  };

  const handleApplyEffect = (effectId: string) => {
    const effect = TEXT_EFFECTS.find(e => e.id === effectId);
    if (!effect || !selectedId) return;

    const updates: Partial<TextNode> = {};
    if (effect.fill !== undefined) updates.fill = effect.fill;
    if (effect.shadowColor !== undefined) updates.shadowColor = effect.shadowColor;
    if (effect.shadowBlur !== undefined) updates.shadowBlur = effect.shadowBlur;
    if (effect.shadowOffsetX !== undefined) updates.shadowOffsetX = effect.shadowOffsetX;
    if (effect.shadowOffsetY !== undefined) updates.shadowOffsetY = effect.shadowOffsetY;
    if (effect.stroke !== undefined) updates.stroke = effect.stroke;
    if (effect.strokeWidth !== undefined) updates.strokeWidth = effect.strokeWidth;

    if (effect.fillLinearGradientColorStops) {
      updates.fillLinearGradientStartPoint = { x: 0, y: 0 };
      updates.fillLinearGradientEndPoint = { x: stageSize.width / stageSize.scale, y: 0 };
      updates.fillLinearGradientColorStops = effect.fillLinearGradientColorStops;
      updates.fillPriority = 'linear-gradient';
      updates.fill = undefined;
    } else {
      updates.fillPriority = 'color';
      updates.fillLinearGradientColorStops = undefined;
    }

    onUpdateSelected(updates, true);
    setAppliedEffectId(effectId);
  };

  const handleExportPreset = () => {
    const preset = {
      appliedPairingId,
      appliedZoneId,
      appliedEffectId,
      textNodes: texts.map(t => ({
        fontFamily: t.fontFamily,
        fontSize: t.fontSize,
        fill: t.fill,
        fontStyle: t.fontStyle,
        align: t.align,
        shadowColor: t.shadowColor,
        shadowBlur: t.shadowBlur,
        stroke: t.stroke,
        strokeWidth: t.strokeWidth
      })),
      exportedAt: new Date().toISOString()
    };
    const blob = new Blob([JSON.stringify(preset, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `typography-preset-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const sectionBtnCls = (s: typeof activeSection) =>
    `flex-1 py-1.5 text-xs font-medium rounded-lg transition-colors ${
      activeSection === s
        ? 'bg-violet-600 text-white'
        : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-700'
    }`;

  return (
    <div className="flex flex-col gap-4 p-4 h-full overflow-y-auto">
      <div className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
        <Type className="w-4 h-4 text-violet-400" />
        Tipografia
      </div>

      {/* Section nav */}
      <div className="flex gap-1 bg-zinc-800 p-1 rounded-xl">
        <button className={sectionBtnCls('pairings')} onClick={() => setActiveSection('pairings')}>Fontes</button>
        <button className={sectionBtnCls('zones')} onClick={() => setActiveSection('zones')}>Zonas</button>
        <button className={sectionBtnCls('effects')} onClick={() => setActiveSection('effects')}>Efeitos</button>
        <button className={sectionBtnCls('export')} onClick={() => setActiveSection('export')}>Export</button>
      </div>

      {/* Font Pairings */}
      {activeSection === 'pairings' && (
        <div className="grid grid-cols-2 gap-2">
          {FONT_PAIRINGS.map(p => (
            <button
              key={p.id}
              onClick={() => handleApplyPairing(p.id)}
              className={`p-2.5 rounded-xl border text-left transition-colors ${
                appliedPairingId === p.id
                  ? 'border-violet-500 bg-violet-500/10'
                  : 'border-zinc-700 hover:border-zinc-500 bg-zinc-800/50'
              }`}
            >
              <div className="text-xs font-bold text-zinc-200 truncate" style={{ fontFamily: p.titleFont }}>
                {p.titleFont}
              </div>
              <div className="text-xs text-zinc-500 truncate" style={{ fontFamily: p.bodyFont }}>
                {p.bodyFont}
              </div>
              <div className="text-xs text-violet-400 mt-1">{p.label}</div>
            </button>
          ))}
        </div>
      )}

      {/* Text Zone Templates */}
      {activeSection === 'zones' && (
        <div className="space-y-2">
          <p className="text-xs text-zinc-500">Reposiciona os textos em grupo segundo o template:</p>
          <div className="grid grid-cols-2 gap-2">
            {TEXT_ZONE_TEMPLATES.map(t => (
              <button
                key={t.id}
                onClick={() => handleApplyZone(t.id)}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  appliedZoneId === t.id
                    ? 'border-violet-500 bg-violet-500/10'
                    : 'border-zinc-700 hover:border-zinc-500 bg-zinc-800/50'
                }`}
              >
                {/* Mini preview */}
                <div className="w-full aspect-square bg-zinc-900 rounded-lg mb-2 relative overflow-hidden">
                  {t.zones.map((z, i) => (
                    <div
                      key={i}
                      className="absolute bg-violet-500/40 rounded"
                      style={{
                        left: `${z.x}%`,
                        top: `${z.y}%`,
                        width: `${z.w}%`,
                        height: `${z.h}%`
                      }}
                    />
                  ))}
                </div>
                <div className="text-xs font-medium text-zinc-300">{t.label}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Text Effects */}
      {activeSection === 'effects' && (
        <div className="space-y-2">
          {!selectedId && (
            <p className="text-xs text-yellow-400">Selecione um texto no canvas para aplicar efeitos.</p>
          )}
          <div className="grid grid-cols-1 gap-2">
            {TEXT_EFFECTS.map(e => (
              <button
                key={e.id}
                onClick={() => handleApplyEffect(e.id)}
                disabled={!selectedId}
                className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-colors disabled:opacity-40 ${
                  appliedEffectId === e.id
                    ? 'border-violet-500 bg-violet-500/10'
                    : 'border-zinc-700 hover:border-zinc-500 bg-zinc-800/50'
                }`}
              >
                <div
                  className="text-base font-bold w-10 text-center shrink-0"
                  style={{
                    fontFamily: 'Anton, sans-serif',
                    color: e.fill || '#fff',
                    textShadow: e.shadowColor
                      ? `${e.shadowOffsetX || 0}px ${e.shadowOffsetY || 0}px ${e.shadowBlur || 0}px ${e.shadowColor}`
                      : undefined,
                    WebkitTextStroke: e.stroke ? `${e.strokeWidth || 1}px ${e.stroke}` : undefined
                  }}
                >
                  Aa
                </div>
                <span className="text-xs font-medium text-zinc-300">{e.label}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Export */}
      {activeSection === 'export' && (
        <div className="space-y-3">
          <p className="text-xs text-zinc-400">
            Exporta a configuração tipográfica atual como JSON reutilizável.
          </p>
          <div className="bg-zinc-800 rounded-xl p-3 text-xs text-zinc-400 space-y-1">
            <div>• Preset de fonte: <span className="text-violet-400">{appliedPairingId || 'nenhum'}</span></div>
            <div>• Zona de texto: <span className="text-violet-400">{appliedZoneId || 'nenhuma'}</span></div>
            <div>• Efeito: <span className="text-violet-400">{appliedEffectId || 'nenhum'}</span></div>
            <div>• Textos no canvas: <span className="text-violet-400">{texts.length}</span></div>
          </div>
          <button
            onClick={handleExportPreset}
            className="w-full flex items-center justify-center gap-2 py-2.5 bg-violet-600 hover:bg-violet-700 text-white rounded-xl text-sm font-medium transition-colors"
          >
            <Download className="w-4 h-4" />
            Exportar preset (.json)
          </button>
        </div>
      )}
    </div>
  );
}
