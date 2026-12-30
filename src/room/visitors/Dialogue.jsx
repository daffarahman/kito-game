import React, { useLayoutEffect, useRef, useState } from 'react';
import './dialogue.css';

function Line({ text }) {
  const [count, setCount] = useState(0);
  useLayoutEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return setCount(text.length);
    const start = performance.now();
    let frame;
    function reveal(now) {
      const n = Math.ceil((now - start) / 19);
      setCount(n);
      if (n < text.length) frame = requestAnimationFrame(reveal);
    }
    frame = requestAnimationFrame(reveal);
    return () => cancelAnimationFrame(frame);
  }, [text]);
  // Reserve the whole line so the choices never move as the text appears.
  return <p aria-hidden="true">{text.slice(0, count)}<span>{text.slice(count)}</span></p>;
}

export default function Dialogue({ page, onChoose }) {
  const dialog = useRef(null);
  const replies = useRef(null);
  useLayoutEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);
  useLayoutEffect(() => { replies.current.firstElementChild.focus(); }, [page]);
  function keys(e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const buttons = replies.current.children;
    const current = Array.prototype.indexOf.call(buttons, document.activeElement);
    const step = { ArrowDown: 1, ArrowUp: -1, KeyW: -1, KeyS: 1 }[e.code];
    e.stopPropagation();
    if (step) {
      e.preventDefault();
      buttons[(current + step + buttons.length) % buttons.length].focus();
    } else if (['Enter', 'Space', 'KeyE'].includes(e.code) || /^[123]$/.test(e.key)) {
      e.preventDefault();
      const index = Number(e.key) > 0 ? Number(e.key) - 1 : current;
      if (!e.repeat && buttons[index]) onChoose(index);
    }
  }
  return <dialog className="conversation" ref={dialog} aria-labelledby="speaker" aria-describedby="spoken"
    onKeyDown={keys} onCancel={e => { e.preventDefault(); onChoose(-1); }}>
    <div className="conversation-line">
      <h2 id="speaker">{page.person.name}</h2>
      <div id="spoken" aria-live="polite">{page.line}</div>
      <Line key={page.choices[0] + page.line} text={page.line} />
    </div>
    <div className="replies" ref={replies}>
      {page.choices.map((choice, i) => <button key={choice} type="button" onClick={() => onChoose(i)}
        onPointerMove={e => { if (e.pointerType === 'mouse') e.currentTarget.focus({ preventScroll: true }); }}>
        <kbd aria-hidden="true">{i + 1}</kbd>{choice}
      </button>)}
    </div>
  </dialog>;
}
