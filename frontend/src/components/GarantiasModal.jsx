import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getStoredToken } from '../context/AuthContext.jsx';
import { formatCOP } from '../utils/currency.js';
import { productoCumpleBusquedaFuzzy } from '../utils/busquedaProductoFuzzy.js';

/**
 * Modal completo: contexto de venta, trazabilidad a proveedor, tipo de informe,
 * observación y —si aplica— producto de reemplazo (valor ≥ unitario vendido).
 */
export function GarantiasModal({
  open,
  onClose,
  idVenta,
  idDetallePref = null,
  onExito
}) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [ctx, setCtx] = useState(null);

  const [idDetalleSel, setIdDetalleSel] = useState('');
  const [cantidad, setCantidad] = useState(1);
  const [tipoInforme, setTipoInforme] = useState('fallo_producto');
  const [observacion, setObservacion] = useState('');
  const [idReemplazo, setIdReemplazo] = useState('');
  const [cantReemplazo, setCantReemplazo] = useState(1);
  const [productosCat, setProductosCat] = useState([]);
  const [enviando, setEnviando] = useState(false);

  const [busquedaReemplazo, setBusquedaReemplazo] = useState('');
  const [listaReemplazoAbierta, setListaReemplazoAbierta] = useState(false);
  const [soloPrecioCompatible, setSoloPrecioCompatible] = useState(true);
  const wrapReemplazoRef = useRef(null);

  const cargarContexto = useCallback(async () => {
    if (!idVenta) return;
    setLoading(true);
    setError('');
    try {
      const t = getStoredToken();
      const res = await fetch(`/api/garantias/contexto/${idVenta}`, {
        headers: t ? { Authorization: `Bearer ${t}` } : {}
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.mensaje || 'No se pudo cargar el contexto');
      setCtx(data);
    } catch (e) {
      setError(e.message || 'Error de red');
      setCtx(null);
    } finally {
      setLoading(false);
    }
  }, [idVenta]);

  const cargarProductos = useCallback(async () => {
    try {
      const todos = [];
      const limit = 250;
      for (let page = 1; page <= 400; page += 1) {
        const res = await fetch(
          `/api/productos?estado=activo&limit=${limit}&page=${page}`
        );
        if (!res.ok) break;
        const data = await res.json();
        const list = data.data || data.productos || [];
        if (!Array.isArray(list) || list.length === 0) break;
        todos.push(...list);
        if (list.length < limit) break;
      }
      setProductosCat(todos);
    } catch {
      /* silencioso */
    }
  }, []);

  useEffect(() => {
    if (!open || !idVenta) return;
    void cargarContexto();
    void cargarProductos();
  }, [open, idVenta, cargarContexto, cargarProductos]);

  useEffect(() => {
    if (!open) {
      setBusquedaReemplazo('');
      setListaReemplazoAbierta(false);
    }
  }, [open]);

  useEffect(() => {
    if (tipoInforme !== 'fallo_producto') {
      setListaReemplazoAbierta(false);
      setBusquedaReemplazo('');
    }
  }, [tipoInforme]);

  useEffect(() => {
    if (!listaReemplazoAbierta) return;
    const onDoc = (e) => {
      if (wrapReemplazoRef.current && !wrapReemplazoRef.current.contains(e.target)) {
        setListaReemplazoAbierta(false);
      }
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [listaReemplazoAbierta]);

  useEffect(() => {
    if (!open || !ctx?.lineas?.length) return;
    const pref = idDetallePref != null ? String(idDetallePref) : '';
    const candidatas = ctx.lineas.filter(
      (l) =>
        l.unidades_disponibles_garantia > 0 &&
        l.garantia_vigente &&
        (l.garantia_dias ?? 0) > 0
    );
    if (pref && candidatas.some((l) => String(l.id_detalle_venta_producto) === pref)) {
      setIdDetalleSel(pref);
    } else if (candidatas.length === 1) {
      setIdDetalleSel(String(candidatas[0].id_detalle_venta_producto));
    } else if (!pref) {
      setIdDetalleSel('');
    }
  }, [open, ctx, idDetallePref]);

  const lineaSel = useMemo(() => {
    if (!ctx?.lineas || !idDetalleSel) return null;
    return ctx.lineas.find(
      (l) => String(l.id_detalle_venta_producto) === idDetalleSel
    );
  }, [ctx, idDetalleSel]);

  useEffect(() => {
    if (!lineaSel) return;
    const max = Math.max(1, lineaSel.unidades_disponibles_garantia || 1);
    setCantidad((c) => Math.min(Math.max(1, c), max));
    setCantReemplazo((c) => Math.min(Math.max(1, c), max));
  }, [lineaSel]);

  const lineaElegible = useMemo(() => {
    if (!lineaSel) return false;
    return (
      lineaSel.unidades_disponibles_garantia > 0 &&
      lineaSel.garantia_vigente &&
      (lineaSel.garantia_dias ?? 0) > 0
    );
  }, [lineaSel]);

  const prodReemplazo = useMemo(
    () => productosCat.find((p) => String(p.id_producto) === String(idReemplazo)),
    [productosCat, idReemplazo]
  );

  const precioReplOk = useMemo(() => {
    if (!lineaSel || !prodReemplazo) return true;
    const puV = Number(lineaSel.precio_unitario) || 0;
    const puR = Number(prodReemplazo.precio_producto_venta) || 0;
    return puR + 0.01 >= puV;
  }, [lineaSel, prodReemplazo]);

  const etiquetaProductoCorto = useCallback((p) => {
    const nom = String(p.nombre_producto || `Producto #${p.id_producto}`);
    return `${nom} · ${formatCOP(p.precio_producto_venta)} · stock ${p.stock_actual ?? 0}`;
  }, []);

  const productosReemplazoFiltrados = useMemo(() => {
    let list = productosCat;
    if (lineaSel && soloPrecioCompatible) {
      const puV = Number(lineaSel.precio_unitario) || 0;
      list = list.filter(
        (p) => (Number(p.precio_producto_venta) || 0) + 0.01 >= puV
      );
    }
    const q = busquedaReemplazo.trim();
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
  }, [productosCat, busquedaReemplazo, lineaSel, soloPrecioCompatible]);

  const enviar = async () => {
    setError('');
    if (!idVenta || !idDetalleSel) {
      setError('Seleccione la línea de la venta.');
      return;
    }
    const obs = observacion.trim();
    if (obs.length < 5) {
      setError('Escriba una observación (mínimo 5 caracteres).');
      return;
    }
    if (!lineaElegible) {
      setError('Esta línea no admite un nuevo caso de garantía.');
      return;
    }

    const body = {
      id_venta: Number(idVenta),
      id_detalle_venta_producto: Number(idDetalleSel),
      cantidad: Math.min(cantidad, lineaSel.unidades_disponibles_garantia),
      tipo_informe: tipoInforme,
      observacion: obs
    };

    if (tipoInforme === 'fallo_producto') {
      if (!idReemplazo) {
        setError('Seleccione el producto de reemplazo.');
        return;
      }
      if (!precioReplOk) {
        setError(
          'El precio de lista del reemplazo debe ser igual o mayor al precio unitario cobrado en la venta.'
        );
        return;
      }
      body.id_producto_reemplazo = Number(idReemplazo);
      body.cantidad_reemplazo = Math.min(
        cantReemplazo,
        lineaSel.unidades_disponibles_garantia
      );
    }

    const t = getStoredToken();
    if (!t) {
      setError('Sesión requerida.');
      return;
    }

    setEnviando(true);
    try {
      const res = await fetch('/api/garantias/casos', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${t}`
        },
        body: JSON.stringify(body)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.mensaje || `Error ${res.status}`);
      onExito?.();
      onClose?.();
      setObservacion('');
      setTipoInforme('fallo_producto');
      setIdReemplazo('');
    } catch (e) {
      setError(e.message || 'No se pudo registrar');
    } finally {
      setEnviando(false);
    }
  };

  if (!open) return null;

  const venta = ctx?.venta;

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-brand-dark/55 backdrop-blur-sm p-4">
      <div
        className="w-full max-w-lg max-h-[min(92vh,720px)] overflow-y-auto rounded-xl bg-white shadow-xl ring-1 ring-slate-200/90"
        role="dialog"
        aria-modal="true"
        aria-labelledby="garantias-modal-titulo"
      >
        <div className="flex items-start justify-between border-b border-slate-200 px-4 py-3 sticky top-0 bg-white z-10">
          <div>
            <h2
              id="garantias-modal-titulo"
              className="text-base font-semibold text-slate-900"
            >
              Garantía y reclamo
            </h2>
            {idVenta && (
              <p className="text-xs text-slate-500 mt-0.5">Venta #{idVenta}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="btn-modal-close-x"
            aria-label="Cerrar"
          >
            ×
          </button>
        </div>

        <div className="px-4 py-3 space-y-4 text-sm">
          {loading && <p className="text-slate-500">Cargando contexto…</p>}

          {!loading && ctx && !ctx.puede_gestionar && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950">
              Solo se registran garantías de ventas en estado <strong>Pagado</strong> o{' '}
              <strong>Entregado</strong>. Estado actual:{' '}
              <strong>{venta?.estado || '—'}</strong>.
            </div>
          )}

          {!loading && ctx && ctx.puede_gestionar && venta && (
            <div className="rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs space-y-1">
              <p>
                <span className="text-slate-500">Cliente:</span>{' '}
                <strong>
                  {[venta.nombre_cliente, venta.apellido_cliente].filter(Boolean).join(' ') ||
                    '—'}
                </strong>
              </p>
              <p>
                <span className="text-slate-500">Fecha venta:</span>{' '}
                {venta.fecha_venta
                  ? new Date(venta.fecha_venta).toLocaleString('es-CO')
                  : '—'}
              </p>
            </div>
          )}

          {!loading && ctx?.puede_gestionar && (
            <>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Línea del producto *
                </label>
                <select
                  value={idDetalleSel}
                  onChange={(e) => setIdDetalleSel(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/50"
                >
                  <option value="">— Seleccione —</option>
                  {(ctx.lineas || []).map((l) => {
                    const ok =
                      l.unidades_disponibles_garantia > 0 &&
                      l.garantia_vigente &&
                      (l.garantia_dias ?? 0) > 0;
                    return (
                      <option
                        key={l.id_detalle_venta_producto}
                        value={l.id_detalle_venta_producto}
                        disabled={!ok}
                      >
                        {l.nombre_producto} · disp. {l.unidades_disponibles_garantia} uds.
                        {!ok ? ' (sin cupo o vencida)' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>

              {lineaSel && (
                <div className="rounded-lg border border-sky-100 bg-sky-50/60 px-3 py-2 space-y-2 text-xs">
                  <p>
                    <span className="text-slate-600">Garantía (días en venta):</span>{' '}
                    <strong>{lineaSel.garantia_dias ?? '—'}</strong>
                  </p>
                  <p>
                    <span className="text-slate-600">Vence el:</span>{' '}
                    <strong>
                      {lineaSel.fecha_limite_garantia
                        ? new Date(lineaSel.fecha_limite_garantia).toLocaleDateString(
                            'es-CO',
                            { dateStyle: 'long' }
                          )
                        : '—'}
                    </strong>{' '}
                    {!lineaSel.garantia_vigente && (
                      <span className="text-rose-700 font-semibold">(vencida)</span>
                    )}
                  </p>
                  <div className="border-t border-sky-200/80 pt-2 mt-1">
                    <p className="text-slate-600 font-medium">Proveedor (última compra registrada)</p>
                    {lineaSel.sin_proveedor_registrado ? (
                      <p className="text-amber-800">
                        No hay compra registrada a proveedor para este producto. Indique el proveedor
                        al reclamar fuera del sistema si aplica.
                      </p>
                    ) : (
                      <p className="text-slate-900">
                        <strong>{lineaSel.nombre_proveedor || '—'}</strong>
                        {lineaSel.id_compra != null && (
                          <span className="text-slate-500">
                            {' '}
                            · Compra #{lineaSel.id_compra}
                          </span>
                        )}
                      </p>
                    )}
                  </div>
                </div>
              )}

              {lineaSel && lineaElegible && (
                <>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Unidades en este reclamo
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={lineaSel.unidades_disponibles_garantia}
                      value={cantidad}
                      onChange={(e) => {
                        const n = parseInt(e.target.value, 10);
                        const max = lineaSel.unidades_disponibles_garantia;
                        if (!Number.isFinite(n)) {
                          setCantidad(1);
                          return;
                        }
                        setCantidad(Math.min(max, Math.max(1, n)));
                      }}
                      className="w-full max-w-[8rem] rounded-lg border border-slate-200 px-3 py-2 text-sm tabular-nums"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Máximo {lineaSel.unidades_disponibles_garantia} según línea y casos previos.
                    </p>
                  </div>

                  <fieldset className="space-y-2">
                    <legend className="text-xs font-medium text-slate-700 mb-1">
                      Tipo de informe
                    </legend>
                    <label className="flex items-start gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="tipo_gar"
                        checked={tipoInforme === 'fallo_producto'}
                        onChange={() => setTipoInforme('fallo_producto')}
                        className="mt-1"
                      />
                      <span>
                        <strong>Fallo de fábrica / producto</strong>
                        <span className="block text-xs text-slate-600">
                          Se aplica cambio por otro producto de precio igual o mayor; se actualiza
                          inventario (ingreso del devuelto y salida del reemplazo).
                        </span>
                      </span>
                    </label>
                    <label className="flex items-start gap-2 cursor-pointer">
                      <input
                        type="radio"
                        name="tipo_gar"
                        checked={tipoInforme === 'mal_uso'}
                        onChange={() => setTipoInforme('mal_uso')}
                        className="mt-1"
                      />
                      <span>
                        <strong>Mal uso / sin cobertura</strong>
                        <span className="block text-xs text-slate-600">
                          El producto se devuelve al cliente; registre el motivo. No hay movimiento de
                          inventario por garantía.
                        </span>
                      </span>
                    </label>
                  </fieldset>

                  {tipoInforme === 'fallo_producto' && (
                    <div className="space-y-2 rounded-lg border border-emerald-100 bg-emerald-50/40 px-3 py-2">
                      <label className="block text-xs font-medium text-slate-700">
                        Producto de reemplazo *
                      </label>
                      <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer select-none">
                        <input
                          type="checkbox"
                          checked={soloPrecioCompatible}
                          onChange={(e) => setSoloPrecioCompatible(e.target.checked)}
                          className="rounded border-slate-300 text-emerald-700 focus:ring-brand-yellow/50"
                        />
                        Solo mostrar productos con precio de lista ≥ al unitario vendido en esta línea
                      </label>
                      <div className="relative" ref={wrapReemplazoRef}>
                        <input
                          type="search"
                          role="combobox"
                          aria-expanded={listaReemplazoAbierta}
                          aria-autocomplete="list"
                          placeholder="Buscar por nombre, ID, marca o categoría…"
                          value={
                            listaReemplazoAbierta
                              ? busquedaReemplazo
                              : prodReemplazo
                                ? etiquetaProductoCorto(prodReemplazo)
                                : ''
                          }
                          onChange={(e) => {
                            setBusquedaReemplazo(e.target.value);
                            if (!listaReemplazoAbierta) setListaReemplazoAbierta(true);
                          }}
                          onFocus={() => {
                            setListaReemplazoAbierta(true);
                            if (prodReemplazo && !listaReemplazoAbierta) {
                              setBusquedaReemplazo('');
                            }
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                              setListaReemplazoAbierta(false);
                              e.preventDefault();
                            }
                          }}
                          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-brand-yellow/45"
                        />
                        {listaReemplazoAbierta && (
                          <ul
                            className="absolute z-20 mt-1 max-h-[min(70vh,28rem)] w-full overflow-y-auto rounded-lg border border-slate-200 bg-white py-1 text-left text-xs shadow-lg ring-1 ring-black/5"
                            role="listbox"
                          >
                            {productosReemplazoFiltrados.length === 0 ? (
                              <li className="px-3 py-2 text-slate-500">
                                {soloPrecioCompatible && lineaSel
                                  ? 'Ningún producto coincide. Desmarque el filtro de precio o refine la búsqueda.'
                                  : 'Sin resultados. Pruebe otro término o el ID del producto.'}
                              </li>
                            ) : (
                              productosReemplazoFiltrados.map((p) => (
                                <li key={p.id_producto}>
                                  <button
                                    type="button"
                                    role="option"
                                    className="w-full px-3 py-2 text-left hover:bg-slate-50 focus:bg-slate-50 focus:outline-none"
                                    onMouseDown={(e) => e.preventDefault()}
                                    onClick={() => {
                                      setIdReemplazo(String(p.id_producto));
                                      setListaReemplazoAbierta(false);
                                      setBusquedaReemplazo('');
                                    }}
                                  >
                                    <span className="font-medium text-slate-900 line-clamp-2">
                                      {p.nombre_producto}
                                    </span>
                                    <span className="block text-[11px] text-slate-600 tabular-nums">
                                      #{p.id_producto} · {formatCOP(p.precio_producto_venta)} · stock{' '}
                                      {p.stock_actual ?? 0}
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
                              ))
                            )}
                          </ul>
                        )}
                        <div className="flex flex-wrap items-center justify-between gap-1 mt-1">
                          <p className="text-[11px] text-slate-500">
                            {busquedaReemplazo.trim()
                              ? `${productosReemplazoFiltrados.length} resultado(s)`
                              : `${productosReemplazoFiltrados.length} producto(s) en catálogo (ord. A-Z) — escriba para filtrar`}
                          </p>
                          {idReemplazo && (
                            <button
                              type="button"
                              className="text-[11px] font-semibold text-violet-700 hover:underline"
                              onClick={() => {
                                setIdReemplazo('');
                                setBusquedaReemplazo('');
                                setListaReemplazoAbierta(true);
                              }}
                            >
                              Quitar selección
                            </button>
                          )}
                        </div>
                      </div>
                      {prodReemplazo && lineaSel && (
                        <p
                          className={`text-[11px] ${precioReplOk ? 'text-emerald-800' : 'text-rose-700'}`}
                        >
                          Precio lista reemplazo: {formatCOP(prodReemplazo.precio_producto_venta)} ·
                          Unitario vendido: {formatCOP(lineaSel.precio_unitario)}
                          {!precioReplOk && ' — el reemplazo debe ser ≥ al cobrado.'}
                        </p>
                      )}
                      <div>
                        <label className="block text-xs text-slate-600 mb-1">
                          Cantidad a entregar (reemplazo)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={lineaSel.unidades_disponibles_garantia}
                          value={cantReemplazo}
                          onChange={(e) => {
                            const n = parseInt(e.target.value, 10);
                            const max = lineaSel.unidades_disponibles_garantia;
                            if (!Number.isFinite(n)) {
                              setCantReemplazo(1);
                              return;
                            }
                            setCantReemplazo(Math.min(max, Math.max(1, n)));
                          }}
                          className="w-full max-w-[8rem] rounded-lg border border-slate-200 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                  )}

                  <div>
                    <label
                      htmlFor="obs-garantia"
                      className="block text-xs font-medium text-slate-600 mb-1"
                    >
                      Observación (motivo del reclamo, diagnóstico) *
                    </label>
                    <textarea
                      id="obs-garantia"
                      rows={4}
                      value={observacion}
                      onChange={(e) => setObservacion(e.target.value)}
                      placeholder={
                        tipoInforme === 'mal_uso'
                          ? 'Ej.: Golpe en pantalla por caída; no procede garantía…'
                          : 'Ej.: No enciende tras uso normal; se entrega unidad de reemplazo…'
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/45"
                    />
                  </div>
                </>
              )}
            </>
          )}

          {error && (
            <p className="text-sm text-red-600 whitespace-pre-wrap" role="alert">
              {error}
            </p>
          )}

          <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="btn-modal-dismiss-bordered py-2 text-sm"
            >
              Cancelar
            </button>
            <button
              type="button"
              disabled={
                enviando ||
                loading ||
                !ctx?.puede_gestionar ||
                !lineaSel ||
                !lineaElegible
              }
              onClick={enviar}
              className="rounded-lg bg-brand-dark px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
            >
              {enviando ? 'Registrando…' : 'Registrar caso'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
