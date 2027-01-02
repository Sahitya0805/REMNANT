import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import type { OrderMemory } from './types/memory';
import type { Remix } from './types/relive';
import { StorageUtils } from './utils/storage';
import { clearReliveLink, nextOccasion, takeReliveLink } from './utils/occasions';
import { SavedOrders } from './utils/savedOrders';
import { INITIAL_ORDER_MEMORIES } from './data/initialOrders';
import { fetchSwiggyMemories, logoutOfSwiggy } from './ai/dataAdapter';
import { dishFor } from './stage/dishFor';
import type { StageItem } from './stage/dishStage';
import { AboutView } from './components/AboutView';
import { AddOrderSheet } from './components/AddOrderSheet';
import { CalendarView } from './components/CalendarView';
import { DishStage } from './components/DishStage';
import { Header } from './components/Header';
import { HomeView } from './components/HomeView';
import { MemoriesView } from './components/MemoriesView';
import { MemoryDetail } from './components/MemoryDetail';
import { Menu } from './components/Menu';
import { RecallView } from './components/RecallView';
import { PictureSheet, type PictureRequest } from './components/PictureSheet';
import { ReliveView } from './components/ReliveView';
import { SplitSheet } from './components/SplitSheet';
import { SwiggyLoginGate } from './components/SwiggyLoginGate';
import { TableView } from './components/TableView';
import { YearView } from './components/YearView';
import { clearPhotoCache, useOrderPhotos } from './ai/photos';
import { pickForNow } from './ai/pick';
import { BattleView } from './components/play/BattleView';
import { CatchView } from './components/play/CatchView';
import { FlyView } from './components/play/FlyView';
import { PartyView } from './components/play/PartyView';
import { PileView } from './components/play/PileView';
import { PlayView, type Game } from './components/play/PlayView';
import { QuizView } from './components/play/QuizView';
import { ReelView, type Reel } from './components/ReelView';
import { downloadBackup, readBackup } from './utils/backup';
import { photosOf } from './utils/photo';
import { useBackButton } from './utils/backButton';
import { onShake } from './utils/shake';

type Screen = 'home' | 'recall' | 'memories' | 'calendar' | 'year' | 'about';
type Session = 'loading' | 'signed_out' | 'live' | 'sample';

/** The dishes that take turns behind the login text. */
const LOGIN_DISHES: StageItem[] = [{ dish: 'cake' }, { dish: 'biryani' }, { dish: 'ramen' }, { dish: 'dosa' }, { dish: 'coffee' }];
const LOGIN_TURN_MS = 5000;

/** Reads the ?login=... reason left by /callback, then removes it from the address bar. */
function takeLoginProblem(): string | null {
  const problem = new URLSearchParams(window.location.search).get('login');
  if (problem) window.history.replaceState(null, '', window.location.pathname);
  return problem;
}

