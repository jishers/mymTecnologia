import React, { useEffect, useState, useCallback } from 'react';
import { VistaPreviaImagenArchivo } from './VistaPreviaImagenArchivo.jsx';
import { SelectMarcaConBusqueda } from './SelectMarcaConBusqueda.jsx';
import { SelectCategoriaConBusqueda } from './SelectCategoriaConBusqueda.jsx';
import { NuevaCategoriaRapidaModal } from './NuevaCategoriaRapidaModal.jsx';
import { NuevaMarcaRapidaModal } from './NuevaMarcaRapidaModal.jsx';
import { MymModalHeaderTitle } from './MymBrandLogo.jsx';
import { formatCOP } from '../utils/currency.js';
import {
  esNombreProductoValido,
  sanitizarDecimalPositivo,
  soloDigitos
} from '../utils/validacionesColombia.js';
import {
  margenPctDesdeVenta,
  ventaDesdeMargenPct,
  ventaMenorQueCosto
} from '../utils/precioVentaMargen.js';

const initialForm = {
  nombre_producto: '',
  descripcion: '',
  id_categoria: '',
  id_marca: '',
  imagen: '',
  archivo: null,
  precio_producto_venta: '',
  margen_pct: '',
  stock_actual: '0',
  stock_minimo: '0',
  estado: 'activo'
};

