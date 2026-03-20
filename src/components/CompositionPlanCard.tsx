import React, { useState } from 'react';
import { Brain, Loader2, ChevronDown, ChevronUp, Check, RefreshCw } from 'lucide-react';
import type { CompositionPlan, AlternativeStrategy } from '../types/compositionPlan';

interface CompositionPlanCardProps {
  plan: CompositionPlan | null;
  isGenerating: boolean;
  onPlanChange: (plan: CompositionPlan) => void;
  onRegenerate: () => void;
}

const FIELD_LABELS: Record<string, string> = {
  colorTemperature: 'Temperatura de cor',
  layoutZone: 'Zona de layout',
  textDensity: 'Densidade de texto',
  characterPosition: 'Posição do personagem',
};

const FIELD_OPTIONS: Record<string, string[]> = {
  colorTemperature: ['warm', 'cool', 'neutral'],
  layoutZone: ['left-heavy', 'right-heavy', 'centered', 'bottom-anchored', 'split'],
  textDensity: ['minimal', 'balanced', 'text-heavy'],
  characterPosition: ['foreground-left', 'foreground-right', 'background-center', 'none'],
};

export function CompositionPlanCard({ plan, isGenerating, onPlanChange, onRegenerate }: CompositionPlanCardProps) {
  const [selectedStrategyId, setSelectedStrategyId] = useState<string | null>(null);
  const [showAlts, setShowAlts] = useState(false);

  if (isGenerating) {
    return (
      <div className="bg-zinc-900 border border-violet-500/30 rounded-2xl p-6 flex flex-col items-center gap-3">
        <Loader2 className="w-6 h-6 text-violet-400 animate-spin" />
        <p className="text-sm text-zinc-400">Art Agent analisando o brief e criando plano de composição...</p>
      </div>
    );
  }

  if (!plan) return null;

  const applyStrategy = (strategy: AlternativeStrategy) => {
    setSelectedStrategyId(strategy.id);
    onPlanChange({
      ...plan,
      layoutZone: strategy.layoutZone as CompositionPlan['layoutZone'],
      characterPosition: strategy.characterPosition as CompositionPlan['characterPosition'],
      moodKeywords: strategy.moodKeywords,
    });
  };

  return (
    <div className="bg-zinc-900 border border-violet-500/40 rounded-2xl p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Brain className="w-5 h-5 text-violet-400" />
          <span className="font-semibold text-zinc-200 text-sm">Plano de Composição — Art Agent</span>
        </div>
        <button
          onClick={onRegenerate}
          className="flex items-center gap-1.5 text-xs text-zinc-500 hover:text-violet-400 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Regerar
        </button>
      </div>

      {/* Rationale */}
      <div className="bg-violet-500/10 border border-violet-500/20 rounded-xl px-3 py-2">
        <p className="text-xs text-violet-300 italic">"{plan.compositionRationale}"</p>
      </div>

      {/* Editable fields */}
      <div className="grid grid-cols-2 gap-3">
        {Object.entries(FIELD_LABELS).map(([field, label]) => (
          <div key={field}>
            <label className="text-xs text-zinc-500 block mb-1">{label}</label>
            <select
              value={(plan as unknown as Record<string, string>)[field] || ''}
              onChange={e => onPlanChange({ ...plan, [field]: e.target.value } as CompositionPlan)}
              className="w-full bg-zinc-800 border border-zinc-700 text-zinc-200 text-xs rounded-lg px-2 py-1.5 focus:outline-none focus:border-violet-500"
            >
              {FIELD_OPTIONS[field]?.map(opt => (
                <option key={opt} value={opt}>{opt}</option>
              ))}
            </select>
          </div>
        ))}
      </div>

      {/* Mood keywords */}
      <div>
        <label className="text-xs text-zinc-500 block mb-1">Mood / Tom</label>
        <div className="flex flex-wrap gap-1.5">
          {plan.moodKeywords.map((kw, i) => (
            <span key={i} className="px-2 py-0.5 bg-violet-500/20 border border-violet-500/30 text-violet-300 rounded-full text-xs">
              {kw}
            </span>
          ))}
        </div>
      </div>

      {/* Alternative strategies */}
      <div>
        <button
          onClick={() => setShowAlts(!showAlts)}
          className="flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200 transition-colors"
        >
          {showAlts ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          3 estratégias alternativas
        </button>

        {showAlts && (
          <div className="grid grid-cols-1 gap-2 mt-3">
            {plan.alternativeStrategies.map(strategy => (
              <button
                key={strategy.id}
                onClick={() => applyStrategy(strategy)}
                className={`text-left p-3 rounded-xl border transition-colors ${
                  selectedStrategyId === strategy.id
                    ? 'border-violet-500 bg-violet-500/10'
                    : 'border-zinc-700 hover:border-zinc-500 bg-zinc-800/50'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs font-medium text-zinc-200">{strategy.label}</span>
                  {selectedStrategyId === strategy.id && <Check className="w-3.5 h-3.5 text-violet-400" />}
                </div>
                <p className="text-xs text-zinc-500">{strategy.rationale}</p>
                <div className="flex gap-2 mt-1.5">
                  {strategy.moodKeywords.slice(0, 2).map((kw, i) => (
                    <span key={i} className="px-1.5 py-0.5 bg-zinc-700 text-zinc-400 rounded text-xs">{kw}</span>
                  ))}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
