import React, { useRef, useState } from 'react';
import { Download, Trash2 } from 'lucide-react';
import { models } from '../../models/index.js';
import { createSave, importSave, parseSave, previewSave } from '../saves.js';
import { useOffline } from './OfflineProvider.jsx';

const size = (bytes) => (bytes / 1e6).toFixed(1) + ' MB';

export function Install({ menu = false }) {
  const { installed, install } = useOffline();
  const instructions = useRef(null);
  const [help, setHelp] = useState(false);
  if (installed || !import.meta.env.PROD || !window.isSecureContext) return null;
  const showHelp = () => menu ? instructions.current?.showModal() : setHelp(!help);
  const message = 'In your browser menu, choose Install app or Add to Home Screen. On iPhone or iPad, open Share in Safari and choose Add to Home Screen.';
  return <>
    <button type="button" className="install-kito" aria-expanded={menu ? undefined : help} onClick={async () => {
      if (await install()) setHelp(false);
      else showHelp();
    }}>
      Install Kito
    </button>
    {menu ? <dialog ref={instructions} className="start-dialog" aria-label="Install Kito">
      <h2>Install Kito</h2>
      <p>{message}</p>
      <form method="dialog"><button>Got it</button></form>
    </dialog> : help && <p role="status">{message}</p>}
  </>;
}

export function KitDownload({ model }) {
  const { catalog, saved, toggle, pending, online, error, status } = useOffline();
  const ready = saved.has(model.geometry);
  const info = catalog?.kits[model.geometry];
  if (!info) return import.meta.env.PROD && status && <p role="status">{status}</p>;
  return <>
    <button type="button" className="kit-download" onClick={() => toggle(model)}
      disabled={!!pending || (!online && !ready)}>
      {ready ? <Trash2 size={17} /> : <Download size={17} />}
      {pending === model.geometry ? 'Updating…' : ready ? 'Remove download'
        : online ? 'Download for offline play' : 'Connect to download'}
      <small>{size(info.bytes)}</small>
    </button>
    {error && <p role="alert">{error}</p>}
  </>;
}

function Downloads() {
  const { online, saved, pending, status, error, catalog, toggle, update } = useOffline();
  return <>
    {update.available && <button type="button" className="room-button" disabled={!!pending || update.applying || (!online && !update.ready)}
      onClick={update.ready ? update.apply : update.checkNow}>
      {update.ready ? 'Restart to update Kito' : 'Check for updates'}
    </button>}
    {update.message && <p role="status">{update.message}</p>}
    <p role="status">{status || (online ? 'Download kits to build without a connection. Removing a download keeps your saves.'
      : 'You’re offline. Open a downloaded kit or connect to download more.')}</p>
    {error && <p role="alert">{error}</p>}
    {catalog && <ul className="downloads">
      {models.map((model) => {
        const path = model.geometry;
        const ready = saved.has(path);
        const busy = pending === path;
        const info = catalog.kits[path];
        return <li key={path}>
          <button type="button" disabled={!!pending || !info || (!online && !ready)}
            aria-label={(ready ? 'Remove download of ' : 'Download ') + model.name} aria-describedby={'size-' + model.slug}
            onClick={() => toggle(model)}>
            <span>{model.name}
              <small id={'size-' + model.slug} aria-live="polite">{busy ? (ready ? 'Removing…' : 'Downloading…')
                : <>{ready && 'Saved offline  '}{info && size(info.bytes)}</>}</small>
            </span>
            {ready ? <Trash2 size={18} /> : <Download size={18} />}
          </button>
        </li>;
      })}
    </ul>}
    <Install />
  </>;
}

function SaveFiles({ game, onImport }) {
  const input = useRef(null);
  const [preview, setPreview] = useState(null);
  const [replace, setReplace] = useState(false);
  const [error, setError] = useState('');
  const [reading, setReading] = useState(false);

  function download() {
    const file = createSave(game);
    const blob = new Blob([JSON.stringify(file)], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = 'Kito-' + new Date(file.savedAt).toISOString().slice(0, 19).replaceAll(':', '-') + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }

  async function read(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    setReplace(false);
    setReading(true);
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error('Choose a Kito save smaller than 10 MB.');
      setPreview(previewSave(parseSave(await file.text(), models), models));
    } catch (err) {
      setError(err.message);
    } finally {
      setReading(false);
    }
  }

  function apply() {
    try {
      const selected = importSave(preview, models, !replace);
      onImport(selected);
    } catch (err) {
      setError(err.message);
    }
  }

  return <div className="save-files">
    {preview ? <>
      <h3>Review save</h3>
      <p>{new Date(preview.file.savedAt).toLocaleString()}</p>
      {preview.changes.map((build) => {
        const model = models.find((item) => item.slug === build.slug);
        const existing = preview.local.find((item) => item.id === build.id);
        return <div className="save-entry" key={build.id}>
          <span>{build.name || model.name}
            {existing && <small>On this device  {existing.kit.fitted.length} fitted</small>}
          </span>
          <small>File  {build.kit.fitted.length} fitted</small>
        </div>;
      })}
      <p>{!preview.changes.length && 'No build changes. '}Kito will combine kits and furniture, keep local placements and the higher balance, and restore display order.</p>
      {!!preview.conflicts.length && <>
        <p>{replace ? 'Importing will overwrite the matching builds on this device.' : 'Kito will keep both versions of each changed build.'}</p>
        <label><input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
          {preview.conflicts.length === 1 ? 'Replace the local build' : 'Replace ' + preview.conflicts.length + ' local builds'}</label>
      </>}
      <button type="button" className="room-button primary" onClick={apply}>{replace ? 'Replace and import' : 'Import collection'}</button>
      <button type="button" className="room-button" onClick={() => { setPreview(null); setError(''); }}>Cancel</button>
    </> : <>
      <button type="button" className="room-button" onClick={download}>Export save</button>
      <input hidden ref={input} type="file" accept=".json,application/json" onChange={read} />
      <button type="button" className="room-button" onClick={() => input.current.click()} disabled={reading || game.sessionOnly}>
        {reading ? 'Reading…' : 'Import save'}
      </button>
      <p>{game.sessionOnly ? 'Import needs browser storage. Export this session before you close it.'
        : 'Saves include cash, furniture, work orders, builds and paint. Offline kits download separately.'}</p>
    </>}
    {error && <p role="alert">{error}</p>}
  </div>;
}

export default function PlayAnywhere({ game, onImport, page: screen }) {
  const [page, setPage] = useState('files');
  if (screen) return screen === 'kits' ? <Downloads /> : <SaveFiles game={game} onImport={onImport} />;
  return <>
    <div className="anywhere-switch">
      <button type="button" aria-pressed={page === 'files'} onClick={() => setPage('files')}>Save files</button>
      <button type="button" aria-pressed={page === 'kits'} onClick={() => setPage('kits')}>Downloads</button>
    </div>
    {page === 'kits' ? <Downloads /> : <SaveFiles game={game} onImport={onImport} />}
  </>;
}
