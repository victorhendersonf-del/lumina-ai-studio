import React, { useState } from 'react';
import { Sparkles, Download, CheckCircle2, XCircle, Edit3, Clock, Loader2 } from 'lucide-react';
import { ArtworkStatus, approveArtwork, rejectArtwork, refineArtwork, extractLearningInsight } from '../services/approvalService';

interface GeneratedImage {
  url: string;
  id?: string;
  clientId?: string;
  prompt?: string;
  status?: ArtworkStatus;
}

interface ArtworkCardProps {
  image: GeneratedImage;
  index: number;
  onEdit: () => void;
  onStatusChange?: (id: string, status: ArtworkStatus) => void;
}

const STATUS_CONFIG: Record<ArtworkStatus, { label: string; color: string; icon: React.ReactNode }> = {
  pending: {
    label: 'Pendente',
    color: 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30',
    icon: <Clock className="w-3 h-3" />
  },
  approved: {
    label: 'Aprovado',
    color: 'bg-green-500/20 text-green-400 border-green-500/30',
    icon: <CheckCircle2 className="w-3 h-3" />
  },
  refined: {
    label: 'Refinado',
    color: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
    icon: <Edit3 className="w-3 h-3" />
  },
  rejected: {
    label: 'Rejeitado',
    color: 'bg-red-500/20 text-red-400 border-red-500/30',
    icon: <XCircle className="w-3 h-3" />
  }
};

export function ArtworkCard({ image, index, onEdit, onStatusChange }: ArtworkCardProps) {
  const [status, setStatus] = useState<ArtworkStatus>(image.status || 'pending');
  const [isProcessing, setIsProcessing] = useState(false);

  if (status === 'rejected') return null;

  const handleApprove = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!image.id || isProcessing) return;
    setIsProcessing(true);
    try {
      await approveArtwork(image.id);
      setStatus('approved');
      onStatusChange?.(image.id, 'approved');
      // Extract learning insight in background
      if (image.url && image.prompt) {
        extractLearningInsight(image.id, image.url, image.clientId, image.prompt).catch(console.error);
      }
    } catch (err) {
      console.error('Approve failed:', err);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReject = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!image.id || isProcessing) return;
    setIsProcessing(true);
    try {
      await rejectArtwork(image.id);
      setStatus('rejected');
      onStatusChange?.(image.id, 'rejected');
    } catch (err) {
      console.error('Reject failed:', err);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleRefine = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!image.id || isProcessing) return;
    try {
      await refineArtwork(image.id);
      setStatus('refined');
      onStatusChange?.(image.id, 'refined');
    } catch (err) {
      console.error('Refine failed:', err);
    }
    onEdit();
  };

  const cfg = STATUS_CONFIG[status];

  return (
    <div className="group relative aspect-square rounded-2xl overflow-hidden bg-zinc-900 border border-zinc-800 cursor-pointer hover:border-indigo-500 transition-colors shadow-lg">
      <img
        src={image.url}
        alt={`Generated ${index + 1}`}
        className="w-full h-full object-cover"
        onClick={onEdit}
      />

      {/* Status badge */}
      <div className={`absolute top-2 left-2 flex items-center gap-1 px-2 py-1 rounded-full border text-xs font-medium ${cfg.color}`}>
        {cfg.icon}
        {cfg.label}
      </div>

      {/* Hover overlay */}
      <div
        className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-2 backdrop-blur-sm"
        onClick={onEdit}
      >
        <span className="px-4 py-2 bg-indigo-600 text-white rounded-xl font-medium shadow-xl flex items-center gap-2 text-sm">
          <Sparkles className="w-4 h-4" /> Editar
        </span>

        <div className="flex gap-2" onClick={e => e.stopPropagation()}>
          {status !== 'approved' && (
            <button
              onClick={handleApprove}
              disabled={isProcessing}
              className="flex items-center gap-1 px-3 py-1.5 bg-green-600/90 hover:bg-green-600 text-white rounded-lg text-xs font-medium transition-colors disabled:opacity-50"
              title="Aprovar"
            >
              {isProcessing ? <Loader2 className="w-3 h-3 animate-spin" /> : <CheckCircle2 className="w-3 h-3" />}
              Aprovar
            </button>
          )}
          <button
            onClick={handleRefine}
            disabled={isProcessing}
            className="flex items-center gap-1 px-3 py-1.5 bg-blue-600/90 hover:bg-blue-600 text-white rounded-lg text-xs font-medium transition-colors disabled:opacity-50"
            title="Refinar"
          >
            <Edit3 className="w-3 h-3" /> Refinar
          </button>
          <button
            onClick={handleReject}
            disabled={isProcessing}
            className="flex items-center gap-1 px-3 py-1.5 bg-zinc-700/90 hover:bg-red-700 text-white rounded-lg text-xs font-medium transition-colors disabled:opacity-50"
            title="Rejeitar"
          >
            <XCircle className="w-3 h-3" />
          </button>
        </div>

        <button
          onClick={(e) => {
            e.stopPropagation();
            const link = document.createElement('a');
            link.href = image.url;
            link.download = `brand-post-${index + 1}.png`;
            link.click();
          }}
          className="flex items-center gap-1 px-3 py-1.5 bg-zinc-800/90 hover:bg-zinc-700 text-white rounded-lg text-xs font-medium transition-colors"
        >
          <Download className="w-3 h-3" /> Download
        </button>
      </div>
    </div>
  );
}
