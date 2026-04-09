import React, { useMemo, useRef, useState, useEffect, useCallback } from 'react';
import { formatCOP } from '../utils/currency.js';
import { productoCumpleBusquedaFuzzy } from '../utils/busquedaProductoFuzzy.js';

function etiquetaProductoCompra(p) {
  const base = String(p.nombre_producto || `Producto #${p.id_producto}`);
  const standby =
    p.estado === 'standby' ? ' [standby — completar en Productos]' : '';
  const costo =
    p.costo != null && Number(p.costo) > 0
      ? ` (${formatCOP(p.costo)} costo s/IVA)`
      : '';
  return `${base}${standby}${costo}`;
}

/**
 * Selector de producto del inventario para líneas de compra (costo ref., standby).
 */
export function SelectProductoCompraConBusqueda({
  productos = [],
  value,
  onValueChange,
  id,
  className = '',
  placeholder = 'Buscar por nombre, ID, marca o categoría…',
  disabled = false,
  emptyCatalogMessage = '— Sin productos: use "Producto nuevo"'
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapRef = useRef(null);

  const mapaPorId = useMemo(() => {
    const m = new Map();
    for (const p of productos) {
      m.set(String(p.id_producto), p);
    }
    return m;
  }, [productos]);

  const seleccionEtiqueta = value ? mapaPorId.get(String(value)) : null;

  const filtradas = useMemo(() => {
    const list = productos;
    const q = query.trim();

    if (!q) {
      return [...list].sort((a, b) =>
        String(a.nombre_producto || '').localeCompare(
          String(b.nombre_producto || ''),
          'es',
          { sensitivity: 'base' }
        )
      );
    }

    return list
      .filter((p) => productoCumpleBusquedaFuzzy(p, q))
      .sort((a, b) =>
        String(a.nombre_producto || '').localeCompare(
          String(b.nombre_producto || ''),
          'es',
          { sensitivity: 'base' }
        )
      );
  }, [productos, query]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const elegir = useCallback(
    (p) => {
      onValueChange(String(p.id_producto));
      setOpen(false);
      setQuery('');
    },
    [onValueChange]
  );

  const inputValue = open ? query : seleccionEtiqueta ? etiquetaProductoCompra(seleccionEtiqueta) : '';

  const handleFocus = () => {
    if (disabled) return;
    setOpen(true);
    setQuery('');
  };

  const handleChange = (e) => {
    const v = e.target.value;
    if (!open) setOpen(true);
    setQuery(v);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      setOpen(false);
      setQuery('');
      e.preventDefault();
      return;
    }
    if (e.key === 'Enter' && open && filtradas.length === 1) {
      elegir(filtradas[0]);
      e.preventDefault();
    }
  };

  if (productos.length === 0 && !disabled) {
    return (
      <div
        className={`rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500 ${className}`}
      >
        {emptyCatalogMessage}
      </div>
    );
  }

  return (
    <div ref={wrapRef} className={`relative min-w-[200px] ${className}`}>
      <input
        type="search"
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-autocomplete="list"
        autoComplete="off"
        disabled={disabled}
        placeholder={placeholder}
        className="w-full rounded border border-slate-200 px-2 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/50 disabled:bg-slate-100 disabled:text-slate-500"
        value={inputValue}
        onChange={handleChange}
        onFocus={handleFocus}
        onKeyDown={handleKeyDown}
      />
      {open && filtradas.length > 0 && (
        <ul
          role="listbox"
          className="absolute z-50 mt-1 max-h-[min(60vh,24rem)] w-full min-w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 text-left text-xs shadow-lg ring-1 ring-black/5"
        >
          {filtradas.map((p) => (
            <li key={p.id_producto}>
              <button
                type="button"
                role="option"
                className={`w-full px-2 py-2 text-left hover:bg-brand-yellow/15 ${
                  String(value) === String(p.id_producto)
                    ? 'bg-brand-yellow/20 font-medium'
                    : ''
                }`}
                onMouseDown={(ev) => {
                  ev.preventDefault();
                  elegir(p);
                }}
              >
                <span className="block text-slate-900 line-clamp-2">
                  {p.nombre_producto}
                  {p.estado === 'standby' && (
                    <span className="text-amber-800 font-normal">
                      {' '}
                      [standby — completar en Productos]
                    </span>
                  )}
                </span>
                <span className="block text-[11px] text-slate-600 tabular-nums mt-0.5">
                  #{p.id_producto}
                  {p.estado && p.estado !== 'activo' && (
                    <span className="text-amber-800 font-medium">
                      {' '}
                      · {String(p.estado).replace(/_/g, ' ')}
                    </span>
                  )}
                  {p.costo != null && Number(p.costo) > 0 && (
                    <> · {formatCOP(p.costo)} costo s/IVA</>
                  )}
                  {(p.nombre_marca || p.nombre_categoria) && (
                    <span className="text-slate-500">
                      {' '}
                      · {[p.nombre_marca, p.nombre_categoria]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  )}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {open && filtradas.length === 0 && query.trim() !== '' && (
        <div className="absolute z-50 mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-500 shadow-lg">
          Ningún producto coincide con «{query.trim()}».
        </div>
      )}
      {open && (
        <p className="mt-1 text-[10px] text-slate-500">
          {query.trim()
            ? `${filtradas.length} resultado(s)`
            : `${filtradas.length} producto(s) — escriba para filtrar`}
        </p>
      )}
    </div>
  );
}
