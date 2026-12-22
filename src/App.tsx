import { useState, useEffect, useCallback, useMemo } from 'react';
import type { OrderMemory } from './types/memory';
import { StorageUtils } from './utils/storage';
import { SavedOrders } from './utils/savedOrders';
import { INITIAL_ORDER_MEMORIES } from './data/initialOrders';
import { fetchSwiggyMemories, logoutOfSwiggy } from './ai/dataAdapter';
import { SwiggyLoginGate } from './components/SwiggyLoginGate';
import { Header } from './components/Header';
import type { ActiveTab } from './components/Header';
import { VisionOnboarding } from './components/VisionOnboarding';
import { FirstMemoryView } from './components/FirstMemoryView';
import { ManifestoView } from './components/ManifestoView';
import { Living3DGalaxy } from './components/Living3DGalaxy';
import { AgentCopilotView } from './components/AgentCopilotView';
import { MemoryReplayTheater } from './components/MemoryReplayTheater';
import { HorizontalTimeRiver } from './components/HorizontalTimeRiver';
import { ProfileView } from './components/ProfileView';
import { SwiggySyncModal } from './components/SwiggySyncModal';
import { CinematicWrappedMovie } from './components/CinematicWrappedMovie';
import { CustomParticleCursor } from './components/CustomParticleCursor';
import { FloatingBackground } from './components/FloatingBackground';
import { MemoryThreadCursor } from './components/MemoryThreadCursor';
import { CinematicFoldTransition } from './components/CinematicFoldTransition';
import { CheckCircle2 } from 'lucide-react';

type Session = 'loading' | 'signed_out' | 'live' | 'sample';

/** Reads the ?login=... reason left by /callback, then removes it from the address bar. */
function takeLoginProblem(): string | null {
  const problem = new URLSearchParams(window.location.search).get('login');
  if (problem) window.history.replaceState(null, '', window.location.pathname);
  return problem;
}

