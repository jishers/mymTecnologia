import React, { useCallback, useEffect, useState } from 'react';
import { getStoredToken } from '../context/AuthContext.jsx';
import { MymModalHeaderTitle } from '../components/MymBrandLogo.jsx';
import { MYM_PAGE_SIZE } from '../constants/paginacion.js';

function authHeaders() {
  const t = getStoredToken();
  return t ? { Authorization: `Bearer ${t}` } : {};
}

function partesFechaRegistro(iso) {
  if (!iso) return { fecha: '—', hora: '' };
  try {
    const d = new Date(iso);
    return {
      fecha: d.toLocaleDateString('es-CO', { day: '2-digit', month: '2-digit', year: '2-digit' }),
      hora: d.toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })
    };
  } catch {
    return { fecha: String(iso), hora: '' };
  }
}

function etiquetaTipoInforme(t) {
  if (t === 'fallo_producto') return 'Fallo del producto';
  if (t === 'mal_uso') return 'Mal uso';
  return t ?? '—';
}

/** Etiquetas cortas para caber en tabla sin scroll horizontal */
function etiquetaTipoTabla(t) {
  if (t === 'fallo_producto') return 'Fallo';
  if (t === 'mal_uso') return 'Mal uso';
  return t ?? '—';
}

const VACIO_FILTROS = {
  tipoInforme: '',
  fechaDesde: '',
  fechaHasta: '',
  idVenta: '',
  idProveedor: '',
  reemplazo: '',
  buscarInput: ''
};

