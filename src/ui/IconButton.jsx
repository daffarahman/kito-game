import React from 'react';

export default function IconButton({ icon: Icon, label, className, ...buttonProps }) {
  return (
    <button type="button" className={className ? `icon-button ${className}` : 'icon-button'}
      aria-label={label} title={label} {...buttonProps}>
      <span className="icon-button-face"><Icon aria-hidden="true" size={28} strokeWidth={1.8} /></span>
    </button>
  );
}
