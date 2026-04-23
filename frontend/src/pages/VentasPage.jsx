import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { getStoredToken, useAuth } from '../context/AuthContext.jsx';
import { formatCOP } from '../utils/currency.js';
import { MoneyAligned } from '../components/MoneyAligned.jsx';
import {
  esCorreoConDominioValido,
  esDocumentoPorTipo,
  esSoloLetrasNombre,
  soloDigitos
} from '../utils/validacionesColombia.js';
import { CIUDADES_COLOMBIA } from '../utils/ciudadesColombia.js';
import { GarantiasModal } from '../components/GarantiasModal.jsx';
import { MYM_PAGE_SIZE } from '../constants/paginacion.js';
import { STORAGE_CARRITO_PARA_VENTA } from '../constants/ventaDesdeCatalogo.js';

const PASOS = [
  { id: 1, titulo: 'Cliente', desc: 'Quién compra (nuevo o existente)' },
  { id: 2, titulo: 'Productos', desc: 'Agrega ítems al carrito' },
  { id: 3, titulo: 'Pago y confirmar', desc: 'Método de pago y total' }
];

const ventaFormInicial = {
  id_cliente: '',
  metodo_pago: 'efectivo',
  productos: []
};

const nuevoClienteInicial = {
  nombre_cliente: '',
  apellido_cliente: '',
  tipo_documento: 'CC',
  numero_documento: '',
  telefono: '',
  correo: '',
  direccion: '',
  ciudad: ''
};

function nombreCompletoCliente(c) {
  if (!c) return '';
  const n = [c.nombre_cliente, c.apellido_cliente].filter(Boolean).join(' ');
  return n || `Cliente #${c.id_cliente}`;
}

function redondearPrecioVenta(n) {
  return Math.round(Number(n) * 100) / 100;
}

/** precio_lista del catálogo y descuento 0–100 → precio unitario cobrado */
function precioUnitarioConDescuentoVenta(precioLista, descuentoPct) {
  const lista = Number(precioLista) || 0;
  const d = Math.min(100, Math.max(0, Number(descuentoPct) || 0));
  return redondearPrecioVenta(lista * (1 - d / 100));
}

/** Precio de lista antes del dto., estimado desde lo cobrado y el % guardado en la venta */
function precioListaEstimadoDesdeLineaVenta(precioUnitFinal, descuentoPct) {
  const pu = Number(precioUnitFinal) || 0;
  const d = Math.min(100, Math.max(0, Number(descuentoPct) || 0));
  if (d <= 0) return pu;
  if (d >= 100) return pu;
  return redondearPrecioVenta(pu / (1 - d / 100));
}

function CantidadCarritoVenta({ cantidad, onActualizar }) {
  const [texto, setTexto] = useState(String(cantidad));
  useEffect(() => {
    setTexto(String(cantidad));
  }, [cantidad]);

  const confirmar = () => {
    const raw = String(texto).replace(/\D/g, '');
    if (raw === '') {
      setTexto(String(cantidad));
      return;
    }
    const n = parseInt(raw, 10);
    if (!Number.isFinite(n)) {
      setTexto(String(cantidad));
      return;
    }
    onActualizar(n);
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label="Cantidad"
      title="Clic y escribe la cantidad, o use + y −"
      className="w-11 min-w-[2.75rem] max-w-[4.5rem] text-center font-semibold tabular-nums bg-white border border-slate-200 rounded-lg py-1 px-1 text-sm hover:border-slate-300 focus:outline-none focus:ring-2 focus:ring-brand-yellow/50 focus:border-brand-yellow"
      value={texto}
      onChange={(e) => setTexto(soloDigitos(e.target.value))}
      onBlur={confirmar}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          e.currentTarget.blur();
        }
        if (e.key === 'Escape') {
          setTexto(String(cantidad));
          e.currentTarget.blur();
        }
      }}
    />
  );
}

function claseBadgeEstadoVenta(estado) {
  const e = String(estado || '').toLowerCase();
  if (e === 'pendiente') return 'bg-amber-100 text-amber-900';
  if (e === 'pagado') return 'bg-emerald-100 text-emerald-800';
  if (e === 'entregado') return 'bg-teal-100 text-teal-900';
  if (e === 'cancelado') return 'bg-rose-100 text-rose-800';
  return 'bg-slate-100 text-slate-700';
}

function CeldaAccionesEstadoVenta({ venta, onCambiarEstado }) {
  const ev = String(venta.estado || '');
  const evLower = ev.toLowerCase();
  if (evLower === 'entregado') {
    return (
      <span
        className="text-xs text-slate-500"
        title="Estado reservado para integración; no se edita desde aquí."
      >
        —
      </span>
    );
  }
  const valorSelect =
    evLower === 'pendiente'
      ? 'Pendiente'
      : evLower === 'pagado'
        ? 'Pagado'
        : evLower === 'cancelado'
          ? 'Cancelado'
          : 'Pendiente';
  const bloqueado = evLower === 'pagado' || evLower === 'cancelado';
  if (bloqueado) {
    return null;
  }
  return (
    <select
      value={valorSelect}
      onChange={(e) => onCambiarEstado(venta.id_venta, e.target.value)}
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      className="px-2 py-1 border rounded text-xs max-w-[11rem] border-slate-300 focus:outline-none focus:ring-1 focus:ring-brand-yellow"
    >
      <option value="Pendiente">Pendiente</option>
      <option value="Pagado">Pagado</option>
      <option value="Cancelado">Cancelado</option>
    </select>
  );
}

