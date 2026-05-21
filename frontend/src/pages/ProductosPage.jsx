import React, { useEffect, useMemo, useRef, useState } from 'react';
import { MYM_PAGE_SIZE } from '../constants/paginacion.js';
import { VistaPreviaImagenArchivo } from '../components/VistaPreviaImagenArchivo.jsx';
import { SelectMarcaConBusqueda } from '../components/SelectMarcaConBusqueda.jsx';
import { SelectCategoriaConBusqueda } from '../components/SelectCategoriaConBusqueda.jsx';
import { NuevaCategoriaRapidaModal } from '../components/NuevaCategoriaRapidaModal.jsx';
import { NuevaMarcaRapidaModal } from '../components/NuevaMarcaRapidaModal.jsx';
import { MymModalHeaderTitle } from '../components/MymBrandLogo.jsx';
import { ImportarProductosModal } from '../components/ImportarProductosModal.jsx';
import { NuevoProductoModal } from '../components/NuevoProductoModal.jsx';
import { MoneyAligned } from '../components/MoneyAligned.jsx';
import { formatCOP } from '../utils/currency.js';
import { clasesCeldaStock, nivelVisualStock } from '../utils/stockVisual.js';
import {
  esNombreProductoValido,
  sanitizarDecimalPositivo,
  soloDigitos
} from '../utils/validacionesColombia.js';
import {
  margenPctDesdeVenta,
  ventaDesdeMargenPct,
  ventaMenorQueCosto
} from '../utils/precioVentaMargen.js';

const DESC_PREVIEW_CHARS = 56;

function vistaPreviaDescripcion(texto) {
  if (texto == null || String(texto).trim() === '') {
    return { corto: '—', completo: '', tieneMas: false };
  }
  const t = String(texto).trim();
  if (t.length <= DESC_PREVIEW_CHARS) {
    return { corto: t, completo: t, tieneMas: false };
  }
  return {
    corto: `${t.slice(0, DESC_PREVIEW_CHARS)}…`,
    completo: t,
    tieneMas: true
  };
}

const initialForm = {
  nombre_producto: '',
  descripcion: '',
  id_categoria: '',
  id_marca: '',
  imagen: '',
  archivo: null,
  precio_producto_venta: '',
  margen_pct: '',
  stock_actual: '',
  stock_minimo: '',
  estado: 'activo'
};

