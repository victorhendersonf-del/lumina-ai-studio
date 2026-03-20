import React, { useState, useEffect } from 'react';
import { Upload, Loader2, Grid, Sparkles, Image as ImageIcon, FileSearch, CheckSquare, Square, X, Wand2, Type, Download, Brain, ToggleLeft, ToggleRight, Monitor } from 'lucide-react';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { ImageEditor } from './ImageEditor';
import { ClientManager, Client } from './ClientManager';
import { ArtworkCard } from './ArtworkCard';
import { CompositionPlanCard } from './CompositionPlanCard';
import { enrichPrompt } from '../lib/technicalDatabase';
import { compressBase64Image } from '../lib/imageUtils';
import { collection, addDoc, getDocs, query, where, orderBy, limit } from 'firebase/firestore';
import { signInWithPopup, GoogleAuthProvider, signOut, onAuthStateChanged, User } from 'firebase/auth';
import { db, auth, handleFirestoreError, OperationType } from '../firebase';
import { SOCIAL_FORMATS, SocialFormat } from '../data/socialFormats';
import { generateCompositionPlan, compositionPlanToPromptContext } from '../services/compositionAgent';
import type { CompositionPlan } from '../types/compositionPlan';
import type { ArtworkStatus } from '../services/approvalService';
import { getLearningsCount } from '../services/approvalService';

const delay = (ms: number) => new Promise(res => setTimeout(res, ms));

interface GeneratedImage {
  url: string;
  id?: string;
  clientId?: string;
  prompt?: string;
  status?: ArtworkStatus;
}

