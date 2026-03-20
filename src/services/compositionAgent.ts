import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import type { CompositionPlan, AlternativeStrategy } from '../types/compositionPlan';
import { DEFAULT_COMPOSITION_PLAN } from '../types/compositionPlan';
import type { SocialFormat } from '../data/socialFormats';

interface GeneratePlanParams {
  brief: string;
  theme: string;
  brandGuidelines?: string;
  format: SocialFormat;
  learningsContext?: string;
  designStyle?: string;
}

function extractJson(text: string): CompositionPlan | null {
  // Try direct parse
  try {
    return JSON.parse(text.trim());
  } catch {}

  // Try extracting from code block
  const codeBlockMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (codeBlockMatch) {
    try {
      return JSON.parse(codeBlockMatch[1].trim());
    } catch {}
  }

  // Try extracting first { } block
  const braceMatch = text.match(/\{[\s\S]*\}/);
  if (braceMatch) {
    try {
      return JSON.parse(braceMatch[0]);
    } catch {}
  }

  return null;
}

export async function generateCompositionPlan(params: GeneratePlanParams): Promise<CompositionPlan> {
  const apiKey = (process.env as Record<string, string>).API_KEY || (process.env as Record<string, string>).GEMINI_API_KEY;
  if (!apiKey) return DEFAULT_COMPOSITION_PLAN;

  const ai = new GoogleGenAI({ apiKey });

  const prompt = `You are a senior art director. Analyze the brief and generate a composition plan for a social media post.

BRIEF: ${params.brief}
CAMPAIGN THEME: ${params.theme}
DESIGN STYLE: ${params.designStyle || 'Modern, professional'}
SOCIAL FORMAT: ${params.format.label} (${params.format.aspectRatio} — ${params.format.platform})
FORMAT TIPS: ${params.format.tips.slice(0, 2).join('; ')}
${params.brandGuidelines ? `BRAND GUIDELINES: ${params.brandGuidelines.substring(0, 400)}` : ''}
${params.learningsContext ? `PREVIOUS APPROVED ARTWORKS INSIGHTS:\n${params.learningsContext}` : ''}

Return a JSON object with exactly this structure (no markdown, no explanation, just the JSON):
{
  "colorTemperature": "warm" | "cool" | "neutral",
  "layoutZone": "left-heavy" | "right-heavy" | "centered" | "bottom-anchored" | "split",
  "elementHierarchy": ["string", "string", "string"],
  "characterPosition": "foreground-left" | "foreground-right" | "background-center" | "none",
  "textDensity": "minimal" | "balanced" | "text-heavy",
  "moodKeywords": ["string", "string", "string"],
  "compositionRationale": "One clear sentence explaining why this composition fits the brief.",
  "alternativeStrategies": [
    {
      "id": "alt-1",
      "label": "Strategy name",
      "layoutZone": "left-heavy" | "right-heavy" | "centered" | "bottom-anchored" | "split",
      "characterPosition": "foreground-left" | "foreground-right" | "background-center" | "none",
      "moodKeywords": ["string"],
      "rationale": "Why this alternative could work."
    },
    { "id": "alt-2", "label": "...", "layoutZone": "...", "characterPosition": "...", "moodKeywords": ["..."], "rationale": "..." },
    { "id": "alt-3", "label": "...", "layoutZone": "...", "characterPosition": "...", "moodKeywords": ["..."], "rationale": "..." }
  ]
}`;

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3.1-pro-preview',
      contents: { parts: [{ text: prompt }] },
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }
      }
    });

    const text = response.text?.trim() || '';
    const plan = extractJson(text);

    if (plan && plan.alternativeStrategies && plan.layoutZone) {
      return plan as CompositionPlan;
    }
  } catch (err) {
    console.error('Composition plan generation failed:', err);
  }

  return DEFAULT_COMPOSITION_PLAN;
}

export function compositionPlanToPromptContext(plan: CompositionPlan): string {
  return `
COMPOSITION PLAN (Art Director):
- Color Temperature: ${plan.colorTemperature}
- Layout Zone: ${plan.layoutZone} (text concentration)
- Element Hierarchy: ${plan.elementHierarchy.join(' > ')}
- Character Position: ${plan.characterPosition}
- Text Density: ${plan.textDensity}
- Mood: ${plan.moodKeywords.join(', ')}
- Rationale: ${plan.compositionRationale}
`.trim();
}
