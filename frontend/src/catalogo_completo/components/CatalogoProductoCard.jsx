import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { formatCOP } from '../../utils/currency.js';
import { useCatalogoCart } from '../CatalogoCartContext.jsx';
import { CATALOGO_COMPLETO_PATH } from '../routes.js';

export function CatalogoProductoCard({ producto }) {
  const { agregar } = useCatalogoCart();
  const [mensaje, setMensaje] = useState('');
  const stock = Math.max(0, Math.floor(Number(producto.stock_actual) || 0));
  const precio = Number(producto.precio_producto_venta) || 0;
  const sinStock = stock <= 0;
  const base = CATALOGO_COMPLETO_PATH;

  const handleAgregar = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setMensaje('');
    if (sinStock) return;
    const r = agregar(producto, 1);
    if (r.ok) {
      setMensaje('Agregado al carrito');
      setTimeout(() => setMensaje(''), 2000);
    } else {
      setMensaje(r.mensaje || 'No se pudo agregar');
    }
  };

  return (
    <article className="rounded-xl border border-slate-200 bg-white shadow-sm hover:shadow-md transition-shadow duration-200 overflow-hidden flex flex-col h-full">
      <Link
        to={`${base}/producto/${producto.id_producto}`}
        className="block aspect-square bg-slate-100 relative overflow-hidden group"
      >
        {producto.imagen ? (
          <img
            src={producto.imagen}
            alt=""
            className="w-full h-full object-contain p-3 transition-transform duration-200 group-hover:scale-[1.03]"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-slate-400 text-sm">
            Sin imagen
          </div>
        )}
        {sinStock && (
          <span className="absolute top-2 right-2 rounded-md bg-brand-dark/85 text-white text-xs font-semibold px-2 py-1">
            Agotado
          </span>
        )}
      </Link>
      <div className="p-4 flex flex-col flex-1">
        <Link
          to={`${base}/producto/${producto.id_producto}`}
          className="font-semibold text-slate-900 line-clamp-2 min-h-[2.5rem] hover:text-brand-dark/80"
        >
          {producto.nombre_producto}
        </Link>
        <p className="mt-2 text-lg font-bold text-brand-dark tabular-nums">{formatCOP(precio)}</p>
        <p className="mt-1 text-xs text-slate-500">
          {sinStock ? 'Sin unidades' : `${stock} disponible${stock === 1 ? '' : 's'}`}
        </p>
        <div className="mt-auto pt-3 flex flex-col gap-2">
          <button
            type="button"
            disabled={sinStock}
            onClick={handleAgregar}
            className={`inline-flex w-full justify-center items-center rounded-lg px-4 py-2.5 text-sm font-semibold transition-colors ${
              sinStock
                ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                : 'bg-brand-yellow text-brand-dark hover:bg-yellow-400'
            }`}
          >
            {sinStock ? 'Sin stock' : 'Agregar al carrito'}
          </button>
          <Link
            to={`${base}/producto/${producto.id_producto}`}
            className="inline-flex w-full justify-center items-center rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:border-brand-yellow/50"
          >
            Ver detalle
          </Link>
          {mensaje && (
            <p
              className={`text-center text-xs ${mensaje.includes('Agregado') ? 'text-emerald-700' : 'text-red-600'}`}
            >
              {mensaje}
            </p>
          )}
        </div>
      </div>
    </article>
  );
}
