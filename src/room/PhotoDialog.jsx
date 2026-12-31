import React, { useLayoutEffect, useRef, useState } from 'react';
import { Camera, Download, Trash2 } from 'lucide-react';
import './photoDialog.css';

// The preview and the download use the very same PNG, even with a live camera.
export default function PhotoDialog({ capture, filename, close, publish }) {
  const dialog = useRef(null);
  const [pending, setPending] = useState(false);
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState(false);
  const primary = useRef(null);
  useLayoutEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  useLayoutEffect(() => {
    primary.current?.focus();
    if (preview) return () => URL.revokeObjectURL(preview);
  }, [preview, error]);

  async function take() {
    if (pending) return;
    setError(false);
    setPending(true);
    try {
      const blob = await capture();
      if (!blob) throw new Error('No photo');
      if (dialog.current?.open) setPreview(URL.createObjectURL(blob));
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }
  function download() {
    const link = document.createElement('a');
    link.href = preview;
    link.download = filename;
    link.click();
    close();
  }
  return <dialog ref={dialog} className="photo-dialog" data-preview={!!preview}
    aria-labelledby="photo-title" onCancel={close}>
    <h2 id="photo-title"><Camera aria-hidden="true" />{preview ? 'Photo preview' : 'Take a photo?'}</h2>
    {preview && <img src={preview} alt="Captured photo" />}
    {error && <p role="alert">Couldn’t take the photo. Try again.</p>}
    <div className="photo-actions">
      {preview ? <>
        <button onClick={close}><Trash2 aria-hidden="true" />Scrap</button>
        {publish && <button onClick={() => { publish(); close(); }}>Scale Monthly +$35</button>}
        <button ref={primary} onClick={download}><Download aria-hidden="true" />Download</button>
      </> : <>
        <button onClick={close}>No</button>
        <button ref={primary} disabled={pending} onClick={take}>{pending ? 'Taking photo…' : 'Yes'}</button>
      </>}
    </div>
  </dialog>;
}
