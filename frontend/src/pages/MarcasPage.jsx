import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getStoredToken } from '../context/AuthContext.jsx';
import { MYM_PAGE_SIZE } from '../constants/paginacion.js';
import { esNombreMarcaValido } from '../utils/validacionesColombia.js';

function headersAuthJson() {
  const t = getStoredToken();
  return {
    'Content-Type': 'application/json',
    ...(t ? { Authorization: `Bearer ${t}` } : {})
  };
}

function headersAuth() {
  const t = getStoredToken();
  return t ? { Authorization: `Bearer ${t}` } : {};
}

const initialForm = {
  nombre_marca: '',
  estado: 'activo'
};

export function MarcasPage() {
  const [marcas, setMarcas] = useState([]);
  const [selectedMarcas, setSelectedMarcas] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [filtroEstado, setFiltroEstado] = useState('activo');
  const [conteoActivos, setConteoActivos] = useState(0);
  const [conteoInactivos, setConteoInactivos] = useState(0);
  const [form, setForm] = useState(initialForm);
  const bulkEditQueueRef = useRef([]);
  const [buscarInput, setBuscarInput] = useState('');
  const [buscarDebounced, setBuscarDebounced] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const t = setTimeout(() => setBuscarDebounced(buscarInput.trim()), 400);
    return () => clearTimeout(t);
  }, [buscarInput]);

  const cargarConteos = async () => {
    try {
      const [ra, ri] = await Promise.all([
        fetch('/api/marcas?estado=activo'),
        fetch('/api/marcas?estado=inactivo')
      ]);
      const da = await ra.json();
      const di = await ri.json();
      setConteoActivos(Array.isArray(da) ? da.length : 0);
      setConteoInactivos(Array.isArray(di) ? di.length : 0);
    } catch (_e) {
      /* ignorar errores de conteo */
    }
  };

  const cargarMarcas = useCallback(async (opts = {}) => {
    try {
      setLoading(true);
      setError('');
      const params = new URLSearchParams({ estado: filtroEstado });
      if (buscarDebounced) {
        params.set('buscar', buscarDebounced);
      }
      const res = await fetch(`/api/marcas?${params}`);
      if (!res.ok) throw new Error('No se pudieron cargar las marcas');
      const data = await res.json();
      const list = Array.isArray(data) ? data : [];
      setMarcas(list);
      if (!opts.keepSelection) {
        setSelectedMarcas([]);
      }
      await cargarConteos();
      return list;
    } catch (e) {
      setError(e.message);
      return [];
    } finally {
      setLoading(false);
    }
  }, [filtroEstado, buscarDebounced]);

  useEffect(() => {
    cargarMarcas();
  }, [cargarMarcas]);

  useEffect(() => {
    setPage(1);
  }, [filtroEstado, buscarDebounced]);

  const totalPages = Math.max(1, Math.ceil(marcas.length / MYM_PAGE_SIZE));
  const marcasPagina = useMemo(() => {
    const start = (page - 1) * MYM_PAGE_SIZE;
    return marcas.slice(start, start + MYM_PAGE_SIZE);
  }, [marcas, page]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === 'nombre_marca') {
      const v = value.replace(/[^\p{L}\p{N}\s.,+'°()/:=-]/gu, '');
      setForm((prev) => ({ ...prev, [name]: v }));
      return;
    }
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      setError('');

      if (!esNombreMarcaValido(form.nombre_marca)) {
        throw new Error(
          'El nombre de la marca solo puede contener letras, números, espacios y signos básicos'
        );
      }

      const url = editing ? `/api/marcas/${editing.id_marca}` : '/api/marcas';
      const method = editing ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: headersAuthJson(),
        body: JSON.stringify({
          nombre_marca: form.nombre_marca.trim(),
          estado: form.estado
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.mensaje || 'Error al guardar la marca');
      }

      const q = bulkEditQueueRef.current;
      if (editing && q.length > 1) {
        bulkEditQueueRef.current = q.slice(1);
        const list = await cargarMarcas({ keepSelection: true });
        const nextId = bulkEditQueueRef.current[0];
        const next = list.find((x) => x.id_marca === nextId);
        if (next) {
          handleEdit(next, true);
          setLoading(false);
          return;
        }
      }
      bulkEditQueueRef.current = [];
      setShowModal(false);
      setForm(initialForm);
      setEditing(null);
      await cargarMarcas();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (m, fromBulkQueue = false) => {
    if (!fromBulkQueue) bulkEditQueueRef.current = [];
    setEditing(m);
    setForm({
      nombre_marca: m.nombre_marca || '',
      estado: m.estado || 'activo'
    });
    setShowModal(true);
  };

  const startBulkEditFromToolbar = () => {
    if (selectedMarcas.length < 2) return;
    bulkEditQueueRef.current = [...selectedMarcas];
    const first = marcas.find((x) => x.id_marca === selectedMarcas[0]);
    if (first) handleEdit(first, true);
  };

  const closeMarcaModal = () => {
    bulkEditQueueRef.current = [];
    setShowModal(false);
    setEditing(null);
    setForm(initialForm);
  };

  const handleDelete = async (id) => {
    if (
      !confirm(
        '¿Desactivar esta marca? Pasará a inactiva y dejará de mostrarse en los listados de selección.'
      )
    ) {
      return;
    }
    try {
      const res = await fetch(`/api/marcas/${id}`, {
        method: 'DELETE',
        headers: headersAuth()
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.mensaje || 'Error al desactivar');
      await cargarMarcas();
    } catch (e) {
      setError(e.message);
    }
  };

  const openModal = () => {
    bulkEditQueueRef.current = [];
    setEditing(null);
    setForm(initialForm);
    setShowModal(true);
  };

  const handleBulkDeactivate = async () => {
    if (selectedMarcas.length === 0) return;
    if (
      !confirm(
        `¿Desactivar ${selectedMarcas.length} marca(s)? Pasarán a inactivas.`
      )
    ) {
      return;
    }
    try {
      setLoading(true);
      await Promise.all(
        selectedMarcas.map((id) =>
          fetch(`/api/marcas/${id}`, {
            method: 'DELETE',
            headers: headersAuth()
          })
        )
      );
      setSelectedMarcas([]);
      await cargarMarcas();
    } catch (e) {
      setError(e.message || 'Error al desactivar');
    } finally {
      setLoading(false);
    }
  };

  const handleBulkReactivateAll = async () => {
    if (selectedMarcas.length === 0) return;
    try {
      setLoading(true);
      await Promise.all(
        selectedMarcas.map((id) =>
          fetch(`/api/marcas/${id}`, {
            method: 'PUT',
            headers: headersAuthJson(),
            body: JSON.stringify({ estado: 'activo' })
          })
        )
      );
      setSelectedMarcas([]);
      await cargarMarcas();
    } catch (e) {
      setError('Error al reactivar marcas');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectMarca = (id) => {
    setSelectedMarcas((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    const idsPagina = marcasPagina.map((m) => m.id_marca);
    const todosMarcados =
      idsPagina.length > 0 &&
      idsPagina.every((id) => selectedMarcas.includes(id));
    if (todosMarcados) {
      setSelectedMarcas((prev) => prev.filter((id) => !idsPagina.includes(id)));
    } else {
      setSelectedMarcas((prev) => [...new Set([...prev, ...idsPagina])]);
    }
  };

  const handleBulkReactivateSingle = async (id) => {
    try {
      const res = await fetch(`/api/marcas/${id}`, {
        method: 'PUT',
        headers: headersAuthJson(),
        body: JSON.stringify({ estado: 'activo' })
      });
      if (!res.ok) throw new Error('Error al reactivar');
      setSelectedMarcas((prev) => prev.filter((mid) => mid !== id));
      await cargarMarcas();
    } catch (e) {
      setError('Error al reactivar marca');
    }
  };

  const colCount = selectedMarcas.length === 1 ? 5 : 4;

  const limpiarFiltrosMarcas = () => {
    setBuscarInput('');
    setBuscarDebounced('');
  };

  const hayFiltrosMarcas = Boolean(buscarInput.trim());

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-3xl md:text-4xl lg:text-5xl font-semibold leading-normal pb-3 bg-gradient-to-r from-slate-900 via-brand-yellow to-slate-900 bg-[length:30%_100%] bg-clip-text text-transparent animate-shine">
        Marcas
        </h1>
        <button
          type="button"
          onClick={openModal}
          className="rounded-lg bg-brand-yellow text-brand-dark px-4 py-2 text-sm font-semibold shadow-sm hover:bg-yellow-400 transition"
        >
          + Nueva marca
        </button>
      </div>

      <div className="mb-4 flex gap-2">
        <button
          type="button"
          onClick={() => setFiltroEstado('activo')}
          className={`px-4 py-2 text-sm font-semibold rounded-lg transition ${
            filtroEstado === 'activo'
              ? 'bg-brand-yellow text-brand-dark'
              : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
          }`}
        >
          Marcas activas ({conteoActivos})
        </button>
        <button
          type="button"
          onClick={() => setFiltroEstado('inactivo')}
          className={`px-4 py-2 text-sm font-semibold rounded-lg transition ${
            filtroEstado === 'inactivo'
              ? 'bg-brand-yellow text-brand-dark'
              : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
          }`}
        >
          Marcas inactivas ({conteoInactivos})
        </button>
      </div>

      <div className="mb-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mb-3">
          <p className="text-xs font-medium text-slate-600">Filtrar marcas</p>
          {hayFiltrosMarcas && (
            <button
              type="button"
              onClick={limpiarFiltrosMarcas}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2 self-start sm:self-auto"
            >
              Limpiar filtros
            </button>
          )}
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1" htmlFor="marcas-buscar">
            Buscar por nombre
          </label>
          <input
            id="marcas-buscar"
            type="search"
            value={buscarInput}
            onChange={(e) => setBuscarInput(e.target.value)}
            placeholder="Escribe para filtrar…"
            className="w-full max-w-xl rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
            autoComplete="off"
          />
        </div>
      </div>

      {error && (
        <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {selectedMarcas.length >= 2 && (
        <div
          className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-brand-yellow/40 bg-brand-yellow/10 px-3 py-2.5 text-sm"
          role="region"
          aria-label="Acciones para la selección múltiple"
        >
          <span className="font-semibold text-brand-dark tabular-nums">
            {selectedMarcas.length} seleccionados
          </span>
          <span className="hidden sm:inline text-slate-500">·</span>
          <button
            type="button"
            onClick={startBulkEditFromToolbar}
            className="rounded-lg bg-brand-dark px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-900"
          >
            Editar uno a uno
          </button>
          {filtroEstado === 'activo' && (
            <button
              type="button"
              onClick={handleBulkDeactivate}
              className="rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
            >
              Desactivar todas
            </button>
          )}
          {filtroEstado === 'inactivo' && (
            <button
              type="button"
              onClick={handleBulkReactivateAll}
              className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
            >
              Reactivar todas
            </button>
          )}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm ring-1 ring-slate-100/80">
      <div className="mym-table-wrap rounded-none border-0 shadow-none ring-0">
        <table className="mym-table min-w-full">
          <thead className="mym-thead-brand text-left text-xs uppercase tracking-wide">
            <tr>
              <th className="px-4 py-2">
                <input
                  type="checkbox"
                  checked={
                    marcasPagina.length > 0 &&
                    marcasPagina.every((m) =>
                      selectedMarcas.includes(m.id_marca)
                    )
                  }
                  onChange={handleSelectAll}
                  className="mym-checkbox"
                  aria-label="Seleccionar marcas de esta página"
                />
              </th>
              <th className="px-4 py-2">ID</th>
              <th className="px-4 py-2">Nombre</th>
              <th className="px-4 py-2">Estado</th>
              {selectedMarcas.length === 1 && (
                <th className="px-4 py-2">Acciones</th>
              )}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td
                  className="px-4 py-4 text-center text-slate-500"
                  colSpan={colCount}
                >
                  Cargando marcas…
                </td>
              </tr>
            ) : marcas.length === 0 ? (
              <tr>
                <td
                  className="px-4 py-4 text-center text-slate-500"
                  colSpan={colCount}
                >
                  {hayFiltrosMarcas || buscarDebounced
                    ? 'Ninguna marca coincide con el filtro. Prueba otro texto o limpia los filtros.'
                    : `No hay marcas ${filtroEstado === 'activo' ? 'activas' : 'inactivas'} registradas.`}
                </td>
              </tr>
            ) : (
              marcasPagina.map((m) => (
                <tr key={m.id_marca}>
                  <td className="px-4 py-2">
                    <input
                      type="checkbox"
                      checked={selectedMarcas.includes(m.id_marca)}
                      onChange={() => handleSelectMarca(m.id_marca)}
                      className="mym-checkbox"
                      aria-label={`Seleccionar ${m.nombre_marca || 'marca'}`}
                    />
                  </td>
                  <td className="px-4 py-2 tabular-nums">{m.id_marca}</td>
                  <td className="px-4 py-2 text-slate-900 font-medium">
                    {m.nombre_marca}
                  </td>
                  <td className="px-4 py-2">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                        m.estado === 'activo'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}
                    >
                      {m.estado === 'activo' ? 'Activa' : 'Inactiva'}
                    </span>
                  </td>
                  {selectedMarcas.length === 1 && (
                    <td className="px-4 py-2 space-x-2">
                      {selectedMarcas.includes(m.id_marca) && (
                        <>
                          {filtroEstado === 'activo' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleEdit(m)}
                                className="text-blue-600 hover:text-blue-800 text-sm"
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(m.id_marca)}
                                className="text-red-600 hover:text-red-800 text-sm"
                              >
                                Desactivar
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() =>
                                handleBulkReactivateSingle(m.id_marca)
                              }
                              className="text-green-600 hover:text-green-800 text-sm"
                            >
                              Reactivar
                            </button>
                          )}
                        </>
                      )}
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {marcas.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
          <span>
            Total con filtros: <strong className="tabular-nums">{marcas.length}</strong>
            {totalPages > 1 && (
              <>
                {' '}
                · Página <strong className="tabular-nums">{page}</strong> de{' '}
                <strong className="tabular-nums">{totalPages}</strong>
              </>
            )}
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
            <span className="tabular-nums hidden sm:inline">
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

      {showModal && (
        <div className="fixed inset-0 z-20 flex items-center justify-center bg-brand-dark/40 backdrop-blur-sm p-4">
          <div className="mym-surface-modal w-full max-w-md">
            <div className="mym-dialog-header">
              <div>
                <h2 className="mym-dialog-title">{editing ? 'Editar marca' : 'Nueva marca'}</h2>
                <p className="mym-dialog-subtitle">
                  Nombre único para agrupar productos en catálogo.
                </p>
              </div>
              <button
                type="button"
                onClick={closeMarcaModal}
                className="btn-modal-close-x"
                aria-label="Cerrar"
              >
                ×
              </button>
            </div>
            <form onSubmit={handleSubmit} className="mym-dialog-body space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Nombre de la marca *
                </label>
                <input
                  name="nombre_marca"
                  value={form.nombre_marca}
                  onChange={handleChange}
                  placeholder="Ej: Dell, Sony, Xiaomi…"
                  className="mym-input"
                  required
                  autoFocus
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Estado *
                </label>
                <select
                  name="estado"
                  value={form.estado}
                  onChange={handleChange}
                  className="mym-select"
                >
                  <option value="activo">Activa</option>
                  <option value="inactivo">Inactiva</option>
                </select>
              </div>
              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeMarcaModal}
                  className="btn-modal-dismiss"
                >
                  Cancelar
                </button>
                <button type="submit" disabled={loading} className="mym-btn-primary">
                  {loading ? 'Guardando…' : editing ? 'Actualizar' : 'Guardar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