export function App() {
  const [session, setSession] = useState<Session>('loading');
  const [loginProblem, setLoginProblem] = useState<string | null>(takeLoginProblem);
  const [swiggyMemories, setSwiggyMemories] = useState<OrderMemory[]>([]);
  const [unavailable, setUnavailable] = useState<string[]>([]);
  const [customMemories, setCustomMemories] = useState<OrderMemory[]>(() => {
    StorageUtils.migrateLegacy();
    return StorageUtils.getCustomMemories();
  });
  const [activeTab, setActiveTab] = useState<ActiveTab>('archive');
  const [savedOrders, setSavedOrders] = useState<OrderMemory[]>([]);
  const [sampleNotes, setSampleNotes] = useState<OrderMemory[]>([]);
  const [skippedFirst, setSkippedFirst] = useState(false);
  const [initialCopilotQuery, setInitialCopilotQuery] = useState('');
  const [heroSearchQuery, setHeroSearchQuery] = useState('');
  const [themeMode, setThemeMode] = useState<'parchment' | 'noir'>('noir');
  
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [isWrappedMovieOpen, setIsWrappedMovieOpen] = useState(false);
  const [replayTheaterMemory, setReplayTheaterMemory] = useState<OrderMemory | null>(null);
  const [reorderSuccessMemory, setReorderSuccessMemory] = useState<OrderMemory | null>(null);
  
  // Cinematic Fold Transition state
  const [isFoldTransitionActive, setIsFoldTransitionActive] = useState(false);
  const [targetTab, setTargetTab] = useState<ActiveTab | null>(null);

  const isSample = session === 'sample';
  const keptOrders = isSample ? sampleNotes : savedOrders;

  // A saved order replaces Swiggy's copy, and stays after Swiggy stops returning it.
  const memories = useMemo(() => {
    const keptIds = new Set(keptOrders.map(memory => memory.id));
    const recent = isSample ? INITIAL_ORDER_MEMORIES : swiggyMemories;
    return [...customMemories, ...keptOrders, ...recent.filter(memory => !keptIds.has(memory.id))]
      .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
  }, [customMemories, isSample, keptOrders, swiggyMemories]);

  const keptIds = useMemo(
    () => new Set([...customMemories, ...keptOrders].map(memory => memory.id)),
    [customMemories, keptOrders]
  );

  /** Loads live orders. Returns false if Swiggy couldn't be reached, leaving any loaded orders in place. */
  const syncSwiggy = useCallback(async (): Promise<boolean> => {
    const result = await fetchSwiggyMemories();
    if (result.state === 'error') return false;
    if (result.state === 'signed_out') {
      setSwiggyMemories([]);
      setSession('signed_out');
      return true;
    }
    setSwiggyMemories(result.memories);
    setUnavailable(result.unavailable);
    setLoginProblem(null);
    setSession('live');
    return true;
  }, []);

  const openArchive = useCallback(async () => {
    setSession('loading');
    // Without storage (some private windows) the app still works, just with nothing saved.
    setSavedOrders(await SavedOrders.all().catch(() => []));
    if (!(await syncSwiggy())) {
      setLoginProblem('sync_error');
      setSession('signed_out');
    }
  }, [syncSwiggy]);

  useEffect(() => {
    void openArchive();
  }, [openArchive]);

  // Toggle Theme mode class on document.body
  useEffect(() => {
    if (themeMode === 'parchment') {
      document.body.classList.add('theme-parchment');
    } else {
      document.body.classList.remove('theme-parchment');
    }
  }, [themeMode]);

  const handleLogout = () => {
    if (session === 'live') void logoutOfSwiggy();
    setSwiggyMemories([]);
    setSampleNotes([]);
    setSkippedFirst(false);
    setActiveTab('archive');
    setLoginProblem(null);
    setSession('signed_out');
  };

  const handleSaveNote = async (memory: OrderMemory): Promise<boolean> => {
    const withMemory = (list: OrderMemory[]) => [memory, ...list.filter(other => other.id !== memory.id)];
    if (isSample) {
      setSampleNotes(withMemory);
    } else {
      try {
        await SavedOrders.save(memory);
      } catch (error) {
        console.error('Saving a memory failed:', error);
        return false;
      }
      setSavedOrders(withMemory);
      setCustomMemories(StorageUtils.removeCustomMemory(memory.id));
    }
    return true;
  };

  const handleForget = async (id: string): Promise<boolean> => {
    if (isSample) {
      setSampleNotes(list => list.filter(memory => memory.id !== id));
    } else {
      try {
        await SavedOrders.remove(id);
      } catch (error) {
        console.error('Deleting a memory failed:', error);
        return false;
      }
      setSavedOrders(list => list.filter(memory => memory.id !== id));
    }
    setCustomMemories(StorageUtils.removeCustomMemory(id));
    return true;
  };

  const handleForgetAll = async (): Promise<boolean> => {
    // Browsing the samples must not delete real saved orders, which aren't on screen then.
    if (!isSample) {
      try {
        await SavedOrders.clear();
      } catch (error) {
        console.error('Deleting saved memories failed:', error);
        return false;
      }
      SavedOrders.withdrawConsent();
      setSavedOrders([]);
    }
    StorageUtils.clearCustomMemories();
    setCustomMemories([]);
    setSampleNotes([]);
    setSkippedFirst(true);
    return true;
  };

  const handleAskAgent = (query: string) => {
    setInitialCopilotQuery(query);
    triggerFoldTransition('recall');
  };

  const triggerFoldTransition = (tab: ActiveTab) => {
    setTargetTab(tab);
    setIsFoldTransitionActive(true);
  };

  const handleFoldTransitionComplete = () => {
    setIsFoldTransitionActive(false);
    if (targetTab) {
      setActiveTab(targetTab);
      setTargetTab(null);
    }
  };

  const handleAddMemory = (newMemory: OrderMemory) => {
    setCustomMemories(StorageUtils.addCustomMemory(newMemory));
  };

  const handleReorder = (mem: OrderMemory) => {
    setReorderSuccessMemory(mem);
    setTimeout(() => {
      setReorderSuccessMemory(null);
    }, 3000);
  };

  const handleToggleTheme = () => {
    setThemeMode(prev => (prev === 'noir' ? 'parchment' : 'noir'));
  };

  if (session === 'loading' || session === 'signed_out') {
    return (
      <SwiggyLoginGate
        loading={session === 'loading'}
        problem={loginProblem}
        onRetry={openArchive}
        onExploreSample={() => setSession('sample')}
      />
    );
  }

  const isLive = session === 'live';
  const showFirstMemory = activeTab === 'archive' && !skippedFirst && keptIds.size === 0 && memories.length > 0;

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] flex flex-col font-sans relative selection:bg-[var(--accent-color)] selection:text-white transition-colors duration-400">
      
      {/* 3D Clean Ambient Particle Background & Signature Memory Thread */}
      <FloatingBackground />
      <MemoryThreadCursor />
      <CustomParticleCursor />

      {/* Cinematic Fold Screen Transition */}
      <CinematicFoldTransition
        isActive={isFoldTransitionActive}
        onComplete={handleFoldTransitionComplete}
      />

      {showOnboarding && (
        <VisionOnboarding onComplete={() => setShowOnboarding(false)} />
      )}

      <Header
        activeTab={activeTab}
        setActiveTab={(tab) => {
          if (tab === 'archive' || tab === 'recall') {
            triggerFoldTransition(tab);
          } else {
            setActiveTab(tab);
          }
        }}
        onOpenSyncModal={() => setIsSyncModalOpen(true)}
        onOpenWrappedMovie={() => setIsWrappedMovieOpen(true)}
        onOpenOnboarding={() => setShowOnboarding(true)}
        memoryCount={memories.length}
        isLive={isLive}
        onLogout={handleLogout}
        themeMode={themeMode}
        onToggleTheme={handleToggleTheme}
      />

      {(!isLive || unavailable.length > 0 || swiggyMemories.length === 0) && (
        <p role="status" className="relative z-10 px-6 py-3 text-center text-sm border-b border-[var(--border-color)] text-[var(--text-secondary)] bg-[var(--bg-surface)]">
          {!isLive
            ? 'These are sample orders. Log in with Swiggy to see your own.'
            : unavailable.length > 0
              ? `Swiggy didn't return your ${unavailable.join(' or ')} orders this time.`
              : 'Swiggy returned no recent Food or Instamart orders for this account.'}
        </p>
      )}

      <main className="flex-1 pb-16 relative z-10">
        {activeTab === 'manifesto' && (
          <ManifestoView
            onEnterArchive={() => {
              if (heroSearchQuery) {
                handleAskAgent(heroSearchQuery);
              } else {
                triggerFoldTransition('archive');
              }
            }}
            searchQuery={heroSearchQuery}
            onSearchChange={setHeroSearchQuery}
            onOpenSync={() => setIsSyncModalOpen(true)}
          />
        )}

        {showFirstMemory && (
          <FirstMemoryView
            orders={memories}
            isSample={isSample}
            onSave={handleSaveNote}
            onSkip={() => setSkippedFirst(true)}
          />
        )}

        {activeTab === 'archive' && !showFirstMemory && (
          <Living3DGalaxy
            memories={memories}
            keptIds={keptIds}
            onSelectMemory={(mem) => setReplayTheaterMemory(mem)}
            onReorder={handleReorder}
            onAskAgent={handleAskAgent}
          />
        )}

        {activeTab === 'recall' && (
          <AgentCopilotView
            memories={memories}
            onReorder={handleReorder}
            initialQuery={initialCopilotQuery}
          />
        )}

        {activeTab === 'rewind' && (
          <HorizontalTimeRiver
            memories={memories}
            onSelectMemory={(mem) => setReplayTheaterMemory(mem)}
            onReorder={handleReorder}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            isLive={isLive}
            keptCount={keptIds.size}
            onForgetAll={handleForgetAll}
            memories={memories}
            onSelectMemory={(mem) => setReplayTheaterMemory(mem)}
            onReorder={handleReorder}
          />
        )}
      </main>

      <MemoryReplayTheater
        key={replayTheaterMemory?.id}
        memory={replayTheaterMemory}
        isKept={replayTheaterMemory !== null && keptIds.has(replayTheaterMemory.id)}
        isSample={isSample}
        onSave={async (memory) => {
          const saved = await handleSaveNote(memory);
          if (saved) setReplayTheaterMemory(memory);
          return saved;
        }}
        onForget={handleForget}
        onClose={() => setReplayTheaterMemory(null)}
        onReorder={handleReorder}
      />

      <SwiggySyncModal
        isOpen={isSyncModalOpen}
        onClose={() => setIsSyncModalOpen(false)}
        onAddMemory={handleAddMemory}
        isLive={isLive}
        onSync={syncSwiggy}
      />

      <CinematicWrappedMovie
        isOpen={isWrappedMovieOpen && memories.length > 0}
        onClose={() => setIsWrappedMovieOpen(false)}
        memories={memories}
      />

      {reorderSuccessMemory && (
        <div className="fixed bottom-8 right-8 z-50 editorial-card p-4 text-[var(--text-primary)] shadow-2xl flex items-center gap-3 animate-bounce font-mono-meta">
          <div className="w-10 h-10 rounded-xl bg-[var(--accent-color)]/20 text-[var(--accent-color)] border border-[var(--accent-color)]/40 flex items-center justify-center flex-shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <div className="text-xs font-extrabold text-[var(--accent-color)] uppercase tracking-wider">REORDER PREVIEW</div>
            <div className="text-sm font-bold text-[var(--text-primary)]">{reorderSuccessMemory.restaurantOrStore}</div>
            <div className="text-[11px] text-[var(--text-secondary)]">No order was placed. Reorder this in the Swiggy app.</div>
          </div>
        </div>
      )}

      <footer className="border-t border-[var(--border-color)] py-8 text-center text-xs font-mono-meta text-[var(--text-secondary)] bg-[var(--bg-primary)] transition-colors duration-400 relative z-10">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-2 cursor-pointer" onClick={() => setActiveTab('manifesto')}>
            <span className="w-2.5 h-2.5 rounded-full bg-[var(--accent-color)]" />
            <span className="font-extrabold text-[var(--text-primary)] tracking-widest font-logo">REMNANT</span>
          </div>
          <div>
            The memories behind every order.
          </div>
        </div>
      </footer>

    </div>
  );
}

export default App;