export function ProductosPage() {
  const [productos, setProductos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [marcas, setMarcas] = useState([]);
  const [selectedProducts, setSelectedProducts] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [modalError, setModalError] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [imageModal, setImageModal] = useState(null);
  const [filtroEstado, setFiltroEstado] = useState('activo'); // 'activo' | 'sin_stock' | 'inactivo' | 'standby'
  const [activos, setActivos] = useState(0);
  const [sinStock, setSinStock] = useState(0);
  const [inactivos, setInactivos] = useState(0);
  /** Inactivos con stock > 0: solo estos entran en «Total productos» (inactivos en stock 0 no). */
  const [inactivosConStockParaTotal, setInactivosConStockParaTotal] = useState(0);
  const [standby, setStandby] = useState(0);
  const [avisoPortalSinStock, setAvisoPortalSinStock] = useState(null);
  const [form, setForm] = useState(initialForm);
  const [page, setPage] = useState(1);
  const [totalLista, setTotalLista] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [buscarInput, setBuscarInput] = useState('');
  const [buscarDebounced, setBuscarDebounced] = useState('');
  const [precioMin, setPrecioMin] = useState('');
  const [precioMax, setPrecioMax] = useState('');
  const [idCategoriaFiltro, setIdCategoriaFiltro] = useState('');
  const [idMarcaFiltro, setIdMarcaFiltro] = useState('');
  const [filtrosAvanzadosAbiertos, setFiltrosAvanzadosAbiertos] = useState(false);
  const [modalNuevaCategoria, setModalNuevaCategoria] = useState(false);
  const [modalNuevaMarca, setModalNuevaMarca] = useState(false);
  const [modalImportar, setModalImportar] = useState(false);
  const [modalActivarStandby, setModalActivarStandby] = useState(false);
  const [idActivarStandby, setIdActivarStandby] = useState(null);
  /** Modal solo lectura: descripción completa */
  const [descripcionModal, setDescripcionModal] = useState(null);
  /** Cola de ids para editar uno tras otro al usar «Editar» con varios seleccionados. */
  const bulkEditQueueRef = useRef([]);

  /** Suma informativa: inactivos en stock 0 no cuentan (solo inactivos con stock > 0). */
  const totalProductosCatalogo = useMemo(
    () =>
      (Number(activos) || 0) +
      (Number(sinStock) || 0) +
      (Number(standby) || 0) +
      (Number(inactivosConStockParaTotal) || 0),
    [activos, sinStock, standby, inactivosConStockParaTotal]
  );

  useEffect(() => {
    const t = setTimeout(() => setBuscarDebounced(buscarInput.trim()), 400);
    return () => clearTimeout(t);
  }, [buscarInput]);

  const cargarProductos = async (opts = {}) => {
    try {
      setLoading(true);
      setError('');
      const params = new URLSearchParams({
        page: String(page),
        limit: String(MYM_PAGE_SIZE),
        estado: filtroEstado
      });
      if (buscarDebounced) params.set('buscar', buscarDebounced);
      if (idCategoriaFiltro) params.set('id_categoria', idCategoriaFiltro);
      if (idMarcaFiltro) params.set('id_marca', idMarcaFiltro);
      const pMin = String(precioMin).trim();
      const pMax = String(precioMax).trim();
      if (pMin !== '' && !Number.isNaN(Number(pMin))) params.set('precio_min', pMin);
      if (pMax !== '' && !Number.isNaN(Number(pMax))) params.set('precio_max', pMax);
      const res = await fetch(`/api/productos?${params}`);
      if (!res.ok) {
        throw new Error('No se pudieron obtener los productos');
      }
      const data = await res.json();
      const list = data.data || data.productos || [];
      setProductos(list);
      setTotalLista(Number(data.total) || 0);
      setTotalPages(Math.max(1, Number(data.totalPages) || 1));
      if (!opts.keepSelection) {
        setSelectedProducts([]);
      }
      return list;
    } catch (e) {
      setError(e.message);
      return [];
    } finally {
      setLoading(false);
      void cargarConteos();
    }
  };

  const cargarCategorias = async () => {
    try {
      const res = await fetch('/api/categorias');
      if (!res.ok) {
        throw new Error('No se pudieron obtener las categorías');
      }
      const data = await res.json();
      setCategorias(data);
    } catch (e) {
      console.error('Error cargando categorías:', e);
    }
  };

  const cargarMarcas = async () => {
    try {
      const res = await fetch('/api/marcas?estado=activo');
      if (!res.ok) throw new Error();
      const data = await res.json();
      setMarcas(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error('Error cargando marcas:', e);
    }
  };

  const cargarConteos = async () => {
    try {
      const resActivos = await fetch('/api/productos?page=1&limit=1&estado=activo');
      const dataActivos = await resActivos.json();
      setActivos(dataActivos.total || 0);

      const resInactivos = await fetch('/api/productos?page=1&limit=1&estado=inactivo');
      const dataInactivos = await resInactivos.json();
      setInactivos(dataInactivos.total || 0);

      const resInactivosStock = await fetch(
        '/api/productos?page=1&limit=1&estado=inactivo&excluir_inactivos_sin_stock=1'
      );
      const dataInactivosStock = await resInactivosStock.json();
      setInactivosConStockParaTotal(dataInactivosStock.total || 0);

      const resSin = await fetch('/api/productos?page=1&limit=1&estado=sin_stock');
      const dataSin = await resSin.json();
      setSinStock(dataSin.total || 0);

      const resSt = await fetch('/api/productos?page=1&limit=1&estado=standby');
      const dataSt = await resSt.json();
      setStandby(dataSt.total || 0);
    } catch (e) {
      console.error('Error cargando conteos:', e);
    }
  };

  useEffect(() => {
    cargarCategorias();
    cargarMarcas();
  }, []);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem('mym_aviso_sin_stock');
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed?.items?.length) {
        setAvisoPortalSinStock(parsed.items);
      }
      sessionStorage.removeItem('mym_aviso_sin_stock');
    } catch {
      sessionStorage.removeItem('mym_aviso_sin_stock');
    }
  }, []);

  useEffect(() => {
    setPage(1);
  }, [filtroEstado, buscarDebounced, precioMin, precioMax, idCategoriaFiltro, idMarcaFiltro]);

  useEffect(() => {
    cargarProductos();
  }, [
    page,
    filtroEstado,
    buscarDebounced,
    precioMin,
    precioMax,
    idCategoriaFiltro,
    idMarcaFiltro
  ]);

  const costoCompraEdicion = editing ? Number(editing.costo) || 0 : 0;

  const handleChange = (e) => {
    const { name, value } = e.target;
    if (name === 'precio_producto_venta') {
      const val = sanitizarDecimalPositivo(value);
      setForm((prev) => {
        const c = editing ? Number(editing.costo) || 0 : 0;
        const next = { ...prev, precio_producto_venta: val };
        if (c > 0) {
          const v = Number(val);
          next.margen_pct =
            val !== '' && Number.isFinite(v) ? margenPctDesdeVenta(c, v) : '';
        }
        return next;
      });
      return;
    }
    if (name === 'margen_pct') {
      const val = sanitizarDecimalPositivo(value);
      setForm((prev) => {
        const c = editing ? Number(editing.costo) || 0 : 0;
        const venta = ventaDesdeMargenPct(c, val);
        return {
          ...prev,
          margen_pct: val,
          precio_producto_venta:
            venta != null ? String(venta) : prev.precio_producto_venta
        };
      });
      return;
    }
    if (name === 'stock_actual' || name === 'stock_minimo') {
      setForm((prev) => ({ ...prev, [name]: soloDigitos(value) }));
      return;
    }
    setForm((prev) => ({ ...prev, [name]: value }));
  };

  const nombreCategoriaProducto = useMemo(() => {
    const map = new Map(
      categorias.map((c) => [c.id_categoria, c.nombre_categoria])
    );
    return (p) =>
      p.nombre_categoria ||
      map.get(p.id_categoria) ||
      (p.id_categoria != null ? `ID ${p.id_categoria}` : '—');
  }, [categorias]);

  const limpiarFiltrosBusqueda = () => {
    setBuscarInput('');
    setBuscarDebounced('');
    setPrecioMin('');
    setPrecioMax('');
    setIdCategoriaFiltro('');
    setIdMarcaFiltro('');
  };

  const hayFiltrosAvanzadosActivos =
    Boolean(String(precioMin).trim()) ||
    Boolean(String(precioMax).trim()) ||
    Boolean(idCategoriaFiltro) ||
    Boolean(idMarcaFiltro);

  const handleEdit = (producto, fromBulkQueue = false) => {
    if (!fromBulkQueue) bulkEditQueueRef.current = [];
    setModalError('');
    setEditing(producto);
    const pv =
      producto.precio_producto_venta != null
        ? String(producto.precio_producto_venta)
        : '';
    const c = Number(producto.costo) || 0;
    setForm({
      nombre_producto: producto.nombre_producto,
      descripcion:
        producto.descripcion != null ? String(producto.descripcion) : '',
      id_categoria:
        producto.id_categoria != null ? String(producto.id_categoria) : '',
      id_marca:
        producto.id_marca != null ? String(producto.id_marca) : '',
      imagen: producto.imagen || '',
      archivo: null,
      precio_producto_venta: pv,
      margen_pct:
        c > 0 && pv !== '' ? margenPctDesdeVenta(c, pv) || '' : '',
      stock_actual: producto.stock_actual,
      stock_minimo: producto.stock_minimo,
      estado: producto.estado
    });
    setShowModal(true);
  };

  /** Barra de acciones: 2+ filas — edición encadenada y borrado/reactivación masivos. */
  const startBulkEditFromToolbar = () => {
    if (selectedProducts.length < 2) return;
    bulkEditQueueRef.current = [...selectedProducts];
    const first = productos.find((p) => p.id_producto === selectedProducts[0]);
    if (first) handleEdit(first, true);
  };

  const handleDelete = async (id) => {
    if (!confirm('¿Estás seguro de eliminar este producto?')) return;
    try {
      const res = await fetch(`/api/productos/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Error al eliminar');
      await cargarProductos();
    } catch (e) {
      setError(e.message);
    }
  };

  const openModal = () => {
    bulkEditQueueRef.current = [];
    setModalError('');
    setEditing(null);
    setForm(initialForm);
    setShowModal(true);
  };

  const closeProductoModal = () => {
    bulkEditQueueRef.current = [];
    setModalError('');
    setShowModal(false);
  };

  const handleSelectProduct = (id) => {
    setSelectedProducts(prev =>
      prev.includes(id) ? prev.filter(prodId => prodId !== id) : [...prev, id]
    );
  };

  const handleSelectAll = () => {
    if (selectedProducts.length === productos.length) {
      setSelectedProducts([]);
    } else {
      setSelectedProducts(productos.map(prod => prod.id_producto));
    }
  };

  const handleBulkDelete = async () => {
    if (selectedProducts.length === 0) {
      alert('Selecciona al menos un producto para eliminar');
      return;
    }
    if (!confirm(`¿Estás seguro de eliminar ${selectedProducts.length} producto(s)?`)) return;
    try {
      setLoading(true);
      await Promise.all(selectedProducts.map(id => 
        fetch(`/api/productos/${id}`, { method: 'DELETE' })
      ));
      setSelectedProducts([]);
      await cargarProductos();
    } catch (e) {
      setError('Error al eliminar productos');
    } finally {
      setLoading(false);
    }
  };

  const handleBulkReactivate = async () => {
    if (selectedProducts.length === 0) {
      alert('Selecciona al menos un producto para reactivar');
      return;
    }
    try {
      setLoading(true);
      await Promise.all(selectedProducts.map(id => 
        fetch(`/api/productos/${id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ estado: 'activo' })
        })
      ));
      setSelectedProducts([]);
      await cargarProductos();
    } catch (e) {
      setError('Error al reactivar productos');
    } finally {
      setLoading(false);
    }
  };

  const handleBulkReactivateSingle = async (id) => {
    try {
      const res = await fetch(`/api/productos/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estado: 'activo' })
      });
      if (!res.ok) throw new Error('Error al reactivar');
      setSelectedProducts(prev => prev.filter(pid => pid !== id));
      await cargarProductos();
    } catch (e) {
      setError('Error al reactivar producto');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);
      setModalError('');

      if (!esNombreProductoValido(form.nombre_producto)) {
        throw new Error(
          'El nombre del producto solo puede contener letras, números, espacios y signos básicos'
        );
      }

      if (!String(form.id_categoria ?? '').trim()) {
        throw new Error('Selecciona una categoría');
      }

      if (!String(form.id_marca ?? '').trim()) {
        throw new Error('Selecciona una marca');
      }

      const costoRef = editing ? Number(editing.costo) || 0 : 0;
      if (
        costoRef > 0 &&
        ventaMenorQueCosto(costoRef, form.precio_producto_venta)
      ) {
        throw new Error(
          `El precio de venta no puede ser menor al costo de compra (${formatCOP(costoRef)}). Indique un valor igual o mayor.`
        );
      }

      const fd = new FormData();
      fd.append('nombre_producto', form.nombre_producto);
      fd.append('descripcion', String(form.descripcion ?? ''));
      fd.append('id_categoria', form.id_categoria);
      fd.append('id_marca', form.id_marca);
      fd.append('precio_producto_venta', String(form.precio_producto_venta));
      fd.append('stock_actual', String(form.stock_actual));
      fd.append('stock_minimo', String(form.stock_minimo));
      fd.append('estado', form.estado);
      if (form.imagen) {
        fd.append('imagen', form.imagen);
      }
      if (form.archivo) {
        fd.append('imagen', form.archivo);
      }

      const url = editing ? `/api/productos/${editing.id_producto}` : '/api/productos';
      const method = editing ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        body: fd
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.mensaje || 'Error al guardar el producto');
      }

      const q = bulkEditQueueRef.current;
      if (editing && q.length > 1) {
        bulkEditQueueRef.current = q.slice(1);
        const list = await cargarProductos({ keepSelection: true });
        const nextId = bulkEditQueueRef.current[0];
        const next = list.find((p) => p.id_producto === nextId);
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
      await cargarProductos();
    } catch (e) {
      setModalError(e.message || 'Error al guardar el producto');
    } finally {
      setLoading(false);
    }
  };

  const showAccionesColumn =
    filtroEstado === 'standby' || selectedProducts.length === 1;
  const tableColSpan = showAccionesColumn ? 12 : 11;

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
        <h1 className="text-3xl md:text-4xl lg:text-5xl font-semibold leading-normal pb-3 bg-gradient-to-r from-slate-900 via-brand-yellow to-slate-900 bg-[length:30%_100%] bg-clip-text text-transparent animate-shine">
          Productos
        </h1>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setModalImportar(true)}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 shadow-sm hover:bg-slate-50 transition"
          >
            Importar
          </button>
          <button
            type="button"
            onClick={openModal}
            className="rounded-lg bg-brand-yellow text-brand-dark px-4 py-2 text-sm font-semibold shadow-sm hover:bg-yellow-400 transition"
          >
            + Agregar Producto
          </button>
        </div>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <span
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50/90 px-3 py-2 text-sm font-semibold text-slate-800"
          role="status"
        >
          Total productos
          <span className="tabular-nums font-bold text-slate-900">
            ({totalProductosCatalogo})
          </span>
        </span>
        <button
          type="button"
          onClick={() => setFiltroEstado('activo')}
          className={`px-4 py-2 text-sm font-semibold rounded-lg transition ${
            filtroEstado === 'activo'
              ? 'bg-brand-yellow text-brand-dark'
              : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
          }`}
        >
          Activos{' '}
          <span className="tabular-nums font-bold">({activos})</span>
        </button>
        <button
          type="button"
          onClick={() => setFiltroEstado('sin_stock')}
          className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-lg transition ${
            filtroEstado === 'sin_stock'
              ? 'bg-amber-500 text-amber-950 ring-2 ring-amber-400/60'
              : sinStock > 0
                ? 'bg-amber-100 text-amber-950 border border-amber-300 hover:bg-amber-200'
                : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
          }`}
        >
          Sin stock
          <span
            className={`tabular-nums min-w-[1.25rem] text-center rounded-md px-1.5 py-0.5 text-xs font-black ${
              filtroEstado === 'sin_stock'
                ? 'bg-amber-950/15 text-amber-950'
                : 'bg-white/80 text-amber-950'
            }`}
          >
            {sinStock}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setFiltroEstado('standby')}
          className={`px-4 py-2 text-sm font-semibold rounded-lg transition ${
            filtroEstado === 'standby'
              ? 'bg-violet-500 text-white ring-2 ring-violet-300/80'
              : standby > 0
                ? 'bg-violet-100 text-violet-950 border border-violet-300 hover:bg-violet-200'
                : 'bg-slate-200 text-slate-700 hover:bg-slate-300'
          }`}
        >
          Standby{' '}
          <span className="tabular-nums font-bold">({standby})</span>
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
          Inactivos{' '}
          <span className="tabular-nums font-bold">({inactivos})</span>
        </button>
      </div>

      <div className="mb-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-3">
          <div className="flex-1 min-w-0">
            <label htmlFor="buscar-productos" className="sr-only">
              Buscar por nombre de producto o categoría
            </label>
            <input
              id="buscar-productos"
              type="text"
              value={buscarInput}
              onChange={(e) => setBuscarInput(e.target.value)}
              placeholder="Buscar producto o categoría…"
              className="mym-input"
            />
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => setFiltrosAvanzadosAbiertos((v) => !v)}
              className={`relative inline-flex items-center justify-center rounded-xl border px-4 py-2.5 text-sm font-semibold transition-all duration-200 ${
                filtrosAvanzadosAbiertos || hayFiltrosAvanzadosActivos
                  ? 'border-brand-yellow bg-brand-yellow/20 text-brand-dark shadow-sm ring-1 ring-brand-yellow/30'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-brand-light hover:border-slate-300'
              }`}
              aria-expanded={filtrosAvanzadosAbiertos}
              aria-controls="panel-filtros-avanzados-productos"
            >
              Filtrar
              {hayFiltrosAvanzadosActivos && !filtrosAvanzadosAbiertos && (
                <span
                  className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full bg-brand-yellow ring-2 ring-white"
                  title="Hay filtros avanzados activos"
                />
              )}
            </button>
          </div>
        </div>

        {filtrosAvanzadosAbiertos && (
          <div
            id="panel-filtros-avanzados-productos"
            className="mt-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm shadow-brand-dark/5 ring-1 ring-slate-100/80"
          >
            <p className="text-xs font-medium text-slate-600 mb-3">
              Precio, categoría y marca (el texto de búsqueda sigue activo arriba)
            </p>
            <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
              <div className="w-full sm:w-36">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Precio desde ($)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={precioMin}
                  onChange={(e) =>
                    setPrecioMin(sanitizarDecimalPositivo(e.target.value))
                  }
                  placeholder="Mín."
                  className="mym-input"
                />
              </div>
              <div className="w-full sm:w-36">
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Precio hasta ($)
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  value={precioMax}
                  onChange={(e) =>
                    setPrecioMax(sanitizarDecimalPositivo(e.target.value))
                  }
                  placeholder="Máx."
                  className="mym-input"
                />
              </div>
              <div className="w-full sm:min-w-[180px] sm:max-w-xs sm:flex-1">
                <label
                  htmlFor="filtro-productos-categoria"
                  className="block text-[11px] font-medium text-slate-500 mb-1"
                >
                  Categoría{' '}
                  <span className="font-normal text-slate-400">(buscar)</span>
                </label>
                <SelectCategoriaConBusqueda
                  id="filtro-productos-categoria"
                  categorias={categorias}
                  value={idCategoriaFiltro}
                  onValueChange={(id) => setIdCategoriaFiltro(id)}
                  allowEmptyOption
                  emptyOptionLabel="Todas las categorías"
                  placeholder="Buscar categoría…"
                />
              </div>
              <div className="w-full sm:min-w-[160px] sm:max-w-xs sm:flex-1">
                <label
                  htmlFor="filtro-productos-marca"
                  className="block text-[11px] font-medium text-slate-500 mb-1"
                >
                  Marca <span className="font-normal text-slate-400">(buscar)</span>
                </label>
                <SelectMarcaConBusqueda
                  id="filtro-productos-marca"
                  marcas={marcas}
                  value={idMarcaFiltro}
                  onValueChange={(id) => setIdMarcaFiltro(id)}
                  allowEmptyOption
                  emptyOptionLabel="Todas las marcas"
                  placeholder="Buscar marca…"
                />
              </div>
              <button
                type="button"
                onClick={limpiarFiltrosBusqueda}
                className="rounded-xl border border-slate-200 bg-brand-light px-4 py-2.5 text-sm font-medium text-brand-dark transition-all duration-200 hover:brightness-95"
              >
                Limpiar filtros
              </button>
            </div>
          </div>
        )}
      </div>

      {avisoPortalSinStock && avisoPortalSinStock.length > 0 && (
        <div
          className="mb-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-3 text-sm text-amber-950 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
          role="status"
        >
          <div>
            <p className="font-semibold">Productos que quedaron sin inventario</p>
            <p className="text-xs mt-1 text-amber-900/90">
              {avisoPortalSinStock
                .map((p) => p.nombre_producto || `ID ${p.id_producto}`)
                .join(', ')}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setFiltroEstado('sin_stock');
                setAvisoPortalSinStock(null);
              }}
              className="rounded-lg bg-amber-600 text-white px-3 py-1.5 text-xs font-semibold hover:bg-amber-700"
            >
              Ver tabla Sin stock
            </button>
            <button
              type="button"
              onClick={() => setAvisoPortalSinStock(null)}
              className="rounded-lg border border-amber-400 px-3 py-1.5 text-xs font-medium text-amber-900 hover:bg-amber-100"
            >
              Cerrar aviso
            </button>
          </div>
        </div>
      )}

      {error && (
        <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </div>
      )}

      {selectedProducts.length >= 2 && (
        <div
          className="mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-brand-yellow/40 bg-brand-yellow/10 px-3 py-2.5 text-sm"
          role="region"
          aria-label="Acciones para la selección múltiple"
        >
          <span className="font-semibold text-brand-dark tabular-nums">
            {selectedProducts.length} seleccionados
          </span>
          <span className="hidden sm:inline text-slate-500">·</span>
          <button
            type="button"
            onClick={startBulkEditFromToolbar}
            className="rounded-lg bg-brand-dark px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-900"
          >
            Editar uno a uno
          </button>
          {(filtroEstado === 'activo' || filtroEstado === 'sin_stock') && (
            <button
              type="button"
              onClick={handleBulkDelete}
              className="rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
            >
              Eliminar todos
            </button>
          )}
          {filtroEstado === 'inactivo' && (
            <button
              type="button"
              onClick={handleBulkReactivate}
              className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50"
            >
              Reactivar todos
            </button>
          )}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm ring-1 ring-slate-100/80">
      <div className="mym-table-wrap rounded-none border-0 shadow-none ring-0">
        <table className="mym-table w-full min-w-0">
          <thead className="mym-thead-brand text-left uppercase tracking-wide">
            <tr>
              <th className="w-8 whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={selectedProducts.length === productos.length && productos.length > 0}
                  onChange={handleSelectAll}
                  className="mym-checkbox"
                  aria-label="Seleccionar todos los productos"
                />
              </th>
              <th className="whitespace-nowrap">Img</th>
              <th className="whitespace-nowrap tabular-nums">ID</th>
              <th className="min-w-[7rem]">Nombre</th>
              <th className="min-w-[6rem] max-w-[8rem]">Descripción</th>
              <th className="min-w-[5rem]">Cat.</th>
              <th className="min-w-[4rem]">Marca</th>
              <th className="min-w-[5.5rem] whitespace-nowrap">Precio</th>
              <th className="whitespace-nowrap">Stk</th>
              <th className="whitespace-nowrap">Mín</th>
              <th className="min-w-[4.5rem]">Estado</th>
              {showAccionesColumn && (
                <th className="min-w-[5rem]">Acciones</th>
              )}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td
                  className="px-4 py-4 text-center text-slate-500"
                  colSpan={tableColSpan}
                >
                  Cargando productos...
                </td>
              </tr>
            ) : productos.length === 0 ? (
              <tr>
                <td
                  className="px-4 py-4 text-center text-slate-500"
                  colSpan={tableColSpan}
                >
                  No hay productos{' '}
                  {filtroEstado === 'activo'
                    ? 'activos'
                    : filtroEstado === 'sin_stock'
                      ? 'sin stock'
                      : filtroEstado === 'standby'
                        ? 'en standby'
                        : 'inactivos'}{' '}
                  registrados.
                </td>
              </tr>
            ) : (
              productos.map((p) => {
                const nivelStock =
                  p.estado === 'inactivo'
                    ? null
                    : nivelVisualStock(p.stock_actual, p.stock_minimo);
                return (
                <tr key={p.id_producto}>
                  <td className="align-middle">
                    <input
                      type="checkbox"
                      checked={selectedProducts.includes(p.id_producto)}
                      onChange={() => handleSelectProduct(p.id_producto)}
                      className="mym-checkbox"
                      aria-label={`Seleccionar ${p.nombre_producto || 'producto'}`}
                    />
                  </td>
                  <td className="align-middle">
                    {p.imagen ? (
                      <img
                        src={p.imagen}
                        alt={p.nombre_producto}
                        className="h-7 w-7 rounded object-cover border border-slate-200 bg-slate-100 cursor-pointer"
                        onClick={() => setImageModal(p.imagen)}
                      />
                    ) : (
                      <div className="h-7 w-7 rounded border border-dashed border-slate-200 bg-slate-50 text-[8px] leading-tight flex items-center justify-center text-slate-400">
                        —
                      </div>
                    )}
                  </td>
                  <td className="tabular-nums text-slate-600 whitespace-nowrap text-xs align-middle">
                    {p.id_producto}
                  </td>
                  <td className="min-w-0 max-w-[9rem] sm:max-w-[11rem] lg:max-w-[14rem] text-slate-900" title={p.nombre_producto}>
                    <span className="block truncate">{p.nombre_producto}</span>
                  </td>
                  <td className="min-w-0 max-w-[8rem] text-slate-700 align-middle py-1.5">
                    {(() => {
                      const v = vistaPreviaDescripcion(p.descripcion);
                      if (v.corto === '——') {
                        return <span className="text-slate-400 text-xs">—</span>;
                      }
                      if (!v.tieneMas) {
                        return (
                          <span className="block text-xs leading-snug break-words text-slate-700 line-clamp-2">
                            {v.corto}
                          </span>
                        );
                      }
                      return (
                        <div
                          role="button"
                          tabIndex={0}
                          title="Clic para ver la descripción completa"
                          className="w-full cursor-pointer text-left text-xs leading-snug text-slate-700 break-words line-clamp-2 rounded-md px-1 py-0.5 transition-colors hover:bg-slate-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-yellow/50"
                          onClick={() =>
                            setDescripcionModal({
                              titulo: p.nombre_producto || 'Descripción del producto',
                              texto: v.completo
                            })
                          }
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              setDescripcionModal({
                                titulo: p.nombre_producto || 'Descripción del producto',
                                texto: v.completo
                              });
                            }
                          }}
                        >
                          {v.corto}
                        </div>
                      );
                    })()}
                  </td>
                  <td
                    className="min-w-0 max-w-[5.5rem] sm:max-w-[7rem] text-slate-700"
                    title={nombreCategoriaProducto(p)}
                  >
                    <span className="block truncate">{nombreCategoriaProducto(p)}</span>
                  </td>
                  <td
                    className="min-w-0 max-w-[4.5rem] sm:max-w-[6rem] text-slate-700"
                    title={p.nombre_marca || ''}
                  >
                    <span className="block truncate">{p.nombre_marca || '—'}</span>
                  </td>
                  <td className="min-w-[5.5rem] whitespace-nowrap tabular-nums text-slate-900">
                    <MoneyAligned value={p.precio_producto_venta} />
                  </td>
                  <td className="align-middle whitespace-nowrap">
                    <span
                      className={clasesCeldaStock(
                        p.stock_actual,
                        p.stock_minimo,
                        p.estado
                      )}
                    >
                      {p.stock_actual}
                    </span>
                  </td>
                  <td className="tabular-nums text-slate-700 whitespace-nowrap">{p.stock_minimo}</td>
                  <td className="min-w-0 max-w-[5.5rem]">
                    <span
                      className={`inline-block max-w-full truncate rounded-full border px-1.5 py-0.5 text-[10px] font-semibold leading-tight ${
                        p.estado === 'standby'
                          ? 'bg-violet-100 text-violet-900 border-violet-300'
                          : p.estado === 'inactivo'
                            ? 'bg-slate-100 text-slate-600 border-slate-200'
                            : p.estado === 'sin_stock' || nivelStock === 'agotado'
                              ? 'bg-rose-100 text-rose-900 border-rose-200'
                              : nivelStock === 'bajo_minimo'
                                ? 'bg-red-50 text-red-800 border-red-200'
                                : nivelStock === 'en_minimo'
                                  ? 'bg-amber-50 text-amber-900 border-amber-300'
                                  : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {p.estado === 'standby'
                        ? 'Standby'
                        : p.estado === 'inactivo'
                          ? 'Inactivo'
                          : p.estado === 'sin_stock' || nivelStock === 'agotado'
                            ? 'Sin stock'
                            : nivelStock === 'bajo_minimo'
                              ? 'Stock bajo'
                              : nivelStock === 'en_minimo'
                                ? 'En mínimo'
                                : 'Disponible'}
                    </span>
                  </td>
                  {showAccionesColumn && (
                    <td className="min-w-[5rem] max-w-[6.5rem] align-top">
                      {filtroEstado === 'standby' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setIdActivarStandby(p.id_producto);
                            setModalActivarStandby(true);
                          }}
                          className="rounded-lg bg-brand-yellow px-2.5 py-1.5 text-[11px] font-semibold text-brand-dark hover:bg-yellow-400 shadow-sm whitespace-nowrap"
                        >
                          Activar producto
                        </button>
                      ) : (
                        selectedProducts.includes(p.id_producto) && (
                          <div className="flex flex-col gap-0.5 text-[11px] leading-tight">
                            {filtroEstado === 'activo' ||
                            filtroEstado === 'sin_stock' ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleEdit(p)}
                                  className="text-left text-blue-600 hover:text-blue-800 hover:underline"
                                >
                                  Editar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDelete(p.id_producto)}
                                  className="text-left text-red-600 hover:text-red-800 hover:underline"
                                >
                                  Eliminar
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  handleBulkReactivateSingle(p.id_producto)
                                }
                                className="text-left text-emerald-700 hover:text-emerald-900 hover:underline"
                              >
                                Reactivar
                              </button>
                            )}
                          </div>
                        )
                      )}
                    </td>
                  )}
                </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {totalLista > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
          <span>
            Total con filtros: <strong className="tabular-nums">{totalLista}</strong>
            {totalPages > 1 && (
              <>
                {' '}
                · Mostrando página <strong className="tabular-nums">{page}</strong> de{' '}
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
        <div
          className="fixed inset-0 z-20 overflow-y-auto bg-brand-dark/40 backdrop-blur-sm"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeProductoModal();
          }}
        >
          <div className="flex min-h-full w-full justify-center px-4 py-6 sm:py-10">
            <div
              className="my-auto flex w-full max-w-lg max-h-[min(100dvh-2rem,56rem)] flex-col overflow-hidden rounded-xl bg-white shadow-lg"
              role="dialog"
              aria-modal="true"
              aria-labelledby="producto-modal-titulo"
              onMouseDown={(e) => e.stopPropagation()}
            >
            <div className="mym-dialog-header flex shrink-0 items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
              <MymModalHeaderTitle
                title={editing ? 'Editar Producto' : 'Nuevo Producto'}
                titleId="producto-modal-titulo"
              />
              <button
                type="button"
                onClick={closeProductoModal}
                className="btn-modal-close-x"
                aria-label="Cerrar"
              >
                ×
              </button>
            </div>
            <form
              onSubmit={handleSubmit}
              className="flex min-h-0 flex-1 flex-col overflow-hidden"
            >
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-y-contain px-4 py-3 space-y-3 text-sm">
              {modalError && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {modalError}
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    URL imagen
                  </label>
                  <input
                    name="imagen"
                    value={form.imagen}
                    onChange={handleChange}
                    placeholder="https://..."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Archivo imagen
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        archivo: e.target.files?.[0] || null
                      }))
                    }
                    className="block w-full text-xs text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-brand-yellow file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-brand-dark hover:file:bg-yellow-400"
                  />
                  <VistaPreviaImagenArchivo archivo={form.archivo} />
                </div>
              </div>

              {editing && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  ID en el sistema:{' '}
                  <span className="font-mono font-semibold text-slate-800">
                    {editing.id_producto}
                  </span>
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Nombre del Producto *
                </label>
                <input
                  name="nombre_producto"
                  value={form.nombre_producto}
                  onChange={handleChange}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Descripción
                </label>
                <textarea
                  name="descripcion"
                  value={form.descripcion}
                  onChange={handleChange}
                  rows={4}
                  placeholder="Detalle del producto; en la tabla solo se muestra un fragmento."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60 resize-y min-h-[4.5rem]"
                />
              </div>

              <div>
                <label
                  htmlFor="producto-modal-id-categoria"
                  className="block text-xs font-medium text-slate-600 mb-1"
                >
                  Categoría *
                </label>
                <div className="flex gap-2 items-center">
                  <div className="flex-1 min-w-0">
                    <SelectCategoriaConBusqueda
                      id="producto-modal-id-categoria"
                      categorias={categorias}
                      value={form.id_categoria}
                      onValueChange={(id) =>
                        setForm((prev) => ({ ...prev, id_categoria: id }))
                      }
                      required
                      placeholder="Buscar…"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setModalNuevaCategoria(true)}
                    className="shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                  >
                    Nueva categoría
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="producto-modal-id-marca"
                  className="block text-xs font-medium text-slate-600 mb-1"
                >
                  Marca *
                </label>
                <div className="flex gap-2 items-center">
                  <div className="flex-1 min-w-0">
                    <SelectMarcaConBusqueda
                      id="producto-modal-id-marca"
                      marcas={marcas}
                      value={form.id_marca}
                      onValueChange={(id) =>
                        setForm((prev) => ({ ...prev, id_marca: id }))
                      }
                      required
                      placeholder="Buscar…"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setModalNuevaMarca(true)}
                    className="shrink-0 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                  >
                    Nueva marca
                  </button>
                </div>
              </div>

              <div className="rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2.5 space-y-2">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-0.5">
                      Costo
                    </label>
                    <div className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 tabular-nums">
                      {costoCompraEdicion > 0
                        ? formatCOP(costoCompraEdicion)
                        : '—'}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-0.5">
                      Ganancia
                    </label>
                    <div className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 tabular-nums">
                      {costoCompraEdicion > 0 &&
                      form.precio_producto_venta !== '' &&
                      Number.isFinite(Number(form.precio_producto_venta))
                        ? formatCOP(
                            Number(form.precio_producto_venta) -
                              costoCompraEdicion
                          )
                        : '—'}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Precio venta *
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      name="precio_producto_venta"
                      value={form.precio_producto_venta}
                      onChange={handleChange}
                      placeholder="0"
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">
                      Margen sobre costo (%)
                      {costoCompraEdicion <= 0 && (
                        <span className="font-normal text-slate-400">
                          {' '}
                          (activo tras una compra)
                        </span>
                      )}
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      name="margen_pct"
                      value={form.margen_pct}
                      onChange={handleChange}
                      placeholder={costoCompraEdicion > 0 ? '30' : '—'}
                      disabled={costoCompraEdicion <= 0}
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60 disabled:bg-slate-100 disabled:text-slate-400"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Stock *
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    name="stock_actual"
                    value={form.stock_actual}
                    onChange={handleChange}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Stock Mínimo *
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    name="stock_minimo"
                    value={form.stock_minimo}
                    onChange={handleChange}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Estado *
                </label>
                <select
                  name="estado"
                  value={form.estado}
                  onChange={handleChange}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
                  required
                >
                  <option value="activo">Activo</option>
                  {editing && editing.estado === 'sin_stock' && (
                    <option value="sin_stock">Sin stock</option>
                  )}
                  <option value="inactivo">Inactivo</option>
                </select>
              </div>

            </div>
              <div className="flex shrink-0 justify-end gap-2 border-t border-slate-200 bg-white px-4 py-3">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="btn-modal-dismiss-xs"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-brand-yellow text-brand-dark px-4 py-2 text-xs font-semibold shadow-sm hover:bg-yellow-400 transition"
                  disabled={loading}
                >
                  {loading ? 'Guardando...' : editing ? 'Actualizar' : 'Crear'}
                </button>
              </div>
            </form>
            </div>
          </div>
        </div>
      )}

      <NuevoProductoModal
        key={idActivarStandby ?? 'activar-standby'}
        open={modalActivarStandby}
        productoId={idActivarStandby}
        title="Activar producto (completar ficha)"
        onClose={() => {
          setModalActivarStandby(false);
          setIdActivarStandby(null);
        }}
        onSuccess={() => {
          setModalActivarStandby(false);
          setIdActivarStandby(null);
          void cargarProductos();
        }}
      />

      <ImportarProductosModal
        open={modalImportar}
        onClose={() => setModalImportar(false)}
        onExito={() => {
          void cargarProductos();
        }}
      />

      <NuevaCategoriaRapidaModal
        open={modalNuevaCategoria}
        onClose={() => setModalNuevaCategoria(false)}
        onCreada={async (id) => {
          await cargarCategorias();
          setForm((prev) => ({ ...prev, id_categoria: id }));
        }}
      />
      <NuevaMarcaRapidaModal
        open={modalNuevaMarca}
        onClose={() => setModalNuevaMarca(false)}
        onCreada={async (id) => {
          await cargarMarcas();
          setForm((prev) => ({ ...prev, id_marca: id }));
        }}
      />

      {descripcionModal && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center bg-brand-dark/45 backdrop-blur-sm p-4"
          onClick={() => setDescripcionModal(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="desc-modal-titulo"
        >
          <div
            className="relative w-full max-w-xl max-h-[min(85vh,32rem)] rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200/80 flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mym-dialog-header flex shrink-0 items-start justify-between gap-4 border-b border-slate-100 bg-gradient-to-r from-slate-50 to-white px-5 py-3">
              <MymModalHeaderTitle
                title={descripcionModal.titulo}
                subtitle="Descripción del producto"
                titleId="desc-modal-titulo"
              />
              <button
                type="button"
                onClick={() => setDescripcionModal(null)}
                className="btn-modal-close-x shrink-0"
                aria-label="Cerrar"
              >
                ×
              </button>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
              <div className="rounded-xl border border-slate-100 bg-slate-50/60 px-4 py-3 text-sm text-slate-800 whitespace-pre-wrap break-words leading-relaxed">
                {descripcionModal.texto}
              </div>
            </div>
          </div>
        </div>
      )}

      {imageModal && (
        <div
          className="fixed inset-0 z-30 flex items-center justify-center bg-brand-dark/40 backdrop-blur-sm p-6"
          onClick={() => setImageModal(null)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="imagen-modal-titulo"
        >
          <div
            className="relative max-w-lg w-full rounded-xl bg-white p-3 shadow-2xl ring-1 ring-black/10"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mym-dialog-header flex items-start justify-between gap-3 pb-2 border-b border-slate-200">
              <MymModalHeaderTitle
                title="Vista previa de imagen"
                titleId="imagen-modal-titulo"
              />
              <button
                type="button"
                onClick={() => setImageModal(null)}
                className="btn-modal-close-floating"
                aria-label="Cerrar"
              >
                ×
              </button>
            </div>
            <div className="flex max-h-[min(55vh,420px)] w-full items-center justify-center overflow-hidden rounded-lg bg-slate-50">
              <img
                src={imageModal}
                alt="Vista previa del producto"
                className="max-h-[min(55vh,420px)] w-auto max-w-full object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