export function BrandGenerator() {
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);

  const handleClientSelect = (client: Client | null) => {
    setSelectedClient(client);
    if (client) {
      if (client.logoSrc) setLogoSrc(client.logoSrc);
      if (client.backgroundSrc) setBackgroundSrc(client.backgroundSrc);
      if (client.fonts) {
        setFonts(client.fonts);
        // Load the fonts into the document so they can be used immediately
        client.fonts.forEach(async (font) => {
          try {
            const fontFace = new FontFace(font.name, `url(${font.data})`);
            const loadedFace = await fontFace.load();
            document.fonts.add(loadedFace);
          } catch (err) {
            console.error("Failed to load client font", err);
          }
        });
      }
      
      // Attempt to parse brand guidelines for text fields if they exist
      if (client.brandGuidelines) {
        const titleMatch = client.brandGuidelines.match(/Title: (.*?)(?:\n|$)/);
        const subtitleMatch = client.brandGuidelines.match(/Subtitle: (.*?)(?:\n|$)/);
        const ctaMatch = client.brandGuidelines.match(/CTA: (.*?)(?:\n|$)/);
        
        if (titleMatch) setPostTitle(titleMatch[1]);
        if (subtitleMatch) setPostSubtitle(subtitleMatch[1]);
        if (ctaMatch) setPostCTA(ctaMatch[1]);
      }
    } else {
      setLogoSrc(null);
      setBackgroundSrc(null);
      setFonts([]);
      setPostTitle('');
      setPostSubtitle('');
      setPostCTA('');
    }
  };
  const [logoSrc, setLogoSrc] = useState<string | null>(null);
  const [referenceImages, setReferenceImages] = useState<string[]>([]);
  const [fonts, setFonts] = useState<{name: string, data: string}[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysis, setAnalysis] = useState('');
  
  const [theme, setTheme] = useState('');
  const [designStyle, setDesignStyle] = useState('Bold & Athletic');
  const [numberOfPosts, setNumberOfPosts] = useState(12);
  const [elements, setElements] = useState({
    Title: true,
    Subtitle: false,
    'Support Text': false,
    CTA: true,
    'Person/Model': false
  });
  
  const [postTitle, setPostTitle] = useState('');
  const [postSubtitle, setPostSubtitle] = useState('');
  const [postSupportText, setPostSupportText] = useState('');
  const [postCTA, setPostCTA] = useState('');
  const [backgroundSrc, setBackgroundSrc] = useState<string | null>(null);
  
  // Auto-save & load session state
  useEffect(() => {
    const savedState = localStorage.getItem('lumina_session_state');
    if (savedState) {
      try {
        const parsed = JSON.parse(savedState);
        if (parsed.theme) setTheme(parsed.theme);
        if (parsed.numberOfPosts) setNumberOfPosts(parsed.numberOfPosts);
        if (parsed.elements) setElements(parsed.elements);
        if (parsed.postTitle) setPostTitle(parsed.postTitle);
        if (parsed.postSubtitle) setPostSubtitle(parsed.postSubtitle);
        if (parsed.postSupportText) setPostSupportText(parsed.postSupportText);
        if (parsed.postCTA) setPostCTA(parsed.postCTA);
      } catch (e) {
        console.error('Failed to load session state', e);
      }
    }
  }, []);

  useEffect(() => {
    const stateToSave = {
      theme,
      numberOfPosts,
      elements,
      postTitle,
      postSubtitle,
      postSupportText,
      postCTA
    };
    localStorage.setItem('lumina_session_state', JSON.stringify(stateToSave));
  }, [theme, numberOfPosts, elements, postTitle, postSubtitle, postSupportText, postCTA]);

  const [isGenerating, setIsGenerating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [images, setImages] = useState<GeneratedImage[]>([]);
  const [selectedImageIndex, setSelectedImageIndex] = useState<number | null>(null);
  const [user, setUser] = useState<User | null>(null);

  // AI Art Agent state
  const [artAgentEnabled, setArtAgentEnabled] = useState(false);
  const [selectedFormat, setSelectedFormat] = useState<SocialFormat>(SOCIAL_FORMATS[0]);
  const [compositionPlan, setCompositionPlan] = useState<CompositionPlan | null>(null);
  const [isGeneratingPlan, setIsGeneratingPlan] = useState(false);
  const [showFormatTips, setShowFormatTips] = useState(false);

  // Learnings count badge
  const [learningsCount, setLearningsCount] = useState(0);
  useEffect(() => {
    if (!user || !selectedClient) { setLearningsCount(0); return; }
    getLearningsCount(user.uid, selectedClient.id).then(setLearningsCount).catch(() => setLearningsCount(0));
  }, [user, selectedClient]);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser);
    });
    return () => unsubscribe();
  }, []);

  const handleLogin = async () => {
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (error) {
      console.error("Login failed", error);
    }
  };

  const handleLogout = async () => {
    try {
      await signOut(auth);
      setSelectedClient(null);
    } catch (error) {
      console.error("Logout failed", error);
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => setLogoSrc(event.target?.result as string);
      reader.readAsDataURL(file);
    }
  };

  const handleBackgroundUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => setBackgroundSrc(event.target?.result as string);
      reader.readAsDataURL(file);
    }
  };

  const handleReferenceUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = (event) => {
        setReferenceImages(prev => [...prev, event.target?.result as string]);
      };
      reader.readAsDataURL(file);
    });
  };

  const removeReference = (index: number) => {
    setReferenceImages(prev => prev.filter((_, i) => i !== index));
  };

  const toggleElement = (key: keyof typeof elements) => {
    setElements(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const handleFontUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    files.forEach(file => {
      const reader = new FileReader();
      reader.onload = async (event) => {
        const dataUrl = event.target?.result as string;
        const fontName = file.name.replace('.ttf', '').replace('.otf', '');
        
        try {
          const fontFace = new FontFace(fontName, `url(${dataUrl})`);
          const loadedFace = await fontFace.load();
          document.fonts.add(loadedFace);
        } catch (err) {
          console.error("Failed to load font", err);
        }

        setFonts(prev => [...prev, { name: fontName, data: dataUrl }]);
      };
      reader.readAsDataURL(file);
    });
  };

  const removeFont = (index: number) => {
    setFonts(prev => prev.filter((_, i) => i !== index));
  };

  const analyzeReferences = async () => {
    if (referenceImages.length === 0) return;
    setIsAnalyzing(true);
    try {
      const apiKey = process.env.API_KEY || process.env.GEMINI_API_KEY;
      if (!apiKey) throw new Error("API Key missing");

      const ai = new GoogleGenAI({ apiKey });
      const parts: any[] = referenceImages.map(img => ({
        inlineData: {
          data: img.split(',')[1],
          mimeType: img.split(';')[0].split(':')[1]
        }
      }));
      
      parts.push({ 
        text: "Analyze these reference images. Map out the visual identity, color palette, photographic style, and typical layout (e.g., where text, people, and logos are usually placed). Provide a detailed summary of the brand's visual identity to be used as a strict style guide for generating new, unique images that maintain these characteristics." 
      });

      const response = await ai.models.generateContent({
        model: 'gemini-3.1-pro-preview',
        contents: { parts },
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH }
        }
      });
      
      setAnalysis(response.text || '');
    } catch (err) {
      console.error(err);
      alert("Error analyzing references. Please check your API key and try again.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleGeneratePlan = async () => {
    setIsGeneratingPlan(true);
    try {
      let learningsContext = '';
      if (auth.currentUser && selectedClient) {
        const q = query(
          collection(db, 'learning_insights'),
          where('userId', '==', auth.currentUser.uid),
          where('clientId', '==', selectedClient.id),
          orderBy('createdAt', 'desc'),
          limit(3)
        );
        const snap = await getDocs(q);
        learningsContext = snap.docs.map(d => d.data().insight as string).join('\n');
      }
      const plan = await generateCompositionPlan({
        brief: theme,
        theme,
        brandGuidelines: selectedClient?.brandGuidelines,
        format: selectedFormat,
        learningsContext,
        designStyle
      });
      setCompositionPlan(plan);
    } catch (err) {
      console.error('Plan generation failed:', err);
    } finally {
      setIsGeneratingPlan(false);
    }
  };

  const generateImages = async () => {
    if (!logoSrc || !theme) return;
    setIsGenerating(true);
    setProgress(0);
    setImages([]);

    const apiKey = process.env.API_KEY || process.env.GEMINI_API_KEY;
    if (!apiKey) {
      alert("API Key missing");
      setIsGenerating(false);
      return;
    }

    const ai = new GoogleGenAI({ apiKey });
    const base64Logo = logoSrc.split(',')[1];
    const mimeType = logoSrc.split(';')[0].split(':')[1];

    try {
      let learningInsightsText = '';
      if (auth.currentUser && selectedClient) {
        try {
          const q = query(
            collection(db, 'learning_insights'),
            where('userId', '==', auth.currentUser.uid),
            where('clientId', '==', selectedClient.id)
          );
          const querySnapshot = await getDocs(q);
          const insights = querySnapshot.docs
            .map(doc => ({ insight: doc.data().insight, createdAt: doc.data().createdAt }))
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
            .slice(0, 5)
            .map(data => data.insight);
          if (insights.length > 0) {
            learningInsightsText = `\n\nLearnings from previously approved artworks for this client (Apply these to improve quality):\n${insights.join('\n')}`;
          }
        } catch (err) {
          handleFirestoreError(err, OperationType.LIST, 'learning_insights');
        }
      }

      const activeElements = Object.entries(elements)
        .filter(([_, isActive]) => isActive)
        .map(([key]) => key)
        .join(', ');

      const fontNames = fonts.map(f => f.name.replace('.ttf', '')).join(', ');
      const fontInstruction = fontNames ? `\nCRITICAL TYPOGRAPHY INSTRUCTION: You MUST strictly use fonts similar to ${fontNames} for ALL text elements. Do not use generic fonts if these are provided.` : '';

      const totalImages = numberOfPosts;
      const batchSize = 3; // Process in batches to avoid rate limits
      const newImages: GeneratedImage[] = [];

      for (let i = 0; i < totalImages; i += batchSize) {
        if (i > 0) await delay(1500); // Delay between batches
        const batchCount = Math.min(batchSize, totalImages - i);
        
        const promises = Array(batchCount).fill(0).map(async (_, idx) => {
          const variation = `Variation ${i + idx + 1}:`;
          
          const textElements = [];
          if (postTitle) textElements.push(`- Title: "${postTitle}" (Massive, bold, eye-catching, primary focus, cinematic typography)`);
          if (postSubtitle) textElements.push(`- Subtitle: "${postSubtitle}" (Stylish, secondary importance, perfectly paired with title)`);
          if (postSupportText) textElements.push(`- Support Text: "${postSupportText}" (Clean, highly legible, smaller, well-aligned)`);
          if (postCTA) textElements.push(`- Call to Action (CTA): "${postCTA}" (Designed as a prominent, high-contrast button or badge)`);
          
          const textSection = textElements.length > 0 
            ? `POST CONTENT TO INCLUDE (AWARD-WINNING TYPOGRAPHY):\n${textElements.join('\n')}\n\nTYPOGRAPHY STYLE & INTEGRATION: Make the text visually striking, modern, and highly attractive. Use editorial-quality layout, dynamic sizing, perfect kerning, and flawless alignment. The text should look like it was designed by a top-tier advertising agency. Ensure the title pops out and grabs attention with perfect contrast against the background. CRITICAL: The typography must be perfectly integrated into the scene. Use realistic drop shadows, match the lighting, and consider placing some text slightly behind the main subject for a 3D depth effect if applicable. Use bold, impactful fonts.`
            : 'POST CONTENT: No specific text provided. Focus purely on the visual composition.';

          const compositionContext = artAgentEnabled && compositionPlan
            ? `\n\n${compositionPlanToPromptContext(compositionPlan)}`
            : '';
          const formatContext = `\nSOCIAL PLATFORM: ${selectedFormat.label} (${selectedFormat.aspectRatio}). ${selectedFormat.tips[0]}`;

          const fullPrompt = `
You are a Senior Art Director and hyper-realistic Graphic Designer.
Create a high-end, professional social media post.

DESIGN STYLE: ${designStyle}. Ensure the layout, typography, and overall composition strongly reflect this specific design style.

CRITICAL BRAND GUIDELINES (COLORS & STYLE):
${selectedClient?.brandGuidelines || 'Modern, clean, premium.'}
YOU MUST STRICTLY ADHERE TO THE COLORS DEFINED IN THE BRAND GUIDELINES. Use these colors for the background, elements, and text. However, you may use neutral white or black for text to ensure perfect legibility and high contrast if needed. Do not introduce random colors outside the brand palette.

VISUAL IDENTITY & LAYOUT RULES:
${analysis || 'Use professional composition.'}
${learningInsightsText}

CAMPAIGN THEME: ${theme}
${compositionContext}
${formatContext}

${selectedClient?.logoSrc ? `IMPORTANT LOGO INSTRUCTION: The user has a specific logo. You MUST leave a clear, uncluttered space (preferably in a corner or top center) where a logo can be placed later. Do NOT generate a fake logo in this space.` : ''}

${textSection}

Required Elements to include in the composition: ${activeElements}.${fontInstruction}

INSTRUCTIONS:
${backgroundSrc 
  ? 'I have provided a BACKGROUND IMAGE (Image 1) and a LOGO (Image 2). Your task is to composite the text, logo, and any ambient elements onto the background image. Make the typography stunning, ensure perfect contrast, and add realistic ambient lighting/shadows so it looks like a finished, ready-to-post ad.' 
  : 'I have provided a LOGO (Image 1). Generate a completely new, hyper-realistic scene from scratch. Integrate the logo naturally into the environment or layout. Ensure the text is beautifully typeset and the overall composition is award-winning.'}

MANDATORY QUALITY REQUIREMENT: The final image MUST be ultra-realistic, photorealistic, and rendered in the highest possible quality (8k resolution, cinematic lighting, hyper-detailed textures). Maintain exceptional rendering quality, perfect lighting, and professional photography standards.

${variation}
          `.trim();

          const parts: any[] = [];
          if (backgroundSrc) {
            parts.push({ inlineData: { data: backgroundSrc.split(',')[1], mimeType: backgroundSrc.split(';')[0].split(':')[1] } });
          }
          parts.push({ inlineData: { data: base64Logo, mimeType } });
          parts.push({ text: fullPrompt });

          const response = await ai.models.generateContent({
            model: 'gemini-3.1-flash-image-preview',
            contents: { parts },
            config: {
              imageConfig: { aspectRatio: selectedFormat.geminiAspectRatio as "1:1" | "9:16" | "16:9" | "3:4" | "4:5", imageSize: "2K" }
            }
          });

          let outputUrl = null;
          for (const part of response.candidates?.[0]?.content?.parts || []) {
            if (part.inlineData) {
              outputUrl = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
              break;
            }
          }
          if (!outputUrl) throw new Error("No image generated");
          
          let artworkId = undefined;
          if (auth.currentUser) {
            try {
              const compressedUrl = await compressBase64Image(outputUrl, 1024, 0.8);
              const docRef = await addDoc(collection(db, 'artworks'), {
                userId: auth.currentUser.uid,
                clientId: selectedClient?.id || null,
                imageUrl: compressedUrl,
                prompt: fullPrompt,
                hyperprompt: `Title: ${postTitle}, Subtitle: ${postSubtitle}, Support: ${postSupportText}, CTA: ${postCTA}`,
                status: 'pending',
                createdAt: new Date().toISOString()
              });
              artworkId = docRef.id;
            } catch (firestoreError) {
              handleFirestoreError(firestoreError, OperationType.CREATE, 'artworks');
            }
          }

          return {
            url: outputUrl,
            id: artworkId,
            clientId: selectedClient?.id || undefined,
            prompt: fullPrompt,
            status: 'pending' as ArtworkStatus
          };
        });

        const batchResults = await Promise.all(promises);
        newImages.push(...batchResults);
        setImages([...newImages]);
        setProgress(newImages.length);
      }
    } catch (err) {
      console.error(err);
      alert("Error generating images. Please check the console or try again.");
    } finally {
      setIsGenerating(false);
    }
  };

  if (selectedImageIndex !== null) {
    const selectedImage = images[selectedImageIndex];
    return (
      <ImageEditor 
        initialImageSrc={selectedImage.url} 
        artworkId={selectedImage.id}
        clientId={selectedImage.clientId}
        brandGuidelines={selectedClient?.brandGuidelines}
        originalPrompt={selectedImage.prompt}
        fonts={fonts}
        safeZones={selectedFormat.safeZones}
        onBack={() => setSelectedImageIndex(null)}
      />
    );
  }

  if (images.length > 0 && !isGenerating) {
    return (
      <div className="min-h-screen bg-zinc-950 text-zinc-100 p-8 font-sans">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row items-start md:items-center justify-between mb-8 gap-4">
            <div>
              <h1 className="text-3xl font-bold flex items-center gap-3">
                <Grid className="w-8 h-8 text-indigo-400" />
                Generated Brand Posts
              </h1>
              <p className="text-zinc-400 mt-2">Select an image to edit text or elements.</p>
            </div>
            <button 
              onClick={() => setImages([])}
              className="px-6 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-white rounded-xl font-medium transition-colors"
            >
              Start Over
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
            {images.map((img, idx) => (
              <ArtworkCard
                key={idx}
                image={img}
                index={idx}
                onEdit={() => setSelectedImageIndex(idx)}
                onStatusChange={(id, status) => {
                  setImages(prev => prev.map(im => im.id === id ? { ...im, status } : im));
                }}
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 p-4 md:p-8 font-sans flex items-center justify-center">
      <div className="max-w-4xl w-full bg-zinc-900 border border-zinc-800 rounded-3xl p-6 md:p-10 shadow-2xl my-8">
        <div className="flex items-center justify-between mb-3">
          <h1 className="text-3xl font-bold flex items-center gap-3">
            <Sparkles className="w-8 h-8 text-indigo-400" />
            Lumina AI Studio
          </h1>
          <div className="flex items-center gap-3">
            {/* Art Agent Toggle */}
            <button
              onClick={() => setArtAgentEnabled(v => !v)}
              className={`flex items-center gap-2 px-3 py-1.5 rounded-xl border text-sm font-medium transition-colors ${
                artAgentEnabled
                  ? 'border-violet-500 bg-violet-500/20 text-violet-300'
                  : 'border-zinc-700 text-zinc-500 hover:border-zinc-500'
              }`}
              title="Art Agent Mode"
            >
              <Brain className="w-4 h-4" />
              {artAgentEnabled ? 'Agent ON' : 'Agent'}
            </button>
          {user ? (
            <div className="flex items-center gap-4">
              <span className="text-sm text-zinc-400">{user.email}</span>
              <button onClick={handleLogout} className="text-sm text-zinc-500 hover:text-zinc-300">Logout</button>
            </div>
          ) : (
            <button onClick={handleLogin} className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-medium transition-colors">
              Sign In
            </button>
          )}
          </div>
        </div>
        <p className="text-zinc-400 mb-8 leading-relaxed">
          Generate cohesive brand posts. Upload references, select your elements, and generate hyper-realistic content.
        </p>

        {user ? (
          <>
            <ClientManager onSelectClient={handleClientSelect} />
            {selectedClient && learningsCount > 0 && (
              <div className="flex items-center gap-1.5 px-3 py-1.5 bg-violet-500/10 border border-violet-500/20 rounded-xl text-xs text-violet-300 mb-2 w-fit">
                🧠 <span className="font-medium">{learningsCount}</span> insight{learningsCount !== 1 ? 's' : ''} aprendidos de {selectedClient.name}
              </div>
            )}
          </>
        ) : (
          <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6 mb-8 text-center text-zinc-400">
            Please sign in to manage clients and generate brand posts.
          </div>
        )}

        <div className={`space-y-10 ${!user ? 'opacity-50 pointer-events-none' : ''}`}>
          {/* Step 1: Brand Assets */}
          <section className="bg-zinc-950/50 p-6 rounded-2xl border border-zinc-800/50">
            <h2 className="text-lg font-semibold text-zinc-200 mb-4 flex items-center gap-2">
              <span className="flex items-center justify-center w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 text-sm">1</span>
              Brand Assets
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div>
                <label className="block text-sm font-medium text-zinc-300 mb-2">Brand Logo (Required)</label>
                {logoSrc ? (
                  <div className="relative w-full h-32 rounded-2xl border border-zinc-700 bg-zinc-800/50 flex items-center justify-center overflow-hidden group">
                    <img src={logoSrc} alt="Logo" className="max-w-full max-h-full object-contain p-2" />
                    <button 
                      onClick={() => setLogoSrc(null)}
                      className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center text-sm font-medium transition-opacity backdrop-blur-sm"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-zinc-800 border-dashed rounded-2xl cursor-pointer bg-zinc-900/30 hover:bg-zinc-800/50 transition-colors">
                    <Upload className="w-6 h-6 text-zinc-500 mb-2" />
                    <span className="text-sm text-zinc-400">Upload logo (PNG)</span>
                    <input type="file" className="hidden" accept="image/png,image/jpeg" onChange={handleLogoUpload} />
                  </label>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-zinc-300 mb-2">Background (Optional)</label>
                {backgroundSrc ? (
                  <div className="relative w-full h-32 rounded-2xl border border-zinc-700 bg-zinc-800/50 flex items-center justify-center overflow-hidden group">
                    <img src={backgroundSrc} alt="Background" className="w-full h-full object-cover" />
                    <button 
                      onClick={() => setBackgroundSrc(null)}
                      className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center text-sm font-medium transition-opacity backdrop-blur-sm"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-zinc-800 border-dashed rounded-2xl cursor-pointer bg-zinc-900/30 hover:bg-zinc-800/50 transition-colors">
                    <ImageIcon className="w-6 h-6 text-zinc-500 mb-2" />
                    <span className="text-sm text-zinc-400">Upload background</span>
                    <input type="file" className="hidden" accept="image/*" onChange={handleBackgroundUpload} />
                  </label>
                )}
              </div>

              <div>
                <label className="block text-sm font-medium text-zinc-300 mb-2">Brand Fonts (.ttf)</label>
                <div className="flex flex-col gap-2">
                  <label className="flex items-center justify-center w-full h-12 border-2 border-zinc-800 border-dashed rounded-xl cursor-pointer bg-zinc-900/30 hover:bg-zinc-800/50 transition-colors">
                    <Type className="w-4 h-4 text-zinc-500 mr-2" />
                    <span className="text-sm text-zinc-400">Upload .ttf fonts</span>
                    <input type="file" className="hidden" accept=".ttf" multiple onChange={handleFontUpload} />
                  </label>
                  {fonts.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-2">
                      {fonts.map((font, idx) => (
                        <div key={idx} className="flex items-center gap-2 bg-zinc-800 px-3 py-1.5 rounded-lg text-xs text-zinc-300">
                          <span className="truncate max-w-[100px]">{font.name}</span>
                          <button onClick={() => removeFont(idx)} className="text-zinc-500 hover:text-red-400"><X className="w-3 h-3" /></button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          </section>

          {/* Step 2: Reference Images & Analysis */}
          <section className="bg-zinc-950/50 p-6 rounded-2xl border border-zinc-800/50">
            <h2 className="text-lg font-semibold text-zinc-200 mb-4 flex items-center gap-2">
              <span className="flex items-center justify-center w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 text-sm">2</span>
              Reference Images & Identity Mapping
            </h2>
            <p className="text-sm text-zinc-400 mb-4">Upload examples of your brand's style. The AI will analyze them to map text placement, colors, and overall vibe.</p>
            
            <div className="flex flex-wrap gap-4 mb-4">
              {referenceImages.map((src, idx) => (
                <div key={idx} className="relative w-24 h-24 rounded-xl border border-zinc-700 overflow-hidden group">
                  <img src={src} alt={`Ref ${idx}`} className="w-full h-full object-cover" />
                  <button 
                    onClick={() => removeReference(idx)}
                    className="absolute top-1 right-1 p-1 bg-black/60 rounded-full opacity-0 group-hover:opacity-100 transition-opacity hover:bg-red-500"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
              <label className="flex flex-col items-center justify-center w-24 h-24 border-2 border-zinc-800 border-dashed rounded-xl cursor-pointer bg-zinc-900/30 hover:bg-zinc-800/50 transition-colors">
                <ImageIcon className="w-6 h-6 text-zinc-500 mb-1" />
                <span className="text-xs text-zinc-500">Add Ref</span>
                <input type="file" className="hidden" accept="image/*" multiple onChange={handleReferenceUpload} />
              </label>
            </div>

            {referenceImages.length > 0 && (
              <div className="mt-4">
                <button
                  onClick={analyzeReferences}
                  disabled={isAnalyzing}
                  className="py-2.5 px-4 bg-zinc-800 hover:bg-zinc-700 disabled:bg-zinc-900 text-white rounded-xl font-medium transition-colors flex items-center gap-2 text-sm border border-zinc-700"
                >
                  {isAnalyzing ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileSearch className="w-4 h-4" />}
                  {isAnalyzing ? 'Analyzing Identity...' : 'Map Brand Identity'}
                </button>
              </div>
            )}

            {analysis && (
              <div className="mt-4">
                <label className="block text-xs font-medium text-indigo-400 mb-2 uppercase tracking-wider">Mapped Identity Rules</label>
                <textarea
                  value={analysis}
                  onChange={(e) => setAnalysis(e.target.value)}
                  className="w-full bg-zinc-900 border border-zinc-800 rounded-xl p-3 text-sm text-zinc-300 focus:outline-none focus:border-indigo-500/50 h-32 resize-y"
                />
              </div>
            )}
          </section>

          {/* Step 3: Campaign Theme */}
          <section className="bg-zinc-950/50 p-6 rounded-2xl border border-zinc-800/50">
            <h2 className="text-lg font-semibold text-zinc-200 mb-4 flex items-center gap-2">
              <span className="flex items-center justify-center w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 text-sm">3</span>
              Campaign Theme
            </h2>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="md:col-span-2">
                <label className="block text-sm font-medium text-zinc-300 mb-2">Design Style</label>
                <select
                  value={designStyle}
                  onChange={(e) => setDesignStyle(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 text-zinc-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                >
                  <option value="Bold & Athletic">Bold & Athletic</option>
                  <option value="Modern Minimalist">Modern Minimalist</option>
                  <option value="Corporate Professional">Corporate Professional</option>
                  <option value="Elegant & Luxury">Elegant & Luxury</option>
                  <option value="Vibrant & Playful">Vibrant & Playful</option>
                  <option value="Dark & Cinematic">Dark & Cinematic</option>
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-300 mb-2">What is the theme of these images?</label>
                <input
                  type="text"
                  value={theme}
                  onChange={(e) => setTheme(e.target.value)}
                  placeholder="e.g., Summer Sale, Product Launch..."
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-300 mb-2">Number of Posts to Generate</label>
                <div className="flex items-center gap-4">
                  <input
                    type="range"
                    min="1"
                    max="12"
                    value={numberOfPosts}
                    onChange={(e) => setNumberOfPosts(parseInt(e.target.value))}
                    className="flex-1 accent-indigo-500"
                  />
                  <span className="text-xl font-bold text-indigo-400 w-8 text-center">{numberOfPosts}</span>
                </div>
              </div>
            </div>
          </section>

          {/* Step 4: Composition Elements */}
          <section className="bg-zinc-950/50 p-6 rounded-2xl border border-zinc-800/50">
            <h2 className="text-lg font-semibold text-zinc-200 mb-4 flex items-center gap-2">
              <span className="flex items-center justify-center w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 text-sm">4</span>
              Composition Elements
            </h2>
            <div>
              <label className="block text-sm font-medium text-zinc-300 mb-3">Select elements to include (creates variety):</label>
              <div className="flex flex-wrap gap-3">
                {(Object.keys(elements) as Array<keyof typeof elements>).map((key) => (
                  <button
                    key={key}
                    onClick={() => toggleElement(key)}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg border text-sm font-medium transition-colors ${
                      elements[key] 
                        ? 'bg-indigo-500/10 border-indigo-500/50 text-indigo-300' 
                        : 'bg-zinc-900 border-zinc-800 text-zinc-500 hover:border-zinc-700'
                    }`}
                  >
                    {elements[key] ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                    {key}
                  </button>
                ))}
              </div>
            </div>
          </section>

          {/* Step 5: Post Content */}
          <section className="bg-zinc-950/50 p-6 rounded-2xl border border-zinc-800/50">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-zinc-200 flex items-center gap-2">
                <span className="flex items-center justify-center w-6 h-6 rounded-full bg-indigo-500/20 text-indigo-400 text-sm">5</span>
                Post Content
              </h2>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div>
                <label className="block text-sm font-medium text-zinc-300 mb-2">01. Title</label>
                <input
                  type="text"
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  placeholder="Main headline..."
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-300 mb-2">02. Subtitle</label>
                <input
                  type="text"
                  value={postSubtitle}
                  onChange={(e) => setPostSubtitle(e.target.value)}
                  placeholder="Supporting headline..."
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-300 mb-2">03. Support Text</label>
                <textarea
                  value={postSupportText}
                  onChange={(e) => setPostSupportText(e.target.value)}
                  placeholder="Explanatory text or details..."
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50 resize-none h-[52px]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-zinc-300 mb-2">04. Call to Action (CTA)</label>
                <input
                  type="text"
                  value={postCTA}
                  onChange={(e) => setPostCTA(e.target.value)}
                  placeholder="e.g., Shop Now, Learn More..."
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-xl p-3.5 text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/50"
                />
              </div>
            </div>
          </section>

          {/* Social Format Selector */}
          <section className="bg-zinc-950/50 p-6 rounded-2xl border border-zinc-800/50">
            <h2 className="text-lg font-semibold text-zinc-200 mb-4 flex items-center gap-2">
              <Monitor className="w-5 h-5 text-indigo-400" />
              Formato Social
            </h2>
            <div className="grid grid-cols-3 md:grid-cols-6 gap-2">
              {SOCIAL_FORMATS.map(fmt => (
                <button
                  key={fmt.id}
                  onClick={() => setSelectedFormat(fmt)}
                  className={`flex flex-col items-center gap-1 p-3 rounded-xl border text-xs transition-colors ${
                    selectedFormat.id === fmt.id
                      ? 'border-indigo-500 bg-indigo-500/10 text-indigo-300'
                      : 'border-zinc-800 text-zinc-500 hover:border-zinc-600 hover:text-zinc-300'
                  }`}
                >
                  <span className="text-xl">{fmt.icon}</span>
                  <span className="font-medium text-center leading-tight">{fmt.platform.split('/')[0].trim()}</span>
                  <span className="text-zinc-600">{fmt.aspectRatio}</span>
                </button>
              ))}
            </div>
            {/* Platform Tips */}
            <button
              onClick={() => setShowFormatTips(v => !v)}
              className="mt-3 flex items-center gap-1.5 text-xs text-zinc-500 hover:text-indigo-400 transition-colors"
            >
              💡 Dicas da plataforma: {selectedFormat.label}
            </button>
            {showFormatTips && (
              <ul className="mt-2 space-y-1 pl-4">
                {selectedFormat.tips.map((tip, i) => (
                  <li key={i} className="text-xs text-zinc-400 list-disc">{tip}</li>
                ))}
              </ul>
            )}
          </section>

          {/* Art Agent Composition Plan */}
          {artAgentEnabled && (
            <section className="bg-zinc-950/50 p-6 rounded-2xl border border-violet-500/20">
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-lg font-semibold text-zinc-200 flex items-center gap-2">
                  <Brain className="w-5 h-5 text-violet-400" />
                  Art Agent — Plano de Composição
                </h2>
                {!compositionPlan && (
                  <button
                    onClick={handleGeneratePlan}
                    disabled={isGeneratingPlan || !theme}
                    className="flex items-center gap-2 px-3 py-1.5 bg-violet-600 hover:bg-violet-700 disabled:opacity-50 text-white rounded-lg text-sm transition-colors"
                  >
                    {isGeneratingPlan ? <Loader2 className="w-4 h-4 animate-spin" /> : <Brain className="w-4 h-4" />}
                    Gerar plano
                  </button>
                )}
              </div>
              <CompositionPlanCard
                plan={compositionPlan}
                isGenerating={isGeneratingPlan}
                onPlanChange={setCompositionPlan}
                onRegenerate={handleGeneratePlan}
              />
            </section>
          )}

          {/* Generate Button */}
          <button
            onClick={generateImages}
            disabled={!logoSrc || !theme || isGenerating || (artAgentEnabled && !compositionPlan)}
            className="w-full py-4 bg-indigo-600 hover:bg-indigo-700 disabled:bg-zinc-800 disabled:text-zinc-500 text-white rounded-xl font-medium transition-all flex items-center justify-center gap-3 shadow-lg shadow-indigo-500/20 disabled:shadow-none mt-8"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                Generating {progress} of {numberOfPosts}...
              </>
            ) : artAgentEnabled && !compositionPlan ? (
              <>
                <Brain className="w-5 h-5" />
                Gere o Plano de Composição primeiro
              </>
            ) : (
              <>
                <Sparkles className="w-5 h-5" />
                Generate {numberOfPosts} Posts
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
