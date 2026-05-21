import React from 'react';
import { MymModalHeaderTitle } from '../../components/MymBrandLogo.jsx';

export function StockLimitDialog({ open, nombre, stock, onClose }) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="stock-dialog-title"
    >
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl ring-1 ring-slate-200">
        <div className="mym-dialog-header flex items-start justify-between gap-3">
          <MymModalHeaderTitle
            title="No hay suficiente stock"
            subtitle={`Solo hay ${stock} ${stock === 1 ? 'unidad' : 'unidades'} de ${nombre || 'este producto'} disponibles.`}
            titleId="stock-dialog-title"
          />
          <button
            type="button"
            onClick={onClose}
            className="btn-modal-close-x"
            aria-label="Cerrar alerta de stock"
          >
            ×
          </button>
        </div>
        <p className="mt-3 text-sm leading-6 text-slate-700">
          La cantidad solicitada no está disponible. Solo hay <strong>{stock}</strong>{' '}
          {stock === 1 ? 'unidad' : 'unidades'} de <strong>{nombre || 'este producto'}</strong>{' '}
          en stock.
        </p>
        <p className="mt-3 text-sm leading-6 text-slate-700">
          Se usará la cantidad disponible en lugar de la solicitada.
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cerrar
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-brand-yellow px-4 py-2 text-sm font-semibold text-brand-dark hover:bg-yellow-400"
          >
            Aceptar
          </button>
        </div>
      </div>
    </div>
  );
}
