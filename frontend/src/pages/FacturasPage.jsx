import React, { useCallback, useEffect, useState } from 'react';
import { getStoredToken } from '../context/AuthContext.jsx';
import { MYM_PAGE_SIZE } from '../constants/paginacion.js';
import { formatCOP } from '../utils/currency.js';
import { MoneyAligned } from '../components/MoneyAligned.jsx';

function nombreCliente(f) {
  const n = [f.nombre_cliente, f.apellido_cliente].filter(Boolean).join(' ');
  return n || '—';
}

function fechaCorta(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('es-CO', {
      dateStyle: 'short',
      timeStyle: 'short'
    });
  } catch {
    return String(iso);
  }
}

export function FacturasPage() {
  const [facturas, setFacturas] = useState([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [page, setPage] = useState(1);
  const limit = MYM_PAGE_SIZE;
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pdfLoadingId, setPdfLoadingId] = useState(null);

  const [buscarInput, setBuscarInput] = useState('');
  const [buscarDebounced, setBuscarDebounced] = useState('');
  const [idFactura, setIdFactura] = useState('');
  const [idVenta, setIdVenta] = useState('');
  const [numeroFactura, setNumeroFactura] = useState('');
  const [estado, setEstado] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [filtrosAvanzados, setFiltrosAvanzados] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => setBuscarDebounced(buscarInput.trim()), 400);
    return () => clearTimeout(t);
  }, [buscarInput]);

  useEffect(() => {
    setPage(1);
  }, [
    buscarDebounced,
    idFactura,
    idVenta,
    numeroFactura,
    estado,
    desde,
    hasta
  ]);

  const cargarFacturas = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit)
      });
      if (estado) params.set('estado', estado);
      if (desde) params.set('desde', desde);
      if (hasta) params.set('hasta', hasta);
      if (idFactura.trim()) params.set('id_factura', idFactura.trim());
      if (idVenta.trim()) params.set('id_venta', idVenta.trim());
      if (numeroFactura.trim()) {
        params.set('numero_factura', numeroFactura.trim());
      }
      if (buscarDebounced) params.set('buscar', buscarDebounced);

      const t = getStoredToken();
      const res = await fetch(`/api/facturas?${params}`, {
        headers: t ? { Authorization: `Bearer ${t}` } : {}
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.mensaje || 'No se pudieron cargar las facturas');
      }
      setFacturas(Array.isArray(data.data) ? data.data : []);
      setTotal(Number(data.total) || 0);
      setTotalPages(Number(data.totalPages) || 1);
    } catch (e) {
      setError(e.message || 'Error al cargar');
      setFacturas([]);
    } finally {
      setLoading(false);
    }
  }, [
    page,
    limit,
    estado,
    desde,
    hasta,
    idFactura,
    idVenta,
    numeroFactura,
    buscarDebounced
  ]);

  useEffect(() => {
    void cargarFacturas();
  }, [cargarFacturas]);

  const limpiarFiltros = () => {
    setBuscarInput('');
    setBuscarDebounced('');
    setIdFactura('');
    setIdVenta('');
    setNumeroFactura('');
    setEstado('');
    setDesde('');
    setHasta('');
    setPage(1);
  };

  const hayFiltros =
    Boolean(buscarInput.trim()) ||
    Boolean(idFactura.trim()) ||
    Boolean(idVenta.trim()) ||
    Boolean(numeroFactura.trim()) ||
    Boolean(estado) ||
    Boolean(desde) ||
    Boolean(hasta);

  const abrirPdf = async (idFacturaRow) => {
    try {
      setPdfLoadingId(idFacturaRow);
      setError('');
      const t = getStoredToken();
      const res = await fetch(`/api/facturas/${idFacturaRow}/pdf`, {
        headers: t ? { Authorization: `Bearer ${t}` } : {}
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.mensaje || 'No se pudo generar el PDF');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      window.open(url, '_blank', 'noopener,noreferrer');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (e) {
      setError(e.message || 'Error al abrir PDF');
    } finally {
      setPdfLoadingId(null);
    }
  };

  return (
    <div>
      <h1 className="text-3xl md:text-4xl lg:text-5xl font-semibold leading-normal pb-3 bg-gradient-to-r from-slate-900 via-brand-yellow to-slate-900 bg-[length:30%_100%] bg-clip-text text-transparent animate-shine">
        Facturas
      </h1>
      <p className="text-sm text-slate-600 mb-4 max-w-3xl">
        Busca facturas por cliente, documento, número de factura, ID de factura,
        ID de venta o rango de fechas.
      </p>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm mb-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-semibold text-slate-700">Filtros</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setFiltrosAvanzados((v) => !v)}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2"
            >
              {filtrosAvanzados ? 'Ocultar opciones de búsqueda' : 'Más opciones de búsqueda'}
            </button>
            {hayFiltros && (
              <button
                type="button"
                onClick={limpiarFiltros}
                className="text-xs font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2"
              >
                Limpiar filtros
              </button>
            )}
          </div>
        </div>

        <div>
          <label
            htmlFor="facturas-buscar-libre"
            className="block text-[11px] font-medium text-slate-500 mb-1"
          >
            Búsqueda libre (cliente, documento, nº factura, ID factura o venta)
          </label>
          <input
            id="facturas-buscar-libre"
            type="search"
            value={buscarInput}
            onChange={(e) => setBuscarInput(e.target.value)}
            placeholder="Ej: Juan, 901234, 15, 42…"
            className="w-full max-w-xl rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
          />
        </div>

        {filtrosAvanzados && (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 pt-1 border-t border-slate-100">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Número de factura (exacto)
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={numeroFactura}
                onChange={(e) =>
                  setNumeroFactura(e.target.value.replace(/\D/g, ''))
                }
                placeholder="Ej: 12"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                ID factura
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={idFactura}
                onChange={(e) =>
                  setIdFactura(e.target.value.replace(/\D/g, ''))
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                ID venta
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={idVenta}
                onChange={(e) =>
                  setIdVenta(e.target.value.replace(/\D/g, ''))
                }
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Estado
              </label>
              <select
                value={estado}
                onChange={(e) => setEstado(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
              >
                <option value="">Todos</option>
                <option value="Emitida">Emitida</option>
                <option value="Anulada">Anulada</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Emisión desde
              </label>
              <input
                type="date"
                value={desde}
                onChange={(e) => setDesde(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">
                Emisión hasta
              </label>
              <input
                type="date"
                value={hasta}
                onChange={(e) => setHasta(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
              />
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 mb-2 text-sm text-slate-600">
        <span>
          {loading ? (
            'Cargando…'
          ) : (
            <>
              <span className="font-semibold text-slate-800 tabular-nums">
                {total}
              </span>{' '}
              factura{total === 1 ? '' : 's'}
            </>
          )}
        </span>
        {totalPages > 1 && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium transition-colors duration-100 hover:bg-slate-200 hover:border-slate-600 hover:shadow-sm active:bg-slate-300 active:border-slate-700 disabled:pointer-events-none disabled:opacity-40"
            >
              Anterior
            </button>
            <span className="text-xs tabular-nums">
              Página {page} de {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages || loading}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-lg border border-slate-300 px-3 py-1 text-xs font-medium transition-colors duration-100 hover:bg-slate-200 hover:border-slate-600 hover:shadow-sm active:bg-slate-300 active:border-slate-700 disabled:pointer-events-none disabled:opacity-40"
            >
              Siguiente
            </button>
          </div>
        )}
      </div>

      <div className="mym-table-wrap">
        <table className="mym-table min-w-full">
          <thead className="mym-thead-brand text-left text-xs uppercase tracking-wide">
            <tr>
              <th className="px-3 py-2">Nº</th>
              <th className="px-3 py-2">ID</th>
              <th className="px-3 py-2">Fecha emisión</th>
              <th className="px-3 py-2">Cliente</th>
              <th className="px-3 py-2">Documento</th>
              <th className="px-3 py-2">Venta</th>
              <th className="px-3 py-2 text-right">Total</th>
              <th className="px-3 py-2">Estado</th>
              <th className="px-3 py-2">PDF</th>
            </tr>
          </thead>
          <tbody>
            {loading && facturas.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                  Cargando facturas…
                </td>
              </tr>
            ) : facturas.length === 0 ? (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
                  No hay facturas con los filtros actuales.
                </td>
              </tr>
            ) : (
              facturas.map((f) => (
                <tr key={f.id_factura}>
                  <td className="px-3 py-2 font-semibold tabular-nums">
                    {f.numero_factura}
                  </td>
                  <td className="px-3 py-2 tabular-nums text-slate-600">
                    {f.id_factura}
                  </td>
                  <td className="px-3 py-2 text-slate-700 whitespace-nowrap">
                    {fechaCorta(f.fecha_emision)}
                  </td>
                  <td className="px-3 py-2 text-slate-900 max-w-[200px] truncate">
                    {nombreCliente(f)}
                  </td>
                  <td className="px-3 py-2 text-slate-600 text-xs whitespace-nowrap">
                    {f.tipo_documento && f.numero_documento
                      ? `${f.tipo_documento} ${f.numero_documento}`
                      : '—'}
                  </td>
                  <td className="px-3 py-2 tabular-nums text-slate-600">
                    #{f.id_venta}
                  </td>
                  <td className="px-3 py-2 text-right font-medium tabular-nums">
                    <MoneyAligned value={f.total} />
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                        f.estado === 'Anulada'
                          ? 'bg-rose-50 text-rose-800 border border-rose-200'
                          : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                      }`}
                    >
                      {f.estado || 'Emitida'}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <button
                      type="button"
                      onClick={() => abrirPdf(f.id_factura)}
                      disabled={pdfLoadingId === f.id_factura}
                      className="text-xs font-semibold text-blue-700 hover:text-blue-900 disabled:opacity-50"
                    >
                      {pdfLoadingId === f.id_factura ? 'Abriendo…' : 'Ver PDF'}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
