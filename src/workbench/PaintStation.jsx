import React from 'react';
import { Paintbrush, PackageOpen } from 'lucide-react';
import { FINISHES, coating } from './finishes.js';
import './paintStation.css';

export default function PaintStation({ kit, brush, onBrush, onPaints }) {
  const loaded = brush?.color;
  function finish(id) {
    const opacity = id === 'glass' && brush.opacity === 1 ? 0.4
      : brush.finish === 'glass' && brush.opacity === 0.4 ? 1 : brush.opacity;
    onBrush({ ...brush, ...coating(id), opacity });
  }
  return <aside className="paint-station" aria-label="Paint station">
    {onPaints ? <button onClick={onPaints} aria-label="Next owned paint set"><PackageOpen size={22} />{kit.name} ›</button>
      : <span>{kit.name}, buy more at checkout</span>}
    <button aria-pressed={!!brush} onClick={() => onBrush(brush ? null : {})}>
      <Paintbrush size={24} color={loaded || 'currentColor'} />{brush ? 'Put brush down' : 'Take brush'}
    </button>
    <span role="status">{loaded ? brush.name + ', tap a part' : brush ? 'Dip the brush in a jar' : 'Take the brush to paint'}</span>
    <div className="open-jars">{kit.jars.map(jar => <button key={jar.color} disabled={!brush}
      aria-pressed={loaded === jar.color} aria-label={'Dip in ' + jar.name} title={jar.name}
      onClick={() => onBrush(jar)}><i className="ink-jar" style={{ '--ink-color': jar.color }} /></button>)}</div>
    {loaded && <details>
      <summary>Finish  {FINISHES[brush.finish].label}</summary>
      <select aria-label="Finish" value={brush.finish} onChange={event => finish(event.target.value)}>
        {Object.entries(FINISHES).map(([id, option]) => <option key={id} value={id}>{option.label}</option>)}
      </select>
      <label>Glossiness {brush.gloss}%
        <input type="range" value={brush.gloss} onChange={e => onBrush({ ...brush, gloss: e.target.valueAsNumber })} />
      </label>
      <label>Opacity {Math.round(brush.opacity * 100)}%
        <input type="range" value={Math.round(brush.opacity * 100)}
          onChange={e => onBrush({ ...brush, opacity: e.target.valueAsNumber / 100 })} />
      </label>
    </details>}
  </aside>;
}
