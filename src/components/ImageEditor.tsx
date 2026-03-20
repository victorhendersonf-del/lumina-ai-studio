import React, { useState, useRef, useEffect } from 'react';
import { Upload, Wand2, Download, RefreshCw, Type, Crop, Undo2, Redo2, ArrowLeft, CheckCircle2, MousePointer2, Trash2, Plus, Bold, Italic, AlignLeft, AlignCenter, AlignRight, FileEdit, Sparkles, ImagePlus, User, Layers, Shield } from 'lucide-react';
import { motion } from 'motion/react';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { doc, updateDoc, collection, addDoc } from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../firebase';
import { compressBase64Image } from '../lib/imageUtils';
import { Stage, Layer, Image as KonvaImage, Text, Transformer, Rect, Circle, Line, Group } from 'react-konva';
import useImage from 'use-image';
import { CharacterPanel } from './panels/CharacterPanel';
import { ElementsPanel } from './panels/ElementsPanel';
import { TypographyPanel } from './panels/TypographyPanel';
import { DEFAULT_CHARACTER_CONFIG } from '../services/characterService';
import type { CharacterConfig } from '../services/characterService';
import type { CanvasElement } from '../types/elementPreset';
import type { SafeZone } from '../data/socialFormats';

const SUPPORTED_ASPECT_RATIOS = [
  "1:1", "3:4", "4:3", "9:16", "16:9", "1:4", "1:8", "4:1", "8:1"
];

function getClosestAspectRatio(width: number, height: number): string {
  const targetRatio = width / height;
  let closestRatio = "1:1";
  let minDiff = Infinity;

  for (const ratio of SUPPORTED_ASPECT_RATIOS) {
    const [w, h] = ratio.split(':').map(Number);
    const currentRatio = w / h;
    const diff = Math.abs(currentRatio - targetRatio);
    if (diff < minDiff) {
      minDiff = diff;
      closestRatio = ratio;
    }
  }

  return closestRatio;
}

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
  fillLinearGradientStartPoint?: { x: number, y: number };
  fillLinearGradientEndPoint?: { x: number, y: number };
  fillLinearGradientColorStops?: (number | string)[];
  fillPriority?: string;
}

interface EditorState {
  imageSrc: string;
  texts: TextNode[];
}

interface ImageEditorProps {
  initialImageSrc?: string;
  artworkId?: string;
  clientId?: string;
  brandGuidelines?: string;
  originalPrompt?: string;
  fonts?: {name: string, data: string}[];
  safeZones?: SafeZone[];
  onBack?: () => void;
}

// Helper component to render watermark/image elements on canvas
function WatermarkImage({ el, scale, mode, onSelect, onDragEnd }: {
  el: CanvasElement;
  scale: number;
  mode: string;
  onSelect: () => void;
  onDragEnd: (x: number, y: number) => void;
}) {
  const [img] = useImage(el.src || '');
  if (!img) return null;
  return (
    <KonvaImage
      image={img}
      x={el.x * scale} y={el.y * scale}
      width={el.width * scale} height={el.height * scale}
      opacity={el.opacity ?? 0.4}
      draggable={mode === 'select'}
      onClick={onSelect}
      onDragEnd={e => onDragEnd(e.target.x() / scale, e.target.y() / scale)}
    />
  );
}