export function GarantiasPage() {
  const [data, setData] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [soloMisRegistros, setSoloMisRegistros] = useState(true);
  const [tipoInforme, setTipoInforme] = useState('');
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [idVenta, setIdVenta] = useState('');
  const [idProveedor, setIdProveedor] = useState('');
  const [reemplazo, setReemplazo] = useState('');
  const [buscarInput, setBuscarInput] = useState('');
  const [buscarDebounced, setBuscarDebounced] = useState('');
  const [proveedores, setProveedores] = useState([]);
  const [detalleCaso, setDetalleCaso] = useState(null);
  /** Panel de filtros avanzados: oculto por defecto; se abre con «Filtrar». */
  const [mostrarPanelFiltros, setMostrarPanelFiltros] = useState(false);
  const [proveedoresCargados, setProveedoresCargados] = useState(false);
  const limit = MYM_PAGE_SIZE;

  useEffect(() => {
    const t = setTimeout(() => setBuscarDebounced(buscarInput.trim()), 400);
    return () => clearTimeout(t);
  }, [buscarInput]);

  useEffect(() => {
    setPage(1);
  }, [
    buscarDebounced,
    tipoInforme,
    fechaDesde,
    fechaHasta,
    idVenta,
    idProveedor,
    reemplazo,
    soloMisRegistros
  ]);

  useEffect(() => {
    if (!mostrarPanelFiltros || proveedoresCargados) return;
    void (async () => {
      try {
        const res = await fetch('/api/proveedores?todos=1');
        const json = await res.json().catch(() => []);
        const list = Array.isArray(json) ? json : [];
        setProveedores(list);
      } catch {
        setProveedores([]);
      } finally {
        setProveedoresCargados(true);
      }
    })();
  }, [mostrarPanelFiltros, proveedoresCargados]);

  const cargar = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit)
      });
      if (soloMisRegistros) params.set('solo_mios', '1');
      if (tipoInforme) params.set('tipo_informe', tipoInforme);
      if (fechaDesde) params.set('fecha_desde', fechaDesde);
      if (fechaHasta) params.set('fecha_hasta', fechaHasta);
      const idV = parseInt(idVenta, 10);
      if (Number.isFinite(idV) && idV > 0) params.set('id_venta', String(idV));
      const idP = parseInt(idProveedor, 10);
      if (Number.isFinite(idP) && idP > 0) params.set('id_proveedor', String(idP));
      if (reemplazo === 'si' || reemplazo === 'no') params.set('reemplazo', reemplazo);
      if (buscarDebounced) params.set('buscar', buscarDebounced);

      const res = await fetch(`/api/garantias/casos?${params}`, {
        headers: { ...authHeaders(), Accept: 'application/json' }
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json.mensaje || `Error ${res.status}`);
      }
      setData(Array.isArray(json.data) ? json.data : []);
      setTotalPages(Math.max(1, Number(json.totalPages) || 1));
      setTotal(Number(json.total) || 0);
    } catch (e) {
      setError(e.message || 'No se pudo cargar los casos de garantía');
      setData([]);
    } finally {
      setLoading(false);
    }
  }, [
    page,
    soloMisRegistros,
    tipoInforme,
    fechaDesde,
    fechaHasta,
    idVenta,
    idProveedor,
    reemplazo,
    buscarDebounced
  ]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const limpiarFiltros = () => {
    setTipoInforme(VACIO_FILTROS.tipoInforme);
    setFechaDesde(VACIO_FILTROS.fechaDesde);
    setFechaHasta(VACIO_FILTROS.fechaHasta);
    setIdVenta(VACIO_FILTROS.idVenta);
    setIdProveedor(VACIO_FILTROS.idProveedor);
    setReemplazo(VACIO_FILTROS.reemplazo);
    setBuscarInput(VACIO_FILTROS.buscarInput);
    setBuscarDebounced('');
    setPage(1);
  };

  const hayFiltrosAvanzados =
    tipoInforme ||
    fechaDesde ||
    fechaHasta ||
    idVenta.trim() ||
    idProveedor ||
    reemplazo ||
    buscarInput.trim();

  const hayFiltrosEnPanel =
    tipoInforme ||
    fechaDesde ||
    fechaHasta ||
    idVenta.trim() ||
    idProveedor ||
    reemplazo ||
    !soloMisRegistros;

  return (
    <div className="min-w-0 space-y-6">
      <div>
        <h1 className="text-3xl md:text-4xl lg:text-5xl font-semibold leading-normal pb-3 bg-gradient-to-r from-slate-900 via-brand-yellow to-slate-900 bg-[length:30%_100%] bg-clip-text text-transparent animate-shine">Garantías</h1>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm ring-1 ring-sky-100/40">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <label className="block min-w-0 flex-1 text-sm">
            <span className="text-slate-600">Buscar</span>
            <input
              type="search"
              placeholder="Cliente, producto, observación, usuario, proveedor o ID de caso/venta"
              value={buscarInput}
              onChange={(e) => setBuscarInput(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </label>
          <button
            type="button"
            aria-expanded={mostrarPanelFiltros}
            onClick={() => setMostrarPanelFiltros((v) => !v)}
            className="relative shrink-0 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-100 sm:self-end"
          >
            {mostrarPanelFiltros ? 'Ocultar filtros' : 'Filtrar'}
            {!mostrarPanelFiltros && hayFiltrosEnPanel && (
              <span
                className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-brand-yellow ring-2 ring-white"
                aria-hidden
              />
            )}
          </button>
        </div>

        {mostrarPanelFiltros && (
          <div className="mt-4 border-t border-slate-200 pt-4">
            <div className="flex flex-wrap items-end gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm text-slate-700">
                <input
                  type="checkbox"
                  checked={soloMisRegistros}
                  onChange={(e) => {
                    setSoloMisRegistros(e.target.checked);
                    setPage(1);
                  }}
                  className="h-4 w-4 rounded border-slate-300 text-brand-dark focus:ring-brand-yellow"
                />
                Solo mis registros
              </label>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              <label className="block text-sm">
                <span className="text-slate-600">Tipo de informe</span>
                <select
                  value={tipoInforme}
                  onChange={(e) => setTipoInforme(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm"
                >
                  <option value="">Todos</option>
                  <option value="fallo_producto">Fallo del producto</option>
                  <option value="mal_uso">Mal uso</option>
                </select>
              </label>

              <label className="block text-sm">
                <span className="text-slate-600">Desde (registro)</span>
                <input
                  type="date"
                  value={fechaDesde}
                  onChange={(e) => setFechaDesde(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm"
                />
              </label>

              <label className="block text-sm">
                <span className="text-slate-600">Hasta (registro)</span>
                <input
                  type="date"
                  value={fechaHasta}
                  onChange={(e) => setFechaHasta(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm"
                />
              </label>

              <label className="block text-sm">
                <span className="text-slate-600">N.º venta</span>
                <input
                  type="text"
                  inputMode="numeric"
                  placeholder="Ej. 42"
                  value={idVenta}
                  onChange={(e) => setIdVenta(e.target.value.replace(/\D/g, ''))}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm tabular-nums"
                />
              </label>

              <label className="block text-sm sm:col-span-2">
                <span className="text-slate-600">Proveedor (trazado)</span>
                <select
                  value={idProveedor}
                  onChange={(e) => setIdProveedor(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm"
                >
                  <option value="">Todos</option>
                  {proveedores.map((pr) => (
                    <option key={pr.id_proveedor} value={String(pr.id_proveedor)}>
                      {pr.nombre_proveedor ?? `Proveedor #${pr.id_proveedor}`}
                    </option>
                  ))}
                </select>
              </label>

              <label className="block text-sm">
                <span className="text-slate-600">Reemplazo</span>
                <select
                  value={reemplazo}
                  onChange={(e) => setReemplazo(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm"
                >
                  <option value="">Todos</option>
                  <option value="si">Con reemplazo</option>
                  <option value="no">Sin reemplazo</option>
                </select>
              </label>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => void cargar()}
                disabled={loading}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-800 hover:bg-slate-100 disabled:opacity-50"
              >
                Actualizar
              </button>
              <button
                type="button"
                onClick={limpiarFiltros}
                disabled={!hayFiltrosAvanzados}
                className="text-sm font-medium text-slate-600 hover:text-brand-dark disabled:opacity-40"
              >
                Limpiar filtros
              </button>
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm ring-1 ring-sky-100/40">
        <div className="mym-table-wrap rounded-none border-0 shadow-none ring-0">
          <table className="mym-table w-full min-w-[1100px] text-left text-[11px] leading-snug sm:text-xs">
            <thead className="mym-thead text-left uppercase tracking-wide">
              <tr>
                <th className="whitespace-nowrap px-1.5 py-2 font-medium sm:px-2">ID</th>
                <th className="whitespace-nowrap px-1.5 py-2 font-medium sm:px-2">Registro</th>
                <th className="whitespace-nowrap px-1.5 py-2 font-medium sm:px-2">Vta.</th>
                <th className="min-w-[7rem] px-1.5 py-2 font-medium sm:px-2">Cliente</th>
                <th className="min-w-[9rem] px-1.5 py-2 font-medium sm:px-2">Producto</th>
                <th className="whitespace-nowrap px-1.5 py-2 text-right font-medium sm:px-2">Cant.</th>
                <th className="whitespace-nowrap px-1.5 py-2 font-medium sm:px-2">Tipo</th>
                <th className="min-w-[5rem] px-1.5 py-2 font-medium sm:px-2">Prov.</th>
                <th className="min-w-[7rem] px-1.5 py-2 font-medium sm:px-2">Usuario</th>
                <th className="min-w-[8rem] px-1.5 py-2 font-medium sm:px-2">Reempl.</th>
                <th className="min-w-[12rem] max-w-[20rem] px-1.5 py-2 font-medium sm:px-2">Observ.</th>
              </tr>
            </thead>
            <tbody>
              {loading && data.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-3 py-10 text-center text-slate-500">
                    Cargando…
                  </td>
                </tr>
              ) : data.length === 0 ? (
                <tr>
                  <td colSpan={11} className="px-3 py-10 text-center text-slate-500">
                    No hay casos con los filtros actuales.
                  </td>
                </tr>
              ) : (
                data.map((row) => {
                  const nom = [row.nombre_cliente, row.apellido_cliente]
                    .filter(Boolean)
                    .join(' ')
                    .trim();
                  const repl =
                    row.id_producto_reemplazo != null
                      ? `${row.nombre_producto_reemplazo ?? `#${row.id_producto_reemplazo}`}${
                          row.cantidad_reemplazo != null ? ` × ${row.cantidad_reemplazo}` : ''
                        }`
                      : '—';
                  const { fecha: fReg, hora: hReg } = partesFechaRegistro(row.fecha_registro);
                  return (
                    <tr
                      key={row.id_garantia_caso}
                      role="button"
                      tabIndex={0}
                      className="cursor-pointer transition-colors duration-150 hover:bg-slate-50"
                      onClick={() => setDetalleCaso(row)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setDetalleCaso(row);
                        }
                      }}
                    >
                      <td className="whitespace-nowrap px-1.5 py-2 tabular-nums text-slate-700 sm:px-2">
                        {row.id_garantia_caso}
                      </td>
                      <td
                        className="whitespace-nowrap px-1.5 py-2 align-top text-xs tabular-nums leading-tight text-slate-700 sm:px-2"
                        title={
                          row.fecha_registro
                            ? new Date(row.fecha_registro).toLocaleString('es-CO')
                            : undefined
                        }
                      >
                        {fReg}
                        {hReg ? <span className="text-slate-500"> · {hReg}</span> : null}
                      </td>
                      <td className="whitespace-nowrap px-1.5 py-2 tabular-nums text-slate-700 sm:px-2">
                        {row.id_venta}
                      </td>
                      <td className="min-w-0 max-w-[14rem] px-1.5 py-2 text-slate-800 sm:px-2" title={nom || undefined}>
                        <span className="line-clamp-2 break-words">{nom || '—'}</span>
                      </td>
                      <td
                        className="min-w-0 max-w-[16rem] px-1.5 py-2 text-slate-800 sm:px-2"
                        title={row.nombre_producto ?? undefined}
                      >
                        <span className="line-clamp-2 break-words">{row.nombre_producto ?? '—'}</span>
                      </td>
                      <td className="whitespace-nowrap px-1.5 py-2 text-right tabular-nums text-slate-800 sm:px-2">
                        {row.cantidad ?? '—'}
                      </td>
                      <td
                        className="whitespace-nowrap px-1.5 py-2 text-slate-700 sm:px-2"
                        title={etiquetaTipoInforme(row.tipo_informe)}
                      >
                        {etiquetaTipoTabla(row.tipo_informe)}
                      </td>
                      <td
                        className="min-w-0 max-w-[10rem] px-1.5 py-2 text-slate-600 sm:px-2"
                        title={row.nombre_proveedor_trazado ?? undefined}
                      >
                        <span className="line-clamp-2 break-words">{row.nombre_proveedor_trazado ?? '—'}</span>
                      </td>
                      <td
                        className="min-w-0 max-w-[12rem] px-1.5 py-2 text-slate-700 sm:px-2"
                        title={row.nombre_usuario_registro ?? undefined}
                      >
                        <span className="line-clamp-2 break-words">{row.nombre_usuario_registro ?? '—'}</span>
                      </td>
                      <td
                        className="min-w-0 max-w-[14rem] px-1.5 py-2 text-slate-700 sm:px-2"
                        title={repl !== '—' ? repl : undefined}
                      >
                        <span className="line-clamp-2 break-words">{repl}</span>
                      </td>
                      <td
                        className="min-w-[12rem] max-w-[22rem] px-1.5 py-2 align-top text-slate-700 sm:px-2"
                        title={
                          row.observacion != null ? String(row.observacion).slice(0, 900) : undefined
                        }
                      >
                        <span className="line-clamp-4 [overflow-wrap:anywhere]">{row.observacion ?? '—'}</span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
            <span>
              Total con filtros: <strong>{total}</strong>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-200 px-2 py-1 font-medium transition-colors duration-100 hover:bg-slate-200 hover:border-slate-500 hover:shadow-sm active:bg-slate-300 active:border-slate-600 disabled:pointer-events-none disabled:opacity-40"
              >
                Anterior
              </button>
              <span className="tabular-nums">
                Página {page} de {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => p + 1)}
                className="rounded-lg border border-slate-200 px-2 py-1 font-medium transition-colors duration-100 hover:bg-slate-200 hover:border-slate-500 hover:shadow-sm active:bg-slate-300 active:border-slate-600 disabled:pointer-events-none disabled:opacity-40"
              >
                Siguiente
              </button>
            </div>
          </div>
        )}
      </div>

      {detalleCaso && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="garantia-detalle-titulo"
          onClick={() => setDetalleCaso(null)}
        >
          <div
            className="w-full max-w-3xl max-h-[90vh] overflow-hidden rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200 flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mym-dialog-header flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <MymModalHeaderTitle
                title="Detalle del caso de garantía"
                subtitle={`Caso #${detalleCaso.id_garantia_caso} · Venta #${detalleCaso.id_venta}`}
                titleId="garantia-detalle-titulo"
              />
              <button
                type="button"
                onClick={() => setDetalleCaso(null)}
                className="btn-modal-close-x"
                aria-label="Cerrar detalle"
              >
                ×
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5">
              <div className="grid gap-4 text-sm text-slate-700 sm:grid-cols-2 lg:grid-cols-3">
                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs text-slate-500 uppercase tracking-wide">Registro</p>
                  <p className="mt-1 text-sm text-slate-900">
                    {detalleCaso.fecha_registro
                      ? new Date(detalleCaso.fecha_registro).toLocaleString('es-CO', {
                          day: '2-digit',
                          month: '2-digit',
                          year: '2-digit',
                          hour: '2-digit',
                          minute: '2-digit'
                        })
                      : '—'}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs text-slate-500 uppercase tracking-wide">Tipo</p>
                  <p className="mt-1 text-sm text-slate-900">
                    {etiquetaTipoInforme(detalleCaso.tipo_informe)}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs text-slate-500 uppercase tracking-wide">Cliente</p>
                  <p className="mt-1 text-sm text-slate-900">
                    {[detalleCaso.nombre_cliente, detalleCaso.apellido_cliente].filter(Boolean).join(' ') || '—'}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs text-slate-500 uppercase tracking-wide">Usuario</p>
                  <p className="mt-1 text-sm text-slate-900">
                    {detalleCaso.nombre_usuario_registro ?? '—'}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs text-slate-500 uppercase tracking-wide">Producto</p>
                  <p className="mt-1 text-sm text-slate-900">
                    {detalleCaso.nombre_producto ?? '—'}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs text-slate-500 uppercase tracking-wide">Cantidad</p>
                  <p className="mt-1 text-sm text-slate-900">
                    {detalleCaso.cantidad ?? '—'}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs text-slate-500 uppercase tracking-wide">Proveedor trazado</p>
                  <p className="mt-1 text-sm text-slate-900">
                    {detalleCaso.nombre_proveedor_trazado ?? '—'}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs text-slate-500 uppercase tracking-wide">Reemplazo</p>
                  <p className="mt-1 text-sm text-slate-900">
                    {detalleCaso.id_producto_reemplazo != null
                      ? `${detalleCaso.nombre_producto_reemplazo ?? `#${detalleCaso.id_producto_reemplazo}`} × ${detalleCaso.cantidad_reemplazo ?? '1'}`
                      : 'No aplica'}
                  </p>
                </div>

                <div className="lg:col-span-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                  <p className="text-xs text-slate-500 uppercase tracking-wide">Observación</p>
                  <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-900">
                    {detalleCaso.observacion || '—'}
                  </p>
                </div>

                {(detalleCaso.fecha_venta || detalleCaso.estado_venta) && (
                  <div className="lg:col-span-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
                    <p className="text-xs text-slate-500 uppercase tracking-wide">Venta</p>
                    <p className="mt-1 text-sm text-slate-900">
                      <span className="font-medium">#{detalleCaso.id_venta}</span>
                      {detalleCaso.estado_venta ? ` · ${String(detalleCaso.estado_venta).toUpperCase()}` : ''}
                    </p>
                    {detalleCaso.fecha_venta ? (
                      <p className="mt-1 text-sm text-slate-700">
                        {new Date(detalleCaso.fecha_venta).toLocaleString('es-CO')}
                      </p>
                    ) : null}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
