import React, { useState, useRef } from 'react';
import { Upload, Scissors, RotateCcw, FlipHorizontal, Layers, Loader2, User } from 'lucide-react';
import { removeCharacterBackground, uploadCharacterToStorage, saveCharacterToClient } from '../../services/characterService';
import type { CharacterConfig } from '../../services/characterService';
import { auth } from '../../firebase';

interface CharacterPanelProps {
  config: CharacterConfig;
  clientId?: string;
  onChange: (config: CharacterConfig) => void;
}

export function CharacterPanel({ config, clientId, onChange }: CharacterPanelProps) {
  const [isRemoving, setIsRemoving] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const src = ev.target?.result as string;
      onChange({ ...config, src });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleRemoveBg = async () => {
    if (!config.src || isRemoving) return;
    setIsRemoving(true);
    setError(null);
    try {
      const processed = await removeCharacterBackground(config.src);
      onChange({ ...config, src: processed });
    } catch (err) {
      setError('Falha ao remover fundo. Tente novamente.');
      console.error(err);
    } finally {
      setIsRemoving(false);
    }
  };

  const handleSaveToClient = async () => {
    if (!config.src || !clientId || !auth.currentUser) return;
    setIsSaving(true);
    try {
      const url = await uploadCharacterToStorage(auth.currentUser.uid, clientId, config.src);
      await saveCharacterToClient(clientId, url);
    } catch (err) {
      console.error('Failed to save character:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const update = (partial: Partial<CharacterConfig>) => onChange({ ...config, ...partial });

  return (
    <div className="flex flex-col gap-4 p-4 h-full overflow-y-auto">
      <div className="flex items-center gap-2 text-sm font-semibold text-zinc-200">
        <User className="w-4 h-4 text-pink-400" />
        Personagem
      </div>

      {/* Upload zone */}
      {!config.src ? (
        <label className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-zinc-700 hover:border-pink-500 rounded-2xl p-8 cursor-pointer transition-colors bg-zinc-900/30">
          <Upload className="w-8 h-8 text-zinc-500" />
          <span className="text-sm text-zinc-400">Upload personagem / modelo</span>
          <span className="text-xs text-zinc-600">PNG ou JPEG</span>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg" className="hidden" onChange={handleUpload} />
        </label>
      ) : (
        <div className="relative rounded-2xl overflow-hidden bg-zinc-800 border border-zinc-700">
          <img
            src={config.src}
            alt="Personagem"
            className="w-full max-h-48 object-contain"
            style={{ background: 'repeating-conic-gradient(#444 0% 25%, #333 0% 50%) 0 0 / 12px 12px' }}
          />
          <button
            onClick={() => update({ src: '' })}
            className="absolute top-2 right-2 w-6 h-6 bg-zinc-900/80 rounded-full text-zinc-400 hover:text-white text-xs flex items-center justify-center"
          >
            ×
          </button>
        </div>
      )}

      {config.src && (
        <>
          {/* AI bg removal */}
          <button
            onClick={handleRemoveBg}
            disabled={isRemoving}
            className="flex items-center justify-center gap-2 py-2.5 bg-pink-600/20 hover:bg-pink-600/30 border border-pink-500/40 text-pink-400 rounded-xl text-sm font-medium transition-colors disabled:opacity-50"
          >
            {isRemoving ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Removendo fundo...</>
            ) : (
              <><Scissors className="w-4 h-4" /> Remover fundo (IA)</>
            )}
          </button>

          {error && <p className="text-xs text-red-400">{error}</p>}

          {/* Replace button */}
          <label className="flex items-center justify-center gap-2 py-2 border border-zinc-700 hover:border-zinc-500 text-zinc-400 hover:text-zinc-200 rounded-xl text-xs font-medium transition-colors cursor-pointer">
            <RotateCcw className="w-3.5 h-3.5" />
            Trocar personagem
            <input ref={replaceRef} type="file" accept="image/png,image/jpeg" className="hidden" onChange={handleUpload} />
          </label>

          {/* Controls */}
          <div className="space-y-3 border border-zinc-700 rounded-xl p-3">
            <p className="text-xs font-medium text-zinc-300">Posicionamento</p>

            <div>
              <label className="text-xs text-zinc-500">Escala: {Math.round(config.scale * 100)}%</label>
              <input
                type="range" min="0.1" max="2" step="0.05"
                value={config.scale}
                onChange={e => update({ scale: parseFloat(e.target.value) })}
                className="w-full mt-1 accent-pink-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-xs text-zinc-500">Posição X: {config.xPct}%</label>
                <input
                  type="range" min="0" max="100"
                  value={config.xPct}
                  onChange={e => update({ xPct: parseInt(e.target.value) })}
                  className="w-full mt-1 accent-pink-500"
                />
              </div>
              <div>
                <label className="text-xs text-zinc-500">Posição Y: {config.yPct}%</label>
                <input
                  type="range" min="0" max="100"
                  value={config.yPct}
                  onChange={e => update({ yPct: parseInt(e.target.value) })}
                  className="w-full mt-1 accent-pink-500"
                />
              </div>
            </div>

            <div>
              <label className="text-xs text-zinc-500">Opacidade: {Math.round(config.opacity * 100)}%</label>
              <input
                type="range" min="0" max="1" step="0.05"
                value={config.opacity}
                onChange={e => update({ opacity: parseFloat(e.target.value) })}
                className="w-full mt-1 accent-pink-500"
              />
            </div>

            <div className="flex gap-2">
              <button
                onClick={() => update({ flipH: !config.flipH })}
                className={`flex items-center gap-1.5 flex-1 py-1.5 rounded-lg text-xs border transition-colors ${
                  config.flipH
                    ? 'border-pink-500 bg-pink-500/20 text-pink-400'
                    : 'border-zinc-700 text-zinc-400 hover:border-zinc-500'
                }`}
              >
                <FlipHorizontal className="w-3.5 h-3.5" /> Virar
              </button>

              <button
                onClick={() => update({ layer: config.layer === 'foreground' ? 'background' : 'foreground' })}
                className={`flex items-center gap-1.5 flex-1 py-1.5 rounded-lg text-xs border transition-colors ${
                  config.layer === 'foreground'
                    ? 'border-pink-500 bg-pink-500/20 text-pink-400'
                    : 'border-zinc-700 text-zinc-400 hover:border-zinc-500'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                {config.layer === 'foreground' ? 'Frente' : 'Fundo'}
              </button>
            </div>
          </div>

          {/* Save to client */}
          {clientId && auth.currentUser && (
            <button
              onClick={handleSaveToClient}
              disabled={isSaving}
              className="flex items-center justify-center gap-2 py-2 border border-zinc-700 hover:border-pink-500/50 text-zinc-400 hover:text-pink-400 rounded-xl text-xs font-medium transition-colors disabled:opacity-50"
            >
              {isSaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : null}
              Salvar personagem no cliente
            </button>
          )}
        </>
      )}
    </div>
  );
}
