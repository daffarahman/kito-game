import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useUpdates } from './useUpdates.js';
import './offline.css';

const Offline = createContext(null);
export const useOffline = () => useContext(Offline);

const supported = import.meta.env.PROD && window.isSecureContext
  && 'serviceWorker' in navigator && 'caches' in window;

export default function OfflineProvider({ children }) {
  const [online, setOnline] = useState(navigator.onLine);
  const [catalog, setCatalog] = useState(null);
  const [saved, setSaved] = useState(new Set());
  const [pending, setPending] = useState(null);
  const [error, setError] = useState('');
  const [failed, setFailed] = useState(false);
  const installPrompt = useRef(null);
  const [installed, setInstalled] = useState(() =>
    window.matchMedia('(display-mode: standalone), (display-mode: fullscreen)').matches || !!navigator.standalone);

  const refresh = useCallback(async () => {
    if (!supported || !navigator.serviceWorker.controller) return;
    try {
      // Only an active worker with a complete shell can supply this inventory.
      const result = await (await fetch('/offline-kits.json')).json();
      const cache = await caches.open(result.kitCache);
      const keys = await cache.keys();
      setSaved(new Set(keys.map((key) => new URL(key.url).pathname)));
      setCatalog(result);
      setFailed(false);
    } catch {
      setCatalog(null);
      setSaved(new Set());
      setFailed(true);
    }
  }, []);

  const update = useUpdates(supported, refresh, setFailed);
  useEffect(() => {
    const update = () => { setOnline(navigator.onLine); refresh(); };
    const onPrompt = (event) => { event.preventDefault(); installPrompt.current = event; };
    const onInstalled = () => { setInstalled(true); installPrompt.current = null; };
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    window.addEventListener('focus', update);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    refresh();
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
      window.removeEventListener('focus', update);
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [refresh]);

  async function install() {
    // A browser prompt can only be used once, even if the user dismisses it.
    const event = installPrompt.current;
    if (!event) return false;
    installPrompt.current = null;
    try { await event.prompt(); return true; }
    catch { return false; }
  }

  async function toggle(model) {
    const path = model.geometry;
    if (pending || !catalog?.kits[path]) return;
    setError('');
    setPending(path);
    try {
      const cache = await caches.open(catalog.kitCache);
      if (saved.has(path)) await cache.delete(path);
      else {
        // Integrity also rejects a host returning the SPA fallback for a missing model.
        const response = await fetch(path, { integrity: catalog.kits[path].integrity });
        if (!response.ok) throw new Error();
        await cache.put(path, response);
      }
      await refresh();
    } catch (err) {
      setError(err.name === 'QuotaExceededError' ? 'Storage is full. Remove a download and try again.'
        : 'Could not update ' + model.name + '. Check your connection and available storage.');
    } finally {
      setPending(null);
    }
  }

  let status = '';
  if (!supported) status = import.meta.env.DEV ? 'Offline kits are available in the production build.'
    : 'Offline kits need a supported browser on HTTPS.';
  else if (failed) status = 'Offline storage is unavailable. Check site permissions and reload while online.';
  else if (!catalog) status = 'Preparing Kito for offline play…';

  return <Offline.Provider value={{
    online, saved, pending, toggle, error, status, catalog, installed, install, update,
  }}>
    {children}
    {update.show && <aside className="update-notice" aria-label="Kito update">
      <div role="status"><strong>Update available</strong>
        <span>{update.message || (pending ? 'Finishing your download…' : 'Restart Kito to play the latest version.')}</span>
      </div>
      <button onClick={update.later} disabled={update.applying}>Later</button>
      <button onClick={update.apply} disabled={!!pending || update.applying}>{update.applying ? 'Updating…' : 'Update now'}</button>
    </aside>}
  </Offline.Provider>;
}
