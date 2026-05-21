import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { formatCOP } from '../../utils/currency.js';
import { fetchProductoPorId } from '../catalogoApi.js';
import { useCatalogoCart } from '../CatalogoCartContext.jsx';
import { StockLimitDialog } from '../components/StockLimitDialog.jsx';
import { CATALOGO_COMPLETO_PATH } from '../routes.js';

export function CatalogoProducto() {
  const { id } = useParams();
  const base = CATALOGO_COMPLETO_PATH;
  const [producto, setProducto] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [cantidad, setCantidad] = useState(1);
  const [msg, setMsg] = useState('');
  const [stockAlertOpen, setStockAlertOpen] = useState(false);
  const { agregar, sincronizarStock } = useCatalogoCart();

  useEffect(() => {
    let cancel = false;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const p = await fetchProductoPorId(id);
        if (cancel) return;
        if (!p) {
          setProducto(null);
          setError('Producto no encontrado');
        } else {
          setProducto(p);
          sincronizarStock(p);
        }
      } catch (e) {
        if (!cancel) setError(e.message || 'Error al cargar');
      } finally {
        if (!cancel) setLoading(false);
      }
    })();
    return () => {
      cancel = true;
    };
  }, [id, sincronizarStock]);

  const stock = producto ? Math.max(0, Math.floor(Number(producto.stock_actual) || 0)) : 0;
  const precio = producto ? Number(producto.precio_producto_venta) || 0 : 0;

  const handleCantidadChange = (value) => {
    const requested = Math.max(1, parseInt(value, 10) || 1);
    if (requested > stock) {
      setCantidad(stock || 1);
      setStockAlertOpen(true);
      return;
    }
    setCantidad(requested);
  };

  const handleAgregar = () => {
    setMsg('');
    if (!producto) return;
    const r = agregar(producto, cantidad);
    if (!r.ok) {
      setMsg(r.mensaje);
      if (r.mensaje?.toLowerCase().includes('solo hay')) {
        setStockAlertOpen(true);
      }
    } else {
      setMsg('Producto agregado al carrito');
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-brand-yellow border-t-transparent" />
      </div>
    );
  }

  if (error || !producto) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-16 text-center">
        <p className="text-slate-700 mb-6">{error || 'Producto no disponible'}</p>
        <Link
          to={base}
          className="text-brand-dark font-semibold underline hover:text-brand-yellow"
        >
          Volver al catálogo
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <nav className="text-sm text-slate-500 mb-6">
        <Link to={base} className="hover:text-brand-dark">
          Inicio
        </Link>
        <span className="mx-2">/</span>
        <span className="text-slate-800">{producto.nombre_producto}</span>
      </nav>

      <div className="grid gap-8 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200 bg-white overflow-hidden shadow-sm">
          <div className="aspect-square bg-slate-100 flex items-center justify-center p-6">
            {producto.imagen ? (
              <img
                src={producto.imagen}
                alt=""
                className="max-w-full max-h-full object-contain"
              />
            ) : (
              <span className="text-slate-400">Sin imagen</span>
            )}
          </div>
        </div>

        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900">{producto.nombre_producto}</h1>
          <p className="mt-4 text-3xl font-bold text-brand-dark tabular-nums">{formatCOP(precio)}</p>
          <p className="mt-2 text-sm text-slate-600">
            {stock <= 0 ? (
              <span className="text-amber-800 font-medium">Sin stock</span>
            ) : (
              <span>{stock} unidad{stock === 1 ? '' : 'es'} disponibles</span>
            )}
          </p>

          {(producto.descripcion || producto.descripcion_producto) && (
            <div className="mt-6 prose prose-sm max-w-none text-slate-700">
              <p className="whitespace-pre-wrap">
                {producto.descripcion || producto.descripcion_producto}
              </p>
            </div>
          )}

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <label className="text-sm font-medium text-slate-700">Cantidad</label>
            <input
              type="number"
              min={1}
              max={Math.max(1, stock)}
              value={cantidad}
              onChange={(e) => handleCantidadChange(e.target.value)}
              disabled={stock <= 0}
              className="w-20 rounded-lg border border-slate-300 px-3 py-2 text-center font-semibold tabular-nums disabled:opacity-50"
            />
            <button
              type="button"
              onClick={handleAgregar}
              disabled={stock <= 0}
              className="rounded-lg bg-brand-yellow px-6 py-2.5 text-sm font-semibold text-brand-dark hover:bg-yellow-400 disabled:bg-slate-300 disabled:text-slate-500 transition-colors"
            >
              Agregar al carrito
            </button>
            <Link
              to={`${base}/carrito`}
              className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Ver carrito
            </Link>
          </div>
          {msg && (
            <p
              className={`mt-3 text-sm ${msg.includes('agregado') ? 'text-emerald-700' : 'text-red-700'}`}
            >
              {msg}
            </p>
          )}
          <StockLimitDialog
            open={stockAlertOpen}
            nombre={producto.nombre_producto}
            stock={stock}
            onClose={() => setStockAlertOpen(false)}
          />
        </div>
      </div>
    </div>
  );
}