export function NuevoProductoModal({
  open,
  onClose,
  onSuccess,
  title = 'Nuevo producto',
  productoId = null
}) {
  const [categorias, setCategorias] = useState([]);
  const [marcas, setMarcas] = useState([]);
  const [form, setForm] = useState(initialForm);
  const [costoCompra, setCostoCompra] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [modalNuevaCategoria, setModalNuevaCategoria] = useState(false);
  const [modalNuevaMarca, setModalNuevaMarca] = useState(false);
  const esEdicion = productoId != null;

  const recargarCategoriasMarcas = useCallback(async () => {
    try {
      const [resCat, resMar] = await Promise.all([
        fetch('/api/categorias'),
        fetch('/api/marcas?estado=activo')
      ]);
      if (resCat.ok) {
        const data = await resCat.json();
        setCategorias(Array.isArray(data) ? data : []);
      }
      if (resMar.ok) {
        const dm = await resMar.json();
        setMarcas(Array.isArray(dm) ? dm : []);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (!open) return;
    setError('');
    setCostoCompra(0);
    (async () => {
      try {
        const [resCat, resMar] = await Promise.all([
          fetch('/api/categorias'),
          fetch('/api/marcas?estado=activo')
        ]);
        if (resCat.ok) {
          const data = await resCat.json();
          setCategorias(Array.isArray(data) ? data : []);
        } else {
          setCategorias([]);
        }
        if (resMar.ok) {
          const dm = await resMar.json();
          setMarcas(Array.isArray(dm) ? dm : []);
        } else {
          setMarcas([]);
        }

        if (esEdicion) {
          setLoading(true);
          const resP = await fetch(`/api/productos/${productoId}`);
          const data = await resP.json().catch(() => ({}));
          if (!resP.ok) {
            setError(data.mensaje || 'No se pudo cargar el producto');
            setForm(initialForm);
            setLoading(false);
            return;
          }
          const c = Number(data.costo) || 0;
          setCostoCompra(c);
          const pvRaw = data.precio_producto_venta;
          const pvStr =
            pvRaw != null && pvRaw !== ''
              ? String(pvRaw).replace(',', '.')
              : '';
          const pvNum = Number(pvStr);
          setForm({
            nombre_producto: data.nombre_producto || '',
            descripcion:
              data.descripcion != null ? String(data.descripcion) : '',
            id_categoria:
              data.id_categoria != null ? String(data.id_categoria) : '',
            id_marca:
              data.id_marca != null ? String(data.id_marca) : '',
            imagen:
              data.imagen && !String(data.imagen).startsWith('/uploads')
                ? data.imagen
                : '',
            archivo: null,
            precio_producto_venta: pvStr,
            margen_pct:
              c > 0 && Number.isFinite(pvNum) && pvNum > 0
                ? margenPctDesdeVenta(c, pvNum)
                : '',
            stock_actual:
              data.stock_actual != null ? String(data.stock_actual) : '0',
            stock_minimo:
              data.stock_minimo != null ? String(data.stock_minimo) : '0',
            estado: data.estado || 'activo'
          });
          setLoading(false);
        } else {
          setForm(initialForm);
        }
      } catch {
        setCategorias([]);
        setMarcas([]);
        setLoading(false);
      }
    })();
  }, [open, productoId, esEdicion]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === 'precio_producto_venta') {
      const val = sanitizarDecimalPositivo(value);
      setForm((prev) => {
        const next = { ...prev, precio_producto_venta: val };
        if (costoCompra > 0) {
          const v = Number(val);
          next.margen_pct =
            val !== '' && Number.isFinite(v)
              ? margenPctDesdeVenta(costoCompra, v)
              : '';
        }
        return next;
      });
      return;
    }
    if (name === 'margen_pct') {
      const val = sanitizarDecimalPositivo(value);
      setForm((prev) => {
        const venta = ventaDesdeMargenPct(costoCompra, val);
        return {
          ...prev,
          margen_pct: val,
          precio_producto_venta:
            venta != null ? String(venta) : prev.precio_producto_venta
        };
      });
      return;
    }
    if (name === 'stock_actual' || name === 'stock_minimo') {
      setForm((prev) => ({ ...prev, [name]: soloDigitos(value) }));
      return;
    }
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      setError('');

      if (!esNombreProductoValido(form.nombre_producto)) {
        setError(
          'El nombre del producto solo puede contener letras, números, espacios y signos básicos'
        );
        setLoading(false);
        return;
      }

      if (!String(form.id_categoria ?? '').trim()) {
        setError('Selecciona una categoría');
        setLoading(false);
        return;
      }

      if (!String(form.id_marca ?? '').trim()) {
        setError('Selecciona una marca');
        setLoading(false);
        return;
      }

      if (
        esEdicion &&
        costoCompra > 0 &&
        ventaMenorQueCosto(costoCompra, form.precio_producto_venta)
      ) {
        setError(
          `El precio de venta no puede ser menor al costo de compra (${formatCOP(costoCompra)}). Indique un valor igual o mayor.`
        );
        setLoading(false);
        return;
      }

      const fd = new FormData();
      fd.append('nombre_producto', form.nombre_producto);
      fd.append('descripcion', String(form.descripcion ?? ''));
      fd.append('id_categoria', form.id_categoria);
      fd.append('id_marca', form.id_marca);
      fd.append('precio_producto_venta', String(form.precio_producto_venta));
      fd.append('stock_actual', String(form.stock_actual));
      fd.append('stock_minimo', String(form.stock_minimo));
      const estadoFinal =
        esEdicion && String(form.estado) === 'standby' ? 'activo' : form.estado;
      fd.append('estado', estadoFinal);
      if (form.imagen) fd.append('imagen', form.imagen);
      if (form.archivo) fd.append('imagen', form.archivo);

      const url = esEdicion
        ? `/api/productos/${productoId}`
        : '/api/productos';
      const method = esEdicion ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        body: fd
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.mensaje || 'Error al guardar el producto');
      }

      onSuccess?.();
      if (!esEdicion) setForm(initialForm);
    } catch (err) {
      setError(err.message || 'Error al guardar');
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  return (
    <>
    <div
      className="fixed inset-0 z-[60] overflow-y-auto bg-brand-dark/50 backdrop-blur-sm"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex min-h-full w-full justify-center px-4 py-6 sm:py-10">
        <div
          className="mym-surface-modal my-auto flex w-full max-w-lg max-h-[min(100dvh-2rem,56rem)] flex-col overflow-hidden"
          role="dialog"
          aria-modal="true"
          aria-labelledby="producto-modal-titulo"
          onMouseDown={(e) => e.stopPropagation()}
        >
        <div className="mym-dialog-header flex shrink-0 items-center justify-between">
          <MymModalHeaderTitle
            title={esEdicion ? title || 'Completar ficha del producto' : title}
            subtitle={esEdicion && String(form.estado) === 'standby'
              ? 'Complete datos y active el producto para venderlo desde el catálogo.'
              : esEdicion
                ? 'Ajuste precios, stock y datos del catálogo.'
                : 'Alta rápida con precio y existencias.'}
            titleId="producto-modal-titulo"
          />
          <button
            type="button"
            onClick={onClose}
            className="btn-modal-close-x"
            aria-label="Cerrar"
          >
            ×
          </button>
        </div>
        {loading && esEdicion && !form.nombre_producto ? (
          <div className="px-4 py-8 text-center text-sm text-slate-500">
            Cargando datos del producto…
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="flex min-h-0 flex-1 flex-col overflow-hidden"
          >
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-4 py-3 space-y-3 text-sm">
            {error && (
              <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  URL imagen
                </label>
                <input
                  name="imagen"
                  value={form.imagen}
                  onChange={handleChange}
                  placeholder="https://..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Archivo imagen
                </label>
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) =>
                    setForm((prev) => ({
                      ...prev,
                      archivo: e.target.files?.[0] || null
                    }))
                  }
                  className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-brand-yellow file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-brand-dark hover:file:bg-yellow-400"
                />
                <VistaPreviaImagenArchivo archivo={form.archivo} />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Nombre del producto *
              </label>
              <input
                name="nombre_producto"
                value={form.nombre_producto}
                onChange={handleChange}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Descripción
              </label>
              <textarea
                name="descripcion"
                value={form.descripcion}
                onChange={handleChange}
                rows={3}
                placeholder="Detalle del producto"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60 resize-y min-h-[3.5rem]"
              />
            </div>

            <div>
              <label
                htmlFor="nuevo-producto-id-categoria"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Categoría *
              </label>
              <div className="flex gap-2 items-center">
                <div className="flex-1 min-w-0">
                  <SelectCategoriaConBusqueda
                    id="nuevo-producto-id-categoria"
                    categorias={categorias}
                    value={form.id_categoria}
                    onValueChange={(id) =>
                      setForm((prev) => ({ ...prev, id_categoria: id }))
                    }
                    required
                    placeholder="Buscar…"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setModalNuevaCategoria(true)}
                  className="shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                >
                  Nueva categoría
                </button>
              </div>
            </div>

            <div>
              <label
                htmlFor="nuevo-producto-id-marca"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Marca *
              </label>
              <div className="flex gap-2 items-center">
                <div className="flex-1 min-w-0">
                  <SelectMarcaConBusqueda
                    id="nuevo-producto-id-marca"
                    marcas={marcas}
                    value={form.id_marca}
                    onValueChange={(id) =>
                      setForm((prev) => ({ ...prev, id_marca: id }))
                    }
                    required
                    placeholder="Buscar…"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setModalNuevaMarca(true)}
                  className="shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                >
                  Nueva marca
                </button>
              </div>
            </div>

            {esEdicion && (
              <div className="rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2.5 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-0.5">
                      Costo
                    </label>
                    <div className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 tabular-nums">
                      {costoCompra > 0 ? formatCOP(costoCompra) : '—'}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-0.5">
                      Ganancia
                    </label>
                    <div className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 tabular-nums">
                      {costoCompra > 0 &&
                      form.precio_producto_venta !== '' &&
                      Number.isFinite(Number(form.precio_producto_venta))
                        ? formatCOP(
                            Number(form.precio_producto_venta) - costoCompra
                          )
                        : '—'}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Precio venta *
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      name="precio_producto_venta"
                      value={form.precio_producto_venta}
                      onChange={handleChange}
                      placeholder="0"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Margen (%)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      name="margen_pct"
                      value={form.margen_pct}
                      onChange={handleChange}
                      placeholder={costoCompra > 0 ? '30' : '—'}
                      disabled={costoCompra <= 0}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60 disabled:bg-slate-100 disabled:text-slate-400"
                    />
                  </div>
                </div>
              </div>
            )}

            {!esEdicion && (
              <div className="grid grid-cols-1 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Precio venta *
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    name="precio_producto_venta"
                    value={form.precio_producto_venta}
                    onChange={handleChange}
                    placeholder="0"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
                    required
                  />
                </div>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Stock *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  name="stock_actual"
                  value={form.stock_actual}
                  onChange={handleChange}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Stock mínimo *
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  name="stock_minimo"
                  value={form.stock_minimo}
                  onChange={handleChange}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">
                Estado *
              </label>
              <select
                name="estado"
                value={form.estado}
                onChange={handleChange}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
                required
              >
                <option value="activo">Activo</option>
                <option value="inactivo">Inactivo</option>
              </select>
            </div>

            </div>
            <div className="flex shrink-0 justify-end gap-2 border-t border-slate-200 bg-white px-4 py-3">
              <button
                type="button"
                onClick={onClose}
                className="btn-modal-dismiss-xs"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={loading}
                className="rounded-lg bg-brand-yellow text-brand-dark px-4 py-2 text-xs font-semibold shadow-sm hover:bg-yellow-400 transition disabled:opacity-50"
              >
                {loading
                  ? 'Guardando…'
                  : esEdicion
                    ? 'Guardar ficha'
                    : 'Crear producto'}
              </button>
            </div>
          </form>
        )}
        </div>
      </div>
    </div>

    <NuevaCategoriaRapidaModal
      open={modalNuevaCategoria}
      onClose={() => setModalNuevaCategoria(false)}
      onCreada={async (id) => {
        await recargarCategoriasMarcas();
        setForm((prev) => ({ ...prev, id_categoria: id }));
      }}
    />
    <NuevaMarcaRapidaModal
      open={modalNuevaMarca}
      onClose={() => setModalNuevaMarca(false)}
      onCreada={async (id) => {
        await recargarCategoriasMarcas();
        setForm((prev) => ({ ...prev, id_marca: id }));
      }}
    />
    </>
  );
}
