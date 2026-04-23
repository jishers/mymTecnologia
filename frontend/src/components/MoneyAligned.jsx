import React from 'react';
import { formatCOPNumber } from '../utils/currency.js';

export function MoneyAligned({ value, className = '' }) {
  return (
    <span
      className={`inline-flex w-full items-center justify-between tabular-nums ${className}`.trim()}
    >
      <span className="text-slate-500">$</span>
      <span>{formatCOPNumber(value)}</span>
    </span>
  );
}
