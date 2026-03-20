import { doc, updateDoc, addDoc, collection, getDocs, query, where, orderBy, limit } from 'firebase/firestore';
import { GoogleGenAI } from '@google/genai';
import { db, auth } from '../firebase';

export type ArtworkStatus = 'pending' | 'approved' | 'refined' | 'rejected';

export async function approveArtwork(artworkId: string): Promise<void> {
  await updateDoc(doc(db, 'artworks', artworkId), { status: 'approved' });
}

export async function rejectArtwork(artworkId: string): Promise<void> {
  await updateDoc(doc(db, 'artworks', artworkId), { status: 'rejected' });
}

export async function refineArtwork(artworkId: string): Promise<void> {
  await updateDoc(doc(db, 'artworks', artworkId), { status: 'refined' });
}

export async function extractLearningInsight(
  artworkId: string,
  imageDataUrl: string,
  clientId: string | undefined,
  prompt: string
): Promise<void> {
  if (!auth.currentUser) return;

  const apiKey = (process.env as Record<string, string>).API_KEY || (process.env as Record<string, string>).GEMINI_API_KEY;
  if (!apiKey) return;

  try {
    const ai = new GoogleGenAI({ apiKey });
    const base64 = imageDataUrl.split(',')[1];
    const mimeType = imageDataUrl.split(';')[0].split(':')[1];

    const response = await ai.models.generateContent({
      model: 'gemini-3.1-pro-preview',
      contents: {
        parts: [
          { inlineData: { data: base64, mimeType } },
          {
            text: `You are a senior art director analyzing an approved social media post artwork.
Analyze this image and provide a structured learning insight in the following JSON format:
{
  "layout_observation": "brief description of the layout approach",
  "color_notes": "effective colors and palette used",
  "typography_style": "typography approach (fonts, sizes, hierarchy)",
  "effective_elements": "what visual elements made this artwork successful",
  "summary": "one-line overall insight"
}

Original prompt context: ${prompt.substring(0, 500)}

Respond ONLY with the JSON object, no markdown code blocks.`
          }
        ]
      }
    });

    const text = response.text?.trim() || '';
    let insightObj: Record<string, string> = {};
    try {
      insightObj = JSON.parse(text);
    } catch {
      insightObj = { summary: text };
    }

    const insightText = insightObj.summary ||
      `Layout: ${insightObj.layout_observation || ''} | Colors: ${insightObj.color_notes || ''} | Type: ${insightObj.typography_style || ''} | Elements: ${insightObj.effective_elements || ''}`;

    await addDoc(collection(db, 'learning_insights'), {
      userId: auth.currentUser.uid,
      clientId: clientId || null,
      artworkId,
      insight: insightText,
      layout_observation: insightObj.layout_observation || '',
      color_notes: insightObj.color_notes || '',
      typography_style: insightObj.typography_style || '',
      effective_elements: insightObj.effective_elements || '',
      createdAt: new Date().toISOString()
    });
  } catch (err) {
    console.error('Failed to extract learning insight:', err);
  }
}

export async function getLearningsCount(userId: string, clientId: string): Promise<number> {
  try {
    const q = query(
      collection(db, 'learning_insights'),
      where('userId', '==', userId),
      where('clientId', '==', clientId)
    );
    const snap = await getDocs(q);
    return snap.size;
  } catch {
    return 0;
  }
}
