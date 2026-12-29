import React, { useRef, useLayoutEffect, useState } from 'react';
import { moveBuild, NAME_LIMIT } from '../collection.js';
import { KitDownload } from '../offline/PlayAnywhere.jsx';

export function Panel({ title, close, children, className = '' }) {
  const dialog = useRef(null);
  useLayoutEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  return <dialog className={'kit-dialog workshop-panel ' + className} ref={dialog} aria-labelledby="workspace-title"
    onCancel={close} onClick={(e) => { if (e.target === dialog.current) {
      const r = dialog.current.getBoundingClientRect();
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) close();
    } }}>
    <header>
      <h2 id="workspace-title">{title}</h2>
      <button onClick={close}>Close</button>
    </header>
    {children}
  </dialog>;
}

export default function KitDetail({ item, groups, onUpdate, onAdd, hold, available, replay, close, embedded }) {
  const { model, name, angle, number } = item;
  const { credit } = model;
  const { display } = groups;
  const pos = display.indexOf(item);
  const [title, setTitle] = useState(name);
  const [index, setIndex] = useState(pos);
  const [rotation, setRotation] = useState(angle);
  const added = !!item.kit.fitted.length;
  const disabled = !available(item);
  const content = <>
    <div className="book-row">
      <span>Build #{number}</span>
      <span>{item.kit.fitted.length} / {model.partIds.length} fitted</span>
    </div>
    {disabled && <p>Connect to open this kit or pick a downloaded one.</p>}
    <form className="shelf-edit" onSubmit={(e) => {
      e.preventDefault();
      onUpdate({ ...item, name: title.trim(), angle: rotation },
        pos >= 0 && index !== pos ? moveBuild(display, item, Number(index)) : null);
    }}>
      <label>Build name<input value={title} maxLength={NAME_LIMIT} placeholder={model.name} onChange={(e) => setTitle(e.target.value)} /></label>
      {pos >= 0 && <div className="book-row">
        <label>Shelf position<select value={index} onChange={(e) => setIndex(Number(e.target.value))}>
          {display.map((entry, i) => <option key={entry.id} value={i}>{i + 1} of {display.length}</option>)}
        </select></label>
        <div className="book-row">
          <button type="button" className="room-icon" aria-label="Rotate left" onClick={() => setRotation((rotation + 345) % 360)}>-</button>
          {rotation}°
          <button type="button" className="room-icon" aria-label="Rotate right" onClick={() => setRotation((rotation + 15) % 360)}>+</button>
        </div>
      </div>}
      <button className="room-button" disabled={name === title.trim() && angle === rotation && index === pos}>Save changes</button>
    </form>
    <button className="room-button" onClick={() => hold(onAdd(model), false)}>Add a copy</button>
    {added && replay && <button className="room-button" disabled={disabled} onClick={() => replay(item)}>Replay unboxing</button>}
    <KitDownload model={model} />
    {credit && <div className="kit-credit">
      <a href={credit.url} target="_blank" rel="noreferrer">Model by {credit.author}</a>
      <a href={credit.licenseUrl} target="_blank" rel="noreferrer">{credit.license}</a>
    </div>}
  </>;
  return embedded ? content : <Panel title={name || model.name} close={close}>{content}</Panel>;
}
