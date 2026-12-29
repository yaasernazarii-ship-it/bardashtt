'use client';

import Icon from './Icon';

export default function PrintButton({ label = 'چاپ نامه' }) {
  return (
    <button type="button" className="btn btn--gold btn--sm letters-print-btn" onClick={() => window.print()}>
      <Icon name="fileText" size={14} /> {label}
    </button>
  );
}
