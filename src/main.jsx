import React, { useCallback, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '@fontsource/jersey-10/latin-400.css';
import { models } from '../models/index.js';
import StartMenu from './room/StartMenu.jsx';
import Workshop from './room/Workshop.jsx';
import OfflineProvider from './offline/OfflineProvider.jsx';
import { buildUrl, collectionsPath, newCopy, readCollection, readSelection, readShelfOrder, rememberSelection, saveCopy, saveShelfOrder } from './collection.js';
import { SAVED_COLORS_KEY, SAVED_PAINTS_KEY, readSavedColors, readSavedPaints, saveKit, saveSavedColors } from './workbench/kit.js';
import { openPaintKit, paintKey, readPaintInventory } from './paintKits.js';
import './style.css';
const collectionRoute = /^\/(?:hobby-room|my-collections(?:\/([^/]+))?)\/?$/;

function App() {
  const [url, setUrl] = useState(() => new URL(window.location.href));
  const [collection, setCollection] = useState(() => readCollection(models));
  const [order, setOrder] = useState(readShelfOrder);
  const [selectedId, setSelectedId] = useState(() => readSelection(collection).id);
  const [sessionOnly, setSessionOnly] = useState(false);
  const [imported, setImported] = useState(false);
  const [entryMode, setEntryMode] = useState(null);
  const [savedColors, setSavedColors] = useState(() => readSavedColors(models));
  const [savedPaints, setSavedPaints] = useState(readSavedPaints);
  const [paints, setPaints] = useState(readPaintInventory);
  const path = url.pathname.replace(/\/$/, '');
  const building = path === '/build';
  const room = collectionRoute.exec(path);
  const slug = url.searchParams.get('model');
  const copy = url.searchParams.get('copy') ?? slug;
  const requested = building && collection.find((entry) => entry.id === copy && entry.model.slug === slug);
  const selected = collection.find((entry) => entry.id === selectedId) ?? collection[0];
  const item = requested || selected;
  const { model } = item;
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
      if (event.key === paintKey) setPaints(readPaintInventory());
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
      setCollection(building ? fresh.map((entry) => entry.id === item.id ? item : entry) : fresh);
    }
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, [building, item, sessionOnly]);

  useEffect(() => {
    if (building && !requested) {
      window.history.replaceState(null, '', copy ? collectionsPath : buildUrl(selected));
      setUrl(new URL(window.location.href));
      return;
    }
    if (requested) setSelectedId(requested.id);
    rememberSelection(item);
  }, [building, copy, item.id]);

  useEffect(() => {
    document.title = building ? model.name + ' · Kito' : 'Kito: Cozy Model Kit Simulator';
  }, [building, model.name]);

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

  function addCopy(base) {
    const entry = newCopy(base, collection);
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
    const next = openPaintKit(paints, id);
    setPaints(next);
    try { localStorage.setItem(paintKey, JSON.stringify(next)); }
    catch { setSessionOnly(true); }
  }

  function afterImport(id) {
    setCollection(readCollection(models));
    setOrder(readShelfOrder());
    setSavedColors(readSavedColors(models));
    setSavedPaints(readSavedPaints());
    setPaints(readPaintInventory());
    setSelectedId(id);
    setImported(true);
  }

  useEffect(() => {
    if (!imported) return;
    const timer = setTimeout(() => setImported(false), 3500);
    return () => clearTimeout(timer);
  }, [imported]);

  return <><Workshop game={{ collection, selectedId: item.id, order, savedColors, savedPaints, paints, sessionOnly }}
    item={item} building={!!requested} entryMode={entryMode} collectionRoute={!!room} focusId={focusId}
    route={url} onImport={afterImport} imported={imported} onHome={home}
    onSelect={setSelectedId} onBuild={openBuild} onAdd={addCopy} onUpdate={updateDisplay} onSaveBuild={saveBuild}
    onSaveColor={saveColor} onOpenPaint={openPaint} />{sessionOnly && <div className="save-warning" role="alert">
    Browser storage is unavailable. Changes will last only in this tab.
  </div>}</>;
}

function Game() {
  const [opening, setOpening] = useState(() => window.location.pathname === '/');
  return opening ? <StartMenu enter={() => setOpening(false)} /> : <App />;
}

createRoot(document.getElementById('root')).render(<OfflineProvider><Game /></OfflineProvider>);
