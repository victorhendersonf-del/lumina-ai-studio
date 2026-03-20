import { Key } from 'lucide-react';

export function ApiKeyPrompt({ onKeySelected }: { onKeySelected: () => void }) {
  const handleSelectKey = async () => {
    if (window.aistudio?.openSelectKey) {
      try {
        await window.aistudio.openSelectKey();
        // Assume success as per instructions
        onKeySelected();
      } catch (err) {
        console.error(err);
        onKeySelected();
      }
    } else {
      alert("API Key selection is not available in this environment.");
      onKeySelected(); // Proceed anyway for local testing
    }
  };

  return (
    <div className="min-h-screen bg-zinc-950 flex flex-col items-center justify-center p-4 text-zinc-100 font-sans">
      <div className="max-w-md w-full bg-zinc-900 border border-zinc-800 rounded-2xl p-8 text-center shadow-2xl">
        <div className="w-16 h-16 bg-indigo-500/20 text-indigo-400 rounded-full flex items-center justify-center mx-auto mb-6">
          <Key className="w-8 h-8" />
        </div>
        <h1 className="text-2xl font-semibold mb-4">API Key Required</h1>
        <p className="text-zinc-400 mb-8 leading-relaxed">
          To use the high-quality Gemini 3.1 Flash Image model for text editing, you need to select a paid Google Cloud API key.
          <br /><br />
          <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" rel="noreferrer" className="text-indigo-400 hover:underline">
            Learn more about billing
          </a>
        </p>
        <button
          onClick={handleSelectKey}
          className="w-full py-3 px-4 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-medium transition-colors"
        >
          Select API Key
        </button>
      </div>
    </div>
  );
}