export function ImageEditor({ initialImageSrc, artworkId, clientId, brandGuidelines, originalPrompt, fonts = [], safeZones = [], onBack }: ImageEditorProps = {}) {
  const [history, setHistory] = useState<EditorState[]>(
    initialImageSrc ? [{ imageSrc: initialImageSrc, texts: [] }] : []
  );
  const [currentIndex, setCurrentIndex] = useState(initialImageSrc ? 0 : -1);
  const currentState = currentIndex >= 0 ? history[currentIndex] : null;
  const currentImageSrc = currentState?.imageSrc || null;
  const [imageObj] = useImage(currentImageSrc || '');

  // Panel state
  const [activePanel, setActivePanel] = useState<'character' | 'elements' | 'typography' | 'editor'>('editor');
  const [characterConfig, setCharacterConfig] = useState<CharacterConfig>(DEFAULT_CHARACTER_CONFIG);
  const [canvasElements, setCanvasElements] = useState<CanvasElement[]>([]);
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [showSafeZones, setShowSafeZones] = useState(false);
  const safeZonesLayerRef = useRef<any>(null);

  // Load character image for Konva
  const [characterImageObj] = useImage(characterConfig.src || '');

  // Editor State
  const [mode, setMode] = useState<'select' | 'text' | 'ai-erase' | 'ai-replace-text' | 'ai-edit-general' | 'ai-replace-bg'>('select');
  const [texts, setTexts] = useState<TextNode[]>(currentState?.texts || []);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newBgSrc, setNewBgSrc] = useState<string | null>(null);

  // Sync texts when undo/redo changes the current index
  useEffect(() => {
    if (currentState) {
      setTexts(currentState.texts);
    }
  }, [currentIndex]);

  const pushToHistory = (newTexts: TextNode[], newImageSrc: string | null = currentImageSrc) => {
    if (!newImageSrc) return;
    const newState = { imageSrc: newImageSrc, texts: newTexts };
    setHistory(prev => [...prev.slice(0, currentIndex + 1), newState]);
    setCurrentIndex(prev => prev + 1);
  };
  
  // AI Erase Box State
  const [box, setBox] = useState<{ x: number, y: number, w: number, h: number } | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [startPos, setStartPos] = useState<{ x: number, y: number } | null>(null);
  
  // AI Generation State
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isApproving, setIsApproving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const stageRef = useRef<any>(null);
  const trRef = useRef<any>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [stageSize, setStageSize] = useState({ width: 0, height: 0, scale: 1 });

  // Update stage size based on container and image using ResizeObserver
  useEffect(() => {
    if (!imageObj || !containerRef.current) return;

    const container = containerRef.current;
    
    const updateSize = () => {
      const containerWidth = container.clientWidth - 64; // 32px padding * 2
      const containerHeight = container.clientHeight - 64;
      
      if (containerWidth <= 0 || containerHeight <= 0) return;

      const imgRatio = imageObj.width / imageObj.height;
      const containerRatio = containerWidth / containerHeight;

      let drawWidth, drawHeight;
      if (imgRatio > containerRatio) {
        drawWidth = containerWidth;
        drawHeight = containerWidth / imgRatio;
      } else {
        drawHeight = containerHeight;
        drawWidth = containerHeight * imgRatio;
      }

      setStageSize({
        width: drawWidth,
        height: drawHeight,
        scale: drawWidth / imageObj.width
      });
    };

    const observer = new ResizeObserver(() => {
      updateSize();
    });

    observer.observe(container);
    updateSize(); // Initial call
    
    return () => observer.disconnect();
  }, [imageObj]);

  // Attach transformer to selected text
  useEffect(() => {
    if (selectedId && trRef.current && stageRef.current) {
      const node = stageRef.current.findOne('#' + selectedId);
      if (node) {
        trRef.current.nodes([node]);
        trRef.current.getLayer().batchDraw();
      }
    }
  }, [selectedId, texts]);

  const handlePointerDown = (e: any) => {
    const clickedOnEmpty = e.target === e.target.getStage() || e.target.attrs.id === 'bg-image';
    
    if (mode === 'select') {
      if (clickedOnEmpty) {
        setSelectedId(null);
      }
      return;
    }

    if (mode === 'text' && clickedOnEmpty) {
      const pos = e.target.getStage().getPointerPosition();
      const scale = stageSize.scale;
      const newText: TextNode = {
        id: `text_${Date.now()}`,
        text: 'Double click to edit',
        x: pos.x / scale,
        y: pos.y / scale,
        fontSize: 48,
        fontFamily: fonts.length > 0 ? fonts[0].name : 'Inter',
        fill: '#ffffff',
        rotation: 0,
        scaleX: 1,
        scaleY: 1,
        fontStyle: 'normal',
        align: 'left'
      };
      const newTexts = [...texts, newText];
      setTexts(newTexts);
      pushToHistory(newTexts);
      setSelectedId(newText.id);
      setMode('select');
      return;
    }

    if ((mode === 'ai-erase' || mode === 'ai-replace-text') && clickedOnEmpty) {
      const pos = e.target.getStage().getPointerPosition();
      const scale = stageSize.scale;
      setIsDrawing(true);
      setStartPos({ x: pos.x / scale, y: pos.y / scale });
      setBox({ x: pos.x / scale, y: pos.y / scale, w: 0, h: 0 });
    }
  };

  const handlePointerMove = (e: any) => {
    if (!isDrawing || !startPos || (mode !== 'ai-erase' && mode !== 'ai-replace-text')) return;
    const pos = e.target.getStage().getPointerPosition();
    const scale = stageSize.scale;
    const currentX = pos.x / scale;
    const currentY = pos.y / scale;
    
    setBox({
      x: Math.min(startPos.x, currentX),
      y: Math.min(startPos.y, currentY),
      w: Math.abs(currentX - startPos.x),
      h: Math.abs(currentY - startPos.y)
    });
  };

  const handlePointerUp = () => {
    setIsDrawing(false);
  };

  const updateSelectedText = (updates: Partial<TextNode>, saveToHistory = false) => {
    const newTexts = texts.map(t => t.id === selectedId ? { ...t, ...updates } : t);
    setTexts(newTexts);
    if (saveToHistory) {
      pushToHistory(newTexts);
    }
  };

  const deleteSelectedText = () => {
    const newTexts = texts.filter(t => t.id !== selectedId);
    setTexts(newTexts);
    pushToHistory(newTexts);
    setSelectedId(null);
  };

  const handleGenerate = async () => {
    if (!imageObj || !prompt) return;
    
    setIsGenerating(true);
    setError(null);

    try {
      // Create offscreen canvas with just the background image
      const offscreenCanvas = document.createElement('canvas');
      offscreenCanvas.width = imageObj.width;
      offscreenCanvas.height = imageObj.height;
      const ctx = offscreenCanvas.getContext('2d')!;
      ctx.drawImage(imageObj, 0, 0);

      if (box && box.w > 10 && box.h > 10 && mode !== 'ai-edit-general') {
        ctx.strokeStyle = '#ff0000';
        ctx.lineWidth = Math.max(4, imageObj.width * 0.005);
        ctx.strokeRect(box.x, box.y, box.w, box.h);
      }

      const targetRatio = getClosestAspectRatio(imageObj.width, imageObj.height);
      const [tw, th] = targetRatio.split(':').map(Number);
      const tr = tw / th;
      const ir = imageObj.width / imageObj.height;
      
      let padWidth = imageObj.width;
      let padHeight = imageObj.height;
      
      if (ir > tr) {
        padHeight = imageObj.width / tr;
      } else {
        padWidth = imageObj.height * tr;
      }

      const paddedCanvas = document.createElement('canvas');
      paddedCanvas.width = padWidth;
      paddedCanvas.height = padHeight;
      const pCtx = paddedCanvas.getContext('2d')!;
      pCtx.fillStyle = '#ffffff';
      pCtx.fillRect(0, 0, padWidth, padHeight);
      
      const offsetX = (padWidth - imageObj.width) / 2;
      const offsetY = (padHeight - imageObj.height) / 2;
      pCtx.drawImage(offscreenCanvas, offsetX, offsetY);

      const base64Data = paddedCanvas.toDataURL('image/png').split(',')[1];

      const apiKey = process.env.API_KEY || process.env.GEMINI_API_KEY;
      if (!apiKey) throw new Error("API Key is missing.");

      const ai = new GoogleGenAI({ apiKey });
      
      let finalPrompt = prompt;
      
      const brandContext = brandGuidelines 
        ? `\n\nCRITICAL BRAND GUIDELINES (COLORS & STYLE):\n${brandGuidelines}\nYOU MUST STRICTLY ADHERE TO THE COLORS DEFINED IN THE BRAND GUIDELINES. DO NOT INTRODUCE OTHER COLORS. If the brand uses specific colors (e.g., yellow, black, and white), the entire composition, text, and elements MUST be restricted to those exact colors. However, you may use pure white (#FFFFFF) or pure black (#000000) for text to ensure perfect legibility and high contrast against the brand colors.` 
        : '';

      const qualityContext = `\n\nMANDATORY QUALITY REQUIREMENT: The final image MUST be ultra-realistic, photorealistic, and rendered in the highest possible quality (8k resolution, cinematic lighting, hyper-detailed textures). Maintain exceptional rendering quality, perfect lighting, and professional photography standards.`;

      if (mode === 'ai-replace-text') {
        finalPrompt = `Replace the text inside the red bounding box with the following text: "${prompt}". You must perfectly match the original typography, font style, color, 3D perspective, and lighting, OR improve it to be more attractive, bold, and editorial-quality. Make it look completely natural in the environment. Ensure perfect contrast and legibility. Remove the red bounding box.${brandContext}${qualityContext}`;
      } else if (mode === 'ai-erase') {
        if (box && box.w > 10 && box.h > 10) {
          finalPrompt = `Edit the content inside the red bounding box according to this instruction: "${prompt}". Make sure to completely remove the red bounding box in the final image and blend the background naturally.${brandContext}${qualityContext}`;
        } else {
          finalPrompt = `Edit the image according to this instruction: "${prompt}".${brandContext}${qualityContext}`;
        }
      } else if (mode === 'ai-edit-general') {
        finalPrompt = `Edit the image according to this instruction: "${prompt}". Maintain the core subject and layout, but apply the requested changes seamlessly. If adding or modifying text, ensure it uses award-winning, editorial-quality typography with perfect contrast and dynamic sizing.${brandContext}${qualityContext}`;
      } else if (mode === 'ai-replace-bg') {
        finalPrompt = `Image 1 is the original image. Image 2 is the new background. Extract the main subject from Image 1 and composite it seamlessly onto Image 2. Adjust lighting and shadows to make it look natural. ${prompt ? `Additional instructions: ${prompt}` : ''}${brandContext}${qualityContext}`;
      } else {
        finalPrompt = `Edit the image according to this instruction: "${prompt}".${brandContext}${qualityContext}`;
      }

      const parts: any[] = [
        { inlineData: { data: base64Data, mimeType: 'image/png' } }
      ];

      if (mode === 'ai-replace-bg' && newBgSrc) {
        const bgBase64 = newBgSrc.split(',')[1];
        if (bgBase64) {
          parts.push({ inlineData: { data: bgBase64, mimeType: 'image/png' } });
        }
      }

      parts.push({ text: finalPrompt });

      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-image-preview',
        contents: {
          parts: parts,
        },
        config: {
          imageConfig: { aspectRatio: targetRatio, imageSize: "2K" }
        },
      });

      let outputImageUrl = null;
      for (const part of response.candidates?.[0]?.content?.parts || []) {
        if (part.inlineData) {
          outputImageUrl = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
          break;
        }
      }

      if (outputImageUrl) {
        const resultImg = new Image();
        resultImg.onload = () => {
          const cropCanvas = document.createElement('canvas');
          cropCanvas.width = imageObj.width;
          cropCanvas.height = imageObj.height;
          const cCtx = cropCanvas.getContext('2d')!;
          
          const scale = resultImg.width / padWidth;
          
          cCtx.drawImage(
            resultImg,
            offsetX * scale, offsetY * scale, imageObj.width * scale, imageObj.height * scale,
            0, 0, imageObj.width, imageObj.height
          );
          
          const newImage = cropCanvas.toDataURL('image/png');
          pushToHistory(texts, newImage);
          setBox(null);
          setPrompt('');
          setNewBgSrc(null);
          setMode('select');
          setIsGenerating(false);
          setSuccessMessage(null);
        };
        resultImg.src = outputImageUrl;
      } else {
        throw new Error("No image returned from the model.");
      }

    } catch (err: any) {
      console.error(err);
      if (err.message?.includes("Requested entity was not found")) {
        setError("API Key error. Please refresh and select your API key again.");
      } else {
        setError(err.message || "Failed to generate image.");
      }
      setIsGenerating(false);
    }
  };

  const handleApproveAndLearn = async () => {
    if (!stageRef.current || !auth.currentUser) return;
    setIsApproving(true);
    setError(null);
    setSuccessMessage(null);

    try {
      // Deselect before export to hide transformer
      setSelectedId(null);
      // Wait for re-render
      await new Promise(resolve => setTimeout(resolve, 50));

      // Hide safe zones overlay before export
      safeZonesLayerRef.current?.hide();

      // Export the full canvas including text at the EXACT original resolution
      const exportPixelRatio = imageObj ? imageObj.width / stageSize.width : 1;
      const finalImageSrc = stageRef.current.toDataURL({ pixelRatio: exportPixelRatio, mimeType: 'image/png' });

      // Restore safe zones overlay
      if (showSafeZones) safeZonesLayerRef.current?.show();

      const apiKey = process.env.API_KEY || process.env.GEMINI_API_KEY;
      if (!apiKey) throw new Error("API Key is missing.");
      const ai = new GoogleGenAI({ apiKey });

      const base64Data = finalImageSrc.split(',')[1];
      const analysisPrompt = `
Analyze this highly successful, approved brand image. 
Original Generation Prompt: "${originalPrompt || 'N/A'}"

Extract 3-5 key "learning insights" that make this image successful. Focus on:
- Composition and layout
- Color harmony and lighting
- Integration of brand elements
- Overall aesthetic quality

Provide the insights as a concise, bulleted list. These insights will be used to improve future image generations for this brand.
      `.trim();

      const response = await ai.models.generateContent({
        model: 'gemini-3.1-pro-preview',
        contents: {
          parts: [
            { inlineData: { data: base64Data, mimeType: 'image/jpeg' } },
            { text: analysisPrompt }
          ]
        },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH }
        }
      });

      const insightText = response.text || "Insight extracted successfully.";

      try {
        await addDoc(collection(db, 'learning_insights'), {
          userId: auth.currentUser.uid,
          clientId: clientId || null,
          insight: insightText,
          createdAt: new Date().toISOString()
        });
      } catch (firestoreError) {
        handleFirestoreError(firestoreError, OperationType.CREATE, 'learning_insights');
      }

      if (artworkId) {
        try {
          const compressedImageSrc = await compressBase64Image(finalImageSrc, 1024, 0.8);
          await updateDoc(doc(db, 'artworks', artworkId), {
            status: 'approved',
            imageUrl: compressedImageSrc 
          });
        } catch (firestoreError) {
          handleFirestoreError(firestoreError, OperationType.UPDATE, `artworks/${artworkId}`);
        }
      }

      setSuccessMessage("Image approved! Learning insights extracted and saved.");
    } catch (err: any) {
      console.error(err);
      setError(err.message || "Failed to approve and learn.");
    } finally {
      setIsApproving(false);
    }
  };

  const handleDownload = () => {
    if (!stageRef.current) return;
    setSelectedId(null);
    safeZonesLayerRef.current?.hide();
    setTimeout(() => {
      const exportPixelRatio = imageObj ? imageObj.width / stageSize.width : 1;
      const uri = stageRef.current.toDataURL({ pixelRatio: exportPixelRatio, mimeType: 'image/png' });
      const link = document.createElement('a');
      link.download = 'edited-image.png';
      link.href = uri;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      if (showSafeZones) safeZonesLayerRef.current?.show();
    }, 50);
  };

  // Canvas element helpers
  const addCanvasElement = (el: CanvasElement) => {
    setCanvasElements(prev => [...prev, el]);
    setSelectedElementId(el.id);
  };

  const updateCanvasElement = (id: string, updates: Partial<CanvasElement>) => {
    setCanvasElements(prev => prev.map(el => el.id === id ? { ...el, ...updates } : el));
  };

  const deleteCanvasElement = (id: string) => {
    setCanvasElements(prev => prev.filter(el => el.id !== id));
    if (selectedElementId === id) setSelectedElementId(null);
  };

  const saveElementPreset = () => {
    const clientKey = clientId ? `lumina_element_presets_${clientId}` : 'lumina_element_presets_default';
    const presetName = `Preset ${Date.now()}`;
    const existing = JSON.parse(localStorage.getItem(clientKey) || '[]');
    existing.push({ id: String(Date.now()), name: presetName, elements: canvasElements, createdAt: Date.now() });
    localStorage.setItem(clientKey, JSON.stringify(existing));
  };

  // Apply text zone template
  const applyZoneTemplate = (zones: Array<{ x: number; y: number; w: number; h: number }>, sz: { width: number; height: number }) => {
    if (texts.length === 0) return;
    const canvasW = sz.width / stageSize.scale;
    const canvasH = sz.height / stageSize.scale;
    const newTexts = texts.map((t, i) => {
      const zone = zones[i % zones.length];
      return {
        ...t,
        x: canvasW * zone.x / 100,
        y: canvasH * zone.y / 100
      };
    });
    setTexts(newTexts);
    pushToHistory(newTexts);
  };

  // Apply font to all text nodes
  const applyFontToAll = (updates: Partial<typeof texts[0]>) => {
    const newTexts = texts.map(t => ({ ...t, ...updates }));
    setTexts(newTexts);
    pushToHistory(newTexts);
  };

  const selectedTextNode = texts.find(t => t.id === selectedId);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col font-sans">
      <header className="border-b border-zinc-800 bg-zinc-900/50 p-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          {onBack && (
            <button onClick={onBack} className="p-2 hover:bg-zinc-800 rounded-lg text-zinc-400 hover:text-white transition-colors">
              <ArrowLeft className="w-5 h-5" />
            </button>
          )}
          <div className="w-10 h-10 bg-indigo-500 rounded-xl flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <Type className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Real-time Editor</h1>
            <p className="text-xs text-zinc-400">Add text or use AI Magic Erase</p>
          </div>
        </div>
        {currentImageSrc && (
          <div className="flex items-center gap-2">
            <button
              onClick={() => {
                setCurrentIndex(i => i - 1);
                setBox(null);
              }}
              disabled={currentIndex <= 0}
              className="p-2 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-zinc-400 rounded-lg transition-colors"
              title="Undo Background Edit"
            >
              <Undo2 className="w-5 h-5" />
            </button>
            <button
              onClick={() => {
                setCurrentIndex(i => i + 1);
                setBox(null);
              }}
              disabled={currentIndex >= history.length - 1}
              className="p-2 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 disabled:opacity-50 disabled:hover:bg-transparent disabled:hover:text-zinc-400 rounded-lg transition-colors"
              title="Redo Background Edit"
            >
              <Redo2 className="w-5 h-5" />
            </button>
          </div>
        )}
      </header>

      <main className="flex-1 flex flex-col md:flex-row overflow-hidden">
        {/* Left Toolbar */}
        <div className="w-16 bg-zinc-900 border-r border-zinc-800 flex flex-col items-center py-4 gap-4 z-10">
          <button
            onClick={() => setMode('select')}
            className={`p-3 rounded-xl transition-colors ${mode === 'select' ? 'bg-indigo-500/20 text-indigo-400' : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'}`}
            title="Select & Move"
          >
            <MousePointer2 className="w-5 h-5" />
          </button>
          <button
            onClick={() => setMode('text')}
            className={`p-3 rounded-xl transition-colors ${mode === 'text' ? 'bg-indigo-500/20 text-indigo-400' : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'}`}
            title="Add Text"
          >
            <Type className="w-5 h-5" />
          </button>
          <button
            onClick={() => {
              setMode('ai-edit-general');
              setSelectedId(null);
            }}
            className={`p-3 rounded-xl transition-colors ${mode === 'ai-edit-general' ? 'bg-indigo-500/20 text-indigo-400' : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'}`}
            title="General Image Edit"
          >
            <Sparkles className="w-5 h-5" />
          </button>
          <button
            onClick={() => {
              setMode('ai-replace-text');
              setSelectedId(null);
            }}
            className={`p-3 rounded-xl transition-colors ${mode === 'ai-replace-text' ? 'bg-indigo-500/20 text-indigo-400' : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'}`}
            title="AI Replace Image Text"
          >
            <FileEdit className="w-5 h-5" />
          </button>
          <button
            onClick={() => {
              setMode('ai-erase');
              setSelectedId(null);
            }}
            className={`p-3 rounded-xl transition-colors ${mode === 'ai-erase' ? 'bg-indigo-500/20 text-indigo-400' : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'}`}
            title="AI Magic Erase"
          >
            <Crop className="w-5 h-5" />
          </button>
          <button
            onClick={() => {
              setMode('ai-replace-bg');
              setSelectedId(null);
            }}
            className={`p-3 rounded-xl transition-colors ${mode === 'ai-replace-bg' ? 'bg-indigo-500/20 text-indigo-400' : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'}`}
            title="AI Replace Background"
          >
            <ImagePlus className="w-5 h-5" />
          </button>
          {safeZones.length > 0 && (
            <button
              onClick={() => setShowSafeZones(v => !v)}
              className={`p-3 rounded-xl transition-colors ${showSafeZones ? 'bg-emerald-500/20 text-emerald-400' : 'text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100'}`}
              title="Zonas seguras"
            >
              <Shield className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Center: Canvas Area */}
        <div className="flex-1 bg-zinc-950 relative flex items-center justify-center p-4 md:p-8 overflow-hidden" ref={containerRef}>
          {!currentImageSrc ? (
            <div className="w-full max-w-xl">
              <label className="flex flex-col items-center justify-center w-full h-80 border-2 border-zinc-800 border-dashed rounded-3xl cursor-pointer bg-zinc-900/30 hover:bg-zinc-900/80 transition-all group">
                <div className="flex flex-col items-center justify-center pt-5 pb-6">
                  <div className="w-20 h-20 bg-zinc-800 group-hover:bg-indigo-500/20 rounded-full flex items-center justify-center mb-6 transition-colors">
                    <Upload className="w-10 h-10 text-zinc-400 group-hover:text-indigo-400 transition-colors" />
                  </div>
                  <p className="mb-2 text-lg text-zinc-300"><span className="font-semibold text-indigo-400">Click to upload</span> or drag and drop</p>
                </div>
                <input type="file" className="hidden" accept="image/*" onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    const reader = new FileReader();
                    reader.onload = (event) => {
                      setHistory([{ imageSrc: event.target?.result as string, texts: [] }]);
                      setCurrentIndex(0);
                    };
                    reader.readAsDataURL(file);
                  }
                }} />
              </label>
            </div>
          ) : (
            <div className="relative flex items-center justify-center bg-zinc-900/50 rounded-2xl border border-zinc-800/50 overflow-hidden shadow-2xl">
              {imageObj && stageSize.width > 0 && (
                <Stage
                  ref={stageRef}
                  width={stageSize.width}
                  height={stageSize.height}
                  onMouseDown={handlePointerDown}
                  onMouseMove={handlePointerMove}
                  onMouseUp={handlePointerUp}
                  onTouchStart={handlePointerDown}
                  onTouchMove={handlePointerMove}
                  onTouchEnd={handlePointerUp}
                  className={mode === 'text' ? 'cursor-text' : (mode === 'ai-erase' || mode === 'ai-replace-text') ? 'cursor-crosshair' : 'cursor-default'}
                >
                  {/* Background character layer */}
                  {characterConfig.src && characterImageObj && characterConfig.layer === 'background' && (
                    <Layer>
                      <KonvaImage
                        image={characterImageObj}
                        x={(characterConfig.xPct / 100) * stageSize.width - (characterImageObj.width * stageSize.scale * characterConfig.scale) / 2}
                        y={(characterConfig.yPct / 100) * stageSize.height - (characterImageObj.height * stageSize.scale * characterConfig.scale) / 2}
                        width={characterImageObj.width * stageSize.scale * characterConfig.scale}
                        height={characterImageObj.height * stageSize.scale * characterConfig.scale}
                        opacity={characterConfig.opacity}
                        scaleX={characterConfig.flipH ? -1 : 1}
                      />
                    </Layer>
                  )}
                  <Layer>
                    <KonvaImage
                      id="bg-image"
                      image={imageObj}
                      width={stageSize.width}
                      height={stageSize.height}
                    />
                    
                    {/* AI Erase Box */}
                    {(mode === 'ai-erase' || mode === 'ai-replace-text') && box && (
                      <Rect
                        x={box.x * stageSize.scale}
                        y={box.y * stageSize.scale}
                        width={box.w * stageSize.scale}
                        height={box.h * stageSize.scale}
                        stroke="#ef4444"
                        strokeWidth={2}
                        dash={[6, 6]}
                        fill="rgba(239, 68, 68, 0.2)"
                      />
                    )}

                    {/* Text Nodes */}
                    {texts.map((text) => (
                      <Text
                        key={text.id}
                        id={text.id}
                        text={text.text}
                        x={text.x * stageSize.scale}
                        y={text.y * stageSize.scale}
                        fontSize={text.fontSize * stageSize.scale}
                        fontFamily={text.fontFamily}
                        fontStyle={text.fontStyle || 'normal'}
                        align={text.align || 'left'}
                        fill={text.fill}
                        rotation={text.rotation}
                        scaleX={text.scaleX}
                        scaleY={text.scaleY}
                        shadowColor={text.shadowColor}
                        shadowBlur={text.shadowBlur}
                        shadowOffsetX={text.shadowOffsetX}
                        shadowOffsetY={text.shadowOffsetY}
                        stroke={text.stroke}
                        strokeWidth={text.strokeWidth}
                        fillLinearGradientStartPoint={text.fillLinearGradientStartPoint}
                        fillLinearGradientEndPoint={text.fillLinearGradientEndPoint}
                        fillLinearGradientColorStops={text.fillLinearGradientColorStops}
                        fillPriority={text.fillPriority || 'color'}
                        draggable={mode === 'select'}
                        onClick={() => {
                          if (mode === 'select') setSelectedId(text.id);
                        }}
                        onTap={() => {
                          if (mode === 'select') setSelectedId(text.id);
                        }}
                        onDragEnd={(e) => {
                          const node = e.target;
                          updateSelectedText({
                            x: node.x() / stageSize.scale,
                            y: node.y() / stageSize.scale
                          }, true);
                        }}
                        onTransformEnd={(e) => {
                          const node = e.target;
                          updateSelectedText({
                            x: node.x() / stageSize.scale,
                            y: node.y() / stageSize.scale,
                            rotation: node.rotation(),
                            scaleX: node.scaleX(),
                            scaleY: node.scaleY()
                          }, true);
                        }}
                      />
                    ))}
                    
                    {selectedId && mode === 'select' && (
                      <Transformer
                        ref={trRef}
                        boundBoxFunc={(oldBox, newBox) => {
                          if (newBox.width < 5 || newBox.height < 5) return oldBox;
                          return newBox;
                        }}
                      />
                    )}
                  </Layer>

                  {/* Canvas Elements Layer */}
                  <Layer>
                    {canvasElements.map(el => {
                      const s = stageSize.scale;
                      if (el.type === 'rect') {
                        return (
                          <Rect
                            key={el.id}
                            x={el.x * s} y={el.y * s}
                            width={el.width * s} height={el.height * s}
                            fill={el.fill} stroke={el.stroke} strokeWidth={(el.strokeWidth || 0) * s}
                            opacity={el.opacity ?? 1} cornerRadius={(el.cornerRadius || 0) * s}
                            rotation={el.rotation || 0}
                            draggable={mode === 'select'}
                            onClick={() => setSelectedElementId(el.id)}
                            onDragEnd={e => updateCanvasElement(el.id, { x: e.target.x() / s, y: e.target.y() / s })}
                          />
                        );
                      }
                      if (el.type === 'circle') {
                        return (
                          <Circle
                            key={el.id}
                            x={(el.x + el.width / 2) * s} y={(el.y + el.height / 2) * s}
                            radius={(el.width / 2) * s}
                            fill={el.fill} stroke={el.stroke} strokeWidth={(el.strokeWidth || 0) * s}
                            opacity={el.opacity ?? 1}
                            draggable={mode === 'select'}
                            onClick={() => setSelectedElementId(el.id)}
                            onDragEnd={e => updateCanvasElement(el.id, { x: e.target.x() / s - el.width / 2, y: e.target.y() / s - el.height / 2 })}
                          />
                        );
                      }
                      if (el.type === 'line') {
                        return (
                          <Line
                            key={el.id}
                            points={[el.x * s, el.y * s, (el.x + el.width) * s, el.y * s]}
                            stroke={el.stroke || '#fff'} strokeWidth={(el.strokeWidth || 2) * s}
                            opacity={el.opacity ?? 1}
                            draggable={mode === 'select'}
                            onClick={() => setSelectedElementId(el.id)}
                          />
                        );
                      }
                      if (el.type === 'image' && el.src) {
                        return <WatermarkImage key={el.id} el={el} scale={s} mode={mode} onSelect={() => setSelectedElementId(el.id)} onDragEnd={(x, y) => updateCanvasElement(el.id, { x, y })} />;
                      }
                      return null;
                    })}
                  </Layer>

                  {/* Foreground character layer */}
                  {characterConfig.src && characterImageObj && characterConfig.layer === 'foreground' && (
                    <Layer>
                      <KonvaImage
                        image={characterImageObj}
                        x={(characterConfig.xPct / 100) * stageSize.width - (characterImageObj.width * stageSize.scale * characterConfig.scale) / 2}
                        y={(characterConfig.yPct / 100) * stageSize.height - (characterImageObj.height * stageSize.scale * characterConfig.scale) / 2}
                        width={characterImageObj.width * stageSize.scale * characterConfig.scale}
                        height={characterImageObj.height * stageSize.scale * characterConfig.scale}
                        opacity={characterConfig.opacity}
                        scaleX={characterConfig.flipH ? -1 : 1}
                        draggable={mode === 'select'}
                        onDragEnd={e => {
                          const xPct = (e.target.x() + (characterImageObj.width * stageSize.scale * characterConfig.scale) / 2) / stageSize.width * 100;
                          const yPct = (e.target.y() + (characterImageObj.height * stageSize.scale * characterConfig.scale) / 2) / stageSize.height * 100;
                          setCharacterConfig(prev => ({ ...prev, xPct: Math.max(0, Math.min(100, xPct)), yPct: Math.max(0, Math.min(100, yPct)) }));
                        }}
                      />
                    </Layer>
                  )}

                  {/* Safe zones overlay layer — non-destructive, hidden during export */}
                  {safeZones.length > 0 && (
                    <Layer ref={safeZonesLayerRef} listening={false} visible={showSafeZones}>
                      {safeZones.map((zone, i) => (
                        <Rect
                          key={i}
                          x={(zone.x / 100) * stageSize.width}
                          y={(zone.y / 100) * stageSize.height}
                          width={(zone.w / 100) * stageSize.width}
                          height={(zone.h / 100) * stageSize.height}
                          fill={zone.color}
                          stroke="rgba(99,102,241,0.6)"
                          strokeWidth={1}
                          dash={[4, 4]}
                        />
                      ))}
                    </Layer>
                  )}
                </Stage>
              )}
            </div>
          )}
        </div>

        {/* Right Sidebar: Properties & Actions */}
        {currentImageSrc && (
          <div className="w-full md:w-[320px] bg-zinc-900 border-l border-zinc-800 flex flex-col shadow-2xl z-10">
            {/* Panel tab nav */}
            <div className="flex border-b border-zinc-800 bg-zinc-900/80">
              {([
                { id: 'character', icon: <User className="w-4 h-4" />, label: 'Personagem' },
                { id: 'elements', icon: <Layers className="w-4 h-4" />, label: 'Elementos' },
                { id: 'typography', icon: <Type className="w-4 h-4" />, label: 'Tipografia' },
                { id: 'editor', icon: <Sparkles className="w-4 h-4" />, label: 'Editor IA' },
              ] as const).map(tab => (
                <button
                  key={tab.id}
                  onClick={() => setActivePanel(tab.id)}
                  className={`flex-1 flex flex-col items-center gap-0.5 py-2.5 text-xs transition-colors border-b-2 ${
                    activePanel === tab.id
                      ? 'border-indigo-500 text-indigo-400 bg-indigo-500/5'
                      : 'border-transparent text-zinc-500 hover:text-zinc-300'
                  }`}
                  title={tab.label}
                >
                  {tab.icon}
                  <span className="hidden md:inline">{tab.label}</span>
                </button>
              ))}
            </div>

            {/* New Panels */}
            {activePanel === 'character' && (
              <div className="flex-1 overflow-y-auto">
                <CharacterPanel
                  config={characterConfig}
                  clientId={clientId}
                  onChange={setCharacterConfig}
                />
              </div>
            )}
            {activePanel === 'elements' && (
              <div className="flex-1 overflow-y-auto">
                <ElementsPanel
                  elements={canvasElements}
                  selectedElementId={selectedElementId}
                  clientLogoSrc={fonts.length > 0 ? undefined : undefined}
                  stageSize={stageSize}
                  onAddElement={addCanvasElement}
                  onUpdateElement={updateCanvasElement}
                  onDeleteElement={deleteCanvasElement}
                  onSavePreset={saveElementPreset}
                />
              </div>
            )}
            {activePanel === 'typography' && (
              <div className="flex-1 overflow-y-auto">
                <TypographyPanel
                  texts={texts}
                  selectedId={selectedId}
                  stageSize={stageSize}
                  onUpdateSelected={updateSelectedText}
                  onApplyToAll={applyFontToAll}
                  onApplyZoneTemplate={applyZoneTemplate}
                />
              </div>
            )}

            {activePanel === 'editor' && (
            <div className="p-6 flex-1 overflow-y-auto">
              
              {/* Text Properties Panel */}
              {mode === 'select' && selectedTextNode ? (
                <div>
                  <h2 className="text-lg font-semibold mb-6 flex items-center gap-2">
                    <Type className="w-5 h-5 text-indigo-400" />
                    Text Properties
                  </h2>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-zinc-300 mb-2">Content</label>
                      <textarea
                        value={selectedTextNode.text}
                        onChange={(e) => updateSelectedText({ text: e.target.value })}
                        onBlur={() => pushToHistory(texts)}
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-zinc-100 focus:outline-none focus:border-indigo-500/50 resize-y"
                        rows={3}
                      />
                    </div>
                    
                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-sm font-medium text-zinc-300 mb-2">Font Family</label>
                        <select
                          value={selectedTextNode.fontFamily}
                          onChange={(e) => updateSelectedText({ fontFamily: e.target.value }, true)}
                          className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-2.5 text-zinc-100 focus:outline-none focus:border-indigo-500/50"
                        >
                          <option value="Inter">Inter</option>
                          <option value="Arial">Arial</option>
                          <option value="Times New Roman">Times New Roman</option>
                          <option value="Courier New">Courier New</option>
                          {fonts.map(f => (
                            <option key={f.name} value={f.name}>{f.name}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-sm font-medium text-zinc-300 mb-2">Color</label>
                        <div className="flex items-center gap-3 bg-zinc-950 border border-zinc-800 rounded-xl p-1.5 pr-3">
                          <input
                            type="color"
                            value={selectedTextNode.fill}
                            onChange={(e) => updateSelectedText({ fill: e.target.value })}
                            onBlur={() => pushToHistory(texts)}
                            className="w-8 h-8 rounded cursor-pointer bg-transparent border-0 p-0"
                          />
                          <span className="text-sm text-zinc-400 uppercase flex-1 text-center">{selectedTextNode.fill}</span>
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-zinc-300 mb-2">Style & Alignment</label>
                      <div className="flex items-center gap-2 bg-zinc-950 border border-zinc-800 rounded-xl p-1">
                        <button
                          onClick={() => {
                            const isBold = selectedTextNode.fontStyle?.includes('bold');
                            const isItalic = selectedTextNode.fontStyle?.includes('italic');
                            const newStyle = `${isItalic ? 'italic ' : ''}${isBold ? 'normal' : 'bold'}`.trim();
                            updateSelectedText({ fontStyle: newStyle || 'normal' }, true);
                          }}
                          className={`p-2 rounded-lg flex-1 flex justify-center transition-colors ${selectedTextNode.fontStyle?.includes('bold') ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'}`}
                        >
                          <Bold className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => {
                            const isBold = selectedTextNode.fontStyle?.includes('bold');
                            const isItalic = selectedTextNode.fontStyle?.includes('italic');
                            const newStyle = `${isItalic ? 'normal' : 'italic'} ${isBold ? 'bold' : ''}`.trim();
                            updateSelectedText({ fontStyle: newStyle || 'normal' }, true);
                          }}
                          className={`p-2 rounded-lg flex-1 flex justify-center transition-colors ${selectedTextNode.fontStyle?.includes('italic') ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'}`}
                        >
                          <Italic className="w-4 h-4" />
                        </button>
                        <div className="w-px h-6 bg-zinc-800 mx-1" />
                        <button
                          onClick={() => updateSelectedText({ align: 'left' }, true)}
                          className={`p-2 rounded-lg flex-1 flex justify-center transition-colors ${selectedTextNode.align === 'left' || !selectedTextNode.align ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'}`}
                        >
                          <AlignLeft className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => updateSelectedText({ align: 'center' }, true)}
                          className={`p-2 rounded-lg flex-1 flex justify-center transition-colors ${selectedTextNode.align === 'center' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'}`}
                        >
                          <AlignCenter className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => updateSelectedText({ align: 'right' }, true)}
                          className={`p-2 rounded-lg flex-1 flex justify-center transition-colors ${selectedTextNode.align === 'right' ? 'bg-zinc-800 text-white' : 'text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/50'}`}
                        >
                          <AlignRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-sm font-medium text-zinc-300 mb-2 mt-4">Text Effects</label>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          onClick={() => updateSelectedText({ shadowColor: undefined, shadowBlur: undefined, shadowOffsetX: undefined, shadowOffsetY: undefined, stroke: undefined, strokeWidth: undefined, fillPriority: 'color' }, true)}
                          className="px-3 py-2 text-xs font-medium bg-zinc-900 border border-zinc-800 rounded-lg text-zinc-300 hover:bg-zinc-800 transition-colors"
                        >
                          None
                        </button>
                        <button
                          onClick={() => updateSelectedText({ shadowColor: '#00ffff', shadowBlur: 20, shadowOffsetX: 0, shadowOffsetY: 0, stroke: undefined, strokeWidth: undefined, fillPriority: 'color' }, true)}
                          className="px-3 py-2 text-xs font-medium bg-zinc-900 border border-zinc-800 rounded-lg text-cyan-400 hover:bg-zinc-800 transition-colors"
                          style={{ textShadow: '0 0 10px #00ffff' }}
                        >
                          Neon Glow
                        </button>
                        <button
                          onClick={() => updateSelectedText({ shadowColor: '#000000', shadowBlur: 0, shadowOffsetX: 4, shadowOffsetY: 4, stroke: '#000000', strokeWidth: 1, fillPriority: 'color' }, true)}
                          className="px-3 py-2 text-xs font-medium bg-zinc-900 border border-zinc-800 rounded-lg text-zinc-100 hover:bg-zinc-800 transition-colors"
                          style={{ textShadow: '2px 2px 0 #000' }}
                        >
                          3D Extrude
                        </button>
                        <button
                          onClick={() => updateSelectedText({ shadowColor: 'rgba(0,0,0,0.5)', shadowBlur: 10, shadowOffsetX: 0, shadowOffsetY: 4, stroke: '#ffffff', strokeWidth: 2, fillPriority: 'color' }, true)}
                          className="px-3 py-2 text-xs font-medium bg-zinc-900 border border-zinc-800 rounded-lg text-zinc-100 hover:bg-zinc-800 transition-colors"
                        >
                          Outline + Drop
                        </button>
                        <button
                          onClick={() => updateSelectedText({ 
                            shadowColor: 'rgba(0,0,0,0.5)', shadowBlur: 10, shadowOffsetX: 0, shadowOffsetY: 4, stroke: '#b8860b', strokeWidth: 1,
                            fillPriority: 'linear-gradient',
                            fillLinearGradientStartPoint: { x: 0, y: -50 },
                            fillLinearGradientEndPoint: { x: 0, y: 50 },
                            fillLinearGradientColorStops: [0, '#ffd700', 0.5, '#b8860b', 1, '#ffd700']
                          }, true)}
                          className="px-3 py-2 text-xs font-medium bg-zinc-900 border border-zinc-800 rounded-lg text-yellow-500 hover:bg-zinc-800 transition-colors col-span-2"
                          style={{ background: 'linear-gradient(to bottom, #27272a, #18181b)' }}
                        >
                          Metallic Gold
                        </button>
                        <button
                          onClick={() => updateSelectedText({ 
                            shadowColor: '#000000', shadowBlur: 0, shadowOffsetX: 6, shadowOffsetY: 6, stroke: '#000000', strokeWidth: 2,
                            fillPriority: 'color', fill: '#fbbf24'
                          }, true)}
                          className="px-3 py-2 text-xs font-bold bg-zinc-900 border border-zinc-800 rounded-lg text-amber-400 hover:bg-zinc-800 transition-colors col-span-2 uppercase tracking-wider"
                          style={{ textShadow: '3px 3px 0 #000' }}
                        >
                          Power Fitness
                        </button>
                      </div>
                    </div>

                    <button
                      onClick={deleteSelectedText}
                      className="w-full py-2.5 mt-4 bg-red-500/10 hover:bg-red-500/20 text-red-400 rounded-xl font-medium transition-colors flex items-center justify-center gap-2"
                    >
                      <Trash2 className="w-4 h-4" /> Delete Text
                    </button>
                  </div>
                </div>
              ) : mode === 'ai-edit-general' ? (
                /* AI General Edit Panel */
                <div>
                  <h2 className="text-lg font-semibold mb-6 flex items-center gap-2">
                    <Sparkles className="w-5 h-5 text-indigo-400" />
                    General Image Edit
                  </h2>
                  <p className="text-sm text-zinc-400 mb-6">
                    Describe how you want to change the overall image. The AI will apply these changes to the entire artwork.
                  </p>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-zinc-300 mb-2">Instructions</label>
                      <textarea
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        placeholder="e.g. 'Add shadows to the sides and shrink the logo'"
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-zinc-100 focus:outline-none focus:border-indigo-500/50 resize-y h-32"
                      />
                    </div>
                    <button
                      onClick={handleGenerate}
                      disabled={isGenerating || !prompt}
                      className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-zinc-800 disabled:text-zinc-500 text-white rounded-xl font-medium transition-all flex items-center justify-center gap-2"
                    >
                      {isGenerating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                      Apply Edit
                    </button>
                  </div>
                </div>
              ) : mode === 'ai-replace-bg' ? (
                /* AI Replace Background Panel */
                <div>
                  <h2 className="text-lg font-semibold mb-6 flex items-center gap-2">
                    <ImagePlus className="w-5 h-5 text-indigo-400" />
                    Replace Background
                  </h2>
                  <p className="text-sm text-zinc-400 mb-6">
                    Upload a new background image. The AI will extract the main subject from your current artwork and place it seamlessly onto the new background.
                  </p>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-zinc-300 mb-2">New Background Image</label>
                      <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-zinc-800 border-dashed rounded-xl cursor-pointer bg-zinc-950 hover:bg-zinc-900 transition-all relative overflow-hidden">
                        {newBgSrc ? (
                          <img src={newBgSrc} alt="New Background" className="w-full h-full object-cover opacity-50" />
                        ) : (
                          <div className="flex flex-col items-center justify-center pt-5 pb-6">
                            <Upload className="w-6 h-6 text-zinc-400 mb-2" />
                            <p className="text-xs text-zinc-400">Click to upload background</p>
                          </div>
                        )}
                        <input type="file" className="hidden" accept="image/*" onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            const reader = new FileReader();
                            reader.onload = (event) => {
                              setNewBgSrc(event.target?.result as string);
                            };
                            reader.readAsDataURL(file);
                          }
                        }} />
                      </label>
                    </div>
                    <div>
                      <label className="block text-sm font-medium text-zinc-300 mb-2">Additional Instructions (Optional)</label>
                      <textarea
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        placeholder="e.g. 'Make the lighting match the sunset background'"
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-zinc-100 focus:outline-none focus:border-indigo-500/50 resize-y h-24"
                      />
                    </div>
                    <button
                      onClick={handleGenerate}
                      disabled={isGenerating || !newBgSrc}
                      className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-zinc-800 disabled:text-zinc-500 text-white rounded-xl font-medium transition-all flex items-center justify-center gap-2"
                    >
                      {isGenerating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
                      Replace Background
                    </button>
                  </div>
                </div>
              ) : mode === 'ai-replace-text' ? (
                /* AI Replace Text Panel */
                <div>
                  <h2 className="text-lg font-semibold mb-6 flex items-center gap-2">
                    <FileEdit className="w-5 h-5 text-indigo-400" />
                    Replace Image Text
                  </h2>
                  <p className="text-sm text-zinc-400 mb-6">
                    Draw a red box over text <strong className="text-zinc-200">already in the image</strong>, then type the new text below. The AI will replace it while keeping the original style, font, and lighting.
                  </p>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-zinc-300 mb-2">New Text</label>
                      <textarea
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        placeholder="e.g. '50% OFF'"
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-zinc-100 focus:outline-none focus:border-indigo-500/50 resize-y h-24"
                      />
                    </div>
                    <button
                      onClick={handleGenerate}
                      disabled={isGenerating || !prompt || !box}
                      className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-zinc-800 disabled:text-zinc-500 text-white rounded-xl font-medium transition-all flex items-center justify-center gap-2"
                    >
                      {isGenerating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                      Replace Text
                    </button>
                  </div>
                </div>
              ) : mode === 'ai-erase' ? (
                /* AI Erase Panel */
                <div>
                  <h2 className="text-lg font-semibold mb-6 flex items-center gap-2">
                    <Wand2 className="w-5 h-5 text-indigo-400" />
                    AI Magic Erase
                  </h2>
                  <p className="text-sm text-zinc-400 mb-6">
                    Draw a red box over bad AI text or unwanted objects, then describe what to do.
                  </p>
                  <div className="space-y-4">
                    <div>
                      <label className="block text-sm font-medium text-zinc-300 mb-2">Instructions</label>
                      <textarea
                        value={prompt}
                        onChange={(e) => setPrompt(e.target.value)}
                        placeholder="e.g. 'Remove the text completely and blend the background'"
                        className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3 text-zinc-100 focus:outline-none focus:border-indigo-500/50 resize-y h-32"
                      />
                    </div>
                    <button
                      onClick={() => setPrompt("Remove the text or object inside the red bounding box completely. Fill the area seamlessly with the surrounding background texture and color. Do not add any new objects or text.")}
                      className="text-xs text-indigo-400 hover:text-indigo-300 underline"
                    >
                      Use default erase prompt
                    </button>
                    <button
                      onClick={handleGenerate}
                      disabled={isGenerating || !prompt || !box}
                      className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 disabled:bg-zinc-800 disabled:text-zinc-500 text-white rounded-xl font-medium transition-all flex items-center justify-center gap-2"
                    >
                      {isGenerating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Wand2 className="w-4 h-4" />}
                      Generate Edit
                    </button>
                  </div>
                </div>
              ) : (
                /* Default Panel */
                <div className="text-center text-zinc-500 mt-10">
                  <MousePointer2 className="w-12 h-12 mx-auto mb-4 opacity-20" />
                  <p className="text-sm">Select a tool from the left sidebar to start editing.</p>
                  <div className="mt-6 space-y-3 text-left">
                    <p className="text-xs bg-zinc-950 p-3 rounded-lg border border-zinc-800">
                      <strong className="text-indigo-400 block mb-1">General Edit:</strong> 
                      Use the <Sparkles className="w-3 h-3 inline" /> tool to apply global changes like adding shadows or adjusting lighting.
                    </p>
                    <p className="text-xs bg-zinc-950 p-3 rounded-lg border border-zinc-800">
                      <strong className="text-indigo-400 block mb-1">Replace Image Text:</strong> 
                      Use the <FileEdit className="w-3 h-3 inline" /> tool to draw a box over text in the image and have AI replace it seamlessly.
                    </p>
                    <p className="text-xs bg-zinc-950 p-3 rounded-lg border border-zinc-800">
                      <strong className="text-indigo-400 block mb-1">Add New Text:</strong> 
                      Use the <Type className="w-3 h-3 inline" /> tool to add completely new, editable text layers on top of the image.
                    </p>
                  </div>
                </div>
              )}

              {/* Pro Tip */}
              {mode !== 'select' && mode !== 'text' && mode !== 'ai-edit-general' && (
                <div className="mt-8 bg-zinc-950 border border-zinc-800 rounded-xl p-4">
                  <h3 className="text-sm font-semibold text-indigo-400 mb-2 flex items-center gap-2">
                    <Wand2 className="w-4 h-4" />
                    Pro Tip
                  </h3>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    {mode === 'ai-erase' 
                      ? "Draw a tight box around the object you want to remove. The AI works best when it knows exactly what to erase."
                      : "Draw a box precisely over the text you want to replace. The AI will analyze the original font, color, and perspective to make the new text blend in perfectly."}
                  </p>
                </div>
              )}

              {error && (
                <div className="mt-6 p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm leading-relaxed">
                  {error}
                </div>
              )}
              {successMessage && (
                <div className="mt-6 p-4 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-emerald-400 text-sm leading-relaxed">
                  {successMessage}
                </div>
              )}
            </div>
            )} {/* end editor panel */}

            {/* Actions Footer */}
            <div className="p-6 border-t border-zinc-800 bg-zinc-950/50 space-y-3">
              <button
                onClick={handleApproveAndLearn}
                disabled={isApproving || isGenerating || !auth.currentUser}
                className="w-full py-3 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:bg-zinc-800 disabled:text-zinc-500 text-white rounded-xl font-medium transition-colors flex items-center justify-center gap-2"
              >
                {isApproving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <CheckCircle2 className="w-4 h-4" />}
                Approve & Learn
              </button>
              <button
                onClick={handleDownload}
                className="w-full py-3 px-4 bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl font-medium transition-colors flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" /> Download Image
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
