import React from 'react';

export default function BackButton({ ref, onClick, label = 'Back' }) {
  return (
    <button ref={ref} type="button" className="mode-back" onClick={onClick}>
      {label}
    </button>
  );
}
