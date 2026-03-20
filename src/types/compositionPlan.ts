export interface AlternativeStrategy {
  id: string;
  label: string;
  layoutZone: string;
  characterPosition: string;
  moodKeywords: string[];
  rationale: string;
}

export interface CompositionPlan {
  colorTemperature: 'warm' | 'cool' | 'neutral';
  layoutZone: 'left-heavy' | 'right-heavy' | 'centered' | 'bottom-anchored' | 'split';
  elementHierarchy: string[];
  characterPosition: 'foreground-left' | 'foreground-right' | 'background-center' | 'none';
  textDensity: 'minimal' | 'balanced' | 'text-heavy';
  moodKeywords: string[];
  compositionRationale: string;
  alternativeStrategies: AlternativeStrategy[];
}

export const DEFAULT_COMPOSITION_PLAN: CompositionPlan = {
  colorTemperature: 'neutral',
  layoutZone: 'centered',
  elementHierarchy: ['headline', 'character', 'cta', 'background-elements'],
  characterPosition: 'none',
  textDensity: 'balanced',
  moodKeywords: ['professional', 'modern'],
  compositionRationale: 'Default balanced composition for general social media posts.',
  alternativeStrategies: [
    {
      id: 'alt-1',
      label: 'Minimalista',
      layoutZone: 'centered',
      characterPosition: 'none',
      moodKeywords: ['clean', 'modern'],
      rationale: 'Focus purely on typography, minimal visual noise.'
    },
    {
      id: 'alt-2',
      label: 'Dynamic',
      layoutZone: 'left-heavy',
      characterPosition: 'foreground-right',
      moodKeywords: ['energetic', 'bold'],
      rationale: 'Strong character presence with text anchored left.'
    },
    {
      id: 'alt-3',
      label: 'Editorial',
      layoutZone: 'bottom-anchored',
      characterPosition: 'background-center',
      moodKeywords: ['editorial', 'luxury'],
      rationale: 'Character as atmosphere, text at bottom for editorial feel.'
    }
  ]
};
