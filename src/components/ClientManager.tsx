import React, { useState, useEffect } from 'react';
import { collection, addDoc, getDocs, deleteDoc, doc, updateDoc, query, where, onSnapshot } from 'firebase/firestore';
import { db, auth, handleFirestoreError, OperationType } from '../firebase';
import { Users, Plus, Trash2, CheckCircle2, Save, Upload, Image as ImageIcon, X } from 'lucide-react';

import { compressImageFile } from '../lib/imageUtils';

export interface Client {
  id: string;
  name: string;
  brandGuidelines: string;
  isActive: boolean;
  userId: string;
  createdAt: string;
  logoSrc?: string;
  backgroundSrc?: string;
  fonts?: {name: string, data: string}[];
}

export function ClientManager({ onSelectClient }: { onSelectClient: (client: Client | null) => void }) {
  const [clients, setClients] = useState<Client[]>([]);
  const [newClientName, setNewClientName] = useState('');
  const [newClientGuidelines, setNewClientGuidelines] = useState('');
  const [newClientLogoSrc, setNewClientLogoSrc] = useState<string | null>(null);
  const [newClientBackgroundSrc, setNewClientBackgroundSrc] = useState<string | null>(null);
  const [newClientFonts, setNewClientFonts] = useState<{name: string, data: string}[]>([]);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [isClientModeEnabled, setIsClientModeEnabled] = useState(false);

  useEffect(() => {
    if (!auth.currentUser) return;
    
    const q = query(collection(db, 'clients'), where('userId', '==', auth.currentUser.uid));
    const unsubscribe = onSnapshot(q, (snapshot) => {
      const clientData: Client[] = [];
      snapshot.forEach((doc) => {
        clientData.push({ id: doc.id, ...doc.data() } as Client);
      });
      setClients(clientData);
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, 'clients');
    });

    return () => unsubscribe();
  }, [auth.currentUser?.uid]);

  const handleAddClient = async () => {
    if (!newClientName.trim() || !auth.currentUser) return;
    try {
      await addDoc(collection(db, 'clients'), {
        name: newClientName,
        brandGuidelines: newClientGuidelines,
        logoSrc: newClientLogoSrc || null,
        backgroundSrc: newClientBackgroundSrc || null,
        fonts: newClientFonts || [],
        isActive: true,
        userId: auth.currentUser.uid,
        createdAt: new Date().toISOString()
      });
      setNewClientName('');
      setNewClientGuidelines('');
      setNewClientLogoSrc(null);
      setNewClientBackgroundSrc(null);
      setNewClientFonts([]);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'clients');
    }
  };

  const handleDeleteClient = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'clients', id));
      if (selectedClientId === id) {
        setSelectedClientId(null);
        onSelectClient(null);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `clients/${id}`);
    }
  };

  const handleSelectClient = (client: Client) => {
    if (selectedClientId === client.id) {
      setSelectedClientId(null);
      onSelectClient(null);
      setNewClientName('');
      setNewClientGuidelines('');
      setNewClientLogoSrc(null);
      setNewClientBackgroundSrc(null);
      setNewClientFonts([]);
    } else {
      setSelectedClientId(client.id);
      onSelectClient(client);
      setNewClientName(client.name);
      setNewClientGuidelines(client.brandGuidelines);
      setNewClientLogoSrc(client.logoSrc || null);
      setNewClientBackgroundSrc(client.backgroundSrc || null);
      setNewClientFonts(client.fonts || []);
    }
  };

  const handleSaveClient = async () => {
    if (!selectedClientId || !newClientName.trim() || !auth.currentUser) return;
    try {
      await updateDoc(doc(db, 'clients', selectedClientId), {
        name: newClientName,
        brandGuidelines: newClientGuidelines,
        logoSrc: newClientLogoSrc || null,
        backgroundSrc: newClientBackgroundSrc || null,
        fonts: newClientFonts || [],
      });
      
      // Update the selected client in the parent component as well
      const updatedClient = clients.find(c => c.id === selectedClientId);
      if (updatedClient) {
        onSelectClient({
          ...updatedClient,
          name: newClientName,
          brandGuidelines: newClientGuidelines,
          logoSrc: newClientLogoSrc || undefined,
          backgroundSrc: newClientBackgroundSrc || undefined,
          fonts: newClientFonts || [],
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `clients/${selectedClientId}`);
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const compressed = await compressImageFile(file, 400, 0.7);
        setNewClientLogoSrc(compressed);
      } catch (err) {
        console.error("Failed to compress logo", err);
      }
    }
  };

  const handleBackgroundUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      try {
        const compressed = await compressImageFile(file, 800, 0.7);
        setNewClientBackgroundSrc(compressed);
      } catch (err) {
        console.error("Failed to compress background", err);
      }
    }
  };

  const handleFontUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    
    if (newClientFonts.length + files.length > 2) {
      alert("You can only upload a maximum of 2 fonts per client.");
      return;
    }

    files.forEach(file => {
      if (file.size > 200 * 1024) {
        alert(`Font ${file.name} is too large. Max size is 200KB.`);
        return;
      }
      const reader = new FileReader();
      reader.onload = async (event) => {
        const dataUrl = event.target?.result as string;
        const fontName = file.name.replace('.ttf', '').replace('.otf', '');
        setNewClientFonts(prev => {
          if (prev.length >= 2) return prev;
          return [...prev, { name: fontName, data: dataUrl }];
        });
      };
      reader.readAsDataURL(file);
    });
  };

  const removeFont = (index: number) => {
    setNewClientFonts(prev => prev.filter((_, i) => i !== index));
  };

  if (!isClientModeEnabled) {
    return (
      <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6 mb-8 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <Users className="w-6 h-6 text-indigo-400" />
          <div>
            <h3 className="text-zinc-200 font-medium">Client Management</h3>
            <p className="text-zinc-400 text-sm">Enable this to save and manage brand guidelines for specific clients.</p>
          </div>
        </div>
        <button 
          onClick={() => setIsClientModeEnabled(true)}
          className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-sm font-medium transition-colors"
        >
          Enable Clients
        </button>
      </div>
    );
  }

  return (
    <div className="bg-zinc-900/50 border border-zinc-800 rounded-2xl p-6 mb-8">
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-3">
          <Users className="w-6 h-6 text-indigo-400" />
          <h3 className="text-zinc-200 font-medium text-lg">Client Management</h3>
        </div>
        <button 
          onClick={() => {
            setIsClientModeEnabled(false);
            onSelectClient(null);
            setSelectedClientId(null);
          }}
          className="text-zinc-500 hover:text-zinc-300 text-sm transition-colors"
        >
          Disable
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {/* Add / Edit Client */}
        <div className="space-y-4 bg-zinc-950/50 p-4 rounded-xl border border-zinc-800/50">
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-medium text-zinc-300">
              {selectedClientId ? 'Edit Client' : 'Add New Client'}
            </h4>
            {selectedClientId && (
              <button 
                onClick={() => {
                  setSelectedClientId(null);
                  onSelectClient(null);
                  setNewClientName('');
                  setNewClientGuidelines('');
                  setNewClientLogoSrc(null);
                  setNewClientBackgroundSrc(null);
                  setNewClientFonts([]);
                }}
                className="text-xs text-zinc-500 hover:text-zinc-300"
              >
                Cancel Edit
              </button>
            )}
          </div>
          <input
            type="text"
            placeholder="Client Name"
            value={newClientName}
            onChange={(e) => setNewClientName(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg p-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500/50"
          />
          <textarea
            placeholder="Brand Guidelines (Colors, Tone, Style...)"
            value={newClientGuidelines}
            onChange={(e) => setNewClientGuidelines(e.target.value)}
            className="w-full bg-zinc-900 border border-zinc-800 rounded-lg p-2.5 text-sm text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-indigo-500/50 h-24 resize-none"
          />
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">Brand Logo (PNG)</label>
              {newClientLogoSrc ? (
                <div className="relative w-full h-16 rounded-lg border border-zinc-700 bg-zinc-800/50 flex items-center justify-center overflow-hidden group">
                  <img src={newClientLogoSrc} alt="Logo" className="max-w-full max-h-full object-contain p-1" />
                  <button 
                    onClick={() => setNewClientLogoSrc(null)}
                    className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center text-xs font-medium transition-opacity backdrop-blur-sm text-white"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center w-full h-16 border border-zinc-800 border-dashed rounded-lg cursor-pointer bg-zinc-900/30 hover:bg-zinc-800/50 transition-colors">
                  <Upload className="w-4 h-4 text-zinc-500 mb-1" />
                  <span className="text-[10px] text-zinc-400">Upload Logo</span>
                  <input type="file" className="hidden" accept="image/png,image/jpeg" onChange={handleLogoUpload} />
                </label>
              )}
            </div>
            <div>
              <label className="block text-xs font-medium text-zinc-400 mb-1.5">Background Image</label>
              {newClientBackgroundSrc ? (
                <div className="relative w-full h-16 rounded-lg border border-zinc-700 bg-zinc-800/50 flex items-center justify-center overflow-hidden group">
                  <img src={newClientBackgroundSrc} alt="Background" className="w-full h-full object-cover" />
                  <button 
                    onClick={() => setNewClientBackgroundSrc(null)}
                    className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center text-xs font-medium transition-opacity backdrop-blur-sm text-white"
                  >
                    Remove
                  </button>
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center w-full h-16 border border-zinc-800 border-dashed rounded-lg cursor-pointer bg-zinc-900/30 hover:bg-zinc-800/50 transition-colors">
                  <ImageIcon className="w-4 h-4 text-zinc-500 mb-1" />
                  <span className="text-[10px] text-zinc-400">Upload BG</span>
                  <input type="file" className="hidden" accept="image/*" onChange={handleBackgroundUpload} />
                </label>
              )}
            </div>
          </div>
          
          <div>
            <div className="block text-xs font-medium text-zinc-400 mb-1.5 flex items-center justify-between">
              <span>Brand Fonts (.ttf, .otf)</span>
              <label className="text-indigo-400 hover:text-indigo-300 cursor-pointer flex items-center gap-1">
                <Plus className="w-3 h-3" /> Add Font
                <input type="file" className="hidden" accept=".ttf,.otf" multiple onChange={handleFontUpload} />
              </label>
            </div>
            {newClientFonts.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-2">
                {newClientFonts.map((font, idx) => (
                  <div key={idx} className="flex items-center gap-1.5 bg-zinc-800 px-2.5 py-1.5 rounded-md border border-zinc-700">
                    <span className="text-xs text-zinc-300 truncate max-w-[120px]">{font.name}</span>
                    <button onClick={() => removeFont(idx)} className="text-zinc-500 hover:text-red-400">
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <p className="text-xs text-zinc-500">
            Tip: You can include "Title: [text]", "Subtitle: [text]", and "CTA: [text]" in the guidelines to auto-fill those fields when this client is selected.
          </p>
          <button
            onClick={selectedClientId ? handleSaveClient : handleAddClient}
            disabled={!newClientName.trim()}
            className="w-full py-2.5 bg-zinc-800 hover:bg-zinc-700 disabled:bg-zinc-900 disabled:text-zinc-600 text-white rounded-lg text-sm font-medium transition-colors flex items-center justify-center gap-2"
          >
            {selectedClientId ? <Save className="w-4 h-4" /> : <Plus className="w-4 h-4" />} 
            {selectedClientId ? 'Save Client' : 'Add Client'}
          </button>
        </div>

        {/* Client List */}
        <div className="space-y-3 max-h-[280px] overflow-y-auto pr-2 custom-scrollbar">
          {clients.length === 0 ? (
            <div className="text-center text-zinc-500 text-sm py-8">No clients added yet.</div>
          ) : (
            clients.map(client => (
              <div 
                key={client.id}
                className={`p-4 rounded-xl border transition-colors cursor-pointer flex items-start justify-between group ${
                  selectedClientId === client.id 
                    ? 'bg-indigo-500/10 border-indigo-500/50' 
                    : 'bg-zinc-900 border-zinc-800 hover:border-zinc-700'
                }`}
                onClick={() => handleSelectClient(client)}
              >
                <div>
                  <div className="flex items-center gap-2">
                    {client.logoSrc && (
                      <img src={client.logoSrc} alt={`${client.name} logo`} className="w-5 h-5 object-contain rounded-sm" />
                    )}
                    <h4 className={`font-medium ${selectedClientId === client.id ? 'text-indigo-300' : 'text-zinc-200'}`}>
                      {client.name}
                    </h4>
                    {selectedClientId === client.id && <CheckCircle2 className="w-4 h-4 text-indigo-400" />}
                  </div>
                  <p className="text-xs text-zinc-500 mt-1 line-clamp-2">{client.brandGuidelines || 'No guidelines provided.'}</p>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    handleDeleteClient(client.id);
                  }}
                  className="p-1.5 text-zinc-600 hover:text-red-400 hover:bg-red-400/10 rounded-lg transition-colors opacity-0 group-hover:opacity-100"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
