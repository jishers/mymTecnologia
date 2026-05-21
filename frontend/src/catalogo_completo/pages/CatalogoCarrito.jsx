import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { formatCOP } from '../../utils/currency.js';
import { useCatalogoCart } from '../CatalogoCartContext.jsx';
import { StockLimitDialog } from '../components/StockLimitDialog.jsx';
import { STORAGE_CARRITO_PARA_VENTA } from '../../constants/ventaDesdeCatalogo.js';
import { CATALOGO_COMPLETO_PATH } from '../routes.js';

export function CatalogoCarrito() {
  const navigate = useNavigate();
  const base = CATALOGO_COMPLETO_PATH;
  const { items, totalPrecio, actualizarCantidad, quitar, vaciar } = useCatalogoCart();
  const [errorContinuar, setErrorContinuar] = useState('');
  const [stockAlert, setStockAlert] = useState({ open: false, stock: 0, nombre: '' });

  const continuarConVenta = () => {
    setErrorContinuar('');
    if (items.length === 0) return;
    try {
      const payload = {
        items: items.map((linea) => ({
          id_producto: linea.id_producto,
          cantidad: linea.cantidad,
          precio_unitario: linea.precio_unitario,
          nombre_producto: linea.nombre_producto,
          stock_actual: linea.stock_actual,
          imagen: linea.imagen
        })),
        from: 'catalogo_completo'
      };
      sessionStorage.setItem(STORAGE_CARRITO_PARA_VENTA, JSON.stringify(payload));
    } catch {
      setErrorContinuar('No se pudo guardar el carrito. Intente de nuevo.');
      return;
    }
    vaciar();
    navigate('/');
  };

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <h1 className="text-2xl font-semibold text-slate-900">Tu carrito está vacío</h1>
        <p className="mt-2 text-slate-600">Explora el catálogo y agrega productos.</p>
        <Link
          to={base}
          className="mt-8 inline-flex rounded-lg bg-brand-yellow px-6 py-3 text-sm font-semibold text-brand-dark hover:bg-yellow-400"
        >
          Ir al catálogo
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-bold text-slate-900 mb-6">Carrito</h1>
      <ul className="space-y-4">
        {items.map((linea) => {
          const sub = (Number(linea.precio_unitario) || 0) * (Number(linea.cantidad) || 0);
          const max = Math.max(1, Math.floor(Number(linea.stock_actual) || 0));
          return (
            <li
              key={linea.id_producto}
              className="flex flex-col sm:flex-row gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="w-full sm:w-24 h-24 shrink-0 rounded-lg bg-slate-100 overflow-hidden flex items-center justify-center">
                {linea.imagen ? (
                  <img src={linea.imagen} alt="" className="max-w-full max-h-full object-contain p-1" />
                ) : (
                  <span className="text-xs text-slate-400">Sin img</span>
                )}
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="font-semibold text-slate-900">{linea.nombre_producto}</h2>
                <p className="text-sm text-slate-500 mt-1">
                  {formatCOP(linea.precio_unitario)} c/u · máx. {max} u.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <label className="text-xs text-slate-600">Cantidad</label>
                  <input
                    type="number"
                    min={1}
                    max={max}
                    value={linea.cantidad}
                    onChange={(e) => {
                      const requested = Math.max(1, parseInt(e.target.value, 10) || 1);
                      if (requested > max) {
                        setStockAlert({
                          open: true,
                          stock: max,
                          nombre: linea.nombre_producto
                        });
                      }
                      actualizarCantidad(linea.id_producto, requested);
                    }}
                    className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-center text-sm font-semibold"
                  />
                  <button
                    type="button"
                    onClick={() => quitar(linea.id_producto)}
                    className="text-sm text-red-600 hover:underline font-medium"
                  >
                    Quitar
                  </button>
                </div>
              </div>
              <div className="text-right sm:pt-1">
                <p className="font-bold text-slate-900 tabular-nums">{formatCOP(sub)}</p>
              </div>
            </li>
          );
        })}
      </ul>

      <div className="mt-8 rounded-xl border border-slate-200 bg-white p-6 shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-sm text-slate-600">Total estimado</p>
          <p className="text-2xl font-bold text-brand-dark tabular-nums">{formatCOP(totalPrecio)}</p>
        </div>
        <div className="flex flex-col items-stretch sm:items-end gap-2">
          {errorContinuar && (
            <p className="text-sm text-red-600 text-right max-w-sm">{errorContinuar}</p>
          )}
          <button
            type="button"
            onClick={continuarConVenta}
            className="inline-flex justify-center rounded-lg bg-brand-yellow px-8 py-3 text-sm font-semibold text-brand-dark hover:bg-yellow-400 transition-colors"
          >
            Continuar con la venta
          </button>
          <p className="text-xs text-slate-500 text-center sm:text-right max-w-xs">
            Se abrirá el inicio de sesión; luego en Ventas cargará este carrito en el paso de productos.
          </p>
        </div>
      </div>
      <StockLimitDialog
        open={stockAlert.open}
        nombre={stockAlert.nombre}
        stock={stockAlert.stock}
        onClose={() => setStockAlert((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
