import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { MYM_PAGE_SIZE } from '../constants/paginacion.js';
import {
  esCorreoConDominioValido,
  esDocumentoPorTipo,
  esNombreProveedorValido,
  esTextoSoloLetrasOpcional,
  soloDigitos
} from '../utils/validacionesColombia.js';

const initialForm = {
  nombre_proveedor: '',
  tipo_documento: 'NIT',
  numero_documento: '',
  telefono: '',
  correo: '',
  direccion: '',
  ciudad: '',
  metodo_pago: 'Efectivo',
  tiempo_entrega_dias: '',
  observaciones: ''
};

/** editing: null | proveedor — al actualizar se conserva su estado (no se desactiva desde el formulario). */
function buildPayload(form, editing, user) {
  const tiempo =
    form.tiempo_entrega_dias === '' || form.tiempo_entrega_dias === null
      ? null
      : Number.parseInt(String(form.tiempo_entrega_dias), 10);

  const payload = {
    nombre_proveedor: form.nombre_proveedor.trim(),
    tipo_documento: form.tipo_documento,
    numero_documento: form.numero_documento.trim(),
    telefono: form.telefono.trim() || null,
    correo: form.correo.trim() || null,
    direccion: form.direccion.trim() || null,
    ciudad: form.ciudad.trim() || null,
    metodo_pago: form.metodo_pago,
    tiempo_entrega_dias: Number.isFinite(tiempo) ? tiempo : null,
    observaciones: form.observaciones.trim() || null
  };

  if (user?.id_usuario != null) {
    const id = Number(user.id_usuario);
    payload.id_usuario = Number.isFinite(id) ? id : null;
  } else {
    payload.id_usuario = null;
  }

  if (editing) {
    payload.estado =
      editing.estado === 'inactivo' ? 'inactivo' : 'activo';
  }

  return payload;
}

