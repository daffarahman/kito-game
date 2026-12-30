import { useEffect, useRef, useState } from 'react';

export function useUpdates(supported, refresh, setFailed) {
  const [registration, setRegistration] = useState(null);
  const [waiting, setWaiting] = useState(null);
  const [dismissed, setDismissed] = useState(null);
  const [applying, setApplying] = useState(false);
  const [message, setMessage] = useState('');
  const requested = useRef(null);

  useEffect(() => {
    if (!supported) return;
    const service = navigator.serviceWorker;
    const abort = new AbortController();
    const { signal } = abort;
    const failed = () => { if (!service.controller) setFailed(true); };
    function changed() {
      if (requested.current && service.controller === requested.current) {
        requested.current = null;
        window.location.reload();
      } else refresh(); // First install takes control without restarting the game.
    }
    service.addEventListener('controllerchange', changed, { signal });
    service.addEventListener('message', event => {
      if (event.source !== requested.current || event.data?.type !== 'OTHER_WINDOWS') return;
      requested.current = null;
      setApplying(false);
      setMessage('Close other Kito tabs and windows, then try again.');
    }, { signal });
    service.register('/sw.js', { updateViaCache: 'none' }).then(reg => {
      if (signal.aborted) return;
      setRegistration(reg);
      if (reg.waiting && reg.active) setWaiting(reg.waiting);
      function watch() {
        const worker = reg.installing;
        if (!worker) return;
        function state() {
          if (worker.state === 'installed' && reg.active) {
            setWaiting(worker);
            setMessage('');
          } else if (worker.state === 'redundant') {
            failed();
            setMessage('Update failed. Check your connection and storage.');
          }
        }
        worker.addEventListener('statechange', state, { signal });
        state();
      }
      reg.addEventListener('updatefound', watch, { signal });
      watch();
    }).catch(failed);
    return () => abort.abort();
  }, [supported, refresh, setFailed]);

  useEffect(() => {
    if (!registration) return;
    let lastCheck = Date.now();
    function check(event) {
      if (document.hidden || !navigator.onLine || registration.installing) return;
      if (event?.type !== 'online' && Date.now() - lastCheck < 60_000) return;
      lastCheck = Date.now();
      registration.update().catch(() => {}); // Transient offline failures can wait.
    }
    const timer = setInterval(check, 10 * 60_000);
    window.addEventListener('online', check);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(timer);
      window.removeEventListener('online', check);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, [registration]);

  async function checkNow() {
    setMessage('Checking for updates…');
    try {
      await registration.update();
      if (registration.waiting) setWaiting(registration.waiting);
      setMessage(registration.installing ? 'Downloading update…' : registration.waiting ? '' : 'Kito is up to date.');
    } catch { setMessage('Couldn’t check for updates. Try again when connected.'); }
  }

  function apply() {
    const worker = registration.waiting;
    if (!worker || requested.current) return;
    requested.current = worker;
    setApplying(true);
    setMessage('');
    worker.postMessage({ type: 'APPLY_UPDATE' });
  }

  return { available: !!registration, ready: !!waiting, show: !!waiting && waiting !== dismissed,
    later: () => setDismissed(waiting), applying, message, checkNow, apply };
}
