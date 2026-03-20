import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { doc, updateDoc } from 'firebase/firestore';
import { GoogleGenAI } from '@google/genai';
import { db, storage, auth } from '../firebase';

export interface CharacterConfig {
  src: string;
  scale: number;      // 0.1 – 2.0
  xPct: number;       // 0 – 100
  yPct: number;       // 0 – 100
  opacity: number;    // 0 – 1
  flipH: boolean;
  layer: 'foreground' | 'background';
}

export const DEFAULT_CHARACTER_CONFIG: CharacterConfig = {
  src: '',
  scale: 1,
  xPct: 50,
  yPct: 50,
  opacity: 1,
  flipH: false,
  layer: 'foreground'
};

export async function removeCharacterBackground(imageDataUrl: string): Promise<string> {
  const apiKey = (process.env as Record<string, string>).API_KEY || (process.env as Record<string, string>).GEMINI_API_KEY;
  if (!apiKey) throw new Error('API Key missing');

  const ai = new GoogleGenAI({ apiKey });
  const base64 = imageDataUrl.split(',')[1];
  const mimeType = imageDataUrl.split(';')[0].split(':')[1];

  const response = await ai.models.generateContent({
    model: 'gemini-3.1-flash-image-preview',
    contents: {
      parts: [
        { inlineData: { data: base64, mimeType } },
        {
          text: `Remove the background from this image completely.
Keep only the main subject (person, character, or object) with a perfectly transparent background.
Output a PNG image with an alpha channel where the background is fully transparent.
The subject edges must be clean and sharp, with no fringing or artifacts.
IMPORTANT: Output ONLY the processed image, nothing else.`
        }
      ]
    },
    config: {
      imageConfig: { aspectRatio: '1:1' }
    }
  });

  for (const part of response.candidates?.[0]?.content?.parts || []) {
    if (part.inlineData) {
      return `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
    }
  }

  throw new Error('Background removal failed: no image returned');
}

export async function uploadCharacterToStorage(
  userId: string,
  clientId: string,
  imageDataUrl: string
): Promise<string> {
  const base64 = imageDataUrl.split(',')[1];
  const byteString = atob(base64);
  const ab = new ArrayBuffer(byteString.length);
  const ia = new Uint8Array(ab);
  for (let i = 0; i < byteString.length; i++) {
    ia[i] = byteString.charCodeAt(i);
  }
  const blob = new Blob([ab], { type: 'image/png' });

  const storageRef = ref(storage, `clients/${userId}/${clientId}/character.png`);
  await uploadBytes(storageRef, blob);
  return await getDownloadURL(storageRef);
}

export async function saveCharacterToClient(clientId: string, characterUrl: string): Promise<void> {
  await updateDoc(doc(db, 'clients', clientId), { characterSrc: characterUrl });
}
