import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import './intro.css';

const lines = [
  'I’m not exactly a model kit expert.',
  'But there’s something about model kits that I truly love.',
  'I can sit down, snip a few parts off the sprue, and take my time figuring out how they fit.',
  'Sometimes a whole evening goes by and all I’ve built is a tiny cockpit.',
  'I love wandering around the model shop, too.',
  'Half the time I’m just looking at the box art. Planes, cars… anything, really.',
  'Sometimes I ask people what they’re building just to see their faces light up.',
  'There’s just one problem. Model kits get expensive.',
  'So let’s say it’s a rainy night, and I’ve got a little workshop of my own.',
  'There’s a model shop right next door. Maybe they could use a hand.',
  'I could build kits for people, help stock the shelves, and save up for a few of my own.',
  'Imagine that.',
];

export default function Intro({ input, failed, waking, onWake, onFinish }) {
  const dialog = useRef(null);
  const [page, setPage] = useState(0);
  const [finished, setFinished] = useState(false);
  const last = page === lines.length - 1;

  useLayoutEffect(() => {
    const el = dialog.current;
    el.showModal();
    return () => el.close();
  }, []);

  // Keep the screen black until the camera has rendered from the corner.
  useEffect(() => {
    if (!waking) return;
    let frame, timer, fade;
    function waitForRoom() {
      if (!failed && !input.current.ready) {
        frame = requestAnimationFrame(waitForRoom);
        return;
      }
      const duration = matchMedia('(prefers-reduced-motion: reduce)').matches ? 200 : 1800;
      fade = dialog.current.animate([{ opacity: 1 }, { opacity: 1, offset: 0.28 }, { opacity: 0 }],
        { duration, easing: 'ease-in-out', fill: 'both' });
      // A throttled compositor can drop animationend. Release input on the same clock.
      timer = setTimeout(() => setFinished(true), duration);
    }
    frame = requestAnimationFrame(waitForRoom);
    return () => {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      fade?.cancel();
    };
  }, [waking, failed, input]);

  useLayoutEffect(() => {
    if (finished) onFinish();
  }, [finished, onFinish]);

  function advance() {
    if (waking) return;
    if (last) onWake();
    else setPage(page + 1);
  }

  function keys(e) {
    e.stopPropagation();
    if (e.ctrlKey || e.altKey || e.metaKey) return;
    if (['Enter', 'Space', 'KeyE', 'ArrowRight'].includes(e.code)) {
      e.preventDefault();
      if (!e.repeat) advance();
    }
  }

  return <dialog ref={dialog} className="prologue" aria-label="Opening story" aria-describedby="story-line"
    data-waking={waking} onKeyDown={keys}
    onCancel={e => { e.preventDefault(); onWake(); }}>
    <p id="story-line" aria-live="polite" aria-atomic="true"><span key={page}>{lines[page]}</span></p>
    <button onClick={advance}>{last ? 'Wake up' : 'Next'}</button>
  </dialog>;
}
