import React, { useState } from 'react';
import { getStoredToken } from '../context/AuthContext.jsx';
import { MymModalHeaderTitle } from '../components/MymBrandLogo.jsx';
import {
  parsePlantillaProductosCsv,
  parsePlantillaProductosXlsx,
  parseMatrixPlantillaProductos,
  readPlantillaXlsxMatrix,
  descargarPlantillaProductosXlsx,
  descargarPlantillaProductosPdf
} from '../utils/parsePlantillaProductosCsv.js';
import { extraerImagenesPorFilaDesdeXlsx } from '../utils/extraerImagenesCeldasXlsx.js';

export function ImportarProductosModal({ open, onClose, onExito }) {
  const [archivoNombre, setArchivoNombre] = useState('');
  const [filas, setFilas] = useState(null);
  const [parseError, setParseError] = useState('');
  const [loading, setLoading] = useState(false);
  const [resultado, setResultado] = useState(null);
  const [error, setError] = useState('');
  /** Solo .xlsx OOXML: buffer y matriz para leer imágenes incrustadas en la columna imagen */
  const [xlsxBuffer, setXlsxBuffer] = useState(null);
  const [xlsxMatrix, setXlsxMatrix] = useState(null);

  const reset = () => {
    setArchivoNombre('');
    setFilas(null);
    setParseError('');
    setResultado(null);
    setError('');
    setXlsxBuffer(null);
    setXlsxMatrix(null);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setParseError('');
    setFilas(null);
    setResultado(null);
    setError('');
    setArchivoNombre(file.name);
    try {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.xlsx')) {
        const buf = await file.arrayBuffer();
        setXlsxBuffer(buf);
        const matrix = readPlantillaXlsxMatrix(buf);
        setXlsxMatrix(matrix);
        setFilas(parseMatrixPlantillaProductos(matrix));
      } else if (lower.endsWith('.xls')) {
        setXlsxBuffer(null);
        setXlsxMatrix(null);
        const buf = await file.arrayBuffer();
        setFilas(parsePlantillaProductosXlsx(buf));
      } else {
        setXlsxBuffer(null);
        setXlsxMatrix(null);
        const text = await file.text();
        const parsed = parsePlantillaProductosCsv(text);
        setFilas(parsed);
      }
    } catch (err) {
      setParseError(err.message || 'No se pudo leer el archivo');
    }
  };

  const enviar = async () => {
    if (!filas?.length) return;
    setLoading(true);
    setError('');
    setResultado(null);
    try {
      const t = getStoredToken();
      const authHeaders = t ? { Authorization: `Bearer ${t}` } : {};

      const archivosImagen = Array.from({ length: filas.length }, () => null);

      if (xlsxBuffer && xlsxMatrix) {
        const embedded = await extraerImagenesPorFilaDesdeXlsx(xlsxBuffer, xlsxMatrix);
        embedded.forEach((blob, idx) => {
          if (blob && idx < archivosImagen.length) {
            archivosImagen[idx] = blob;
          }
        });
      }

      const tieneArchivos = archivosImagen.some(Boolean);

      const res = tieneArchivos
        ? await fetch('/api/productos/importar-plantilla', {
            method: 'POST',
            headers: authHeaders,
            body: (() => {
              const fd = new FormData();
              fd.append('filas', JSON.stringify(filas));
              fd.append('nombre_archivo', archivoNombre || 'importacion.csv');
              archivosImagen.forEach((file, i) => {
                if (!file) return;
                const nombre =
                  file instanceof File && file.name
                    ? file.name
                    : (() => {
                        const t = file.type || '';
                        const ext = t.includes('png')
                          ? 'png'
                          : t.includes('webp')
                            ? 'webp'
                            : t.includes('gif')
                              ? 'gif'
                              : 'jpg';
                        return `fila_${i + 1}.${ext}`;
                      })();
                fd.append(`imagen_${i}`, file, nombre);
              });
              return fd;
            })()
          })
        : await fetch('/api/productos/importar-plantilla', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              ...authHeaders
            },
            body: JSON.stringify({
              filas,
              nombre_archivo: archivoNombre || 'importacion.csv'
            })
          });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        if (data.mensaje != null || Array.isArray(data.detalle_errores)) {
          setResultado(data);
        } else {
          throw new Error(data.mensaje || `Error ${res.status}`);
        }
      } else {
        setResultado(data);
      }
      if (typeof onExito === 'function' && (data.insertados ?? 0) > 0) {
        onExito(data);
      }
    } catch (err) {
      setError(err.message || 'Error al importar');
    } finally {
      setLoading(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center p-4">
      <button
        type="button"
        className="absolute inset-0 bg-brand-dark/40 backdrop-blur-sm"
        aria-label="Cerrar"
        onClick={handleClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-productos-titulo"
        className="mym-surface-modal relative w-full max-w-xl p-6 max-h-[min(90vh,720px)] overflow-y-auto"
      >
        <div className="mym-dialog-header flex items-start justify-between gap-3">
          <MymModalHeaderTitle
            title="Importar productos"
            subtitle="Plantilla, archivo y vista previa antes de confirmar."
            titleId="import-productos-titulo"
          />
          <button
            type="button"
            onClick={handleClose}
            className="btn-modal-close-x"
            aria-label="Cerrar"
          >
            <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>

        <div className="mt-4 space-y-2">
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <button
              type="button"
              onClick={() => descargarPlantillaProductosXlsx()}
              className="rounded-lg bg-brand-yellow px-3 py-2 text-sm font-semibold text-brand-dark hover:opacity-95 text-left"
            >
              Excel (.xlsx)
            </button>
            <button
              type="button"
              onClick={() => descargarPlantillaProductosPdf()}
              className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50 text-left"
            >
              PDF (.pdf)
            </button>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            La plantilla incluye descripción, categoría, marca, costo, precio de venta,{' '}
            <strong>margen % sobre costo</strong> (como en el formulario de producto) y stocks. Si
            omite categoría o precio, el producto se crea igual y puede completarlo al editar. Si
            omite el precio pero indica costo y margen, se calculará el precio al importar. En plantilla{' '}
            <strong>Excel (.xlsx)</strong>, la columna <strong>imagen</strong> puede llevar fotos
            incrustadas; al importar se suben al inventario.
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <label className="cursor-pointer rounded-lg bg-slate-800 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-900">
            Cargar archivo…
            <input
              type="file"
              accept=".csv,.xlsx,.xls,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,application/vnd.ms-excel"
              className="sr-only"
              onChange={onFile}
            />
          </label>
        </div>

        {archivoNombre && (
          <p className="mt-2 text-xs text-slate-500">
            Archivo: <span className="font-mono">{archivoNombre}</span>
          </p>
        )}
        {parseError && (
          <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
            {parseError}
          </div>
        )}

        {filas && !parseError && (
          <p className="mt-3 text-sm text-emerald-800">
            <strong>{filas.length}</strong> fila{filas.length !== 1 ? 's' : ''}
          </p>
        )}

        {error && (
          <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
            {error}
          </div>
        )}

        {resultado && (
          <div
            className={`mt-3 rounded-lg border px-3 py-2 text-sm ${
              (resultado.insertados ?? 0) > 0
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            <p className="font-medium">{resultado.mensaje}</p>
            {Array.isArray(resultado.detalle_creados) &&
              resultado.detalle_creados.some(
                (c) =>
                  c.precio_pendiente ||
                  (Array.isArray(c.advertencias) && c.advertencias.length > 0)
              ) && (
                <ul className="mt-2 max-h-28 list-inside list-disc overflow-y-auto text-xs text-emerald-950/90">
                  {resultado.detalle_creados
                    .filter(
                      (c) =>
                        c.precio_pendiente ||
                        (Array.isArray(c.advertencias) && c.advertencias.length > 0)
                    )
                    .slice(0, 20)
                    .map((c) => {
                      const partes = [];
                      if (c.precio_pendiente) partes.push('precio pendiente de revisión');
                      if (Array.isArray(c.advertencias) && c.advertencias.length) {
                        partes.push(...c.advertencias);
                      }
                      const suf = partes.length ? ` — ${partes.join(' · ')}` : '';
                      return (
                        <li key={`adv-${c.linea}-${c.id_producto}`}>
                          Fila {c.linea}: {c.nombre_producto ?? 'producto'}
                          {suf}
                        </li>
                      );
                    })}
                </ul>
              )}
            {Array.isArray(resultado.detalle_errores) && resultado.detalle_errores.length > 0 && (
              <ul className="mt-2 max-h-32 list-inside list-disc overflow-y-auto text-xs">
                {resultado.detalle_errores.slice(0, 15).map((e) => (
                  <li key={`${e.linea}-${e.mensaje}`}>
                    Fila {e.linea}: {e.mensaje}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="mt-6 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={handleClose}
            className="btn-modal-dismiss-bordered"
          >
            Cerrar
          </button>
          <button
            type="button"
            disabled={!filas?.length || loading}
            onClick={() => void enviar()}
            className="rounded-lg bg-brand-dark px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {loading ? 'Importando…' : 'Importar ahora'}
          </button>
        </div>
      </div>
    </div>
  );
}
