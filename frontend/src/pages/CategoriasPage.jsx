import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MYM_PAGE_SIZE } from '../constants/paginacion.js';
import { esNombreCategoriaValido } from '../utils/validacionesColombia.js';

const initialForm = {
  nombre_categoria: '',
  descripcion: '',
  estado: 'activo'
};

export function CategoriasPage() {
  const [categorias, setCategorias] = useState([]);
  const [selectedCategories, setSelectedCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [filtroEstado, setFiltroEstado] = useState('activo'); // 'activo' o 'inactivo'
  const [conteoActivos, setConteoActivos] = useState(0);
  const [conteoInactivos, setConteoInactivos] = useState(0);
  const [form, setForm] = useState(initialForm);
  const [buscarInput, setBuscarInput] = useState('');
  const [buscarDebounced, setBuscarDebounced] = useState('');
  const [page, setPage] = useState(1);
  const bulkEditQueueRef = useRef([]);

  useEffect(() => {
    const t = setTimeout(() => setBuscarDebounced(buscarInput.trim()), 400);
    return () => clearTimeout(t);
  }, [buscarInput]);

  const cargarConteos = async () => {
    try {
      const [ra, ri] = await Promise.all([
        fetch('/api/categorias?estado=activo'),
        fetch('/api/categorias?estado=inactivo')
      ]);
      const da = await ra.json();
      const di = await ri.json();
      setConteoActivos(Array.isArray(da) ? da.length : 0);
      setConteoInactivos(Array.isArray(di) ? di.length : 0);
    } catch (_e) {
      /* ignorar errores de conteo */
    }
  };

  const cargarCategorias = useCallback(async (opts = {}) => {
    try {
      setLoading(true);
      setError('');
      const params = new URLSearchParams({
        estado: filtroEstado
      });
      if (buscarDebounced) params.set('buscar', buscarDebounced);
      const res = await fetch(`/api/categorias?${params}`);
      if (!res.ok) {
        throw new Error('No se pudieron obtener las categorías');
      }
      const data = await res.json();
      setCategorias(data);
      if (!opts.keepSelection) {
        setSelectedCategories([]);
      }
      await cargarConteos();
      return data;
    } catch (e) {
      setError(e.message);
      return [];
    } finally {
      setLoading(false);
    }
  }, [filtroEstado, buscarDebounced]);

  useEffect(() => {
    cargarCategorias();
  }, [cargarCategorias]);

  useEffect(() => {
    setPage(1);
  }, [filtroEstado, buscarDebounced]);

  const totalPages = Math.max(1, Math.ceil(categorias.length / MYM_PAGE_SIZE));
  const categoriasPagina = useMemo(() => {
    const start = (page - 1) * MYM_PAGE_SIZE;
    return categorias.slice(start, start + MYM_PAGE_SIZE);
  }, [categorias, page]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const limpiarFiltrosCategorias = () => {
    setBuscarInput('');
    setBuscarDebounced('');
  };

  const hayFiltrosCategorias = Boolean(buscarInput.trim());

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === 'nombre_categoria') {
      const soloTexto = value.replace(
        /[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s'.-]/g,
        ''
      );
      setForm((prev) => ({ ...prev, [name]: soloTexto }));
      return;
    }
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      setError('');

      if (!esNombreCategoriaValido(form.nombre_categoria)) {
        throw new Error(
          'El nombre de la categoría solo debe contener letras y espacios (sin números)'
        );
      }

      const url = editing ? `/api/categorias/${editing.id_categoria}` : '/api/categorias';
      const method = editing ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nombre_categoria: form.nombre_categoria,
          descripcion: form.descripcion,
          estado: form.estado
        })
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.mensaje || 'Error al guardar la categoría');
      }

      const q = bulkEditQueueRef.current;
      if (editing && q.length > 1) {
        bulkEditQueueRef.current = q.slice(1);
        const list = await cargarCategorias({ keepSelection: true });
        const nextId = bulkEditQueueRef.current[0];
        const next = list.find((c) => c.id_categoria === nextId);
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
      await cargarCategorias();
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (categoria, fromBulkQueue = false) => {
    if (!fromBulkQueue) bulkEditQueueRef.current = [];
    setEditing(categoria);
    setForm({
      nombre_categoria: categoria.nombre_categoria,
      descripcion: categoria.descripcion || '',
      estado: categoria.estado
    });
    setShowModal(true);
  };

  const startBulkEditFromToolbar = () => {
    if (selectedCategories.length < 2) return;
    bulkEditQueueRef.current = [...selectedCategories];
    const first = categorias.find((c) => c.id_categoria === selectedCategories[0]);
    if (first) handleEdit(first, true);
  };

  const closeCategoriaModal = () => {
    bulkEditQueueRef.current = [];
    setShowModal(false);
    setEditing(null);
    setForm(initialForm);
  };

  const handleDelete = async (id) => {
    if (!confirm('¿Estás seguro de eliminar esta categoría?')) return;
    try {
      setError('');
      const res = await fetch(`/api/categorias/${id}`, { method: 'DELETE' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const motivo =
          (typeof data.mensaje === 'string' && data.mensaje.trim()) ||
          (res.status === 409
            ? 'Aún hay productos activos en esta categoría.'
            : 'No se pudo completar la eliminación.');
        throw new Error(motivo);
      }
      await cargarCategorias();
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

  const handleSelectCategory = (id) => {
    setSelectedCategories(prev =>
      prev.includes(id) ? prev.filter(catId => catId !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    const idsPagina = categoriasPagina.map((c) => c.id_categoria);
    const todosMarcados =
      idsPagina.length > 0 &&
      idsPagina.every((id) => selectedCategories.includes(id));
    if (todosMarcados) {
      setSelectedCategories((prev) => prev.filter((id) => !idsPagina.includes(id)));
    } else {
      setSelectedCategories((prev) => [...new Set([...prev, ...idsPagina])]);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedCategories.length === 0) {
      alert('Selecciona al menos una categoría para eliminar');
      return;
    }
    if (!confirm(`¿Estás seguro de eliminar ${selectedCategories.length} categoría(s)?`)) return;
    try {
      setLoading(true);
      setError('');
      const resultados = await Promise.all(
        selectedCategories.map(async (id) => {
          const res = await fetch(`/api/categorias/${id}`, {
            method: 'DELETE'
          });
          const data = await res.json().catch(() => ({}));
          return { id, ok: res.ok, mensaje: data.mensaje };
        })
      );
      const fallos = resultados.filter((r) => !r.ok);
      if (fallos.length > 0) {
        setError(
          fallos
            .map(
              (f) =>
                (typeof f.mensaje === 'string' && f.mensaje.trim()) ||
                'No se pudo eliminar (p. ej. productos activos asignados).'
            )
            .join(' · ')
        );
      }
      setSelectedCategories([]);
      await cargarCategorias();
    } catch (e) {
      setError(e.message || 'Error al eliminar categorías');
    } finally {
      setLoading(false);
    }
  };

  const handleBulkReactivate = async () => {
    if (selectedCategories.length === 0) {
      alert('Selecciona al menos una categoría para reactivar');
      return;
    }
    try {
      setLoading(true);
      await Promise.all(selectedCategories.map(id => 
        fetch(`/api/categorias/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ estado: 'activo' })
        })
      ));
      setSelectedCategories([]);
      await cargarCategorias();
    } catch (e) {
      setError('Error al reactivar categorías');
    } finally {
      setLoading(false);
    }
  };

  const handleBulkReactivateSingle = async (id) => {
    try {
      const res = await fetch(`/api/categorias/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estado: 'activo' })
      });
      if (!res.ok) throw new Error('Error al reactivar');
      setSelectedCategories(prev => prev.filter(cid => cid !== id));
      await cargarCategorias();
    } catch (e) {
      setError('Error al reactivar categoría');
    }
  };

  const colSpanBase = selectedCategories.length === 1 ? 6 : 5;

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h1 className="text-3xl md:text-4xl lg:text-5xl font-semibold leading-normal pb-3 bg-gradient-to-r from-slate-900 via-brand-yellow to-slate-900 bg-[length:30%_100%] bg-clip-text text-transparent animate-shine">
        Categorías
        </h1>
        <button
          onClick={openModal}
          className="rounded-lg bg-brand-yellow text-brand-dark px-4 py-2 text-sm font-semibold shadow-sm hover:bg-yellow-400 transition"
        >
          + Agregar Categoría
        </button>
      </div>

      <div className="mb-4 flex gap-2">
        <button
          onClick={() => setFiltroEstado('activo')}
          className={`px-4 py-2 text-sm font-semibold rounded-lg transition ${
            filtroEstado === 'activo'
              ? 'bg-brand-yellow text-brand-dark'
              : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
          }`}
        >
          Categorías Activas ({conteoActivos})
        </button>
        <button
          onClick={() => setFiltroEstado('inactivo')}
          className={`px-4 py-2 text-sm font-semibold rounded-lg transition ${
            filtroEstado === 'inactivo'
              ? 'bg-brand-yellow text-brand-dark'
              : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
          }`}
        >
          Categorías Inactivas ({conteoInactivos})
        </button>
      </div>

      <div className="mb-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mb-3">
          <p className="text-xs font-medium text-slate-600">Filtrar categorías</p>
          {hayFiltrosCategorias && (
            <button
              type="button"
              onClick={limpiarFiltrosCategorias}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2 self-start sm:self-auto"
            >
              Limpiar filtros
            </button>
          )}
        </div>
        <div>
          <label className="block text-[11px] font-medium text-slate-500 mb-1">
            Buscar (nombre o descripción)
          </label>
          <input
            type="text"
            value={buscarInput}
            onChange={(e) => setBuscarInput(e.target.value)}
            placeholder="Escribe para filtrar…"
            className="w-full max-w-xl rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
          />
        </div>
      </div>

      {error && (
        <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {selectedCategories.length >= 2 && (
        <div
          className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-brand-yellow/40 bg-brand-yellow/10 px-3 py-2.5 text-sm"
          role="region"
          aria-label="Acciones para la selección múltiple"
        >
          <span className="font-semibold text-brand-dark tabular-nums">
            {selectedCategories.length} seleccionados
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
              onClick={handleBulkDelete}
              className="rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
            >
              Eliminar todas
            </button>
          )}
          {filtroEstado === 'inactivo' && (
            <button
              type="button"
              onClick={handleBulkReactivate}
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
                    categoriasPagina.length > 0 &&
                    categoriasPagina.every((c) =>
                      selectedCategories.includes(c.id_categoria)
                    )
                  }
                  onChange={handleSelectAll}
                  className="mym-checkbox"
                  aria-label="Seleccionar categorías de esta página"
                />
              </th>
              <th className="px-4 py-2">ID</th>
              <th className="px-4 py-2">Nombre</th>
              <th className="px-4 py-2">Descripción</th>
              <th className="px-4 py-2">Estado</th>
              {selectedCategories.length === 1 && <th className="px-4 py-2">Acciones</th>}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td className="px-4 py-4 text-center text-slate-500" colSpan={colSpanBase}>
                  Cargando categorías...
                </td>
              </tr>
            ) : categorias.length === 0 ? (
              <tr>
                <td className="px-4 py-4 text-center text-slate-500" colSpan={colSpanBase}>
                  {hayFiltrosCategorias || buscarDebounced
                    ? 'No hay categorías con los filtros seleccionados.'
                    : `No hay categorías ${filtroEstado === 'activo' ? 'activas' : 'inactivas'} registradas.`}
                </td>
              </tr>
            ) : (
              categoriasPagina.map((cat) => (
                <tr key={cat.id_categoria}>
                  <td className="px-4 py-2">
                    <input
                      type="checkbox"
                      checked={selectedCategories.includes(cat.id_categoria)}
                      onChange={() => handleSelectCategory(cat.id_categoria)}
                      className="mym-checkbox"
                      aria-label={`Seleccionar ${cat.nombre_categoria || 'categoría'}`}
                    />
                  </td>
                  <td className="px-4 py-2">{cat.id_categoria}</td>
                  <td className="px-4 py-2 text-slate-900">{cat.nombre_categoria}</td>
                  <td className="px-4 py-2 text-slate-700">{cat.descripcion || '-'}</td>
                  <td className="px-4 py-2">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                        cat.estado === 'activo'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}
                    >
                      {cat.estado === 'activo' ? 'Activa' : 'Inactiva'}
                    </span>
                  </td>
                  {selectedCategories.length === 1 && (
                    <td className="px-4 py-2 space-x-2">
                      {selectedCategories.includes(cat.id_categoria) && (
                        <>
                          {filtroEstado === 'activo' ? (
                            <>
                              <button
                                onClick={() => handleEdit(cat)}
                                className="text-blue-600 hover:text-blue-800 text-sm"
                              >
                                Editar
                              </button>
                              <button
                                onClick={() => handleDelete(cat.id_categoria)}
                                className="text-red-600 hover:text-red-800 text-sm"
                              >
                                Eliminar
                              </button>
                            </>
                          ) : (
                            <button
                              onClick={() => handleBulkReactivateSingle(cat.id_categoria)}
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
      {categorias.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
          <span>
            Total con filtros: <strong className="tabular-nums">{categorias.length}</strong>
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
          <div className="mym-surface-modal w-full max-w-lg">
            <div className="mym-dialog-header">
              <div>
                <h2 className="mym-dialog-title">
                  {editing ? 'Editar Categoría' : 'Nueva Categoría'}
                </h2>
                <p className="mym-dialog-subtitle">
                  {editing ? 'Actualice nombre, descripción o estado.' : 'Complete los datos para crear la categoría.'}
                </p>
              </div>
              <button
                type="button"
                onClick={closeCategoriaModal}
                className="btn-modal-close-x"
                aria-label="Cerrar"
              >
                ×
              </button>
            </div>
            <form onSubmit={handleSubmit} className="mym-dialog-body space-y-4 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Nombre de la Categoría *
                </label>
                <input
                  name="nombre_categoria"
                  value={form.nombre_categoria}
                  onChange={handleChange}
                  className="mym-input"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Descripción
                </label>
                <textarea
                  name="descripcion"
                  value={form.descripcion}
                  onChange={handleChange}
                  rows={3}
                  className="mym-textarea"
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
                  required
                >
                  <option value="activo">Activo</option>
                  <option value="inactivo">Inactivo</option>
                </select>
              </div>

              <div className="flex justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={closeCategoriaModal}
                  className="btn-modal-dismiss"
                >
                  Cancelar
                </button>
                <button type="submit" disabled={loading} className="mym-btn-primary">
                  {loading ? 'Guardando...' : editing ? 'Actualizar' : 'Crear'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
