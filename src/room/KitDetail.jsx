import React, { useState } from 'react';
import { moveBuild, NAME_LIMIT } from '../collection.js';
import { KitDownload } from '../offline/PlayAnywhere.jsx';

export default function KitDetail({ item, groups, onUpdate, onOrders, available }) {
  const { model, name, angle, number } = item;
  const { credit } = model;
  const { display } = groups;
  const pos = display.indexOf(item);
  const [title, setTitle] = useState(name);
  const [index, setIndex] = useState(pos);
  const [rotation, setRotation] = useState(angle);
  const disabled = !available(item);
  return <>
    <div className="book-row">
      <span>Build #{number}</span>
      <span>{item.kit.fitted.length} of {model.partIds.length} fitted</span>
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
    <button className="room-button" onClick={() => onOrders('builds')}>Bring to bench or sell</button>
    <KitDownload model={model} />
    {credit && <div className="kit-credit">
      <a href={credit.url} target="_blank" rel="noreferrer">Model by {credit.author}</a>
      <a href={credit.licenseUrl} target="_blank" rel="noreferrer">{credit.license}</a>
    </div>}
  </>;
}