export function VentasPage() {
  const { user } = useAuth();
  const [ventas, setVentas] = useState([]);
  const [clientes, setClientes] = useState([]);
  const [productos, setProductos] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('todos');
  const [buscarVentas, setBuscarVentas] = useState('');
  const [buscarVentasDebounced, setBuscarVentasDebounced] = useState('');
  const [fechaDesdeVentas, setFechaDesdeVentas] = useState('');
  const [fechaHastaVentas, setFechaHastaVentas] = useState('');
  const [filtroMetodoPagoVentas, setFiltroMetodoPagoVentas] = useState('');
  const [conteosVentas, setConteosVentas] = useState({
    todos: 0,
    pendiente: 0,
    pagado: 0,
    cancelado: 0,
    entregado: 0
  });
  const [cargandoListaVentas, setCargandoListaVentas] = useState(false);
  const [pageVentas, setPageVentas] = useState(1);
  const [totalVentasLista, setTotalVentasLista] = useState(0);
  const [totalPagesVentas, setTotalPagesVentas] = useState(1);
  const [showModal, setShowModal] = useState(false);
  const [paso, setPaso] = useState(1);
  const [ventaForm, setVentaForm] = useState(ventaFormInicial);
  const [modalError, setModalError] = useState('');
  const [buscarProducto, setBuscarProducto] = useState('');
  const [mostrarRegistroCliente, setMostrarRegistroCliente] = useState(false);
  const [nuevoCliente, setNuevoCliente] = useState(nuevoClienteInicial);
  const [guardandoCliente, setGuardandoCliente] = useState(false);
  const [buscarCliente, setBuscarCliente] = useState('');
  const [categoriasCatalogo, setCategoriasCatalogo] = useState([]);
  const [marcasCatalogo, setMarcasCatalogo] = useState([]);
  const [filtroIdCategoriaVenta, setFiltroIdCategoriaVenta] = useState('');
  const [filtroIdMarcaVenta, setFiltroIdMarcaVenta] = useState('');
  const [avisoProductosSinStock, setAvisoProductosSinStock] = useState('');
  const [facturasPorVenta, setFacturasPorVenta] = useState(() => new Map());
  const [facturandoId, setFacturandoId] = useState(null);
  const [detalleVenta, setDetalleVenta] = useState(null);
  const [loadingDetalleVenta, setLoadingDetalleVenta] = useState(false);
  /** Al elegir una fila se muestra la columna Acciones solo para esa venta. */
  const [idVentaSeleccionadaLista, setIdVentaSeleccionadaLista] =
    useState(null);
  const [showGarantiasModal, setShowGarantiasModal] = useState(false);
  const [garantiaPrefDetalle, setGarantiaPrefDetalle] = useState(null);

  /** Importación única del carrito del Catálogo completo → modal Nueva venta */
  const importCarritoCatalogoHechoRef = useRef(false);

  const cargarIndiceFacturas = useCallback(async () => {
    const m = new Map();
    const limit = 100;
    try {
      for (let page = 1; page <= 50; page += 1) {
        const res = await fetch(`/api/facturas?limit=${limit}&page=${page}`);
        if (!res.ok) break;
        const data = await res.json();
        const list = data.data || [];
        for (const f of list) {
          m.set(Number(f.id_venta), f);
        }
        if (list.length < limit) break;
      }
      setFacturasPorVenta(new Map(m));
    } catch {
      /* silencioso */
    }
  }, []);

  useEffect(() => {
    void cargarIndiceFacturas();
  }, [ventas, cargarIndiceFacturas]);

  useEffect(() => {
    if (!avisoProductosSinStock) return undefined;
    const t = setTimeout(() => setAvisoProductosSinStock(''), 14000);
    return () => clearTimeout(t);
  }, [avisoProductosSinStock]);

  useEffect(() => {
    const t = setTimeout(() => setBuscarVentasDebounced(buscarVentas), 400);
    return () => clearTimeout(t);
  }, [buscarVentas]);

  useEffect(() => {
    if (idVentaSeleccionadaLista == null) return;
    const existe = ventas.some(
      (v) => Number(v.id_venta) === Number(idVentaSeleccionadaLista)
    );
    if (!existe) setIdVentaSeleccionadaLista(null);
  }, [ventas, idVentaSeleccionadaLista]);

  const cargarVentas = useCallback(async () => {
    try {
      setCargandoListaVentas(true);
      const params = new URLSearchParams({
        limit: String(MYM_PAGE_SIZE),
        page: String(pageVentas)
      });
      if (filtroEstado !== 'todos') {
        const mapEstado = {
          pendiente: 'Pendiente',
          pagado: 'Pagado',
          cancelado: 'Cancelado'
        };
        params.set('estado', mapEstado[filtroEstado] || 'Pendiente');
      }
      if (buscarVentasDebounced.trim()) {
        params.set('buscar', buscarVentasDebounced.trim());
      }
      if (fechaDesdeVentas) params.set('desde', fechaDesdeVentas);
      if (fechaHastaVentas) params.set('hasta', fechaHastaVentas);
      if (filtroMetodoPagoVentas) {
        params.set('metodo_pago', filtroMetodoPagoVentas);
      }
      const res = await fetch(`/api/ventas?${params}`);
      if (!res.ok) throw new Error('Error al cargar ventas');
      const data = await res.json();
      setVentas(data.data || data.ventas || []);
      setTotalVentasLista(Number(data.total) || 0);
      setTotalPagesVentas(Math.max(1, Number(data.totalPages) || 1));
      if (data.conteos && typeof data.conteos === 'object') {
        setConteosVentas({
          todos: Number(data.conteos.todos) || 0,
          pendiente: Number(data.conteos.pendiente) || 0,
          pagado: Number(data.conteos.pagado) || 0,
          cancelado: Number(data.conteos.cancelado) || 0,
          entregado: Number(data.conteos.entregado) || 0
        });
      }
    } catch (e) {
      setError('Error al cargar ventas');
    } finally {
      setCargandoListaVentas(false);
    }
  }, [
    pageVentas,
    filtroEstado,
    buscarVentasDebounced,
    fechaDesdeVentas,
    fechaHastaVentas,
    filtroMetodoPagoVentas
  ]);

  useEffect(() => {
    setPageVentas(1);
  }, [
    filtroEstado,
    buscarVentasDebounced,
    fechaDesdeVentas,
    fechaHastaVentas,
    filtroMetodoPagoVentas
  ]);

  const limpiarFiltrosVentas = () => {
    setFiltroEstado('todos');
    setBuscarVentas('');
    setBuscarVentasDebounced('');
    setFechaDesdeVentas('');
    setFechaHastaVentas('');
    setFiltroMetodoPagoVentas('');
  };

  const hayFiltrosVentasActivos =
    filtroEstado !== 'todos' ||
    Boolean(buscarVentasDebounced.trim()) ||
    Boolean(fechaDesdeVentas) ||
    Boolean(fechaHastaVentas) ||
    Boolean(filtroMetodoPagoVentas);

  const cargarClientes = useCallback(async () => {
    try {
      const res = await fetch('/api/clientes?estado=activo');
      if (!res.ok) throw new Error('Error al cargar clientes');
      const data = await res.json();
      setClientes(Array.isArray(data) ? data : data.data || []);
    } catch (e) {
      console.error('Error cargando clientes:', e);
    }
  }, []);

  const cargarProductos = useCallback(async () => {
    try {
      const res = await fetch(
        '/api/productos?estado=activo&limit=500&page=1'
      );
      if (!res.ok) throw new Error('Error al cargar productos');
      const data = await res.json();
      const lista = data.data || data.productos || [];
      setProductos(Array.isArray(lista) ? lista : []);
    } catch (e) {
      console.error('Error cargando productos:', e);
    }
  }, []);

  const cargarCategoriasMarcasVenta = useCallback(async () => {
    try {
      const [rCat, rMar] = await Promise.all([
        fetch('/api/categorias?estado=activo'),
        fetch('/api/marcas?estado=activo')
      ]);
      if (rCat.ok) {
        const d = await rCat.json();
        setCategoriasCatalogo(Array.isArray(d) ? d : []);
      }
      if (rMar.ok) {
        const d = await rMar.json();
        setMarcasCatalogo(Array.isArray(d) ? d : []);
      }
    } catch {
      /* silencioso */
    }
  }, []);

  useEffect(() => {
    cargarClientes();
    cargarProductos();
    cargarCategoriasMarcasVenta();
  }, [cargarClientes, cargarProductos, cargarCategoriasMarcasVenta]);

  useEffect(() => {
    void cargarVentas();
  }, [cargarVentas]);

  useEffect(() => {
    if (importCarritoCatalogoHechoRef.current) return;
    if (productos.length === 0) return;
    let raw;
    try {
      raw = sessionStorage.getItem(STORAGE_CARRITO_PARA_VENTA);
    } catch {
      return;
    }
    if (!raw) return;
    let data;
    try {
      data = JSON.parse(raw);
    } catch {
      sessionStorage.removeItem(STORAGE_CARRITO_PARA_VENTA);
      return;
    }
    const items = data?.items;
    if (!Array.isArray(items) || items.length === 0) {
      sessionStorage.removeItem(STORAGE_CARRITO_PARA_VENTA);
      return;
    }

    const lineas = [];
    for (const t of items) {
      const id = Number(t.id_producto);
      const prod = productos.find((p) => Number(p.id_producto) === id);
      if (!prod) continue;
      const stock = Number(prod.stock_actual) || 0;
      if (stock < 1) continue;
      const cant = Math.min(Math.max(1, Number(t.cantidad) || 1), stock);
      const precio = Number(prod.precio_producto_venta) || 0;
      lineas.push({
        id_producto: prod.id_producto,
        nombre: prod.nombre_producto,
        precio_lista: precio,
        descuento_pct: 0,
        precio_unitario: precio,
        cantidad: cant,
        subtotal: precio * cant,
        stock_max: stock,
        nombre_categoria: prod.nombre_categoria,
        nombre_marca: prod.nombre_marca,
        imagen: prod.imagen,
        garantia_dias: ''
      });
    }

    importCarritoCatalogoHechoRef.current = true;
    sessionStorage.removeItem(STORAGE_CARRITO_PARA_VENTA);

    const omitidos = items.length - lineas.length;
    setVentaForm({
      ...ventaFormInicial,
      productos: lineas
    });
    setPaso(1);
    setModalError(
      omitidos > 0
        ? `${omitidos} producto(s) no se pudieron cargar (sin stock o ya no están en inventario activo). Revise el carrito.`
        : ''
    );
    setBuscarProducto('');
    setMostrarRegistroCliente(false);
    setNuevoCliente(nuevoClienteInicial);
    setBuscarCliente('');
    setFiltroIdCategoriaVenta('');
    setFiltroIdMarcaVenta('');
    setShowModal(true);
  }, [productos]);

  const abrirModal = () => {
    setVentaForm(ventaFormInicial);
    setPaso(1);
    setModalError('');
    setBuscarProducto('');
    setMostrarRegistroCliente(false);
    setNuevoCliente(nuevoClienteInicial);
    setBuscarCliente('');
    setFiltroIdCategoriaVenta('');
    setFiltroIdMarcaVenta('');
    setShowModal(true);
  };

  const cerrarModal = () => {
    setShowModal(false);
    setModalError('');
    setPaso(1);
    setVentaForm(ventaFormInicial);
    setMostrarRegistroCliente(false);
    setBuscarCliente('');
    setFiltroIdCategoriaVenta('');
    setFiltroIdMarcaVenta('');
  };

  const limpiarFiltrosProductosVenta = () => {
    setBuscarProducto('');
    setFiltroIdCategoriaVenta('');
    setFiltroIdMarcaVenta('');
  };

  const hayFiltrosProductosActivos =
    Boolean(buscarProducto.trim()) ||
    Boolean(filtroIdCategoriaVenta) ||
    Boolean(filtroIdMarcaVenta);

  const calcularTotal = () =>
    ventaForm.productos.reduce(
      (s, p) => s + Number(p.precio_unitario) * Number(p.cantidad),
      0
    );

  const clienteSeleccionado = useMemo(
    () => clientes.find((c) => String(c.id_cliente) === String(ventaForm.id_cliente)),
    [clientes, ventaForm.id_cliente]
  );

  const clientesFiltrados = useMemo(() => {
    const q = buscarCliente.trim().toLowerCase();
    if (!q) return clientes;
    return clientes.filter((c) => {
      const nombre = nombreCompletoCliente(c).toLowerCase();
      const doc = `${c.tipo_documento || ''} ${c.numero_documento || ''}`.toLowerCase();
      const mail = (c.correo || '').toLowerCase();
      const tel = String(c.telefono || '').replace(/\D/g, '');
      const qDigits = q.replace(/\D/g, '');
      return (
        nombre.includes(q) ||
        doc.includes(q) ||
        mail.includes(q) ||
        (qDigits.length >= 3 && tel.includes(qDigits))
      );
    });
  }, [clientes, buscarCliente]);

  const productosFiltrados = useMemo(() => {
    let list = productos;
    if (filtroIdCategoriaVenta) {
      list = list.filter(
        (p) => String(p.id_categoria) === String(filtroIdCategoriaVenta)
      );
    }
    if (filtroIdMarcaVenta) {
      list = list.filter(
        (p) => String(p.id_marca) === String(filtroIdMarcaVenta)
      );
    }
    const q = buscarProducto.trim().toLowerCase();
    if (q) {
      list = list.filter((p) => {
        const n = (p.nombre_producto || '').toLowerCase();
        const cat = (p.nombre_categoria || '').toLowerCase();
        const mar = (p.nombre_marca || '').toLowerCase();
        return n.includes(q) || cat.includes(q) || mar.includes(q);
      });
    }
    return list;
  }, [
    productos,
    buscarProducto,
    filtroIdCategoriaVenta,
    filtroIdMarcaVenta
  ]);

  const registrarClienteRapido = async (e) => {
    e.preventDefault();
    setModalError('');
    setGuardandoCliente(true);
    try {
      if (!esSoloLetrasNombre(nuevoCliente.nombre_cliente)) {
        throw new Error('El nombre solo debe contener letras y espacios');
      }
      if (!esSoloLetrasNombre(nuevoCliente.apellido_cliente)) {
        throw new Error('El apellido solo debe contener letras y espacios');
      }
      if (!esDocumentoPorTipo(nuevoCliente.tipo_documento, nuevoCliente.numero_documento)) {
        throw new Error(
          nuevoCliente.tipo_documento === 'NIT'
            ? 'NIT: 10 dígitos'
            : 'Documento: entre 6 y 11 dígitos'
        );
      }
      if (nuevoCliente.correo.trim() && !esCorreoConDominioValido(nuevoCliente.correo)) {
        throw new Error(
          'El correo debe incluir @ y un dominio válido (ej. correo@empresa.com)'
        );
      }
      const tel = String(nuevoCliente.telefono).replace(/\D/g, '');
      if (tel && (tel.length < 7 || tel.length > 10)) {
        throw new Error('Teléfono: entre 7 y 10 dígitos (o déjelo vacío)');
      }
      if (!nuevoCliente.ciudad || !String(nuevoCliente.ciudad).trim()) {
        throw new Error('Seleccione la ciudad del cliente');
      }

      const body = {
        nombre_cliente: nuevoCliente.nombre_cliente.trim(),
        apellido_cliente: nuevoCliente.apellido_cliente.trim(),
        tipo_documento: nuevoCliente.tipo_documento,
        numero_documento: nuevoCliente.numero_documento.trim(),
        telefono: tel || null,
        correo: nuevoCliente.correo.trim() || null,
        direccion: nuevoCliente.direccion.trim() || null,
        ciudad: nuevoCliente.ciudad.trim()
      };

      const res = await fetch('/api/clientes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.mensaje || 'No se pudo registrar el cliente');
      }

      await cargarClientes();
      setVentaForm((prev) => ({
        ...prev,
        id_cliente: String(data.id_cliente)
      }));
      setMostrarRegistroCliente(false);
      setNuevoCliente(nuevoClienteInicial);
    } catch (err) {
      setModalError(err.message || 'Error al registrar cliente');
    } finally {
      setGuardandoCliente(false);
    }
  };

  const agregarProductoAVenta = (id_producto) => {
    const producto = productos.find((p) => p.id_producto === id_producto);
    if (!producto) return;

    const stock = Number(producto.stock_actual) || 0;
    const precio = Number(producto.precio_producto_venta) || 0;

    const existente = ventaForm.productos.find((p) => p.id_producto === id_producto);
    if (existente) {
      if (existente.cantidad >= stock) {
        setModalError(`Stock insuficiente para "${producto.nombre_producto}" (máx. ${stock}).`);
        return;
      }
      setModalError('');
      setVentaForm((prev) => ({
        ...prev,
        productos: prev.productos.map((p) =>
          p.id_producto === id_producto
            ? {
                ...p,
                precio_lista:
                  p.precio_lista ??
                  (Number(producto.precio_producto_venta) || 0),
                cantidad: p.cantidad + 1,
                subtotal: p.precio_unitario * (p.cantidad + 1)
              }
            : p
        )
      }));
    } else {
      if (stock < 1) {
        setModalError(`Sin stock disponible: ${producto.nombre_producto}`);
        return;
      }
      setModalError('');
      setVentaForm((prev) => ({
        ...prev,
        productos: [
          ...prev.productos,
          {
            id_producto,
            nombre: producto.nombre_producto,
            precio_lista: precio,
            descuento_pct: 0,
            precio_unitario: precio,
            cantidad: 1,
            subtotal: precio,
            stock_max: stock,
            nombre_categoria: producto.nombre_categoria,
            nombre_marca: producto.nombre_marca,
            imagen: producto.imagen,
            garantia_dias: ''
          }
        ]
      }));
    }
  };

  const actualizarCantidadProducto = (id_producto, cantidad) => {
    const linea = ventaForm.productos.find((p) => p.id_producto === id_producto);
    if (!linea) return;
    const max = linea.stock_max ?? 999999;
    const c = Math.max(0, Math.min(Number(cantidad), max));

    if (c <= 0) {
      setVentaForm((prev) => ({
        ...prev,
        productos: prev.productos.filter((p) => p.id_producto !== id_producto)
      }));
      return;
    }
    setVentaForm((prev) => ({
      ...prev,
      productos: prev.productos.map((p) =>
        p.id_producto === id_producto
          ? { ...p, cantidad: c, subtotal: p.precio_unitario * c }
          : p
      )
    }));
    setModalError('');
  };

  const actualizarDescuentoLineaVenta = (id_producto, valorPct) => {
    const raw = String(valorPct).replace(',', '.');
    let d = parseFloat(raw);
    if (!Number.isFinite(d)) d = 0;
    d = Math.min(100, Math.max(0, d));

    setVentaForm((prev) => {
      const linea = prev.productos.find((x) => x.id_producto === id_producto);
      if (!linea) return prev;
      const lista =
        Number(linea.precio_lista ?? linea.precio_unitario) || 0;
      const pu = precioUnitarioConDescuentoVenta(lista, d);
      if (pu <= 0) {
        Promise.resolve().then(() =>
          setModalError(
            'El descuento deja el precio en cero o negativo; reduce el porcentaje.'
          )
        );
        return prev;
      }
      Promise.resolve().then(() => setModalError(''));
      return {
        ...prev,
        productos: prev.productos.map((p) =>
          p.id_producto === id_producto
            ? {
                ...p,
                precio_lista: lista,
                descuento_pct: d,
                precio_unitario: pu,
                subtotal: pu * p.cantidad
              }
            : p
        )
      };
    });
  };

  const actualizarGarantiaLineaVenta = (id_producto, raw) => {
    const digits = String(raw).replace(/\D/g, '');
    let val = '';
    if (digits !== '') {
      const n = parseInt(digits, 10);
      if (Number.isFinite(n)) val = String(Math.min(3650, Math.max(0, n)));
    }
    setVentaForm((prev) => ({
      ...prev,
      productos: prev.productos.map((p) =>
        p.id_producto === id_producto ? { ...p, garantia_dias: val } : p
      )
    }));
  };

  const puedeAvanzarPaso1 = Boolean(ventaForm.id_cliente);
  const puedeAvanzarPaso2 = ventaForm.productos.length > 0;

  const siguientePaso = () => {
    setModalError('');
    if (paso === 1 && !puedeAvanzarPaso1) {
      setModalError('Selecciona un cliente o registra uno nuevo.');
      return;
    }
    if (paso === 2 && !puedeAvanzarPaso2) {
      setModalError('Agrega al menos un producto a la venta.');
      return;
    }
    setPaso((p) => Math.min(3, p + 1));
  };

  const pasoAnterior = () => {
    setModalError('');
    setPaso((p) => Math.max(1, p - 1));
  };

  const handleCreateVenta = async () => {
    if (!ventaForm.id_cliente || ventaForm.productos.length === 0) {
      setModalError('Completa cliente y productos antes de confirmar.');
      return;
    }
    if (!getStoredToken()) {
      setModalError('Debe iniciar sesión para registrar la venta.');
      return;
    }

    try {
      setLoading(true);
      setModalError('');
      const productosParaEnviar = ventaForm.productos.map((p) => {
        const base = {
          id_producto: p.id_producto,
          cantidad: p.cantidad,
          precio_unitario: Number(p.precio_unitario),
          descuento_pct: Number(p.descuento_pct) || 0
        };
        const gd = p.garantia_dias;
        if (gd !== '' && gd != null && Number(gd) > 0) {
          base.garantia_dias = Number(gd);
        }
        return base;
      });

      const metodoApi = {
        efectivo: 'Efectivo',
        tarjeta: 'Tarjeta',
        transferencia: 'Transferencia'
      }[ventaForm.metodo_pago] || ventaForm.metodo_pago;

      const t = getStoredToken();
      const res = await fetch('/api/ventas', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(t ? { Authorization: `Bearer ${t}` } : {})
        },
        body: JSON.stringify({
          id_cliente: Number(ventaForm.id_cliente),
          metodo_pago: metodoApi,
          productos: productosParaEnviar
        })
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.mensaje || data.detalle || 'Error al crear venta');
      }

      cerrarModal();
      await cargarVentas();
      await cargarProductos();
    } catch (e) {
      setModalError(e.message || 'Error al crear venta');
    } finally {
      setLoading(false);
    }
  };

  const handleEstadoChange = async (id_venta, nuevoEstado) => {
    try {
      const res = await fetch(`/api/ventas/${id_venta}/estado`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ estado: nuevoEstado })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.mensaje || data.error || 'Error al actualizar estado');
      }
      if (
        Array.isArray(data.productos_sin_stock) &&
        data.productos_sin_stock.length > 0
      ) {
        sessionStorage.setItem(
          'mym_aviso_sin_stock',
          JSON.stringify({
            items: data.productos_sin_stock,
            ts: Date.now()
          })
        );
        const nombres = data.productos_sin_stock
          .map((p) => p.nombre_producto)
          .filter(Boolean)
          .join(', ');
        setAvisoProductosSinStock(
          nombres
            ? `Quedaron sin stock: ${nombres}. Revisa en Productos → Sin stock.`
            : 'Hay productos que pasaron a Sin stock. Revisa la gestión de productos.'
        );
      }
      setError('');
      await cargarVentas();
      await cargarProductos();
      await cargarIndiceFacturas();
    } catch (e) {
      setError(e.message || 'Error al actualizar estado de la venta');
    }
  };

  const abrirFacturaPdf = async (idFactura) => {
    const t = getStoredToken();
    const res = await fetch(`/api/facturas/${idFactura}/pdf`, {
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
  };

  const handleFacturarVenta = async (id_venta) => {
    try {
      setFacturandoId(id_venta);
      setError('');
      const t = getStoredToken();
      const res = await fetch('/api/facturas', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(t ? { Authorization: `Bearer ${t}` } : {})
        },
        body: JSON.stringify({ id_venta })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.mensaje || 'No se pudo crear la factura');
      }
      await cargarIndiceFacturas();
      if (data.id_factura != null) {
        await abrirFacturaPdf(data.id_factura);
      }
    } catch (e) {
      setError(e.message || 'Error al facturar');
    } finally {
      setFacturandoId(null);
    }
  };

  const verDetalleVenta = async (idVenta) => {
    try {
      setLoadingDetalleVenta(true);
      setDetalleVenta(null);
      setError('');
      const t = getStoredToken();
      const res = await fetch(`/api/ventas/${idVenta}`, {
        headers: {
          Accept: 'application/json',
          ...(t ? { Authorization: `Bearer ${t}` } : {})
        }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.mensaje || 'No se pudo cargar el detalle de la venta');
      }
      setDetalleVenta(data);
    } catch (e) {
      setError(e.message || 'Error al cargar el detalle');
    } finally {
      setLoadingDetalleVenta(false);
    }
  };

  const totalLineasDetalleVenta = useMemo(() => {
    if (!detalleVenta?.detalle?.length) return 0;
    return detalleVenta.detalle.reduce(
      (s, l) => s + (Number(l.subtotal) || 0),
      0
    );
  }, [detalleVenta]);

  const onChangeNuevoCliente = (e) => {
    const { name, value } = e.target;
    if (name === 'numero_documento') {
      const max = nuevoCliente.tipo_documento === 'NIT' ? 10 : 11;
      setNuevoCliente((prev) => ({ ...prev, [name]: soloDigitos(value, max) }));
      return;
    }
    if (name === 'telefono') {
      setNuevoCliente((prev) => ({ ...prev, [name]: soloDigitos(value, 10) }));
      return;
    }
    if (name === 'nombre_cliente' || name === 'apellido_cliente') {
      const solo = value.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑüÜ\s'.-]/g, '');
      setNuevoCliente((prev) => ({ ...prev, [name]: solo }));
      return;
    }
    setNuevoCliente((prev) => ({ ...prev, [name]: value }));
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-3xl md:text-4xl lg:text-5xl font-semibold leading-normal pb-3 bg-gradient-to-r from-slate-900 via-brand-yellow to-slate-900 bg-[length:30%_100%] bg-clip-text text-transparent animate-shine">
          Ventas
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Ventas registradas.
          </p>
        </div>
        <button
          type="button"
          onClick={abrirModal}
          className="px-4 py-2 bg-brand-yellow text-brand-dark font-semibold rounded-lg hover:bg-yellow-400 transition-colors"
        >
          Nueva venta
        </button>
      </div>

      {avisoProductosSinStock && (
        <div
          className="mb-4 p-3 rounded-lg border border-amber-300 bg-amber-50 text-amber-950 text-sm flex justify-between gap-3 items-start"
          role="status"
        >
          <span>{avisoProductosSinStock}</span>
          <button
            type="button"
            onClick={() => setAvisoProductosSinStock('')}
            className="btn-modal-dismiss shrink-0 text-xs font-semibold"
          >
            Cerrar
          </button>
        </div>
      )}

      {error && (
        <div className="mb-4 p-3 bg-red-100 border border-red-300 text-red-700 rounded-lg">
          {error}
        </div>
      )}

      <div className="mb-4">
        <p className="text-xs font-medium text-slate-500 mb-2">
          Filtrar por estado
        </p>
        <div
          className="flex flex-wrap gap-2"
          role="group"
          aria-label="Filtrar ventas por estado"
        >
          <button
            type="button"
            onClick={() => setFiltroEstado('todos')}
            aria-pressed={filtroEstado === 'todos'}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-slate-400 ${
              filtroEstado === 'todos'
                ? 'bg-slate-800 text-white shadow-sm ring-2 ring-slate-700/40'
                : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50 hover:border-slate-400'
            }`}
          >
            <span>Todas las ventas</span>
            <span
              className={`tabular-nums min-w-[1.5rem] text-center rounded-md px-1.5 py-0.5 text-xs font-bold ${
                filtroEstado === 'todos'
                  ? 'bg-white/15 text-white'
                  : 'bg-slate-100 text-slate-800'
              }`}
            >
              {conteosVentas.todos}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setFiltroEstado('pagado')}
            aria-pressed={filtroEstado === 'pagado'}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-500 ${
              filtroEstado === 'pagado'
                ? 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-500/35'
                : 'bg-emerald-50/90 text-emerald-900 border border-emerald-200 hover:bg-emerald-100 hover:border-emerald-300'
            }`}
          >
            <span>Pagadas</span>
            <span
              className={`tabular-nums min-w-[1.5rem] text-center rounded-md px-1.5 py-0.5 text-xs font-bold ${
                filtroEstado === 'pagado'
                  ? 'bg-white/20 text-white'
                  : 'bg-emerald-200/80 text-emerald-950'
              }`}
            >
              {conteosVentas.pagado}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setFiltroEstado('pendiente')}
            aria-pressed={filtroEstado === 'pendiente'}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-amber-400 ${
              filtroEstado === 'pendiente'
                ? 'bg-brand-yellow text-brand-dark shadow-sm ring-2 ring-amber-400/50'
                : 'bg-amber-50 text-amber-950 border border-amber-200 hover:bg-amber-100 hover:border-amber-300'
            }`}
          >
            <span>Pendientes</span>
            <span
              className={`tabular-nums min-w-[1.5rem] text-center rounded-md px-1.5 py-0.5 text-xs font-bold ${
                filtroEstado === 'pendiente'
                  ? 'bg-brand-dark/10 text-brand-dark'
                  : 'bg-amber-200/90 text-amber-950'
              }`}
            >
              {conteosVentas.pendiente}
            </span>
          </button>
          <button
            type="button"
            onClick={() => setFiltroEstado('cancelado')}
            aria-pressed={filtroEstado === 'cancelado'}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-semibold transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-rose-400 ${
              filtroEstado === 'cancelado'
                ? 'bg-rose-600 text-white shadow-sm ring-2 ring-rose-500/35'
                : 'bg-rose-50 text-rose-900 border border-rose-200 hover:bg-rose-100 hover:border-rose-300'
            }`}
          >
            <span>Canceladas</span>
            <span
              className={`tabular-nums min-w-[1.5rem] text-center rounded-md px-1.5 py-0.5 text-xs font-bold ${
                filtroEstado === 'cancelado'
                  ? 'bg-white/20 text-white'
                  : 'bg-rose-200/80 text-rose-950'
              }`}
            >
              {conteosVentas.cancelado}
            </span>
          </button>
        </div>
      </div>

      <div className="mb-4 p-4 rounded-lg border border-slate-200 bg-slate-50/90">
        <p className="text-xs font-medium text-slate-500 mb-3">
          Más filtros
        </p>
        <div className="flex flex-wrap items-end gap-3 justify-between gap-y-3">
          <div className="flex flex-wrap gap-3 flex-1 min-w-0">
            <div className="min-w-[10rem] flex-1 max-w-sm">
              <label
                htmlFor="ventas-buscar"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Buscar
              </label>
              <input
                id="ventas-buscar"
                type="search"
                value={buscarVentas}
                onChange={(e) => setBuscarVentas(e.target.value)}
                placeholder="ID venta, nombre o correo"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
                autoComplete="off"
              />
            </div>
            <div>
              <label
                htmlFor="ventas-desde"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Desde
              </label>
              <input
                id="ventas-desde"
                type="date"
                value={fechaDesdeVentas}
                onChange={(e) => setFechaDesdeVentas(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
              />
            </div>
            <div>
              <label
                htmlFor="ventas-hasta"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Hasta
              </label>
              <input
                id="ventas-hasta"
                type="date"
                value={fechaHastaVentas}
                onChange={(e) => setFechaHastaVentas(e.target.value)}
                className="px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
              />
            </div>
            <div className="min-w-[10rem]">
              <label
                htmlFor="ventas-metodo"
                className="block text-xs font-medium text-slate-600 mb-1"
              >
                Método de pago
              </label>
              <select
                id="ventas-metodo"
                value={filtroMetodoPagoVentas}
                onChange={(e) => setFiltroMetodoPagoVentas(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-slate-400"
              >
                <option value="">Todos</option>
                <option value="Efectivo">Efectivo</option>
                <option value="Transferencia">Transferencia</option>
                <option value="Tarjeta">Tarjeta</option>
              </select>
            </div>
          </div>
          {hayFiltrosVentasActivos && (
            <button
              type="button"
              onClick={limpiarFiltrosVentas}
              className="shrink-0 px-3 py-2 text-sm font-semibold text-slate-700 border border-slate-300 rounded-lg bg-white hover:bg-slate-100"
            >
              Limpiar filtros
            </button>
          )}
        </div>
        {cargandoListaVentas && (
          <p className="text-xs text-slate-500 mt-3" aria-live="polite">
            Actualizando lista…
          </p>
        )}
        <p className="text-xs text-slate-500 mt-2 max-w-xl">
          Pulse una fila de la tabla para elegir la venta.
        </p>
      </div>

      <div className="mym-table-wrap overflow-hidden rounded-lg">
        <table className="mym-table w-full">
          <thead className="mym-thead">
            <tr>
              <th className="text-left font-semibold text-slate-600">
                ID
              </th>
              <th className="text-left font-semibold text-slate-600">
                Cliente
              </th>
              <th className="text-left font-semibold text-slate-600">
                Vendedor
              </th>
              <th className="text-left font-semibold text-slate-600">
                Fecha
              </th>
              <th className="text-left font-semibold text-slate-600">
                Total
              </th>
              <th className="text-left font-semibold text-slate-600">
                Método
              </th>
              <th className="text-left font-semibold text-slate-600">
                Estado
              </th>
              {idVentaSeleccionadaLista != null && (
                <th className="text-left font-semibold text-slate-600 min-w-[12rem]">
                  Acciones
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {ventas.map((venta) => (
              <tr
                key={venta.id_venta}
                aria-selected={
                  idVentaSeleccionadaLista != null &&
                  Number(idVentaSeleccionadaLista) === Number(venta.id_venta)
                }
                onClick={() =>
                  setIdVentaSeleccionadaLista((prev) =>
                    prev != null &&
                    Number(prev) === Number(venta.id_venta)
                      ? null
                      : venta.id_venta
                  )
                }
                className={`cursor-pointer transition-colors ${
                  idVentaSeleccionadaLista != null &&
                  Number(idVentaSeleccionadaLista) === Number(venta.id_venta)
                    ? 'bg-brand-yellow/12 ring-1 ring-inset ring-brand-yellow/25'
                    : 'hover:bg-slate-50/90'
                }`}
              >
                <td className="text-slate-900">
                  {venta.id_venta}
                </td>
                <td className="text-slate-900">
                  {venta.nombre_cliente || '—'}{' '}
                  {venta.apellido_cliente || ''}
                </td>
                <td className="text-slate-700">
                  {venta.nombre_vendedor || '—'}
                </td>
                <td className="text-slate-600">
                  {venta.fecha_venta
                    ? new Date(venta.fecha_venta).toLocaleDateString()
                    : '—'}
                </td>
                <td className="font-semibold text-slate-900 tabular-nums">
                  <MoneyAligned value={venta.total ?? venta.total_venta} />
                </td>
                <td className="text-slate-600 capitalize">
                  {venta.metodo_pago}
                </td>
                <td className="align-middle">
                  <span
                    className={`px-2 py-1 rounded-full text-xs font-medium ${claseBadgeEstadoVenta(venta.estado)}`}
                  >
                    {venta.estado}
                  </span>
                </td>
                {idVentaSeleccionadaLista != null && (
                  <td className="align-top">
                    {Number(idVentaSeleccionadaLista) ===
                    Number(venta.id_venta) ? (
                      <div
                        className={`flex flex-col gap-1.5 ${
                          ['pagado', 'cancelado'].includes(
                            String(venta.estado || '').toLowerCase()
                          )
                            ? 'max-w-[min(100%,22rem)]'
                            : 'max-w-[13rem]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            verDetalleVenta(venta.id_venta);
                          }}
                          className="inline-flex w-full items-center justify-start rounded-lg border border-slate-200/90 bg-white px-2.5 py-1.5 text-left text-xs font-semibold text-slate-800 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-brand-yellow/45"
                        >
                          Detalle de la venta
                        </button>
                        <CeldaAccionesEstadoVenta
                          venta={venta}
                          onCambiarEstado={handleEstadoChange}
                        />
                        {String(venta.estado || '').toLowerCase() ===
                          'pagado' &&
                          venta.id_cliente && (
                            <div className="pt-0.5 border-t border-slate-100">
                              {facturasPorVenta.get(Number(venta.id_venta)) ? (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    abrirFacturaPdf(
                                      facturasPorVenta.get(
                                        Number(venta.id_venta)
                                      ).id_factura
                                    ).catch((err) => setError(err.message));
                                  }}
                                  className="inline-flex w-full items-center justify-center rounded-lg border border-sky-200/90 bg-sky-50/90 px-2.5 py-1.5 text-xs font-semibold text-sky-900 shadow-sm transition hover:border-sky-300 hover:bg-sky-100 focus:outline-none focus:ring-2 focus:ring-sky-400/40"
                                >
                                  Ver factura PDF
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={facturandoId === venta.id_venta}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleFacturarVenta(venta.id_venta);
                                  }}
                                  className="text-xs font-semibold px-2 py-1 rounded-md bg-slate-800 text-white hover:bg-slate-900 disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                  {facturandoId === venta.id_venta
                                    ? 'Facturando…'
                                    : 'Facturar'}
                                </button>
                              )}
                            </div>
                          )}
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400 select-none">
                        —
                      </span>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {ventas.length === 0 && !cargandoListaVentas && (
          <div className="text-center py-8 text-slate-500 px-4">
            {conteosVentas.todos === 0
              ? 'No hay ventas registradas.'
              : hayFiltrosVentasActivos
                ? 'Ninguna venta coincide con los filtros. Prueba otras fechas, texto o método de pago.'
                : filtroEstado === 'todos'
                  ? 'No hay ventas para mostrar.'
                  : `No hay ventas ${
                      filtroEstado === 'pagado'
                        ? 'pagadas'
                        : filtroEstado === 'pendiente'
                          ? 'pendientes'
                          : 'canceladas'
                    } en este momento.`}
          </div>
        )}
        {totalVentasLista > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
            <span>
              Total con filtros:{' '}
              <strong className="tabular-nums">{totalVentasLista}</strong>
              {totalPagesVentas > 1 && (
                <>
                  {' '}
                  · Página <strong className="tabular-nums">{pageVentas}</strong> de{' '}
                  <strong className="tabular-nums">{totalPagesVentas}</strong>
                </>
              )}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pageVentas <= 1 || cargandoListaVentas}
                onClick={() => setPageVentas((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-200 px-2 py-1 font-medium transition-colors duration-100 hover:bg-slate-200 hover:border-slate-500 hover:shadow-sm active:bg-slate-300 active:border-slate-600 disabled:pointer-events-none disabled:opacity-40"
              >
                Anterior
              </button>
              <span className="tabular-nums hidden sm:inline">
                Página {pageVentas} de {totalPagesVentas}
              </span>
              <button
                type="button"
                disabled={pageVentas >= totalPagesVentas || cargandoListaVentas}
                onClick={() => setPageVentas((p) => p + 1)}
                className="rounded-lg border border-slate-200 px-2 py-1 font-medium transition-colors duration-100 hover:bg-slate-200 hover:border-slate-500 hover:shadow-sm active:bg-slate-300 active:border-slate-600 disabled:pointer-events-none disabled:opacity-40"
              >
                Siguiente
              </button>
            </div>
          </div>
        )}
      </div>

      {detalleVenta && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-brand-dark/50 backdrop-blur-sm p-4">
          <div
            className="w-full max-w-5xl rounded-xl bg-white shadow-xl max-h-[min(92vh,880px)] overflow-y-auto ring-1 ring-slate-200/80"
            role="dialog"
            aria-modal="true"
            aria-labelledby="venta-detalle-titulo"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 sticky top-0 bg-white z-10">
              <h2
                id="venta-detalle-titulo"
                className="text-base font-semibold text-slate-900"
              >
                Detalle de la venta #{detalleVenta.id_venta}
              </h2>
              <button
                type="button"
                onClick={() => setDetalleVenta(null)}
                className="btn-modal-close-x"
                aria-label="Cerrar"
              >
                ×
              </button>
            </div>
            <div className="px-4 py-4 text-sm space-y-4">
              {loadingDetalleVenta ? (
                <p className="text-slate-500">Cargando…</p>
              ) : (
                <>
                  <div className="grid gap-2 sm:grid-cols-2 text-sm">
                    <p>
                      <span className="text-slate-500">Cliente:</span>{' '}
                      <strong>
                        {nombreCompletoCliente({
                          nombre_cliente: detalleVenta.nombre_cliente,
                          apellido_cliente: detalleVenta.apellido_cliente,
                          id_cliente: detalleVenta.id_cliente
                        })}
                      </strong>
                    </p>
                    <p>
                      <span className="text-slate-500">Vendedor:</span>{' '}
                      <strong>{detalleVenta.nombre_vendedor || '—'}</strong>
                    </p>
                    <p>
                      <span className="text-slate-500">Fecha:</span>{' '}
                      {detalleVenta.fecha_venta
                        ? new Date(detalleVenta.fecha_venta).toLocaleString('es-CO')
                        : '—'}
                    </p>
                    <p>
                      <span className="text-slate-500">Método de pago:</span>{' '}
                      <strong className="capitalize">{detalleVenta.metodo_pago || '—'}</strong>
                    </p>
                    <p>
                      <span className="text-slate-500">Estado:</span>{' '}
                      <strong>{detalleVenta.estado || '—'}</strong>
                    </p>
                    <p>
                      <span className="text-slate-500">Total venta:</span>{' '}
                      <strong>
                        {formatCOP(detalleVenta.total ?? detalleVenta.total_venta)}
                      </strong>
                    </p>
                  </div>

                  <div className="rounded-lg border border-slate-200 overflow-hidden">
                    <table className="mym-table w-full text-xs sm:text-sm">
                      <thead className="mym-thead">
                        <tr>
                          <th className="text-left px-2 py-2">Producto</th>
                          <th className="text-right px-2 py-2 whitespace-nowrap">Cant.</th>
                          <th className="text-right px-2 py-2 whitespace-nowrap">
                            Lista ref. (sin dto.)*
                          </th>
                          <th className="text-right px-2 py-2 whitespace-nowrap">Dto. %</th>
                          <th className="text-right px-2 py-2 whitespace-nowrap">
                            Precio unit. cobrado
                          </th>
                          <th className="text-right px-2 py-2 whitespace-nowrap">Subtotal línea</th>
                          <th className="text-right px-2 py-2 whitespace-nowrap">Garantía</th>
                          <th className="text-right px-2 py-2 whitespace-nowrap">Reclamo</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(detalleVenta.detalle || []).map((linea) => {
                          const pu = Number(linea.precio_unitario) || 0;
                          const dto =
                            linea.descuento_pct != null
                              ? Number(linea.descuento_pct)
                              : 0;
                          const listaEst = precioListaEstimadoDesdeLineaVenta(
                            linea.precio_unitario,
                            dto
                          );
                          const sub = Number(linea.subtotal) || 0;
                          const gd =
                            linea.garantia_dias != null && linea.garantia_dias !== ''
                              ? Number(linea.garantia_dias)
                              : null;
                          const estadoV = String(detalleVenta.estado || '').toLowerCase();
                          const puedeGarantiaUi =
                            (estadoV === 'pagado' || estadoV === 'entregado') &&
                            gd != null &&
                            Number.isFinite(gd) &&
                            gd > 0;
                          return (
                            <tr key={linea.id_detalle_venta_producto}>
                              <td className="px-2 py-2 text-slate-900">
                                {linea.nombre_producto || `Producto #${linea.id_producto}`}
                              </td>
                              <td className="px-2 py-2 text-right tabular-nums">
                                {linea.cantidad}
                              </td>
                              <td className="px-2 py-2 text-right tabular-nums whitespace-nowrap">
                                <MoneyAligned value={listaEst} />
                              </td>
                              <td className="px-2 py-2 text-right tabular-nums">
                                {dto > 0 ? `${redondearPrecioVenta(dto)}%` : '—'}
                              </td>
                              <td className="px-2 py-2 text-right font-medium tabular-nums whitespace-nowrap">
                                <MoneyAligned value={pu} />
                              </td>
                              <td className="px-2 py-2 text-right font-semibold tabular-nums whitespace-nowrap">
                                <MoneyAligned value={sub} />
                              </td>
                              <td className="px-2 py-2 text-right text-xs text-slate-700 tabular-nums">
                                {gd != null && gd > 0 ? `${Math.floor(gd)} d` : '—'}
                              </td>
                              <td className="px-2 py-2 text-right">
                                {puedeGarantiaUi ? (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setGarantiaPrefDetalle(
                                        linea.id_detalle_venta_producto
                                      );
                                      setShowGarantiasModal(true);
                                    }}
                                    className="inline-flex rounded-lg border border-violet-200 bg-violet-50 px-2 py-1 text-[11px] font-semibold text-violet-900 hover:bg-violet-100"
                                  >
                                    Garantía
                                  </button>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 text-xs text-slate-500 border-t border-slate-100 pt-3">
                    <p className="max-w-xl leading-relaxed">
                      * <strong>Lista ref.</strong> es el precio unitario antes del descuento,{' '}
                      <strong>estimado</strong> a partir del precio cobrado y el % de descuento guardado
                      en la venta (misma lógica con la que se registró la operación).
                    </p>
                    <div className="text-right shrink-0 text-sm text-slate-800">
                      <p>
                        Suma líneas:{' '}
                        <strong className="tabular-nums">
                          {formatCOP(totalLineasDetalleVenta)}
                        </strong>
                      </p>
                      {detalleVenta.total != null &&
                        Math.abs(
                          Number(detalleVenta.total) - totalLineasDetalleVenta
                        ) > 0.02 && (
                          <p className="text-amber-700 mt-1 text-xs">
                            Total cabecera: {formatCOP(detalleVenta.total)} (diferencia por
                            redondeos o datos históricos).
                          </p>
                        )}
                    </div>
                  </div>

                  <div className="flex justify-end pt-1">
                    <button
                      type="button"
                      onClick={() => setDetalleVenta(null)}
                      className="btn-modal-dismiss text-sm"
                    >
                      Cerrar
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {showGarantiasModal && detalleVenta?.id_venta && (
        <GarantiasModal
          open={showGarantiasModal}
          idVenta={detalleVenta.id_venta}
          idDetallePref={garantiaPrefDetalle}
          onClose={() => {
            setShowGarantiasModal(false);
            setGarantiaPrefDetalle(null);
          }}
          onExito={() => {
            void verDetalleVenta(detalleVenta.id_venta);
            void cargarVentas();
          }}
        />
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex min-h-0 items-stretch justify-center sm:items-center p-0 sm:p-3 md:p-5 overflow-y-auto bg-brand-dark/50 backdrop-blur-sm">
          <div className="mym-surface-modal flex min-h-0 w-full max-w-none flex-col overflow-hidden rounded-none ring-0 h-[100dvh] max-h-[100dvh] sm:h-[min(96dvh,1080px)] sm:max-h-[min(96dvh,1080px)] sm:max-w-[min(98vw,90rem)] md:max-w-[min(98vw,96rem)] sm:rounded-2xl sm:ring-1 sm:my-4">
            <div className="mym-dialog-header flex items-start justify-between gap-3 shrink-0">
              <div>
                <h2 className="mym-dialog-title text-lg">Nueva venta</h2>
                <p className="mym-dialog-subtitle">Cliente, carrito y pago en pasos guiados.</p>
              </div>
              <button
                type="button"
                onClick={cerrarModal}
                className="btn-modal-close-x shrink-0"
                aria-label="Cerrar"
              >
                ×
              </button>
            </div>

            <div className="px-4 sm:px-6 py-3 bg-slate-50 border-b border-slate-100 shrink-0">
              <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-0 sm:justify-between">
                {PASOS.map((p, idx) => (
                  <div
                    key={p.id}
                    className="flex items-center gap-2 sm:flex-1 sm:min-w-0"
                  >
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-bold ${
                        paso === p.id
                          ? 'bg-brand-yellow text-brand-dark ring-2 ring-brand-yellow/40'
                          : paso > p.id
                            ? 'bg-brand-dark text-white'
                            : 'bg-slate-200 text-slate-600'
                      }`}
                    >
                      {paso > p.id ? '✓' : p.id}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-800">
                        {p.titulo}
                      </p>
                      <p className="text-[11px] text-slate-500 hidden sm:block">
                        {p.desc}
                      </p>
                    </div>
                    {idx < PASOS.length - 1 && (
                      <div
                        className="hidden sm:block flex-1 h-px bg-slate-200 mx-2 min-w-[12px]"
                        aria-hidden
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>

            <div className="px-4 sm:px-6 py-4 sm:py-5 overflow-y-auto flex-1 min-h-0">
              {modalError && (
                <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-lg">
                  {modalError}
                </div>
              )}

              {paso === 1 && (
                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                      Buscar cliente *
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2 sm:items-stretch">
                      <input
                        type="text"
                        value={buscarCliente}
                        onChange={(e) => setBuscarCliente(e.target.value)}
                        placeholder="Nombre, apellido, documento, correo o teléfono…"
                        className="flex-1 min-w-0 px-3 py-2.5 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-yellow/60 bg-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setMostrarRegistroCliente((v) => !v);
                          setModalError('');
                        }}
                        className={`shrink-0 px-4 py-2.5 rounded-lg text-sm font-semibold transition whitespace-nowrap ${
                          mostrarRegistroCliente
                            ? 'border-2 border-slate-400 bg-slate-100 text-slate-800'
                            : 'border-2 border-brand-yellow bg-brand-yellow text-brand-dark hover:bg-yellow-400'
                        }`}
                      >
                        {mostrarRegistroCliente ? 'Cerrar registro' : '+ Cliente nuevo'}
                      </button>
                    </div>
                  </div>

                  {!mostrarRegistroCliente && (
                    <div>
                      <p className="text-xs font-medium text-slate-600 mb-2">
                        Clientes ({clientesFiltrados.length}
                        {buscarCliente.trim() ? ` de ${clientes.length}` : ''})
                      </p>
                      <div className="max-h-[min(42vh,480px)] sm:max-h-[min(38vh,520px)] overflow-y-auto rounded-xl border border-slate-200 bg-slate-50/50 divide-y divide-slate-100">
                        {clientesFiltrados.length === 0 ? (
                          <p className="px-3 py-6 text-sm text-slate-500 text-center">
                            {clientes.length === 0
                              ? 'No hay clientes activos. Usa «Cliente nuevo».'
                              : 'Ningún cliente coincide con la búsqueda.'}
                          </p>
                        ) : (
                          clientesFiltrados.map((c) => {
                            const sel =
                              String(ventaForm.id_cliente) === String(c.id_cliente);
                            return (
                              <button
                                key={c.id_cliente}
                                type="button"
                                onClick={() =>
                                  setVentaForm((prev) => ({
                                    ...prev,
                                    id_cliente: String(c.id_cliente)
                                  }))
                                }
                                className={`w-full text-left px-3 py-2.5 text-sm transition ${
                                  sel
                                    ? 'bg-brand-yellow/25 ring-inset ring-2 ring-brand-yellow/50 font-medium'
                                    : 'hover:bg-white'
                                }`}
                              >
                                <span className="text-slate-900">
                                  {nombreCompletoCliente(c)}
                                </span>
                                <span className="text-slate-600">
                                  {' '}
                                  · {c.tipo_documento} {c.numero_documento}
                                </span>
                                {(c.ciudad || c.telefono || c.correo) && (
                                  <span className="block text-[11px] text-slate-500 mt-0.5">
                                    {c.ciudad && <>{c.ciudad}</>}
                                    {c.ciudad && (c.telefono || c.correo) && ' · '}
                                    {c.telefono && <>Tel. {c.telefono}</>}
                                    {c.telefono && c.correo && ' · '}
                                    {c.correo && <>{c.correo}</>}
                                  </span>
                                )}
                              </button>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}

                  {clienteSeleccionado && !mostrarRegistroCliente && (
                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/80 px-3 py-2 text-xs text-emerald-900">
                      <span className="font-medium">Cliente elegido:</span>{' '}
                      {nombreCompletoCliente(clienteSeleccionado)}
                      {clienteSeleccionado.ciudad && (
                        <> · {clienteSeleccionado.ciudad}</>
                      )}
                      {clienteSeleccionado.telefono && (
                        <> · Tel. {clienteSeleccionado.telefono}</>
                      )}
                    </div>
                  )}

                  {mostrarRegistroCliente && (
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                      <div className="flex items-center justify-between gap-2 mb-3">
                        <h3 className="text-sm font-semibold text-slate-800">
                          Registrar cliente nuevo
                        </h3>
                        <button
                          type="button"
                          onClick={() => setMostrarRegistroCliente(false)}
                          className="btn-modal-dismiss text-xs"
                        >
                          Cancelar
                        </button>
                      </div>
                      <form
                        onSubmit={registrarClienteRapido}
                        className="grid gap-3 sm:grid-cols-2 text-sm"
                      >
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Nombre *
                          </label>
                          <input
                            name="nombre_cliente"
                            value={nuevoCliente.nombre_cliente}
                            onChange={onChangeNuevoCliente}
                            className="w-full rounded-lg border border-slate-200 px-3 py-2"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Apellido *
                          </label>
                          <input
                            name="apellido_cliente"
                            value={nuevoCliente.apellido_cliente}
                            onChange={onChangeNuevoCliente}
                            className="w-full rounded-lg border border-slate-200 px-3 py-2"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Tipo documento *
                          </label>
                          <select
                            name="tipo_documento"
                            value={nuevoCliente.tipo_documento}
                            onChange={onChangeNuevoCliente}
                            className="w-full rounded-lg border border-slate-200 px-3 py-2"
                          >
                            <option value="CC">CC</option>
                            <option value="CE">CE</option>
                            <option value="NIT">NIT</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Número *
                          </label>
                          <input
                            name="numero_documento"
                            value={nuevoCliente.numero_documento}
                            onChange={onChangeNuevoCliente}
                            inputMode="numeric"
                            className="w-full rounded-lg border border-slate-200 px-3 py-2"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Teléfono
                          </label>
                          <input
                            name="telefono"
                            value={nuevoCliente.telefono}
                            onChange={onChangeNuevoCliente}
                            inputMode="numeric"
                            maxLength={10}
                            className="w-full rounded-lg border border-slate-200 px-3 py-2"
                            placeholder="Opcional"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Correo
                          </label>
                          <input
                            name="correo"
                            type="text"
                            value={nuevoCliente.correo}
                            onChange={onChangeNuevoCliente}
                            className="w-full rounded-lg border border-slate-200 px-3 py-2"
                            placeholder="Opcional"
                          />
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Ciudad *
                          </label>
                          <select
                            name="ciudad"
                            value={nuevoCliente.ciudad}
                            onChange={onChangeNuevoCliente}
                            className="w-full rounded-lg border border-slate-200 px-3 py-2 bg-white"
                            required
                          >
                            <option value="">Seleccione ciudad</option>
                            {CIUDADES_COLOMBIA.map((nom) => (
                              <option key={nom} value={nom}>
                                {nom}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="sm:col-span-2">
                          <label className="block text-[11px] font-medium text-slate-600 mb-1">
                            Dirección
                          </label>
                          <input
                            name="direccion"
                            value={nuevoCliente.direccion}
                            onChange={onChangeNuevoCliente}
                            className="w-full rounded-lg border border-slate-200 px-3 py-2"
                          />
                        </div>
                        <div className="sm:col-span-2 flex justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setMostrarRegistroCliente(false)}
                            className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
                          >
                            Volver a la lista
                          </button>
                          <button
                            type="submit"
                            disabled={guardandoCliente}
                            className="px-4 py-2 rounded-lg bg-brand-dark text-white text-sm font-semibold hover:bg-slate-800 disabled:opacity-50"
                          >
                            {guardandoCliente
                              ? 'Guardando…'
                              : 'Guardar y seleccionar cliente'}
                          </button>
                        </div>
                      </form>
                    </div>
                  )}
                </div>
              )}

              {paso === 2 && (
                <div className="grid lg:grid-cols-2 gap-4 lg:gap-6 min-h-0">
                  <div className="space-y-3">
                    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
                      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mb-3">
                        <p className="text-sm font-semibold text-slate-800">
                          Filtrar catálogo
                        </p>
                        {hayFiltrosProductosActivos && (
                          <button
                            type="button"
                            onClick={limpiarFiltrosProductosVenta}
                            className="text-xs font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2 self-start sm:self-auto"
                          >
                            Limpiar filtros
                          </button>
                        )}
                      </div>
                      <div className="space-y-3">
                        <div>
                          <label
                            htmlFor="venta-buscar-producto"
                            className="block text-[11px] font-medium text-slate-500 mb-1"
                          >
                            Buscar por texto
                          </label>
                          <input
                            id="venta-buscar-producto"
                            type="text"
                            value={buscarProducto}
                            onChange={(e) => setBuscarProducto(e.target.value)}
                            placeholder="Nombre del producto, categoría o marca…"
                            className="w-full px-3 py-2.5 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-yellow/60 text-sm"
                          />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-500 mb-1">
                              Categoría
                            </label>
                            <select
                              value={filtroIdCategoriaVenta}
                              onChange={(e) =>
                                setFiltroIdCategoriaVenta(e.target.value)
                              }
                              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-yellow/60 text-sm bg-white"
                            >
                              <option value="">Todas las categorías</option>
                              {categoriasCatalogo.map((cat) => (
                                <option
                                  key={cat.id_categoria}
                                  value={String(cat.id_categoria)}
                                >
                                  {cat.nombre_categoria}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-slate-500 mb-1">
                              Marca
                            </label>
                            <select
                              value={filtroIdMarcaVenta}
                              onChange={(e) =>
                                setFiltroIdMarcaVenta(e.target.value)
                              }
                              className="w-full px-3 py-2.5 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-yellow/60 text-sm bg-white"
                            >
                              <option value="">Todas las marcas</option>
                              {marcasCatalogo.map((m) => (
                                <option
                                  key={m.id_marca}
                                  value={String(m.id_marca)}
                                >
                                  {m.nombre_marca}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>                      
                    </div>

                    <p className="text-xs font-medium text-slate-600">
                      Resultados:{' '}
                      <span className="tabular-nums text-slate-900">
                        {productosFiltrados.length}
                      </span>{' '}
                      producto(s)
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-h-[min(62dvh,720px)] lg:max-h-[min(68dvh,820px)] overflow-y-auto pr-1">
                      {productosFiltrados.map((prod) => {
                        const stock = Number(prod.stock_actual) || 0;
                        const enCarrito = ventaForm.productos.find(
                          (x) => x.id_producto === prod.id_producto
                        );
                        return (
                          <div
                            key={prod.id_producto}
                            className="flex gap-3 rounded-xl border border-slate-200 bg-white p-3 shadow-sm hover:border-brand-yellow/40 transition-colors"
                          >
                            <div className="h-16 w-16 shrink-0 rounded-lg bg-slate-100 border border-slate-100 overflow-hidden">
                              {prod.imagen ? (
                                <img
                                  src={prod.imagen}
                                  alt=""
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="h-full w-full flex items-center justify-center text-[10px] text-slate-400 text-center px-1">
                                  Sin foto
                                </div>
                              )}
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-slate-900 leading-tight line-clamp-2">
                                {prod.nombre_producto}
                              </p>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                {[prod.nombre_marca, prod.nombre_categoria]
                                  .filter(Boolean)
                                  .join(' · ') || '—'}
                              </p>
                              <p className="text-sm font-bold text-brand-dark mt-1">
                                {formatCOP(prod.precio_producto_venta)}
                              </p>
                              <div className="flex flex-wrap items-center gap-2 mt-2">
                                <span
                                  className={`text-[10px] font-medium px-2 py-0.5 rounded-full ${
                                    stock > 0
                                      ? 'bg-emerald-100 text-emerald-800'
                                      : 'bg-red-100 text-red-800'
                                  }`}
                                >
                                  Stock: {stock}
                                </span>
                                {enCarrito && (
                                  <span className="text-[10px] text-blue-700 font-medium">
                                    En carrito: {enCarrito.cantidad}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={() =>
                                    agregarProductoAVenta(prod.id_producto)
                                  }
                                  disabled={stock < 1}
                                  className="ml-auto text-xs font-semibold px-3 py-1.5 rounded-lg bg-brand-yellow text-brand-dark hover:bg-yellow-400 disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                  Agregar
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    {productosFiltrados.length === 0 && (
                      <p className="text-sm text-slate-500 py-6 text-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50">
                        {productos.length === 0
                          ? 'No hay productos activos en inventario.'
                          : 'Ningún producto coincide con los filtros. Prueba otra categoría, marca o texto.'}
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl border-2 border-slate-200 bg-slate-50/80 p-4 sm:p-5 lg:sticky lg:top-0 lg:self-start min-h-0">
                    <h3 className="text-sm font-bold text-slate-800 mb-3 flex items-center gap-2">
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-brand-yellow text-brand-dark text-xs font-black">
                        {ventaForm.productos.length}
                      </span>
                      Resumen del carrito
                    </h3>
                    {ventaForm.productos.length === 0 ? (
                      <p className="text-sm text-slate-500 py-8 text-center border border-dashed border-slate-300 rounded-lg">
                        Aún no agregaste productos. Usa el catálogo a la
                        izquierda.
                      </p>
                    ) : (
                      <ul className="space-y-3 max-h-[min(58dvh,640px)] lg:max-h-[min(64dvh,720px)] overflow-y-auto">
                        {ventaForm.productos.map((producto) => (
                          <li
                            key={producto.id_producto}
                            className="bg-white rounded-lg border border-slate-200 p-3 shadow-sm"
                          >
                            <div className="flex justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-sm font-semibold text-slate-900">
                                  {producto.nombre}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  Lista {formatCOP(producto.precio_lista ?? producto.precio_unitario)} ·{' '}
                                  <span className="tabular-nums">
                                    {formatCOP(producto.precio_unitario)} c/u
                                  </span>
                                  {Number(producto.descuento_pct) > 0 && (
                                    <span className="text-emerald-700 font-medium">
                                      {' '}
                                      (−{redondearPrecioVenta(Number(producto.descuento_pct))}%)
                                    </span>
                                  )}
                                  {' · '}
                                  máx. {producto.stock_max}
                                </p>
                              </div>
                              <p className="text-sm font-bold text-slate-900 shrink-0">
                                {formatCOP(producto.subtotal)}
                              </p>
                            </div>
                            <div className="flex flex-wrap items-center gap-2 mt-2">
                              <label
                                className="text-xs text-slate-600 shrink-0"
                                htmlFor={`dto-venta-${producto.id_producto}`}
                              >
                                Dto. % (opcional)
                              </label>
                              <input
                                id={`dto-venta-${producto.id_producto}`}
                                type="number"
                                min={0}
                                max={99.99}
                                step={0.01}
                                inputMode="decimal"
                                value={
                                  Number.isFinite(Number(producto.descuento_pct))
                                    ? producto.descuento_pct
                                    : 0
                                }
                                onChange={(e) =>
                                  actualizarDescuentoLineaVenta(
                                    producto.id_producto,
                                    e.target.value
                                  )
                                }
                                className="w-20 px-2 py-1 text-sm border border-slate-200 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-brand-yellow/50"
                              />
                            </div>
                            <div className="flex flex-wrap items-center gap-2 mt-2">
                              <label
                                className="text-xs text-slate-600 shrink-0"
                                htmlFor={`gar-venta-${producto.id_producto}`}
                              >
                                Garantía (días)
                              </label>
                              <input
                                id={`gar-venta-${producto.id_producto}`}
                                type="text"
                                inputMode="numeric"
                                placeholder="Ej. 90"
                                value={
                                  producto.garantia_dias !== undefined &&
                                  producto.garantia_dias !== null
                                    ? String(producto.garantia_dias)
                                    : ''
                                }
                                onChange={(e) =>
                                  actualizarGarantiaLineaVenta(
                                    producto.id_producto,
                                    e.target.value
                                  )
                                }
                                className="w-24 px-2 py-1 text-sm border border-slate-200 rounded-lg tabular-nums focus:outline-none focus:ring-2 focus:ring-brand-yellow/50"
                              />
                            </div>
                            <div className="flex items-center justify-between mt-3">
                              <span className="text-xs text-slate-600">
                                Cantidad
                              </span>
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    actualizarCantidadProducto(
                                      producto.id_producto,
                                      producto.cantidad - 1
                                    )
                                  }
                                  className="h-8 w-8 rounded-lg bg-slate-200 text-slate-800 font-bold hover:bg-slate-300"
                                >
                                  −
                                </button>
                                <CantidadCarritoVenta
                                  cantidad={producto.cantidad}
                                  onActualizar={(n) =>
                                    actualizarCantidadProducto(
                                      producto.id_producto,
                                      n
                                    )
                                  }
                                />
                                <button
                                  type="button"
                                  onClick={() =>
                                    actualizarCantidadProducto(
                                      producto.id_producto,
                                      producto.cantidad + 1
                                    )
                                  }
                                  className="h-8 w-8 rounded-lg bg-slate-200 text-slate-800 font-bold hover:bg-slate-300"
                                >
                                  +
                                </button>
                              </div>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                    <div className="mt-4 pt-3 border-t border-slate-200 flex justify-between items-center">
                      <span className="text-sm font-medium text-slate-600">
                        Subtotal estimado
                      </span>
                      <span className="text-lg font-bold text-slate-900">
                        {formatCOP(calcularTotal())}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {paso === 3 && (
                <div className="space-y-4 max-w-2xl mx-auto w-full">
                  <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
                    <p className="font-semibold text-slate-800 mb-2">
                      Cliente
                    </p>
                    <p className="text-slate-700">
                      {clienteSeleccionado
                        ? nombreCompletoCliente(clienteSeleccionado)
                        : '—'}
                    </p>
                    {clienteSeleccionado?.ciudad && (
                      <p className="text-slate-600 text-xs mt-1">
                        Ciudad: {clienteSeleccionado.ciudad}
                      </p>
                    )}
                    <p className="text-slate-600 text-xs mt-2 pt-2 border-t border-slate-200">
                      Vendedor:{' '}
                      <span className="font-medium text-slate-800">
                        {user?.nombre_usuario || '—'}
                      </span>
                    </p>
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-2">
                      Método de pago *
                    </label>
                    <select
                      value={ventaForm.metodo_pago}
                      onChange={(e) =>
                        setVentaForm((prev) => ({
                          ...prev,
                          metodo_pago: e.target.value
                        }))
                      }
                      className="w-full px-3 py-2.5 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
                    >
                      <option value="efectivo">Efectivo</option>
                      <option value="tarjeta">Tarjeta</option>
                      <option value="transferencia">Transferencia</option>
                    </select>
                  </div>
                  <div className="rounded-xl border-2 border-brand-yellow/40 bg-brand-yellow/10 p-4">
                    <p className="text-xs font-medium text-slate-600 mb-2">
                      Líneas de la venta
                    </p>
                    <ul className="text-sm space-y-1 text-slate-800">
                      {ventaForm.productos.map((p) => (
                        <li key={p.id_producto} className="flex justify-between gap-2">
                          <span>
                            {p.cantidad} × {p.nombre}
                            {Number(p.garantia_dias) > 0 && (
                              <span className="text-slate-500">
                                {' '}
                                · garantía {p.garantia_dias} d
                              </span>
                            )}
                          </span>
                          <span className="font-medium">
                            {formatCOP(p.subtotal)}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <div className="mt-3 pt-3 border-t border-brand-yellow/30 flex justify-between items-center">
                      <span className="font-bold text-slate-800">Total</span>
                      <span className="text-xl font-black text-brand-dark">
                        {formatCOP(calcularTotal())}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>

            <div className="px-4 sm:px-6 py-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3 shrink-0 bg-white pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <div className="flex gap-2">
                {paso > 1 && (
                  <button
                    type="button"
                    onClick={pasoAnterior}
                    className="px-4 py-2 rounded-lg border border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Anterior
                  </button>
                )}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={cerrarModal}
                  className="btn-modal-dismiss"
                >
                  Cancelar
                </button>
                {paso < 3 ? (
                  <button
                    type="button"
                    onClick={siguientePaso}
                    className="px-4 py-2 bg-brand-yellow text-brand-dark font-semibold rounded-lg hover:bg-yellow-400 text-sm"
                  >
                    Siguiente
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleCreateVenta}
                    disabled={loading}
                    className="px-4 py-2 bg-brand-dark text-white font-semibold rounded-lg hover:bg-slate-800 disabled:opacity-50 text-sm"
                  >
                    {loading ? 'Registrando…' : 'Confirmar venta'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
