import React, { useLayoutEffect, useRef } from 'react';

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
