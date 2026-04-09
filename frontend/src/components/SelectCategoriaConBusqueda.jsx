import React, { useMemo, useRef, useState, useEffect } from 'react';

export function SelectCategoriaConBusqueda({
  categorias = [],
  value,
  onValueChange,
  required = false,
  disabled = false,
  id,
  className = '',
  placeholder = 'Buscar categoría por nombre…',
  allowEmptyOption = false,
  emptyOptionLabel = 'Todas las categorías'
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapRef = useRef(null);

  const nombrePorId = useMemo(() => {
    const m = new Map();
    for (const x of categorias) {
      m.set(String(x.id_categoria), x.nombre_categoria);
    }
    return m;
  }, [categorias]);

  const seleccionNombre = value ? nombrePorId.get(String(value)) ?? '' : '';

  const filtradas = useMemo(() => {
    const q = query.trim().toLowerCase();
    const base = !q
      ? categorias
      : categorias.filter((row) => {
          const n = String(row.nombre_categoria ?? '').toLowerCase();
          const d = String(row.descripcion ?? '').toLowerCase();
          return `${n} ${d}`.includes(q);
        });
    const emptyMatches =
      allowEmptyOption &&
      (!q || emptyOptionLabel.toLowerCase().includes(q));
    if (!allowEmptyOption) return base;
    if (emptyMatches) {
      return [{ __empty: true, label: emptyOptionLabel }, ...base];
    }
    return base;
  }, [categorias, query, allowEmptyOption, emptyOptionLabel]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
        setQuery('');
      }
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const elegir = (c) => {
    if (c.__empty) {
      onValueChange('');
    } else {
      onValueChange(String(c.id_categoria));
    }
    setOpen(false);
    setQuery('');
  };

  const inputValue = open ? query : seleccionNombre;

  const handleFocus = () => {
    if (disabled) return;
    setOpen(true);
    setQuery(seleccionNombre);
  };

  const handleChange = (e) => {
    const v = e.target.value;
    if (!open) setOpen(true);
    setQuery(v);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      setOpen(false);
      setQuery('');
      e.preventDefault();
      return;
    }
    if (e.key === 'Enter' && open) {
      const exact = filtradas.find(
        (c) =>
          !c.__empty &&
          String(c.nombre_categoria).toLowerCase() === query.trim().toLowerCase()
      );
      if (exact) {
        elegir(exact);
        e.preventDefault();
        return;
      }
      if (
        allowEmptyOption &&
        filtradas[0]?.__empty &&
        (query.trim() === '' ||
          emptyOptionLabel.toLowerCase() === query.trim().toLowerCase())
      ) {
        elegir(filtradas[0]);
        e.preventDefault();
        return;
      }
      if (filtradas.length === 1) {
        elegir(filtradas[0]);
        e.preventDefault();
      }
    }
  };

  return (
    <div ref={wrapRef} className={`relative ${className}`}>
      <input
        type="text"
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
        aria-required={required}
        aria-autocomplete="list"
        autoComplete="off"
        disabled={disabled}
        placeholder={placeholder}
        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60 disabled:bg-slate-100 disabled:text-slate-500"
        value={inputValue}
        onChange={handleChange}
        onFocus={handleFocus}
        onKeyDown={handleKeyDown}
      />
      {open && filtradas.length > 0 && (
        <ul
          role="listbox"
          className="absolute z-50 mt-1 max-h-52 w-full overflow-auto rounded-lg border border-slate-200 bg-white py-1 shadow-lg"
        >
          {filtradas.map((c) =>
            c.__empty ? (
              <li
                key="__empty"
                role="option"
                aria-selected={!value}
                className={`cursor-pointer px-3 py-2 text-sm italic text-slate-600 hover:bg-slate-100 ${
                  !value ? 'bg-slate-100 font-medium' : ''
                }`}
                onMouseDown={(ev) => {
                  ev.preventDefault();
                  elegir(c);
                }}
              >
                {c.label}
              </li>
            ) : (
              <li
                key={c.id_categoria}
                role="option"
                aria-selected={String(value) === String(c.id_categoria)}
                className={`cursor-pointer px-3 py-2 text-sm hover:bg-brand-yellow/20 ${
                  String(value) === String(c.id_categoria)
                    ? 'bg-brand-yellow/25 font-medium'
                    : ''
                }`}
                onMouseDown={(ev) => {
                  ev.preventDefault();
                  elegir(c);
                }}
              >
                {c.nombre_categoria}
              </li>
            )
          )}
        </ul>
      )}
      {open && filtradas.length === 0 && query.trim() !== '' && (
        <div className="absolute z-50 mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-500 shadow-lg">
          No hay categorías que coincidan con «{query.trim()}».
        </div>
      )}
      {open && categorias.length === 0 && (
        <div className="absolute z-50 mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-500 shadow-lg">
          No hay categorías disponibles.
        </div>
      )}
    </div>
  );
}
