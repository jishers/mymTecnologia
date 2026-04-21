import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CatalogoProductoCard } from '../components/CatalogoProductoCard.jsx';
import {
  fetchCategoriasActivas,
  fetchMarcasActivas,
  fetchProductosCatalogo,
  fetchRankingVentas
} from '../catalogoApi.js';

export function CatalogoHome() {
  const [productos, setProductos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [marcas, setMarcas] = useState([]);
  const [ranking, setRanking] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [buscar, setBuscar] = useState('');
  const [buscarDebounced, setBuscarDebounced] = useState('');
  const [idCategoria, setIdCategoria] = useState('');
  const [idMarca, setIdMarca] = useState('');
  const [precioMin, setPrecioMin] = useState('');
  const [precioMax, setPrecioMax] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setBuscarDebounced(buscar.trim()), 380);
    return () => clearTimeout(t);
  }, [buscar]);

  const cargar = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [cats, ms, rank] = await Promise.all([
        fetchCategoriasActivas(),
        fetchMarcasActivas(),
        fetchRankingVentas()
      ]);
      setCategorias(cats);
      setMarcas(ms);
      setRanking(rank);

      const filtros = {
        buscar: buscarDebounced || undefined,
        id_categoria: idCategoria || undefined,
        id_marca: idMarca || undefined,
        precio_min: precioMin !== '' ? precioMin : undefined,
        precio_max: precioMax !== '' ? precioMax : undefined
      };
      const { productos: lista } = await fetchProductosCatalogo(filtros);
      setProductos(lista);
    } catch (e) {
      setError(e.message || 'Error al cargar el catálogo');
      setProductos([]);
    } finally {
      setLoading(false);
    }
  }, [buscarDebounced, idCategoria, idMarca, precioMin, precioMax]);

  useEffect(() => {
    void cargar();
  }, [cargar]);

  const destacados = useMemo(() => {
    const byId = new Map(productos.map((p) => [p.id_producto, p]));
    const ordered = [];
    for (const r of ranking) {
      const id = r.id_producto;
      const p = byId.get(id);
      if (p && Number(p.stock_actual) > 0) ordered.push(p);
      if (ordered.length >= 6) break;
    }
    if (ordered.length < 4) {
      for (const p of productos) {
        if (Number(p.stock_actual) <= 0) continue;
        if (ordered.some((x) => x.id_producto === p.id_producto)) continue;
        ordered.push(p);
        if (ordered.length >= 6) break;
      }
    }
    return ordered.slice(0, 6);
  }, [productos, ranking]);

  const mostrarDestacados =
    !buscarDebounced &&
    !idCategoria &&
    !idMarca &&
    precioMin === '' &&
    precioMax === '' &&
    destacados.length > 0;

  const restoCatalogo = useMemo(() => {
    if (!mostrarDestacados) return productos;
    const ids = new Set(destacados.map((d) => d.id_producto));
    return productos.filter((p) => !ids.has(p.id_producto));
  }, [productos, destacados, mostrarDestacados]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="rounded-2xl bg-gradient-to-br from-brand-dark to-slate-900 text-white px-6 py-10 sm:px-10 mb-10 shadow-lg text-center">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">
          Tecnología para tu día a día
        </h1>
        <p className="mt-2 text-slate-300 text-sm sm:text-base max-w-2xl mx-auto">
          Explora el catálogo MYM Tecnología, añade productos al carrito y desde ahí puedes continuar la
          venta en el sistema interno (usuario y contraseña de empleado).
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 sm:p-6 shadow-sm mb-8">
        <h2 className="text-sm font-semibold text-slate-500 uppercase tracking-wide mb-4">
          Buscar y filtrar
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-600 mb-1">Buscar</label>
            <input
              type="search"
              value={buscar}
              onChange={(e) => setBuscar(e.target.value)}
              placeholder="Nombre o palabra clave…"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Categoría</label>
            <select
              value={idCategoria}
              onChange={(e) => setIdCategoria(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60 bg-white"
            >
              <option value="">Todas</option>
              {categorias.map((c) => (
                <option key={c.id_categoria} value={c.id_categoria}>
                  {c.nombre_categoria}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Marca</label>
            <select
              value={idMarca}
              onChange={(e) => setIdMarca(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60 bg-white"
            >
              <option value="">Todas</option>
              {marcas.map((m) => (
                <option key={m.id_marca} value={m.id_marca}>
                  {m.nombre_marca}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Precio mín. (COP)</label>
            <input
              type="number"
              min="0"
              value={precioMin}
              onChange={(e) => setPrecioMin(e.target.value)}
              placeholder="0"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">Precio máx. (COP)</label>
            <input
              type="number"
              min="0"
              value={precioMax}
              onChange={(e) => setPrecioMax(e.target.value)}
              placeholder="Sin tope"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
            />
          </div>
        </div>
      </div>

      {error && (
        <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          {error}
        </div>
      )}

      {loading ? (
        <div className="flex justify-center py-20">
          <div className="inline-block h-10 w-10 animate-spin rounded-full border-4 border-brand-yellow border-t-transparent" />
        </div>
      ) : (
        <>
          {mostrarDestacados && (
            <section className="mb-12">
              <h2 className="text-xl font-semibold text-slate-900 mb-4">Destacados</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6">
                {destacados.map((p) => (
                  <CatalogoProductoCard key={`dest-${p.id_producto}`} producto={p} />
                ))}
              </div>
            </section>
          )}

          <section>
            <h2 className="text-xl font-semibold text-slate-900 mb-4">
              {mostrarDestacados ? 'Todo el catálogo' : 'Resultados'}
            </h2>
            {restoCatalogo.length === 0 && !mostrarDestacados ? (
              <p className="text-slate-600 py-12 text-center rounded-xl border border-dashed border-slate-300 bg-white">
                No hay productos que coincidan con tu búsqueda.
              </p>
            ) : restoCatalogo.length === 0 && mostrarDestacados ? (
              <p className="text-slate-500 text-sm py-4">
                Los demás artículos aparecen arriba en Destacados.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6">
                {restoCatalogo.map((p) => (
                  <CatalogoProductoCard key={p.id_producto} producto={p} />
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