export function ProveedoresPage() {
  const { user } = useAuth();
  const [proveedores, setProveedores] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [filtroEstado, setFiltroEstado] = useState('activo');
  const [conteoActivos, setConteoActivos] = useState(0);
  const [conteoInactivos, setConteoInactivos] = useState(0);
  const [form, setForm] = useState(initialForm);
  const [formError, setFormError] = useState('');
  const [selectedProveedores, setSelectedProveedores] = useState([]);
  const [buscarInput, setBuscarInput] = useState('');
  const [buscarDebounced, setBuscarDebounced] = useState('');
  const [filtroTipoDoc, setFiltroTipoDoc] = useState('');
  const [filtrosAvanzadosAbiertos, setFiltrosAvanzadosAbiertos] = useState(false);
  const [page, setPage] = useState(1);
  const bulkEditQueueRef = useRef([]);

  useEffect(() => {
    const t = setTimeout(() => setBuscarDebounced(buscarInput.trim()), 400);
    return () => clearTimeout(t);
  }, [buscarInput]);

  const cargarConteos = async () => {
    try {
      const [ra, ri] = await Promise.all([
        fetch('/api/proveedores?estado=activo'),
        fetch('/api/proveedores?estado=inactivo')
      ]);
      const da = await ra.json();
      const di = await ri.json();
      setConteoActivos(Array.isArray(da) ? da.length : 0);
      setConteoInactivos(Array.isArray(di) ? di.length : 0);
    } catch (_e) {
      /* ignorar errores de conteo */
    }
  };

  const cargarProveedores = useCallback(async (opts = {}) => {
    try {
      setLoading(true);
      setError('');
      const params = new URLSearchParams({ estado: filtroEstado });
      if (buscarDebounced) params.set('buscar', buscarDebounced);
      if (filtroTipoDoc) params.set('tipo_documento', filtroTipoDoc);
      const res = await fetch(`/api/proveedores?${params}`);
      if (!res.ok) throw new Error('No se pudieron cargar los proveedores');
      const data = await res.json();
      setProveedores(data);
      if (!opts.keepSelection) {
        setSelectedProveedores([]);
      }
      await cargarConteos();
      return data;
    } catch (e) {
      setError(e.message);
      return [];
    } finally {
      setLoading(false);
    }
  }, [filtroEstado, buscarDebounced, filtroTipoDoc]);

  useEffect(() => {
    cargarProveedores();
  }, [cargarProveedores]);

  useEffect(() => {
    setPage(1);
  }, [filtroEstado, buscarDebounced, filtroTipoDoc]);

  const totalPages = Math.max(1, Math.ceil(proveedores.length / MYM_PAGE_SIZE));
  const proveedoresPagina = useMemo(() => {
    const start = (page - 1) * MYM_PAGE_SIZE;
    return proveedores.slice(start, start + MYM_PAGE_SIZE);
  }, [proveedores, page]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const limpiarFiltrosProveedores = () => {
    setBuscarInput('');
    setBuscarDebounced('');
    setFiltroTipoDoc('');
  };

  const hayFiltrosProveedores =
    Boolean(buscarInput.trim()) || Boolean(filtroTipoDoc);

  const hayFiltrosAvanzadosActivos = Boolean(filtroTipoDoc);

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === 'tipo_documento') {
      setForm((prev) => {
        const max = value === 'NIT' ? 10 : 11;
        const nd = soloDigitos(prev.numero_documento, max);
        return { ...prev, tipo_documento: value, numero_documento: nd };
      });
      return;
    }
    if (name === 'numero_documento') {
      const max = form.tipo_documento === 'NIT' ? 10 : 11;
      setForm((prev) => ({ ...prev, [name]: soloDigitos(value, max) }));
      return;
    }
    if (name === 'telefono') {
      setForm((prev) => ({ ...prev, [name]: soloDigitos(value, 10) }));
      return;
    }
    if (name === 'tiempo_entrega_dias') {
      setForm((prev) => ({
        ...prev,
        [name]: soloDigitos(value, 5)
      }));
      return;
    }
    if (name === 'ciudad') {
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
      setFormError('');

      const nombre = form.nombre_proveedor.trim();
      const doc = form.numero_documento.trim();
      const telDigits = String(form.telefono).replace(/\D/g, '');
      const correo = form.correo.trim();
      const direccion = form.direccion.trim();
      const ciudad = form.ciudad.trim();

      /* Campos obligatorios (solo se evalúa al hacer clic en Registrar / Actualizar) */
      if (!nombre) {
        throw new Error('Indica el nombre del proveedor');
      }
      if (!doc) {
        throw new Error('Indica el número de documento');
      }
      if (!telDigits) {
        throw new Error('Indica el teléfono de contacto');
      }
      if (!correo) {
        throw new Error('Indica el correo electrónico');
      }
      if (!direccion) {
        throw new Error('Indica la dirección');
      }
      if (!ciudad) {
        throw new Error('Indica la ciudad');
      }

      if (!esNombreProveedorValido(form.nombre_proveedor)) {
        throw new Error(
          'El nombre del proveedor solo puede contener letras, números, espacios y signos habituales (.,&/-)'
        );
      }
      if (!esDocumentoPorTipo(form.tipo_documento, form.numero_documento)) {
        throw new Error(
          form.tipo_documento === 'NIT'
            ? 'El NIT debe tener 10 dígitos (9 números + dígito de verificación)'
            : 'La cédula debe tener entre 6 y 11 dígitos numéricos'
        );
      }
      if (!esCorreoConDominioValido(form.correo)) {
        throw new Error(
          'El correo debe incluir @ y un dominio válido (ej. correo@empresa.com)'
        );
      }
      if (telDigits.length < 7 || telDigits.length > 10) {
        throw new Error('El teléfono debe tener entre 7 y 10 dígitos');
      }
      if (!esTextoSoloLetrasOpcional(form.ciudad)) {
        throw new Error('La ciudad solo debe contener letras y espacios');
      }

      const payload = buildPayload(form, editing, user);
      const url = editing
        ? `/api/proveedores/${editing.id_proveedor}`
        : '/api/proveedores';
      const method = editing ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.mensaje || 'Error al guardar el proveedor');
      }

      const q = bulkEditQueueRef.current;
      if (editing && q.length > 1) {
        bulkEditQueueRef.current = q.slice(1);
        const list = await cargarProveedores({ keepSelection: true });
        const nextId = bulkEditQueueRef.current[0];
        const next = list.find((x) => x.id_proveedor === nextId);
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
      setFormError('');
      await cargarProveedores();
    } catch (e) {
      setFormError(e.message || 'No se pudo guardar el proveedor');
    } finally {
      setLoading(false);
    }
  };

  const handleEdit = (p, fromBulkQueue = false) => {
    if (!fromBulkQueue) bulkEditQueueRef.current = [];
    setEditing(p);
    setFormError('');
    setForm({
      nombre_proveedor: p.nombre_proveedor || '',
      tipo_documento: p.tipo_documento || 'NIT',
      numero_documento: p.numero_documento || '',
      telefono: p.telefono || '',
      correo: p.correo || '',
      direccion: p.direccion || '',
      ciudad: p.ciudad || '',
      metodo_pago: p.metodo_pago || 'Efectivo',
      tiempo_entrega_dias:
        p.tiempo_entrega_dias != null ? String(p.tiempo_entrega_dias) : '',
      observaciones: p.observaciones || ''
    });
    setShowModal(true);
  };

  const startBulkEditFromToolbar = () => {
    if (selectedProveedores.length < 2) return;
    bulkEditQueueRef.current = [...selectedProveedores];
    const first = proveedores.find((x) => x.id_proveedor === selectedProveedores[0]);
    if (first) handleEdit(first, true);
  };

  const closeProveedorModal = () => {
    bulkEditQueueRef.current = [];
    setShowModal(false);
    setEditing(null);
    setFormError('');
    setForm({ ...initialForm });
  };

  const handleDelete = async (id) => {
    if (!confirm('¿Eliminar este proveedor?')) return;
    try {
      const res = await fetch(`/api/proveedores/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.mensaje || 'Error al eliminar');
      }
      await cargarProveedores();
    } catch (e) {
      setError(e.message);
    }
  };

  const handleReactivarProveedor = async (p) => {
    if (!confirm('¿Reactivar este proveedor?')) return;
    try {
      const payload = {
        nombre_proveedor: p.nombre_proveedor || '',
        tipo_documento: p.tipo_documento || 'NIT',
        numero_documento: p.numero_documento || '',
        telefono: p.telefono || '',
        correo: p.correo || '',
        direccion: p.direccion || '',
        ciudad: p.ciudad || '',
        estado: 'activo',
        metodo_pago: p.metodo_pago || 'Efectivo',
        tiempo_entrega_dias: p.tiempo_entrega_dias ?? null,
        observaciones: p.observaciones || null,
        id_usuario: p.id_usuario ?? null
      };
      const res = await fetch(`/api/proveedores/${p.id_proveedor}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.mensaje || 'Error al reactivar');
      }
      setSelectedProveedores((prev) => prev.filter((x) => x !== p.id_proveedor));
      await cargarProveedores();
    } catch (e) {
      setError(e.message || 'Error al reactivar proveedor');
    }
  };

  const openModal = () => {
    bulkEditQueueRef.current = [];
    setEditing(null);
    setFormError('');
    setForm({ ...initialForm });
    setShowModal(true);
  };

  const handleBulkDeleteProveedores = async () => {
    if (selectedProveedores.length === 0) return;
    if (
      !confirm(
        `¿Eliminar ${selectedProveedores.length} proveedor(es)?`
      )
    ) {
      return;
    }
    try {
      setLoading(true);
      await Promise.all(
        selectedProveedores.map((id) =>
          fetch(`/api/proveedores/${id}`, { method: 'DELETE' })
        )
      );
      setSelectedProveedores([]);
      await cargarProveedores();
    } catch (e) {
      setError(e.message || 'Error al eliminar');
    } finally {
      setLoading(false);
    }
  };

  const handleBulkReactivateProveedores = async () => {
    if (selectedProveedores.length === 0) return;
    if (!confirm(`¿Reactivar ${selectedProveedores.length} proveedor(es)?`)) return;
    try {
      setLoading(true);
      for (const id of selectedProveedores) {
        const p = proveedores.find((x) => x.id_proveedor === id);
        if (!p) continue;
        const payload = {
          nombre_proveedor: p.nombre_proveedor || '',
          tipo_documento: p.tipo_documento || 'NIT',
          numero_documento: p.numero_documento || '',
          telefono: p.telefono || '',
          correo: p.correo || '',
          direccion: p.direccion || '',
          ciudad: p.ciudad || '',
          estado: 'activo',
          metodo_pago: p.metodo_pago || 'Efectivo',
          tiempo_entrega_dias: p.tiempo_entrega_dias ?? null,
          observaciones: p.observaciones || null,
          id_usuario: p.id_usuario ?? null
        };
        const res = await fetch(`/api/proveedores/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.mensaje || 'Error al reactivar');
        }
      }
      setSelectedProveedores([]);
      await cargarProveedores();
    } catch (e) {
      setError(e.message || 'Error al reactivar proveedores');
    } finally {
      setLoading(false);
    }
  };

  const handleSelectProveedor = (id) => {
    setSelectedProveedores((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleSelectAllProveedores = () => {
    const idsPagina = proveedoresPagina.map((p) => p.id_proveedor);
    const todosMarcados =
      idsPagina.length > 0 &&
      idsPagina.every((id) => selectedProveedores.includes(id));
    if (todosMarcados) {
      setSelectedProveedores((prev) => prev.filter((id) => !idsPagina.includes(id)));
    } else {
      setSelectedProveedores((prev) => [...new Set([...prev, ...idsPagina])]);
    }
  };

  const colCount = selectedProveedores.length === 1 ? 11 : 10;

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
        <h1 className="text-3xl md:text-4xl lg:text-5xl font-semibold leading-normal pb-3 bg-gradient-to-r from-slate-900 via-brand-yellow to-slate-900 bg-[length:30%_100%] bg-clip-text text-transparent animate-shine">
        Proveedores
        </h1>
        <button
          type="button"
          onClick={openModal}
          className="rounded-lg bg-brand-yellow text-brand-dark px-4 py-2 text-sm font-semibold shadow-sm hover:bg-yellow-400 transition self-start sm:self-auto"
        >
          + Nuevo proveedor
        </button>
      </div>

      <div className="mb-4 flex flex-wrap gap-2 items-center">       
        <button
          type="button"
          onClick={() => setFiltroEstado('activo')}
          className={`px-3 py-1.5 text-sm font-medium rounded-lg transition ${
            filtroEstado === 'activo'
              ? 'bg-brand-yellow text-brand-dark'
              : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
          }`}
        >
          Proveedores activos ({conteoActivos})
        </button>
        <button
          type="button"
          onClick={() => setFiltroEstado('inactivo')}
          className={`px-3 py-1.5 text-sm font-medium rounded-lg transition ${
            filtroEstado === 'inactivo'
              ? 'bg-brand-yellow text-brand-dark'
              : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
          }`}
        >
          Proveedores inactivos ({conteoInactivos})
        </button>
      </div>

      <div className="mb-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
          <div className="flex-1 min-w-0">
            <label htmlFor="buscar-proveedores" className="sr-only">
              Buscar por nombre, documento, ciudad, teléfono o correo
            </label>
            <input
              id="buscar-proveedores"
              type="text"
              value={buscarInput}
              onChange={(e) => setBuscarInput(e.target.value)}
              placeholder="Buscar por nombre, documento, ciudad, teléfono, correo…"
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
            />
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {hayFiltrosProveedores && (
              <button
                type="button"
                onClick={limpiarFiltrosProveedores}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Limpiar
              </button>
            )}
            <button
              type="button"
              onClick={() => setFiltrosAvanzadosAbiertos((v) => !v)}
              className={`relative inline-flex items-center justify-center rounded-lg border px-4 py-2 text-sm font-semibold transition ${
                filtrosAvanzadosAbiertos || hayFiltrosAvanzadosActivos
                  ? 'border-brand-yellow bg-brand-yellow/15 text-brand-dark'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
              aria-expanded={filtrosAvanzadosAbiertos}
              aria-controls="panel-filtros-avanzados-proveedores"
            >
              Filtrar
              {hayFiltrosAvanzadosActivos && !filtrosAvanzadosAbiertos && (
                <span
                  className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-brand-yellow ring-2 ring-white"
                  title="Hay filtros adicionales activos"
                />
              )}
            </button>
          </div>
        </div>

        {filtrosAvanzadosAbiertos && (
          <div
            id="panel-filtros-avanzados-proveedores"
            className="mt-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
          >
            <p className="text-xs font-medium text-slate-600 mb-3">
              Filtros adicionales (la búsqueda por texto sigue activa arriba)
            </p>
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
              <div className="w-full sm:max-w-xs">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Tipo de documento
                </label>
                <select
                  value={filtroTipoDoc}
                  onChange={(e) => setFiltroTipoDoc(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
                >
                  <option value="">Todos</option>
                  <option value="CC">CC</option>
                  <option value="NIT">NIT</option>
                </select>
              </div>
              {hayFiltrosProveedores && (
                <button
                  type="button"
                  onClick={limpiarFiltrosProveedores}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
                >
                  Limpiar filtros
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      {selectedProveedores.length >= 2 && (
        <div
          className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-brand-yellow/40 bg-brand-yellow/10 px-3 py-2.5 text-sm"
          role="region"
          aria-label="Acciones para la selección múltiple"
        >
          <span className="font-semibold text-brand-dark tabular-nums">
            {selectedProveedores.length} seleccionados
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
              onClick={handleBulkDeleteProveedores}
              className="rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
            >
              Eliminar todos
            </button>
          )}
          {filtroEstado === 'inactivo' && (
            <button
              type="button"
              onClick={handleBulkReactivateProveedores}
              className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
            >
              Reactivar todos
            </button>
          )}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm ring-1 ring-slate-100/80">
      <div className="mym-table-wrap rounded-none border-0 shadow-none ring-0">
        <table className="mym-table min-w-full">
          <thead className="mym-thead-brand text-left text-xs uppercase tracking-wide">
            <tr>
              <th className="px-3 py-2 w-10">
                <input
                  type="checkbox"
                  checked={
                    proveedoresPagina.length > 0 &&
                    proveedoresPagina.every((p) =>
                      selectedProveedores.includes(p.id_proveedor)
                    )
                  }
                  onChange={handleSelectAllProveedores}
                  className="mym-checkbox"
                  aria-label="Seleccionar proveedores de esta página"
                />
              </th>
              <th className="px-3 py-2">ID</th>
              <th className="px-3 py-2">Nombre</th>
              <th className="px-3 py-2">Documento</th>
              <th className="px-3 py-2">Teléfono</th>
              <th className="px-3 py-2 min-w-[10rem] max-w-[14rem]">Correo</th>
              <th className="px-3 py-2">Ciudad</th>
              <th className="px-3 py-2">Pago</th>
              <th className="px-3 py-2">Entrega (días)</th>
              <th className="px-3 py-2">Estado</th>
              {selectedProveedores.length === 1 && (
                <th className="px-3 py-2 text-right">Acciones</th>
              )}
            </tr>
          </thead>
          <tbody>
            {loading && proveedores.length === 0 ? (
              <tr>
                <td className="px-3 py-6 text-center text-slate-500" colSpan={colCount}>
                  Cargando…
                </td>
              </tr>
            ) : proveedores.length === 0 ? (
              <tr>
                <td className="px-3 py-6 text-center text-slate-500" colSpan={colCount}>
                  {hayFiltrosProveedores || buscarDebounced
                    ? 'No hay proveedores con los filtros seleccionados.'
                    : `No hay proveedores ${filtroEstado === 'activo' ? 'activos' : 'inactivos'}.`}
                </td>
              </tr>
            ) : (
              proveedoresPagina.map((p) => (
                <tr key={p.id_proveedor}>
                  <td className="px-3 py-2">
                    <input
                      type="checkbox"
                      checked={selectedProveedores.includes(p.id_proveedor)}
                      onChange={() => handleSelectProveedor(p.id_proveedor)}
                      className="mym-checkbox"
                      aria-label={`Seleccionar ${p.nombre_proveedor || 'proveedor'}`}
                    />
                  </td>
                  <td className="px-3 py-2 text-slate-600">{p.id_proveedor}</td>
                  <td className="px-3 py-2 font-medium text-slate-900">
                    {p.nombre_proveedor || '—'}
                  </td>
                  <td className="px-3 py-2 text-slate-700">
                    {p.tipo_documento} {p.numero_documento}
                  </td>
                  <td className="px-3 py-2 text-slate-700">{p.telefono || '—'}</td>
                  <td
                    className="px-3 py-2 min-w-0 max-w-[14rem] text-slate-700"
                    title={p.correo || ''}
                  >
                    <span className="block truncate text-xs sm:text-sm">
                      {p.correo || '—'}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-slate-700">{p.ciudad || '—'}</td>
                  <td className="px-3 py-2 text-slate-700">{p.metodo_pago || '—'}</td>
                  <td className="px-3 py-2 text-slate-700">
                    {p.tiempo_entrega_dias != null ? p.tiempo_entrega_dias : '—'}
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium ${
                        p.estado === 'activo'
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-slate-100 text-slate-600 border border-slate-200'
                      }`}
                    >
                      {p.estado === 'activo' ? 'Activo' : 'Inactivo'}
                    </span>
                  </td>
                  {selectedProveedores.length === 1 && (
                    <td className="px-3 py-2 text-right space-x-2 whitespace-nowrap">
                      {selectedProveedores.includes(p.id_proveedor) && (
                        <>
                          {filtroEstado === 'activo' ? (
                            <>
                              <button
                                type="button"
                                onClick={() => handleEdit(p)}
                                className="text-blue-600 hover:text-blue-800 text-sm font-medium"
                              >
                                Editar
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDelete(p.id_proveedor)}
                                className="text-red-600 hover:text-red-800 text-sm font-medium"
                              >
                                Eliminar
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleReactivarProveedor(p)}
                              className="text-emerald-600 hover:text-emerald-800 text-sm font-medium"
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
      {proveedores.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
          <span>
            Total con filtros: <strong className="tabular-nums">{proveedores.length}</strong>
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
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-brand-dark/40 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="w-full max-w-2xl rounded-xl bg-white shadow-lg my-8 max-h-[calc(100vh-4rem)] flex flex-col">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 shrink-0">
              <h2 className="text-base font-semibold text-slate-900">
                {editing ? 'Editar proveedor' : 'Nuevo proveedor'}
              </h2>
              <button
                type="button"
                onClick={closeProveedorModal}
                className="btn-modal-close-x"
                aria-label="Cerrar"
              >
                ×
              </button>
            </div>
            <form
              onSubmit={handleSubmit}
              noValidate
              className="px-4 py-3 space-y-3 text-sm overflow-y-auto flex-1"
            >
              {formError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {formError}
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Nombre del proveedor *
                  </label>
                  <input
                    name="nombre_proveedor"
                    value={form.nombre_proveedor}
                    onChange={handleChange}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
                    placeholder="Razón social o nombre comercial"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Tipo de documento *
                  </label>
                  <select
                    name="tipo_documento"
                    value={form.tipo_documento}
                    onChange={handleChange}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
                    required
                  >
                    <option value="CC">CC</option>
                    <option value="NIT">NIT</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Número de documento *
                  </label>
                  <input
                    name="numero_documento"
                    value={form.numero_documento}
                    onChange={handleChange}
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={form.tipo_documento === 'NIT' ? 10 : 11}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Teléfono *
                  </label>
                  <input
                    name="telefono"
                    value={form.telefono}
                    onChange={handleChange}
                    inputMode="numeric"
                    autoComplete="tel"
                    maxLength={10}
                    placeholder="7 a 10 dígitos"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Correo *
                  </label>
                  <input
                    name="correo"
                    type="text"
                    inputMode="email"
                    autoComplete="email"
                    value={form.correo}
                    onChange={handleChange}
                    placeholder="correo@empresa.com"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
                    required
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Dirección *
                  </label>
                  <input
                    name="direccion"
                    value={form.direccion}
                    onChange={handleChange}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Ciudad *
                  </label>
                  <input
                    name="ciudad"
                    value={form.ciudad}
                    onChange={handleChange}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Método de pago
                  </label>
                  <select
                    name="metodo_pago"
                    value={form.metodo_pago}
                    onChange={handleChange}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
                  >
                    <option value="Efectivo">Efectivo</option>
                    <option value="Transferencia">Transferencia</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Tiempo de entrega (días)
                  </label>
                  <input
                    name="tiempo_entrega_dias"
                    type="text"
                    inputMode="numeric"
                    value={form.tiempo_entrega_dias}
                    onChange={handleChange}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
                    placeholder="Ej. 7"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Usuario que registra
                  </label>
                  <div className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-800">
                    {user?.nombre_usuario ? (
                      <span className="font-medium">{user.nombre_usuario}</span>
                    ) : (
                      <span className="text-slate-500">—</span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1">
                    Se guarda automáticamente con tu sesión actual.
                  </p>
                </div>

                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Observaciones
                  </label>
                  <textarea
                    name="observaciones"
                    value={form.observaciones}
                    onChange={handleChange}
                    rows={3}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
                    placeholder="Notas internas sobre el proveedor"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t border-slate-100 shrink-0">
                <button
                  type="button"
                  onClick={closeProveedorModal}
                  className="btn-modal-dismiss"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 bg-brand-yellow text-brand-dark text-sm font-semibold rounded-lg hover:bg-yellow-400 disabled:opacity-50"
                >
                  {loading ? 'Guardando…' : editing ? 'Actualizar' : 'Registrar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
