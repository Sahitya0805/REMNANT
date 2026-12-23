import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type { OrderMemory } from './types/memory';
import type { Remix } from './types/relive';
import { StorageUtils } from './utils/storage';
import { clearReliveLink, takeReliveLink } from './utils/occasions';
import { SavedOrders } from './utils/savedOrders';
import { INITIAL_ORDER_MEMORIES } from './data/initialOrders';
import { fetchSwiggyMemories, logoutOfSwiggy } from './ai/dataAdapter';
import { SwiggyLoginGate } from './components/SwiggyLoginGate';
import { Header } from './components/Header';
import type { ActiveTab } from './components/Header';
import { FirstMemoryView } from './components/FirstMemoryView';
import { ManifestoView } from './components/ManifestoView';
import { ArchiveView } from './components/ArchiveView';
import { AgentCopilotView } from './components/AgentCopilotView';
import { MemoryReplayTheater } from './components/MemoryReplayTheater';
import { ReliveView } from './components/ReliveView';
import { HorizontalTimeRiver } from './components/HorizontalTimeRiver';
import { ProfileView } from './components/ProfileView';
import { SwiggySyncModal } from './components/SwiggySyncModal';
import { CinematicWrappedMovie } from './components/CinematicWrappedMovie';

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
  const [themeMode, setThemeMode] = useState<'light' | 'dark'>('light');
  
  const [isSyncModalOpen, setIsSyncModalOpen] = useState(false);
  const [isWrappedMovieOpen, setIsWrappedMovieOpen] = useState(false);
  const [replayTheaterMemory, setReplayTheaterMemory] = useState<OrderMemory | null>(null);
  const [reliveMemory, setReliveMemory] = useState<OrderMemory | null>(null);
  const [remix, setRemix] = useState<Remix>({});
  const [reliveLink, setReliveLink] = useState<string | null>(takeReliveLink);
  const hasNewOrder = useRef(false);
  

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
    document.body.classList.toggle('theme-dark', themeMode === 'dark');
  }, [themeMode]);

  // Each screen starts at its top.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activeTab, skippedFirst]);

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
    setActiveTab('recall');
  };

  const handleAddMemory = (newMemory: OrderMemory) => {
    setCustomMemories(StorageUtils.addCustomMemory(newMemory));
  };

  const openRelive = (memory: OrderMemory, changes: Remix = {}) => {
    setRemix(changes);
    setReliveMemory(memory);
  };

  /** Marks a kept memory as ordered again. */
  const handleOrdered = (memory: OrderMemory) => {
    if (isSample) return;
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const kept = savedOrders.find(other => other.id === memory.id);
    if (kept && !kept.relivedOn?.includes(today)) {
      void handleSaveNote({ ...kept, relivedOn: [...kept.relivedOn ?? [], today] });
    }
    hasNewOrder.current = true;
  };

  const closeRelive = () => {
    setReliveMemory(null);
    // Picks up the new order. Waits until now so an expired login can't close the screen mid-order.
    if (hasNewOrder.current) void syncSwiggy();
    hasNewOrder.current = false;
  };

  const handleToggleTheme = () => {
    setThemeMode(prev => (prev === 'light' ? 'dark' : 'light'));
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
  const linkedMemory = isLive && reliveLink ? memories.find(memory => memory.id === reliveLink) : undefined;
  const closeReliveLink = () => {
    clearReliveLink();
    setReliveLink(null);
  };
  const showFirstMemory = activeTab === 'archive' && !skippedFirst && keptIds.size === 0 && memories.length > 0;

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] flex flex-col font-sans">
      
      <Header
        activeTab={activeTab}
        setActiveTab={(tab) => {
          setInitialCopilotQuery('');
          setActiveTab(tab);
        }}
        onOpenSyncModal={() => setIsSyncModalOpen(true)}
        isLive={isLive}
        onLogout={handleLogout}
        isDark={themeMode === 'dark'}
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

      {isLive && reliveLink && !reliveMemory && (
        <div role="status" className="px-4 py-4 flex flex-wrap items-center justify-center gap-3 bg-[var(--accent-color)] text-white text-center">
          {linkedMemory ? (
            <>
              <span>Your reminder: {linkedMemory.festivalOrEvent ?? linkedMemory.title}</span>
              <button onClick={() => { openRelive(linkedMemory); closeReliveLink(); }} className="px-4 py-2 rounded-lg bg-white text-[#8F1D53] font-bold">Have it again</button>
            </>
          ) : (
            <span>The memory in your reminder isn't saved in this browser. Open the link where you saved it.</span>
          )}
          <button onClick={closeReliveLink} className="px-3 py-2 underline">Dismiss</button>
        </div>
      )}

      <main className="flex-1 pb-16 relative z-10">
        {activeTab === 'manifesto' && (
          <ManifestoView
            onEnterArchive={() => {
              if (heroSearchQuery) {
                handleAskAgent(heroSearchQuery);
              } else {
                setActiveTab('archive');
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
          <ArchiveView
            memories={memories}
            keptIds={keptIds}
            isSample={isSample}
            onSelectMemory={(mem) => setReplayTheaterMemory(mem)}
            onRelive={openRelive}
            onAsk={handleAskAgent}
          />
        )}

        {activeTab === 'recall' && (
          <AgentCopilotView
            memories={memories}
            onRelive={openRelive}
            key={initialCopilotQuery}
            initialQuery={initialCopilotQuery}
          />
        )}

        {activeTab === 'rewind' && (
          <HorizontalTimeRiver
            memories={memories}
            onSelectMemory={(mem) => setReplayTheaterMemory(mem)}
            onRelive={openRelive}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            isLive={isLive}
            keptCount={keptIds.size}
            onForgetAll={handleForgetAll}
            memories={memories}
            onSelectMemory={(mem) => setReplayTheaterMemory(mem)}
            onRelive={openRelive}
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
        onRelive={openRelive}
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

      {reliveMemory && (
        <ReliveView
          key={reliveMemory.id}
          memory={reliveMemory}
          firstRemix={remix}
          isSample={isSample}
          onOrdered={handleOrdered}
          onClose={closeRelive}
        />
      )}

      <footer className="border-t border-[var(--border-color)] py-8 px-6 text-center text-sm text-[var(--text-secondary)]">
        <button className="font-logo text-lg text-[var(--text-primary)]" onClick={() => setActiveTab('manifesto')}>Remnant</button>
        <p>The memories behind every order.</p>
      </footer>

    </div>
  );
}

export default App;
