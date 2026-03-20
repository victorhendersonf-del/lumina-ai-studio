/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState, useEffect } from 'react';
import { ApiKeyPrompt } from './components/ApiKeyPrompt';
import { BrandGenerator } from './components/BrandGenerator';
import './types';

export default function App() {
  const [hasKey, setHasKey] = useState(false);
  const [isChecking, setIsChecking] = useState(true);

  useEffect(() => {
    async function checkKey() {
      if (window.aistudio?.hasSelectedApiKey) {
        const selected = await window.aistudio.hasSelectedApiKey();
        setHasKey(selected);
      } else {
        // Fallback for local dev
        setHasKey(!!(process.env.API_KEY || process.env.GEMINI_API_KEY));
      }
      setIsChecking(false);
    }
    checkKey();
  }, []);

  if (isChecking) return <div className="min-h-screen bg-zinc-950 flex items-center justify-center text-zinc-400">Loading...</div>;

  if (!hasKey) {
    return <ApiKeyPrompt onKeySelected={() => setHasKey(true)} />;
  }

  return <BrandGenerator />;
}
