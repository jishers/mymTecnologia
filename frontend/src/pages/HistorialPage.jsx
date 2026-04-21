import React, { useCallback, useEffect, useState } from 'react';
import { getStoredToken } from '../context/AuthContext.jsx';
import { MYM_PAGE_SIZE } from '../constants/paginacion.js';
import { resumenLegibleOperacion } from '../utils/historialOperacionesDescripcion.js';

function authHeaders() {
  const t = getStoredToken();
  return t ? { Authorization: `Bearer ${t}` } : {};
}

function formatoFechaHora(iso) {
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

export function HistorialPage() {
  const [data, setData] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tipoOp, setTipoOp] = useState('');
  const limit = MYM_PAGE_SIZE;

  const cargar = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const params = new URLSearchParams({
        page: String(page),
        limit: String(limit)
      });
      if (tipoOp) params.set('tipo_operacion', tipoOp);
      const res = await fetch(`/api/operaciones-datos?${params}`, {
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
      setError(e.message || 'No se pudo cargar el historial');
      setData([]);
    } finally {
      setLoading(false);
    }
  }, [page, tipoOp]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl md:text-4xl lg:text-5xl font-semibold leading-normal pb-3 bg-gradient-to-r from-slate-900 via-brand-yellow to-slate-900 bg-[length:30%_100%] bg-clip-text text-transparent animate-shine">Historial de movimientos</h1>
        <p className="mt-1 text-sm text-slate-600 max-w-3xl">
          Registro de importaciones, exportaciones y otras operaciones de datos del sistema.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label className="text-sm text-slate-600">
          Tipo:
          <select
            value={tipoOp}
            onChange={(e) => {
              setTipoOp(e.target.value);
              setPage(1);
            }}
            className="ml-2 rounded-lg border border-slate-200 px-2 py-1.5 text-sm"
          >
            <option value="">Todos</option>
            <option value="IMPORTACION">Importación</option>
            <option value="EXPORTACION">Exportación</option>
          </select>
        </label>
        <button
          type="button"
          onClick={() => void cargar()}
          disabled={loading}
          className="text-sm font-medium text-brand-dark hover:underline disabled:opacity-50"
        >
          Actualizar
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm ring-1 ring-sky-100/40">
        <div className="overflow-x-auto">
          <table className="mym-table min-w-full text-left">
            <thead className="mym-thead">
              <tr>
                <th className="px-3 py-2 font-medium whitespace-nowrap">ID</th>
                <th className="px-3 py-2 font-medium whitespace-nowrap">Fecha</th>
                <th className="px-3 py-2 font-medium">Usuario</th>
                <th className="px-3 py-2 font-medium">Tipo op.</th>
                <th className="px-3 py-2 font-medium">Archivo / tipo</th>
                <th className="px-3 py-2 font-medium">Tabla</th>
                <th className="px-3 py-2 font-medium text-right">Registros</th>
                <th className="px-3 py-2 font-medium min-w-[220px] max-w-[340px]">Resumen</th>
              </tr>
            </thead>
            <tbody>
              {loading && data.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-10 text-center text-slate-500">
                    Cargando…
                  </td>
                </tr>
              ) : data.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-10 text-center text-slate-500">
                    No hay operaciones registradas con los filtros actuales.
                  </td>
                </tr>
              ) : (
                data.map((row) => (
                  <tr key={row.id_operacion_datos}>
                    <td className="px-3 py-2 tabular-nums text-slate-700">
                      {row.id_operacion_datos}
                    </td>
                    <td className="px-3 py-2 whitespace-nowrap text-slate-700">
                      {formatoFechaHora(row.fecha_operacion)}
                    </td>
                    <td className="px-3 py-2">
                      <div className="font-medium text-slate-800">{row.nombre_usuario ?? '—'}</div>
                      <div className="text-xs text-slate-400">{row.correo_usuario ?? ''}</div>
                    </td>
                    <td className="px-3 py-2 text-slate-700">{row.tipo_operacion}</td>
                    <td className="px-3 py-2 text-slate-600 text-xs font-mono max-w-[200px] truncate" title={row.nombre_archivo}>
                      {row.tipo_archivo}
                      <br />
                      <span className="text-slate-500">{row.nombre_archivo}</span>
                    </td>
                    <td className="px-3 py-2 text-slate-600 text-xs">{row.tabla_afectada ?? '—'}</td>
                    <td className="px-3 py-2 text-right tabular-nums text-slate-800">
                      {row.registros_afectados ?? '—'}
                    </td>
                    <td
                      className="px-3 py-2 text-sm text-slate-700 max-w-[340px] align-top"
                      title={
                        row.descripcion != null
                          ? String(row.descripcion).slice(0, 900)
                          : undefined
                      }
                    >
                      {(() => {
                        const { titulo } = resumenLegibleOperacion(row);
                        return (
                          <p className="text-slate-800 leading-snug">{titulo}</p>
                        );
                      })()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
            <span>
              Total: <strong>{total}</strong>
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
    </div>
  );
}
