import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { models } from '../models/index.js';
import StartMenu from './room/StartMenu.jsx';
import Workshop from './room/Workshop.jsx';
import OfflineProvider from './offline/OfflineProvider.jsx';
import { buildUrl, collectionsPath, newCopy, readCollection, readSelection, readShelfOrder, rememberSelection, saveCopy, saveShelfOrder } from './collection.js';
import { SAVED_COLORS_KEY, SAVED_PAINTS_KEY, readSavedColors, readSavedPaints, saveKit, saveSavedColors } from './workbench/kit.js';
import { careerKey, loadCareer, paintSet, ownsBuild } from './economy.js';
import './style.css';
const collectionRoute = /^\/(?:hobby-room|my-collections(?:\/([^/]+))?)\/?$/;

function App({ atMenu, onMenu, loading, onReady }) {
  const [url, setUrl] = useState(() => new URL(window.location.href));
  const [collection, setCollection] = useState(() => readCollection(models));
  const [order, setOrder] = useState(readShelfOrder);
  const [selectedId, setSelectedId] = useState(() => readSelection(collection).id);
  const [sessionOnly, setSessionOnly] = useState(false);
  const [imported, setImported] = useState(false);
  const [entryMode, setEntryMode] = useState(null);
  const [savedColors, setSavedColors] = useState(() => readSavedColors(models));
  const [savedPaints, setSavedPaints] = useState(readSavedPaints);
  const [career, setCareer] = useState(() => loadCareer(models, collection));
  const current = useRef(career);
  const resumeLayout = useRef(null);
  const owned = useMemo(() => collection.filter(e => ownsBuild(career, e)), [collection, career]);
  const paints = { owned: career.colors, active: career.active };
  function commit(next) {
    if (current.current !== career || next === career) return false;
    current.current = next;
    setCareer(next);
    try { localStorage.setItem(careerKey, JSON.stringify(next)); }
    catch { setSessionOnly(true); }
    return true;
  }
  useEffect(() => {
    try {
      if (!localStorage.getItem(careerKey)) localStorage.setItem(careerKey, JSON.stringify(current.current));
    } catch { setSessionOnly(true); }
  }, []);
  const path = url.pathname.replace(/\/$/, '');
  const building = path === '/build';
  const room = collectionRoute.exec(path);
  const slug = url.searchParams.get('model');
  const copy = url.searchParams.get('copy') ?? slug;
  const requested = building && owned.find((entry) => entry.id === copy && entry.model.slug === slug);
  const selected = owned.find((entry) => entry.id === selectedId) ?? owned[0];
  const item = requested || selected;
  const focusId = room && (room[1] ?? url.searchParams.get('item') ?? url.searchParams.get('show'));

  useEffect(() => {
    const followHistory = () => {
      setEntryMode(null);
      setUrl(new URL(window.location.href));
    };
    window.addEventListener('popstate', followHistory);
    return () => window.removeEventListener('popstate', followHistory);
  }, []);

  useEffect(() => {
    function syncColors(event) {
      if (event.key === careerKey && event.newValue) {
        setCareer(current.current = loadCareer(models, readCollection(models)));
      }
      if (event.key === SAVED_PAINTS_KEY) setSavedPaints(readSavedPaints());
      if (event.key !== SAVED_COLORS_KEY) return;
      const colors = readSavedColors(models);
      setSavedColors((previous) => colors.every((color) => previous.includes(color))
        ? previous : [...new Set([...previous, ...colors])]);
    }
    window.addEventListener('storage', syncColors);
    return () => window.removeEventListener('storage', syncColors);
  }, []);

  useEffect(() => { saveSavedColors(savedColors); }, [savedColors]);

  useEffect(() => {
    if (sessionOnly) return;
    function refresh(event) {
      if (event.key?.startsWith('kito:room-layout-') || event.key?.endsWith(':place') || event.key === 'monzo:current-model' || event.key === 'kito:current-copy') return;
      const fresh = readCollection(models);
      setOrder(readShelfOrder());
      // Never replace an active editor's history with a change from another tab.
      setCollection(requested ? fresh.map((entry) => entry.id === requested.id ? requested : entry) : fresh);
    }
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [requested, sessionOnly]);

  useEffect(() => {
    if (building && !requested) {
      window.history.replaceState(null, '', copy || !owned.length ? collectionsPath : buildUrl(selected));
      setUrl(new URL(window.location.href));
      return;
    }
    if (requested) setSelectedId(requested.id);
    if (item) rememberSelection(item);
  }, [building, copy, item?.id]);

  useEffect(() => {
    document.title = requested ? requested.model.name + ' · Kito' : 'Kito: Cozy Model Kit Simulator';
  }, [requested]);

  function openBuild(entry, mode) {
    setSelectedId(entry.id);
    setEntryMode(mode);
    window.history.pushState({ workshop: true }, '', buildUrl(entry));
    setUrl(new URL(window.location.href));
  }

  function home() {
    if (building && window.history.state?.workshop) window.history.back();
    else {
      window.history.replaceState(null, '', '/');
      setEntryMode(null);
      setUrl(new URL(window.location.href));
    }
  }

  function addCopy(base, accept) {
    const entry = newCopy(base, collection);
    if (accept && !accept(entry)) return null;
    if (!saveCopy(entry)) setSessionOnly(true);
    setCollection((previous) => {
      const index = previous.findLastIndex((item) => item.model.slug === base.slug);
      return previous.toSpliced(index + 1, 0, entry);
    });
    return entry;
  }

  function updateDisplay(entry, nextOrder) {
    if (!saveCopy(entry)) setSessionOnly(true);
    if (nextOrder) {
      if (!saveShelfOrder(nextOrder)) setSessionOnly(true);
      setOrder(nextOrder);
    }
    setCollection((previous) => previous.map((old) => old.id === entry.id ? entry : old));
  }

  const saveBuild = useCallback((id, model, kit) => {
    if (!saveKit(model, kit)) setSessionOnly(true);
    setCollection((previous) => previous.map((old) => old.id === id ? { ...old, kit } : old));
  }, []);

  function saveColor(color) {
    setSavedColors((previous) => previous.includes(color) ? previous : [...previous, color]);
  }

  function openPaint(id) {
    return commit(paintSet(career, id));
  }

  function afterImport(id) {
    setCollection(readCollection(models));
    setOrder(readShelfOrder());
    setSavedColors(readSavedColors(models));
    setSavedPaints(readSavedPaints());
    setCareer(current.current = loadCareer(models, readCollection(models)));
    setSelectedId(id);
    setImported(true);
  }

  useEffect(() => {
    if (!imported) return;
    const timer = setTimeout(() => setImported(false), 3500);
    return () => clearTimeout(timer);
  }, [imported]);

  if (atMenu) return null;
  return <><Workshop commit={commit} game={{ collection: owned, archive: collection, career, selectedId: item?.id ?? collection[0].id, order, savedColors, savedPaints, paints, sessionOnly }}
    initialLayout={resumeLayout.current} onMenu={layout => { resumeLayout.current = layout; onMenu(); }}
    loading={loading} onReady={onReady}
    item={item} building={!!requested} entryMode={entryMode} collectionRoute={!!room} focusId={focusId}
    route={url} onImport={afterImport} imported={imported} onHome={home}
    onSelect={setSelectedId} onBuild={openBuild} onAdd={addCopy} onUpdate={updateDisplay} onSaveBuild={saveBuild}
    onSaveColor={saveColor} onOpenPaint={openPaint} />{sessionOnly && <div className="save-warning" role="alert">
    Browser storage is unavailable. Changes will last only in this tab.
  </div>}</>;
}

function LoadingScreen({ atMenu, ready, finish }) {
  const dialog = useRef(null);
  const [settled, setSettled] = useState(false);
  useLayoutEffect(() => {
    const el = dialog.current;
    el.showModal();
    const timer = setTimeout(() => setSettled(true), 550);
    return () => { clearTimeout(timer); el.close(); };
  }, []);
  // Even a cached scene should show the bar filling and reaching the end.
  const complete = ready && settled;
  useEffect(() => {
    if (!complete) return;
    const timer = setTimeout(finish, 240);
    return () => clearTimeout(timer);
  }, [complete, finish]);
  return <dialog className="loading-screen" ref={dialog} aria-label="Loading Kito"
    onCancel={e => e.preventDefault()} onKeyDown={e => e.stopPropagation()}>
    <div className="loading-logo" aria-hidden="true" />
    <div className="loading-bar" role="progressbar" data-complete={complete}
      aria-label={atMenu ? 'Loading main menu' : 'Loading workshop'} />
  </dialog>;
}

function Game() {
  // Keep the career in memory on returning to the menu, including when
  // browser storage is unavailable. Only New Game replaces an active session.
  const [session, setSession] = useState(() => window.location.pathname === '/' ? 0 : 1);
  const [atMenu, setAtMenu] = useState(!session);
  const [loading, setLoading] = useState(null);
  const onReady = loading === 'waiting' ? () => setLoading('ready') : undefined;
  const finish = useCallback(() => setLoading(null), []);
  function enter(reset) {
    if (!session || reset) setSession(n => n + 1);
    setLoading('waiting');
    setAtMenu(false);
  }
  function returnToMenu() {
    setLoading('waiting');
    setAtMenu(true);
  }
  return <>
    {atMenu && <StartMenu enter={enter} onReady={onReady} />}
    {!!session && <App key={session} atMenu={atMenu} onMenu={returnToMenu} loading={!!loading} onReady={onReady} />}
    {loading && <LoadingScreen atMenu={atMenu} ready={loading === 'ready'} finish={finish} />}
  </>;
}

createRoot(document.getElementById('root')).render(<OfflineProvider><Game /></OfflineProvider>);
