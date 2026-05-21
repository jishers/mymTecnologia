import React, { useEffect, useState } from 'react';
import { getStoredToken } from '../context/AuthContext.jsx';
import { MymModalHeaderTitle } from '../components/MymBrandLogo.jsx';
import { esNombreCategoriaValido } from '../utils/validacionesColombia.js';

function headersAuthJson() {
  const t = getStoredToken();
  return {
    'Content-Type': 'application/json',
    ...(t ? { Authorization: `Bearer ${t}` } : {})
  };
}

const initial = {
  nombre_categoria: '',
  descripcion: '',
  estado: 'activo'
};

export function NuevaCategoriaRapidaModal({ open, onClose, onCreada }) {
  const [form, setForm] = useState(initial);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setForm(initial);
    setError('');
  }, [open]);

  if (!open) return null;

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
    setError('');
    if (!esNombreCategoriaValido(form.nombre_categoria)) {
      setError(
        'El nombre solo debe contener letras y espacios (sin números)'
      );
      return;
    }
    try {
      setLoading(true);
      const res = await fetch('/api/categorias', {
        method: 'POST',
        headers: headersAuthJson(),
        body: JSON.stringify({
          nombre_categoria: form.nombre_categoria.trim(),
          descripcion: form.descripcion.trim() || '',
          estado: form.estado
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.mensaje || 'No se pudo crear la categoría');
      }
      const id = data.id_categoria;
      if (id == null) {
        throw new Error('Respuesta sin id de categoría');
      }
      await onCreada?.(String(id));
      onClose?.();
    } catch (err) {
      setError(err.message || 'Error al guardar');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] flex items-center justify-center bg-brand-dark/50 backdrop-blur-sm p-4">
      <div
        className="mym-surface-modal w-full max-w-md"
        role="dialog"
        aria-modal="true"
        aria-labelledby="nueva-cat-rapida-titulo"
      >
        <div className="mym-dialog-header flex items-start justify-between gap-3">
          <MymModalHeaderTitle
            title="Nueva categoría"
            subtitle="Quedará disponible para productos de inmediato."
            titleId="nueva-cat-rapida-titulo"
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
        <form onSubmit={handleSubmit} className="mym-dialog-body space-y-4 text-sm">
          {error && (
            <div className="rounded-xl border border-red-200/80 bg-red-50 px-3 py-2 text-xs text-red-800">
              {error}
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Nombre *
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
              rows={2}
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
            >
              <option value="activo">Activo</option>
              <option value="inactivo">Inactivo</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="btn-modal-dismiss-xs"
            >
              Cancelar
            </button>
            <button type="submit" disabled={loading} className="mym-btn-primary text-xs py-2 px-4">
              {loading ? 'Guardando…' : 'Crear y usar'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