export function App() {
  const [session, setSession] = useState<Session>('loading');
  const [swiggyReason, setSwiggyReason] = useState<string>();
  const [loginProblem, setLoginProblem] = useState<string | null>(takeLoginProblem);
  const [swiggyMemories, setSwiggyMemories] = useState<OrderMemory[]>([]);
  const [unavailable, setUnavailable] = useState<string[]>([]);
  const [customMemories, setCustomMemories] = useState<OrderMemory[]>(() => {
    StorageUtils.migrateLegacy();
    return StorageUtils.getCustomMemories();
  });
  const [screen, setScreen] = useState<Screen>('home');
  const [savedOrders, setSavedOrders] = useState<OrderMemory[]>([]);
  const [sampleNotes, setSampleNotes] = useState<OrderMemory[]>([]);
  const [query, setQuery] = useState({ text: '', id: 0 });
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const [refresh, setRefresh] = useState<'idle' | 'busy' | 'failed'>('idle');
  const [openId, setOpenId] = useState<string | null>(null);
  const [loginDish, setLoginDish] = useState(0);
  const [reliveMemory, setReliveMemory] = useState<OrderMemory | null>(null);
  const [remix, setRemix] = useState<Remix>({});
  const [orderShows, setOrderShows] = useState<StageItem | null>(null);
  const [isSent, setIsSent] = useState(false);
  const [tableMemory, setTableMemory] = useState<OrderMemory | null>(null);
  const [game, setGame] = useState<Game | 'list' | null>(null);
  const [reel, setReel] = useState<Reel | null>(null);
  const [moment, setMoment] = useState<{ name: 'spin' | 'blow'; id: number }>();
  const [splitting, setSplitting] = useState<OrderMemory | null>(null);
  const [isAway, setIsAway] = useState(false);
  const [picture, setPicture] = useState<PictureRequest | null>(null);
  const [shownId, setShownId] = useState<string | null>(null);
  const [reliveLink, setReliveLink] = useState<string | null>(takeReliveLink);
  const hasNewOrder = useRef(false);

  const isSample = session === 'sample';
  const keptOrders = isSample ? sampleNotes : savedOrders;

  // A saved order replaces Swiggy's copy, and stays after Swiggy stops returning it.
  const orders = useMemo(() => {
    const keptIds = new Set(keptOrders.map(memory => memory.id));
    const recent = isSample ? INITIAL_ORDER_MEMORIES : swiggyMemories;
    return [...customMemories, ...keptOrders, ...recent.filter(memory => !keptIds.has(memory.id))]
      .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`));
  }, [customMemories, isSample, keptOrders, swiggyMemories]);

  const { photos, isWaiting } = useOrderPhotos(orders, shownId ?? nextOccasion(orders)?.memory.id ?? orders[0]?.id, session === 'live');
  const memories = useMemo(() => orders.map(memory => {
    const found = photos[memory.id];
    if (!found) return memory;
    const { byName, total = memory.totalAmount } = found;
    const items = memory.items.some(item => item.image) ? memory.items : memory.items.map(item => (byName[item.name.slice(0, 200)] ? { ...item, image: byName[item.name.slice(0, 200)] } : item));
    return { ...memory, items, totalAmount: total };
  }), [orders, photos]);

  const keptIds = useMemo(
    () => new Set([...customMemories, ...keptOrders].map(memory => memory.id)),
    [customMemories, keptOrders]
  );

  // Home opens on the next occasion if one is near, or else on the latest order.
  const shown = memories.find(memory => memory.id === shownId) ?? nextOccasion(memories)?.memory ?? memories[0];

  const stageItems = memories.map((memory): StageItem => (orderShows && memory.id === reliveMemory?.id ? orderShows : { dish: dishFor(memory), ...photosOf(memory), isWaiting: isWaiting(memory.id) }));

  /** Loads live orders. If Swiggy can't give them, says why and leaves any loaded orders in place. */
  const syncSwiggy = useCallback(async (): Promise<'done' | 'busy' | 'sync_error'> => {
    const result = await fetchSwiggyMemories();
    setSwiggyReason(result.state === 'error' ? result.reason : undefined);
    if (result.state === 'error') return result.isBusy ? 'busy' : 'sync_error';
    if (result.state === 'signed_out') {
      setSwiggyMemories([]);
      setSession('signed_out');
      return 'done';
    }
    setSwiggyMemories(result.memories);
    setUnavailable(result.unavailable);
    setIsAway(false);
    setLoginProblem(null);
    setSession('live');
    return 'done';
  }, []);

  const openArchive = useCallback(async () => {
    setSession('loading');
    // Without storage (some private windows) the app still works, just with nothing saved.
    const saved = await SavedOrders.all().catch(() => []);
    setSavedOrders(saved);
    const outcome = await syncSwiggy();
    if (outcome !== 'done') {
      // Without internet, or while Swiggy is down, what was saved here can still be looked at.
      if (saved.length || StorageUtils.getCustomMemories().length) {
        setIsAway(true);
        setSession('live');
        return;
      }
      setLoginProblem(outcome);
      setSession('signed_out');
    }
  }, [syncSwiggy]);

  useEffect(() => {
    void openArchive();
  }, [openArchive]);

  // Each screen starts at its top.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [screen]);

  const isSignedOut = session === 'loading' || session === 'signed_out';
  useEffect(() => {
    if (!isSignedOut || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(() => setLoginDish(dish => (dish + 1) % LOGIN_DISHES.length), LOGIN_TURN_MS);
    return () => clearInterval(timer);
  }, [isSignedOut]);

  const handleLogout = () => {
    if (session === 'live') void logoutOfSwiggy();
    clearPhotoCache();
    setSwiggyMemories([]);
    setSampleNotes([]);
    setShownId(null);
    goTo('home');
    setLoginProblem(null);
    setIsAway(false);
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
    return true;
  };

  const handleRestore = async (file: File): Promise<number | null> => {
    const found = await readBackup(file);
    if (!found) return null;
    const isNew = found.filter(memory => !keptIds.has(memory.id));
    try {
      for (const memory of isNew) await SavedOrders.save(memory);
    } catch (error) {
      console.error('Bringing back a backup failed:', error);
      return null;
    }
    // Choosing the file is a choice to keep them here.
    if (isNew.length) SavedOrders.recordConsent();
    setSavedOrders(list => [...isNew, ...list]);
    return isNew.length;
  };

  // Leaving a game goes back to the list of them.
  const closeGame = useCallback(() => setGame(now => (now === 'list' ? null : 'list')), []);
  const closeReel = useCallback(() => setReel(null), []);
  const closeSplit = useCallback(() => setSplitting(null), []);
  const closePicture = useCallback(() => setPicture(null), []);
  const closeMenu = useCallback(() => setIsMenuOpen(false), []);
  const closeAdding = useCallback(() => setIsAdding(false), []);
  const closeDetail = useCallback(() => setOpenId(null), []);

  const goTo = (next: Screen) => {
    setIsMenuOpen(false);
    setScreen(next);
  };

  const handleAsk = (text: string) => {
    setQuery(last => ({ text, id: last.id + 1 }));
    goTo('recall');
  };

  const handleRefresh = async () => {
    setRefresh('busy');
    const isDone = await syncSwiggy() === 'done';
    setRefresh(isDone ? 'idle' : 'failed');
    if (isDone) goTo('home');
  };

  const showAtHome = (memory: OrderMemory) => {
    setShownId(memory.id);
    goTo('home');
  };

  const openFromGame = (memory: OrderMemory) => {
    setGame(null);
    showAtHome(memory);
  };

  const openTable = (memory: OrderMemory) => {
    setOpenId(null);
    setShownId(memory.id);
    setIsSent(false);
    setTableMemory(memory);
  };

  /** Has it again: a table for a place someone went to, or an order for everything else. */
  const openRelive = (memory: OrderMemory, changes: Remix = {}) => {
    if (memory.category === 'Dineout') {
      openTable(memory);
      return;
    }
    setOpenId(null);
    setShownId(memory.id);
    setRemix(changes);
    setIsSent(false);
    setReliveMemory(memory);
  };

  /** A wheel of dishes picks something to have now. */
  const pick = () => {
    const picked = pickForNow(memories, shown);
    if (!picked) {
      closeMenu();
      return;
    }
    setMoment(last => ({ name: 'spin', id: (last?.id ?? 0) + 1 }));
    showAtHome(picked);
  };

  /** Marks a kept memory as ordered again. */
  const handleOrdered = (memory: OrderMemory, hasOriginal: boolean) => {
    if (isSample) return;
    hasNewOrder.current = true;
    // A stand-in isn't the same meal again.
    if (!hasOriginal) return;
    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
    const kept = savedOrders.find(other => other.id === memory.id);
    if (kept && !kept.relivedOn?.includes(today)) {
      void handleSaveNote({ ...kept, relivedOn: [...kept.relivedOn ?? [], today] });
    }
  };

  const closeRelive = () => {
    setReliveMemory(null);
    setOrderShows(null);
    setTableMemory(null);
    setIsSent(false);
    // Picks up the new order. Waits until now so an expired login can't close the screen mid-order.
    if (hasNewOrder.current) void syncSwiggy();
    hasNewOrder.current = false;
  };

  // One step back closes whatever is on top. An order being placed or a table being booked stays open.
  const isCommitted = () => Boolean(document.querySelector('.order-panel')) && !document.querySelector('.order-panel .bar-end button');
  const goBack = () => {
    if (picture) closePicture();
    else if (splitting) closeSplit();
    else if (reel) closeReel();
    else if (reliveMemory || tableMemory) { if (!isCommitted()) closeRelive(); }
    else if (openId) closeDetail();
    else if (isAdding) closeAdding();
    else if (isMenuOpen) closeMenu();
    else if (game) closeGame();
    else goTo('home');
  };
  useBackButton(Boolean(picture || splitting || reel || reliveMemory || tableMemory || openId || isAdding || isMenuOpen || game || screen !== 'home'), goBack);

  // Shaking a phone at home does the same as "Pick for me".
  const canShake = !isSignedOut && screen === 'home' && !reliveMemory && !tableMemory && !isMenuOpen && !isAdding && !openId && !game;
  const latestPick = useRef(pick);
  useEffect(() => { latestPick.current = pick; });
  useEffect(() => (canShake ? onShake(() => latestPick.current()) : undefined), [canShake]);

  if (isSignedOut) {
    return (
      <>
        <DishStage key="stage" items={LOGIN_DISHES} index={loginDish} mode="login" onGo={setLoginDish} />
        <SwiggyLoginGate
          loading={session === 'loading'}
          problem={loginProblem}
          reason={swiggyReason}
          onRetry={openArchive}
          onExploreSample={() => setSession('sample')}
        />
      </>
    );
  }

  const isLive = session === 'live';
  const linkedMemory = isLive && reliveLink ? memories.find(memory => memory.id === reliveLink) : undefined;
  const closeReliveLink = () => {
    clearReliveLink();
    setReliveLink(null);
  };

  const opened = memories.find(memory => memory.id === openId);
  const isCovered = Boolean(opened || isMenuOpen || isAdding || game || (screen !== 'home' && !reliveMemory && !tableMemory));
  const isOrdering = Boolean(reliveMemory || tableMemory);
  const index = shown ? memories.indexOf(shown) : 0;

  const note = !isLive
    ? 'Sample orders'
    : isAway
    ? `${navigator.onLine ? "Swiggy didn't answer." : "You're offline."} Showing your saved meals.`
    : unavailable.length > 0
      ? `Swiggy didn't return your ${unavailable.join(' or ')} orders this time.`
      : swiggyMemories.length === 0 ? 'Swiggy returned no recent orders for this account.' : undefined;

  return (
    <>
      <DishStage
        key="stage"
        items={stageItems}
        index={index}
        mode={isOrdering ? (isSent ? 'sent' : 'order') : isCovered ? 'covered' : 'home'}
        onGo={next => memories[next] && setShownId(memories[next].id)}
        moment={moment}
      />

      <div className={`app ${screen === 'home' ? 'is-home' : ''} ${isOrdering ? 'invisible' : ''}`} inert={Boolean(isOrdering || opened || isMenuOpen || isAdding || picture || splitting || reel || game)}>
        <Header
          note={screen === 'home' ? note : undefined}
          count={screen === 'home' && shown ? `${index + 1}/${memories.length}` : undefined}
          onHome={() => goTo('home')}
          onMenu={() => { setRefresh('idle'); setIsMenuOpen(true); }}
        />

        {isLive && reliveLink && !isOrdering && (
          <div role="status" className="reminder">
            {linkedMemory ? (
              <>
                <span>Your reminder: {linkedMemory.festivalOrEvent ?? linkedMemory.title}</span>
                <button onClick={() => { openRelive(linkedMemory); closeReliveLink(); }} className="link">Order again</button>
              </>
            ) : (
              <span>The memory in your reminder isn't saved in this browser. Open the link where you saved it.</span>
            )}
            <button onClick={closeReliveLink} className="link">Dismiss</button>
          </div>
        )}

        {/* On home only the words take clicks, so the dish behind them can be swiped. */}
        <main>
          {screen === 'home' && (shown ? (
            <HomeView
              memories={memories}
              current={shown}
              isCovered={isOrdering || isCovered}
              onShow={memory => setShownId(memory.id)}
              keptIds={keptIds}
              isSample={isSample}
              onOpen={memory => setOpenId(memory.id)}
              onRelive={openRelive}
              onBlow={() => setMoment(last => ({ name: 'blow', id: (last?.id ?? 0) + 1 }))}
            />
          ) : (
            <div className="page">
              <h1>No orders yet</h1>
              <p className="page-lead">Order something on Swiggy, then come back to save it as a memory. You can also add an old meal yourself.</p>
              <button onClick={() => setIsAdding(true)} className="line-action is-inline">Add an order</button>
            </div>
          ))}
          {screen === 'recall' && <RecallView key={query.id} memories={memories} firstQuery={query.text} onShow={showAtHome} onRelive={openRelive} onTable={openTable} />}
          {screen === 'memories' && (
            <MemoriesView
              memories={memories}
              keptCount={keptIds.size}
              onShow={showAtHome}
              onRelive={openRelive}
              onForgetAll={handleForgetAll}
              onBackup={isSample ? undefined : () => downloadBackup(memories.filter(memory => keptIds.has(memory.id)))}
              onRestore={isSample ? undefined : handleRestore}
            />
          )}
          {screen === 'calendar' && <CalendarView memories={memories} onShow={showAtHome} onRelive={openRelive} />}
          {screen === 'year' && <YearView memories={memories} isSample={isSample} onShare={setPicture} onPlay={setReel} />}
          {screen === 'about' && <AboutView isLive={isLive} />}
        </main>
      </div>

      {isMenuOpen && (
        <Menu
          isLive={isLive}
          isRefreshing={refresh === 'busy'}
          refreshFailed={refresh === 'failed'}
          onAsk={handleAsk}
          onMemories={() => goTo('memories')}
          onCalendar={() => goTo('calendar')}
          onYear={() => goTo('year')}
          onPick={pick}
          onPlay={() => { setIsMenuOpen(false); setGame('list'); }}
          onAdd={() => { setIsMenuOpen(false); setIsAdding(true); }}
          onAbout={() => goTo('about')}
          onRefresh={() => void handleRefresh()}
          onLogout={handleLogout}
          onClose={closeMenu}
        />
      )}

      {isAdding && (
        <AddOrderSheet
          onAdd={memory => {
            setCustomMemories(StorageUtils.addCustomMemory(memory));
            setIsAdding(false);
            showAtHome(memory);
          }}
          onClose={closeAdding}
        />
      )}

      {opened && (
        <div inert={Boolean(picture || splitting)}><MemoryDetail
          key={opened.id}
          memory={opened}
          isKept={keptIds.has(opened.id)}
          isSample={isSample}
          onSave={handleSaveNote}
          onForget={handleForget}
          onClose={closeDetail}
          onRelive={openRelive}
          onTable={openTable}
          onSplit={setSplitting}
          onShare={setPicture}
        /></div>
      )}

      {game === 'list' && <PlayView count={memories.length} onPlay={setGame} onClose={closeGame} />}
      {game === 'battle' && <BattleView memories={memories} onOrder={memory => { setGame(null); openRelive(memory); }} onClose={closeGame} />}
      {game === 'fly' && <FlyView memories={memories} onOpen={openFromGame} onClose={closeGame} />}
      {game === 'quiz' && <QuizView memories={memories} onClose={closeGame} />}
      {game === 'party' && <PartyView memories={memories} onClose={closeGame} />}
      {game === 'pile' && <PileView memories={memories} onOpen={openFromGame} onClose={closeGame} />}
      {game === 'catch' && <CatchView memories={memories} onClose={closeGame} />}
      {reel && <ReelView reel={reel} onClose={closeReel} />}
      {splitting && <SplitSheet memory={splitting} onClose={closeSplit} />}
      {picture && <PictureSheet picture={picture} onClose={closePicture} />}

      {tableMemory && (
        <TableView
          key={tableMemory.id}
          memory={tableMemory}
          isSample={isSample}
          isSent={isSent}
          onBooked={() => setIsSent(true)}
          onClose={closeRelive}
        />
      )}

      {reliveMemory && (
        <ReliveView
          key={reliveMemory.id}
          memory={reliveMemory}
          memories={memories}
          isKept={keptIds.has(reliveMemory.id)}
          firstRemix={remix}
          isSample={isSample}
          isSent={isSent}
          onSent={() => setIsSent(true)}
          onOrdered={handleOrdered}
          onShow={setOrderShows}
          onOpenMemory={() => { closeRelive(); setOpenId(reliveMemory.id); }}
          onClose={closeRelive}
        />
      )}
    </>
  );
}

export default App;
