import React, { useCallback, useEffect, useState } from 'react';
import { getStoredToken } from '../context/AuthContext.jsx';
import { formatCOP } from '../utils/currency.js';
import { MoneyAligned } from '../components/MoneyAligned.jsx';
import { MymModalHeaderTitle } from '../components/MymBrandLogo.jsx';
import { NuevoProductoModal } from '../components/NuevoProductoModal.jsx';
import { SelectMarcaConBusqueda } from '../components/SelectMarcaConBusqueda.jsx';
import { SelectCategoriaConBusqueda } from '../components/SelectCategoriaConBusqueda.jsx';
import { NuevaCategoriaRapidaModal } from '../components/NuevaCategoriaRapidaModal.jsx';
import { NuevaMarcaRapidaModal } from '../components/NuevaMarcaRapidaModal.jsx';
import { SelectProductoCompraConBusqueda } from '../components/SelectProductoCompraConBusqueda.jsx';
import {
  esNombreProductoValido,
  sanitizarDecimalPositivo,
  soloDigitos
} from '../utils/validacionesColombia.js';
import {
  calcularDesgloseLineaCompra,
  desgloseIvaDianDesdeTotalPagado,
  IVA_COMPRA_FRACCION,
  precioConIvaDesdeSinIva,
  precioSinIvaDesdeConIva
} from '../utils/compraLineaIva.js';
import { MYM_PAGE_SIZE } from '../constants/paginacion.js';

const lineaVacia = () => ({
  modo: 'catalogo', // 'catalogo' | 'nuevo'
  id_producto: '',
  nombre_nuevo: '',
  id_categoria: '',
  id_marca: '',
  cantidad: 1,
  /** Valor del producto por unidad (sin IVA). */
  precio_unitario_sin_iva: '',
  /** Descuento % solo sobre el valor del producto (sin IVA). */
  descuento_pct: ''
});

function extraerListaProductos(json) {
  if (!json) return [];
  if (Array.isArray(json)) return json;
  if (Array.isArray(json.data)) return json.data;
  if (Array.isArray(json.productos)) return json.productos;
  return [];
}

/**
 * Todas las páginas por estado (activo, sin_stock, standby) para no omitir referencias en compras.
 */
async function cargarProductosCompletosParaCompra() {
  const estados = ['activo', 'sin_stock', 'standby'];
  const limit = 300;
  const ids = new Set();
  const lista = [];

  for (const estado of estados) {
    for (let page = 1; page <= 500; page += 1) {
      const res = await fetch(
        `/api/productos?estado=${encodeURIComponent(estado)}&limit=${limit}&page=${page}`
      );
      if (!res.ok) break;
      const data = await res.json();
      const chunk = extraerListaProductos(data);
      if (!chunk.length) break;
      for (const p of chunk) {
        if (!ids.has(p.id_producto)) {
          ids.add(p.id_producto);
          lista.push(p);
        }
      }
      if (chunk.length < limit) break;
    }
  }
  return lista;
}

/** Último día (inclusive) para anular según días de entrega del proveedor; null si no hay tope. */
function fechaLimiteAnulacionCompra(detalle) {
  const raw = detalle?.proveedor_tiempo_entrega_dias;
  if (raw == null || raw === '') return null;
  const dias = Number(raw);
  if (!Number.isFinite(dias) || dias < 0) return null;
  const fc = detalle?.fecha_compra;
  if (!fc) return null;
  const base = new Date(fc);
  if (Number.isNaN(base.getTime())) return null;
  const limite = new Date(
    base.getFullYear(),
    base.getMonth(),
    base.getDate()
  );
  limite.setDate(limite.getDate() + dias);
  return limite;
}

/** Permite anular cualquier compra que siga en estado registrada, aunque no esté autorizada. */
function puedeAnularCompraDetalle(c) {
  return Boolean(c && c.estado === 'registrada');
}

export function ComprasPage() {
  const [compras, setCompras] = useState([]);
  const [totalLista, setTotalLista] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const [proveedores, setProveedores] = useState([]);
  const [productos, setProductos] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [marcas, setMarcas] = useState([]);
  const [loadingCatalogo, setLoadingCatalogo] = useState(false);
  const [errorCatalogo, setErrorCatalogo] = useState('');

  const [showModal, setShowModal] = useState(false);
  const [idProveedor, setIdProveedor] = useState('');
  const [lineas, setLineas] = useState([lineaVacia()]);
  const [altaCategoriaLinea, setAltaCategoriaLinea] = useState(null);
  const [altaMarcaLinea, setAltaMarcaLinea] = useState(null);

  const [detalleCompra, setDetalleCompra] = useState(null);
  const [loadingDetalle, setLoadingDetalle] = useState(false);
  const [showModalAnular, setShowModalAnular] = useState(false);
  const [motivoAnulacion, setMotivoAnulacion] = useState('');
  const [anulando, setAnulando] = useState(false);
  const [errorAnular, setErrorAnular] = useState('');
  const [errorRecepcion, setErrorRecepcion] = useState('');
  const [lineasRecepcion, setLineasRecepcion] = useState([]);
  const [marcandoRecibida, setMarcandoRecibida] = useState(false);
  const [showModalAutorizarCompra, setShowModalAutorizarCompra] = useState(false);
  /** Tras guardar ficha desde el modal «Compra autorizada», recargar este detalle. */
  const [idCompraTrasFichaAutorizar, setIdCompraTrasFichaAutorizar] = useState(null);

  const [ultimaCompraId, setUltimaCompraId] = useState(null);
  const [showNuevoProductoModal, setShowNuevoProductoModal] = useState(false);
  const [showDialogCompletarFicha, setShowDialogCompletarFicha] =
    useState(false);
  const [colaCompletarProductos, setColaCompletarProductos] = useState([]);
  const [productoIdModal, setProductoIdModal] = useState(null);

  const [filtroProveedor, setFiltroProveedor] = useState('');
  const [filtroDesde, setFiltroDesde] = useState('');
  const [filtroHasta, setFiltroHasta] = useState('');
  const [filtroEstado, setFiltroEstado] = useState('');
  const [proveedoresFiltro, setProveedoresFiltro] = useState([]);

  const cargarCompras = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const params = new URLSearchParams({
        page: String(page),
        limit: String(MYM_PAGE_SIZE)
      });
      if (filtroProveedor) params.set('id_proveedor', filtroProveedor);
      if (filtroDesde) params.set('desde', filtroDesde);
      if (filtroHasta) params.set('hasta', filtroHasta);
      if (filtroEstado) params.set('estado', filtroEstado);
      const res = await fetch(`/api/compras?${params}`);
      if (!res.ok) throw new Error('No se pudieron cargar las compras');
      const data = await res.json();
      setCompras(data.data || []);
      setTotalLista(data.total ?? 0);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [page, filtroProveedor, filtroDesde, filtroHasta, filtroEstado]);

  const limpiarFiltrosCompras = () => {
    setFiltroProveedor('');
    setFiltroDesde('');
    setFiltroHasta('');
    setFiltroEstado('');
    setPage(1);
  };

  const onCambioFiltro = (setter) => (e) => {
    setter(e.target.value);
    setPage(1);
  };

  const cargarCatalogos = async () => {
    setLoadingCatalogo(true);
    setErrorCatalogo('');
    try {
      const [rProv, listaProd, rCat, rMar] = await Promise.all([
        fetch('/api/proveedores'),
        cargarProductosCompletosParaCompra(),
        fetch('/api/categorias'),
        fetch('/api/marcas?estado=activo')
      ]);

      if (rProv.ok) {
        const d = await rProv.json();
        setProveedores(
          Array.isArray(d) ? d : Array.isArray(d?.data) ? d.data : []
        );
      }

      setProductos(Array.isArray(listaProd) ? listaProd : []);

      if (rCat.ok) {
        const d = await rCat.json();
        setCategorias(Array.isArray(d) ? d : []);
      }

      if (rMar.ok) {
        const d = await rMar.json();
        setMarcas(Array.isArray(d) ? d : []);
      }
    } catch (e) {
      setErrorCatalogo(e.message || 'Error al cargar catálogos');
    } finally {
      setLoadingCatalogo(false);
    }
  };

  const recargarSoloProductos = async () => {
    try {
      const lista = await cargarProductosCompletosParaCompra();
      if (lista.length) setProductos(lista);
    } catch {
      /* silencioso */
    }
  };

  useEffect(() => {
    cargarCompras();
  }, [cargarCompras]);

  useEffect(() => {
    let cancel = false;
    fetch('/api/proveedores?todos=1')
      .then((r) => (r.ok ? r.json() : []))
      .then((d) => {
        if (!cancel) setProveedoresFiltro(Array.isArray(d) ? d : []);
      })
      .catch(() => {
        if (!cancel) setProveedoresFiltro([]);
      });
    return () => {
      cancel = true;
    };
  }, []);

  useEffect(() => {
    if (showModal) cargarCatalogos();
  }, [showModal]);

  const desgloseLinea = (linea) =>
    calcularDesgloseLineaCompra({
      precioUnitSinIva: linea.precio_unitario_sin_iva,
      cantidad: linea.cantidad,
      descuentoPct: linea.descuento_pct
    });

  /** Total efectivamente pagado en la línea (igual que en factura). */
  const totalPagadoLinea = (linea) => desgloseLinea(linea).totalPagadoLinea;

  const totalesModal = lineas.reduce(
    (acc, l) => {
      const d = desgloseLinea(l);
      return {
        baseDian: acc.baseDian + d.baseGravableDianLinea,
        ivaDian: acc.ivaDian + d.ivaDianLinea,
        totalPagado: acc.totalPagado + d.totalPagadoLinea
      };
    },
    { baseDian: 0, ivaDian: 0, totalPagado: 0 }
  );

  const actualizarLinea = (index, campo, valor) => {
    let v = valor;
    if (campo === 'cantidad') {
      v = soloDigitos(String(valor));
    } else if (campo === 'precio_unitario_sin_iva') {
      v = sanitizarDecimalPositivo(String(valor));
    }
    if (campo === 'descuento_pct') {
      let s = sanitizarDecimalPositivo(String(valor));
      if (s !== '' && Number(s) > 100) s = '100';
      v = s;
    }

    setLineas((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [campo]: v };

      if (
        campo === 'id_producto' &&
        valor &&
        (next[index].modo || 'catalogo') === 'catalogo'
      ) {
        const prod = productos.find(
          (p) => String(p.id_producto) === String(valor)
        );
        if (prod && prod.costo != null && Number(prod.costo) > 0) {
          const vacío =
            !next[index].precio_unitario_sin_iva ||
            String(next[index].precio_unitario_sin_iva).trim() === '';
          if (vacío) {
            next[index].precio_unitario_sin_iva = String(
              precioSinIvaDesdeConIva(prod.costo)
            );
          }
        }
      }

      return next;
    });
  };

  const cambiarModoLinea = (index, modo) => {
    setLineas((prev) => {
      const next = [...prev];
      const prevCant = prev[index]?.cantidad ?? 1;
      const prevPu = prev[index]?.precio_unitario_sin_iva ?? '';
      const prevDesc = prev[index]?.descuento_pct ?? '';
      if (modo === 'nuevo') {
        next[index] = {
          ...lineaVacia(),
          modo: 'nuevo',
          cantidad: prevCant,
          precio_unitario_sin_iva: prevPu,
          descuento_pct: prevDesc
        };
      } else {
        next[index] = {
          ...lineaVacia(),
          modo: 'catalogo',
          cantidad: prevCant,
          precio_unitario_sin_iva: prevPu,
          descuento_pct: prevDesc
        };
      }
      return next;
    });
  };

  const construirPayloadProductos = async () => {
    const out = [];
    const productosNuevos = [];
    for (const l of lineas) {
      const cant = Number(l.cantidad);
      const dLinea = calcularDesgloseLineaCompra({
        precioUnitSinIva: l.precio_unitario_sin_iva,
        cantidad: l.cantidad,
        descuentoPct: l.descuento_pct
      });
      if (cant <= 0 || dLinea.precioUnitarioPago <= 0) continue;

      if ((l.modo || 'catalogo') === 'nuevo') {
        const nombre = (l.nombre_nuevo || '').trim();
        if (!nombre) {
          throw new Error(
            'En "Producto nuevo" escribe el nombre del producto en cada línea que corresponda.'
          );
        }
        if (!esNombreProductoValido(nombre)) {
          throw new Error(
            `Nombre de producto inválido ("${nombre}"): use solo letras, números, espacios y signos básicos.`
          );
        }
        if (!l.id_categoria) {
          throw new Error(
            'Selecciona una categoría para el producto nuevo: ' + nombre
          );
        }
        if (!l.id_marca) {
          throw new Error(
            'Selecciona una marca para el producto nuevo: ' + nombre
          );
        }
        const pv = Math.max(Math.ceil(dLinea.precioUnitarioPago * 1.3), 1);

        const fd = new FormData();
        fd.append('nombre_producto', nombre);
        fd.append('id_categoria', String(l.id_categoria));
        fd.append('id_marca', String(l.id_marca));
        fd.append('precio_producto_venta', String(pv));
        fd.append('stock_actual', '0');
        fd.append('stock_minimo', '0');
        fd.append('estado', 'standby');

        const res = await fetch('/api/productos', { method: 'POST', body: fd });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(
            data.mensaje || `No se pudo crear el producto "${nombre}"`
          );
        }
        out.push({
          id_producto: data.id_producto,
          cantidad: cant,
          precio_unitario: dLinea.precioUnitarioPago,
          precio_lista_con_iva: dLinea.precioListaConIva,
          descuento_pct: dLinea.descuentoPct
        });
        productosNuevos.push({
          id_producto: data.id_producto,
          nombre_producto: nombre
        });
      } else if (l.id_producto) {
        out.push({
          id_producto: Number(l.id_producto),
          cantidad: cant,
          precio_unitario: dLinea.precioUnitarioPago,
          precio_lista_con_iva: dLinea.precioListaConIva,
          descuento_pct: dLinea.descuentoPct
        });
      }
    }

    if (out.length === 0) {
      throw new Error(
        'Agrega al menos una línea válida: producto del catálogo o producto nuevo con nombre, categoría y marca, más cantidad y precio de compra.'
      );
    }
    return { productosPayload: out, productosNuevos };
  };

  const agregarLinea = () => {
    setLineas((prev) => [...prev, lineaVacia()]);
  };

  const quitarLinea = (index) => {
    setLineas((prev) =>
      prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)
    );
  };

  const abrirNuevaCompra = () => {
    setIdProveedor('');
    setLineas([lineaVacia()]);
    setShowModal(true);
    setError('');
  };

  const handleProductoModalExitoso = () => {
    recargarSoloProductos();
    if (idCompraTrasFichaAutorizar != null) {
      const idC = idCompraTrasFichaAutorizar;
      setIdCompraTrasFichaAutorizar(null);
      setShowNuevoProductoModal(false);
      setProductoIdModal(null);
      void (async () => {
        try {
          setLoadingDetalle(true);
          const res = await fetch(`/api/compras/${idC}`);
          if (res.ok) {
            const data = await res.json();
            setDetalleCompra(data);
          }
        } finally {
          setLoadingDetalle(false);
        }
      })();
      return;
    }
    if (productoIdModal != null) {
      setColaCompletarProductos((prev) => {
        const rest = prev.slice(1);
        if (rest.length > 0) {
          setProductoIdModal(rest[0].id_producto);
        } else {
          setShowNuevoProductoModal(false);
          setProductoIdModal(null);
        }
        return rest;
      });
    } else {
      setShowNuevoProductoModal(false);
      setProductoIdModal(null);
    }
  };

  const enviarCompra = async (e) => {
    e.preventDefault();
    if (!idProveedor) {
      setError('Selecciona un proveedor');
      return;
    }

    let productosPayload;
    let productosNuevos = [];
    try {
      const armado = await construirPayloadProductos();
      productosPayload = armado.productosPayload;
      productosNuevos = armado.productosNuevos;
    } catch (err) {
      setError(err.message || 'Revisa las líneas de la compra');
      return;
    }

    if (
      !window.confirm(
        '¿Confirmar el registro de esta compra? Se actualizará el inventario según las cantidades.'
      )
    ) {
      return;
    }

    try {
      setLoading(true);
      setError('');
      const res = await fetch('/api/compras', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          id_proveedor: Number(idProveedor),
          productos: productosPayload
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.mensaje || 'Error al registrar la compra');
      }
      setShowModal(false);
      setLineas([lineaVacia()]);
      setIdProveedor('');
      setUltimaCompraId(data.id_compra ?? null);
      await cargarCompras();
      await recargarSoloProductos();
      if (productosNuevos.length > 0) {
        setColaCompletarProductos(productosNuevos);
        setShowDialogCompletarFicha(true);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const verDetalle = async (id) => {
    try {
      setLoadingDetalle(true);
      setDetalleCompra(null);
      const res = await fetch(`/api/compras/${id}`);
      if (!res.ok) throw new Error('No se pudo cargar el detalle');
      const data = await res.json();
      setDetalleCompra(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoadingDetalle(false);
    }
  };

  const enviarAnulacionCompra = async () => {
    if (!detalleCompra?.id_compra) return;
    const m = motivoAnulacion.trim();
    if (m.length < 5) {
      setErrorAnular('Escriba el motivo u observación (mínimo 5 caracteres).');
      return;
    }
    setErrorAnular('');
    setAnulando(true);
    try {
      const t = getStoredToken();
      const res = await fetch(`/api/compras/${detalleCompra.id_compra}/anular`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(t ? { Authorization: `Bearer ${t}` } : {})
        },
        body: JSON.stringify({ motivo_anulacion: m })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.mensaje || `Error ${res.status}`);
      }
      setShowModalAnular(false);
      setMotivoAnulacion('');
      await verDetalle(detalleCompra.id_compra);
      await cargarCompras();
    } catch (e) {
      setErrorAnular(e.message || 'No se pudo anular');
    } finally {
      setAnulando(false);
    }
  };

  const actualizarLineaRecepcion = (id, field, value) => {
    setLineasRecepcion((prev) =>
      prev.map((linea) =>
        linea.id_detalle_compra_producto === id
          ? { ...linea, [field]: value }
          : linea
      )
    );
  };

  const enviarMarcarRecibida = async () => {
    if (!detalleCompra?.id_compra) return;
    setErrorRecepcion('');
    setMarcandoRecibida(true);

    const invalidLinea = lineasRecepcion.find((linea) => {
      const recibido = Number(linea.cantidad_recibida);
      return (
        !Number.isFinite(recibido) ||
        recibido < 0 ||
        !Number.isInteger(recibido)
      );
    });
    if (invalidLinea) {
      setErrorRecepcion(
        'Revise las cantidades recibidas; deben ser números enteros mayores o iguales a 0.'
      );
      setMarcandoRecibida(false);
      return;
    }

    const faltaObservacion = lineasRecepcion.some((linea) => {
      const pedido = Number(linea.cantidad) || 0;
      const recibido = Number(linea.cantidad_recibida) || 0;
      return recibido !== pedido && !String(linea.observacion_recibida || '').trim();
    });
    if (faltaObservacion) {
      setErrorRecepcion(
        'Agregue una observación para las líneas con cantidad recibida diferente a la cantidad pedida.'
      );
      setMarcandoRecibida(false);
      return;
    }

    try {
      const t = getStoredToken();
      const res = await fetch(`/api/compras/${detalleCompra.id_compra}/recibida`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(t ? { Authorization: `Bearer ${t}` } : {})
        },
        body: JSON.stringify({
          lineas: lineasRecepcion.map((linea) => ({
            id_detalle_compra_producto: linea.id_detalle_compra_producto,
            cantidad_recibida: Number(linea.cantidad_recibida),
            observacion_recibida: String(linea.observacion_recibida || '').trim()
          }))
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.mensaje || `Error ${res.status}`);
      }
      setShowModalAutorizarCompra(false);
      setLineasRecepcion([]);
      setErrorRecepcion('');
      await verDetalle(detalleCompra.id_compra);
      await cargarCompras();
    } catch (e) {
      setError(e.message || 'No se pudo marcar la compra como recibida');
    } finally {
      setMarcandoRecibida(false);
    }
  };

  const abrirCompletarFichaDesdeAutorizar = (idProducto) => {
    if (!detalleCompra?.id_compra) return;
    setIdCompraTrasFichaAutorizar(detalleCompra.id_compra);
    setProductoIdModal(idProducto);
    setShowNuevoProductoModal(true);
  };

  const resumenDetalleIva =
    detalleCompra?.detalle?.reduce(
      (acc, d) => {
        const pagado = Number(d.subtotal) || 0;
        const { base, iva } = desgloseIvaDianDesdeTotalPagado(pagado);
        return {
          baseDian: acc.baseDian + base,
          ivaDian: acc.ivaDian + iva,
          totalPagado: acc.totalPagado + pagado
        };
      },
      { baseDian: 0, ivaDian: 0, totalPagado: 0 }
    ) ?? { baseDian: 0, ivaDian: 0, totalPagado: 0 };

  const mostrarColumnasRecepcion =
    Boolean(
      detalleCompra?.detalle?.some(
        (d) => d.cantidad_recibida != null || d.observacion_recibida != null
      )
    );

  const totalPaginas = Math.max(1, Math.ceil(totalLista / MYM_PAGE_SIZE));
  const hayFiltrosActivos =
    Boolean(filtroProveedor) ||
    Boolean(filtroDesde) ||
    Boolean(filtroHasta) ||
    Boolean(filtroEstado);

  return (
    <div>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-4">
        <div>
          <h1 className="text-3xl md:text-4xl lg:text-5xl font-semibold leading-normal pb-3 bg-gradient-to-r from-slate-900 via-brand-yellow to-slate-900 bg-[length:30%_100%] bg-clip-text text-transparent animate-shine">
          Compras a proveedores
          </h1>
        </div>
        <button
          type="button"
          onClick={abrirNuevaCompra}
          className="rounded-lg bg-brand-yellow text-brand-dark px-4 py-2 text-sm font-semibold shadow-sm hover:bg-yellow-400 transition self-start sm:self-auto"
        >
          + Nueva compra
        </button>
      </div>

      {error && !showModal && (
        <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="mb-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mb-3">
          <p className="text-xs font-medium text-slate-600">
            Filtrar compras registradas
          </p>
          {hayFiltrosActivos && (
            <button
              type="button"
              onClick={limpiarFiltrosCompras}
              className="text-xs font-medium text-slate-600 hover:text-slate-900 underline underline-offset-2 self-start sm:self-auto"
            >
              Limpiar filtros
            </button>
          )}
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Proveedor
            </label>
            <select
              value={filtroProveedor}
              onChange={onCambioFiltro(setFiltroProveedor)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
            >
              <option value="">Todos</option>
              {proveedoresFiltro.map((p) => (
                <option key={p.id_proveedor} value={String(p.id_proveedor)}>
                  {p.nombre_proveedor || `Proveedor #${p.id_proveedor}`}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Desde (fecha)
            </label>
            <input
              type="date"
              value={filtroDesde}
              onChange={onCambioFiltro(setFiltroDesde)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Hasta (fecha)
            </label>
            <input
              type="date"
              value={filtroHasta}
              onChange={onCambioFiltro(setFiltroHasta)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-500 mb-1">
              Estado
            </label>
            <select
              value={filtroEstado}
              onChange={onCambioFiltro(setFiltroEstado)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
            >
              <option value="">Todos</option>
              <option value="registrada">Registrada</option>
              <option value="recibida">Recibida / autorizada</option>
              <option value="anulada">Anulada</option>
            </select>
          </div>
        </div>
      </div>

      <div className="mym-table-wrap">
        <table className="mym-table min-w-full">
          <thead className="mym-thead-brand text-left text-xs uppercase tracking-wide">
            <tr>
              <th className="px-3 py-2">ID</th>
              <th className="px-3 py-2">Fecha</th>
              <th className="px-3 py-2">Proveedor</th>
              <th className="px-3 py-2 text-right">Total compra</th>
              <th className="px-3 py-2">Estado</th>
              <th className="px-3 py-2 text-right">Acciones</th>
            </tr>
          </thead>
          <tbody>
            {loading && compras.length === 0 ? (
              <tr>
                <td className="px-3 py-6 text-center text-slate-500" colSpan={6}>
                  Cargando…
                </td>
              </tr>
            ) : compras.length === 0 ? (
              <tr>
                <td className="px-3 py-6 text-center text-slate-500" colSpan={6}>
                  {hayFiltrosActivos
                    ? 'No hay compras con los filtros seleccionados.'
                    : 'No hay compras registradas.'}
                </td>
              </tr>
            ) : (
              compras.map((c) => (
                <tr key={c.id_compra}>
                  <td className="px-3 py-2 text-slate-600">{c.id_compra}</td>
                  <td className="px-3 py-2 text-slate-700 whitespace-nowrap">
                    {c.fecha_compra
                      ? new Date(c.fecha_compra).toLocaleString('es-CO')
                      : '—'}
                  </td>
                  <td className="px-3 py-2 text-slate-900">
                    {c.nombre_proveedor || '—'}
                  </td>
                  <td className="px-3 py-2 text-right font-medium">
                    <MoneyAligned value={c.total_compra} />
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium border ${
                        c.estado === 'registrada'
                          ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                          : c.estado === 'recibida'
                            ? 'bg-sky-50 text-sky-800 border-sky-200'
                            : 'bg-slate-100 text-slate-600 border-slate-200'
                      }`}
                    >
                      {c.estado === 'registrada'
                        ? 'Registrada'
                        : c.estado === 'recibida'
                          ? 'Recibida / autorizada'
                          : 'Anulada'}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <button
                      type="button"
                      onClick={() => verDetalle(c.id_compra)}
                      className="text-blue-600 hover:text-blue-800 text-sm font-medium"
                    >
                      Ver detalle
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {totalLista > MYM_PAGE_SIZE && (
        <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-sm text-slate-600">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="rounded border border-slate-200 px-3 py-1 transition-colors duration-100 hover:bg-slate-200 hover:border-slate-500 hover:shadow-sm active:bg-slate-300 active:border-slate-600 disabled:pointer-events-none disabled:opacity-40"
          >
            Anterior
          </button>
          <span className="py-1">
            Página {page} de {totalPaginas} ({totalLista} compras)
          </span>
          <button
            type="button"
            disabled={page >= totalPaginas}
            onClick={() => setPage((p) => p + 1)}
            className="rounded border border-slate-200 px-3 py-1 transition-colors duration-100 hover:bg-slate-200 hover:border-slate-500 hover:shadow-sm active:bg-slate-300 active:border-slate-600 disabled:pointer-events-none disabled:opacity-40"
          >
            Siguiente
          </button>
        </div>
      )}

      {/* Modal nueva compra */}
      {showModal && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-brand-dark/40 backdrop-blur-sm p-0 overflow-y-auto">
          <div className="h-full w-full max-w-full max-h-full rounded-none bg-white shadow-none flex flex-col">
            <div className="mym-dialog-header flex items-start justify-between gap-4 shrink-0">
              <MymModalHeaderTitle
                title="Registrar compra"
                subtitle="Nueva compra en el almacén"
                titleId="compras-modal-title"
              />
              <button
                type="button"
                onClick={() => {
                  setShowModal(false);
                  setError('');
                }}
                className="btn-modal-close-x"
                aria-label="Cerrar"
              >
                ×
              </button>
            </div>

            <form
              noValidate
              onSubmit={enviarCompra}
              className="px-4 py-3 flex flex-col flex-1 min-h-0 overflow-hidden"
            >
              {error && (
                <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
                  {error}
                </div>
              )}
              {errorCatalogo && (
                <div className="mb-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                  {errorCatalogo}
                </div>
              )}
              {productos.length === 0 && !loadingCatalogo && !errorCatalogo && (
                <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  No hay productos activos ni sin stock en el catálogo. Usa el modo{' '}
                  <strong>Producto nuevo</strong> en la línea o crea productos en
                  el menú <strong>Productos</strong>.
                </div>
              )}

              <div className="mb-4">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Proveedor *
                </label>
                <select
                  value={idProveedor}
                  onChange={(e) => setIdProveedor(e.target.value)}
                  className="w-full max-w-md rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/60"
                  required
                >
                  <option value="">Seleccione…</option>
                  {proveedores.map((p) => (
                    <option key={p.id_proveedor} value={p.id_proveedor}>
                      {p.nombre_proveedor} — {p.tipo_documento}{' '}
                      {p.numero_documento}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-medium text-slate-800">
                  Líneas de compra (precio del producto sin IVA; descuento solo
                  sobre producto; IVA 19 %)
                </span>
                <button
                  type="button"
                  onClick={agregarLinea}
                  className="text-sm font-medium text-blue-600 hover:text-blue-800"
                >
                  + Añadir línea
                </button>
              </div>

              <div className="overflow-x-auto border border-slate-200 rounded-lg flex-1 min-h-0 bg-white ring-1 ring-sky-100/35">
                <table className="mym-table min-w-full">
                  <thead className="mym-thead text-xs">
                    <tr>
                      <th className="px-2 py-2 text-left min-w-[220px]">
                        Producto (inventario o nuevo)
                      </th>
                      <th className="px-2 py-2 text-right w-20">Cant.</th>
                      <th className="px-2 py-2 text-right min-w-[6.5rem]">
                        P. unit. producto
                      </th>
                      <th className="px-2 py-2 text-right min-w-[6.5rem]">
                        P. unit. (IVA inc.)
                      </th>
                      <th className="px-2 py-2 text-right w-20">Desc. %</th>
                      <th className="px-2 py-2 text-right min-w-[7.5rem]">
                        Total línea
                      </th>
                      <th className="px-2 py-2 w-10" />
                    </tr>
                  </thead>
                  <tbody>
                    {lineas.map((linea, index) => (
                      <React.Fragment key={index}>
                      <tr>
                        <td className="px-2 py-2 align-top">
                          <div className="space-y-2">
                            {(linea.modo || 'catalogo') === 'nuevo' ? (
                              <div className="space-y-3 rounded-lg border-2 border-brand-yellow/40 bg-amber-50/50 p-3">
                                <p className="text-xs font-semibold text-slate-800">
                                  Producto que aún no está en inventario:{' '}    
                                </p>
                                <div>
                                  <label
                                    htmlFor={`nombre-nuevo-${index}`}
                                    className="block text-xs font-medium text-slate-700 mb-1"
                                  >
                                    Nombre del producto.*
                                  </label>
                                  <input
                                    id={`nombre-nuevo-${index}`}
                                    type="text"
                                    name={`nombre-producto-nuevo-${index}`}
                                    autoComplete="off"
                                    placeholder="Ej: Mouse Logitech M185, Cable HDMI 2m…"
                                    value={linea.nombre_nuevo || ''}
                                    onChange={(e) =>
                                      actualizarLinea(
                                        index,
                                        'nombre_nuevo',
                                        e.target.value
                                      )
                                    }
                                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 shadow-sm placeholder:font-normal placeholder:text-slate-400 focus:border-brand-yellow focus:outline-none focus:ring-2 focus:ring-brand-yellow/50"
                                  />
                                </div>
                                <div>
                                  <label
                                    htmlFor={`cat-nuevo-${index}`}
                                    className="block text-xs font-medium text-slate-700 mb-1"
                                  >
                                    Categoría *{' '}
                                    <span className="font-normal text-slate-500">
                                      (buscar o crear)
                                    </span>
                                  </label>
                                  <div className="flex gap-2 items-center">
                                    <div className="flex-1 min-w-0">
                                      <SelectCategoriaConBusqueda
                                        id={`cat-nuevo-${index}`}
                                        categorias={categorias}
                                        value={
                                          linea.id_categoria != null
                                            ? String(linea.id_categoria)
                                            : ''
                                        }
                                        onValueChange={(id) =>
                                          actualizarLinea(
                                            index,
                                            'id_categoria',
                                            id
                                          )
                                        }
                                        placeholder="Buscar categoría…"
                                        required
                                      />
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setAltaCategoriaLinea(index)
                                      }
                                      className="shrink-0 rounded-lg border border-slate-300 bg-white px-2 py-2 text-[11px] font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                                    >
                                      Nueva categoría
                                    </button>
                                  </div>
                                </div>
                                <div>
                                  <label
                                    htmlFor={`marca-nuevo-${index}`}
                                    className="block text-xs font-medium text-slate-700 mb-1"
                                  >
                                    Marca *{' '}
                                    <span className="font-normal text-slate-500">
                                      (buscar o crear)
                                    </span>
                                  </label>
                                  <div className="flex gap-2 items-center">
                                    <div className="flex-1 min-w-0">
                                      <SelectMarcaConBusqueda
                                        id={`marca-nuevo-${index}`}
                                        marcas={marcas}
                                        value={
                                          linea.id_marca != null
                                            ? String(linea.id_marca)
                                            : ''
                                        }
                                        onValueChange={(id) =>
                                          actualizarLinea(index, 'id_marca', id)
                                        }
                                        placeholder="Buscar marca por nombre…"
                                        required
                                      />
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => setAltaMarcaLinea(index)}
                                      className="shrink-0 rounded-lg border border-slate-300 bg-white px-2 py-2 text-[11px] font-semibold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                                    >
                                      Nueva marca
                                    </button>
                                  </div>
                                </div>
                                <button
                                  type="button"
                                  onClick={() =>
                                    cambiarModoLinea(index, 'catalogo')
                                  }
                                  className="w-full text-xs font-medium text-blue-700 hover:text-blue-900 py-1"
                                >
                                  ← Volver a elegir del inventario
                                </button>
                              </div>
                            ) : loadingCatalogo ? (
                              <p className="text-xs text-slate-500 py-1">
                                Cargando productos…
                              </p>
                            ) : (
                              <SelectProductoCompraConBusqueda
                                id={`prod-linea-compra-${index}`}
                                productos={productos}
                                value={
                                  linea.id_producto != null
                                    ? String(linea.id_producto)
                                    : ''
                                }
                                onValueChange={(id) =>
                                  actualizarLinea(index, 'id_producto', id)
                                }
                                placeholder="Buscar producto (nombre, ID, marca, categoría)…"
                                emptyCatalogMessage="— Sin productos: use «Producto nuevo»"
                              />
                            )}
                            {(linea.modo || 'catalogo') === 'catalogo' &&
                              !loadingCatalogo && (
                              <button
                                type="button"
                                onClick={() =>
                                  cambiarModoLinea(index, 'nuevo')
                                }
                                className="w-full rounded-lg border border-dashed border-brand-yellow/60 bg-white px-3 py-2 text-xs font-semibold text-brand-dark hover:bg-amber-50/80"
                              >
                                No está en la lista — escribir nombre de
                                producto nuevo
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="text"
                            inputMode="numeric"
                            value={linea.cantidad}
                            onChange={(e) =>
                              actualizarLinea(index, 'cantidad', e.target.value)
                            }
                            className="w-full rounded border border-slate-200 px-2 py-1.5 text-sm text-right"
                            required
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={linea.precio_unitario_sin_iva}
                            onChange={(e) =>
                              actualizarLinea(
                                index,
                                'precio_unitario_sin_iva',
                                e.target.value
                              )
                            }
                            className="w-full rounded border border-slate-200 px-2 py-1.5 text-sm text-right"
                            placeholder="Sin IVA"
                            required
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="text"
                            inputMode="decimal"
                            readOnly
                            tabIndex={-1}
                            value={
                              linea.precio_unitario_sin_iva === '' ||
                              linea.precio_unitario_sin_iva == null
                                ? ''
                                : String(
                                    precioConIvaDesdeSinIva(
                                      linea.precio_unitario_sin_iva
                                    )
                                  )
                            }
                            className="w-full rounded border border-slate-200 bg-slate-50 px-2 py-1.5 text-sm text-right text-slate-700"
                            placeholder="Con IVA"
                            aria-label="Precio unitario con IVA (calculado)"
                          />
                        </td>
                        <td className="px-2 py-2">
                          <input
                            type="text"
                            inputMode="decimal"
                            value={linea.descuento_pct}
                            onChange={(e) =>
                              actualizarLinea(
                                index,
                                'descuento_pct',
                                e.target.value
                              )
                            }
                            className="w-full rounded border border-slate-200 px-2 py-1.5 text-sm text-right"
                            placeholder="0"
                          />
                        </td>
                        <td className="px-2 py-2 text-right font-medium text-slate-800 whitespace-nowrap">
                          <MoneyAligned value={totalPagadoLinea(linea)} />
                        </td>
                        <td className="px-2 py-2">
                          {lineas.length > 1 && (
                            <button
                              type="button"
                              onClick={() => quitarLinea(index)}
                              className="text-red-500 hover:text-red-700 text-xs"
                              aria-label="Quitar línea"
                            >
                              ✕
                            </button>
                          )}
                        </td>
                      </tr>
                      <tr className="bg-slate-50/80">
                        <td
                          colSpan={7}
                          className="px-2 py-1.5 text-[11px] leading-snug text-slate-600 border-b border-slate-100"
                        >
                          {(() => {
                            const d = desgloseLinea(linea);
                            const prodCat =
                              (linea.modo || 'catalogo') === 'catalogo' &&
                              linea.id_producto
                                ? productos.find(
                                    (p) =>
                                      String(p.id_producto) ===
                                      String(linea.id_producto)
                                  )
                                : null;
                            const costoInv =
                              prodCat != null && Number(prodCat.costo) > 0
                                ? Number(prodCat.costo)
                                : null;
                            return (
                              <>
                                {costoInv != null && (
                                  <span className="mr-2">
                                    Costo en inventario (última compra):{' '}
                                    <strong>{formatCOP(costoInv)}</strong>
                                  </span>
                                )}
                                <span className="mr-2">
                                  <strong>Valor compra / und.:</strong>{' '}
                                  {formatCOP(d.precioUnitarioPago)}
                                </span>
                                <span className="mr-2 text-slate-500">
                                  Desglose IVA (DIAN, sobre lo pagado): base{' '}
                                  <strong>{formatCOP(d.baseGravableDianUnit)}</strong>
                                  {' + '}
                                  IVA {Math.round(IVA_COMPRA_FRACCION * 100)}%{' '}
                                  <strong>{formatCOP(d.ivaDianUnit)}</strong>
                                  {' = '}
                                  {formatCOP(d.precioUnitarioPago)}
                                </span>
                                <span className="text-slate-500">
                                  Línea: base {formatCOP(d.baseGravableDianLinea)} + IVA{' '}
                                  {formatCOP(d.ivaDianLinea)} ={' '}
                                  {formatCOP(d.totalPagadoLinea)}
                                </span>
                              </>
                            );
                          })()}
                        </td>
                      </tr>
                      </React.Fragment>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-4">
                <div className="text-xs text-slate-600 space-y-0.5">
                  <p>
                    Desglose IVA (control DIAN, sobre el total pagado): base{' '}
                    <strong>{formatCOP(totalesModal.baseDian)}</strong>
                    {' · '}
                    IVA {Math.round(IVA_COMPRA_FRACCION * 100)}%:{' '}
                    <strong>{formatCOP(totalesModal.ivaDian)}</strong>
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="text-sm text-slate-600">
                  <span className="font-medium text-slate-800">
                    Total pagado al proveedor:{' '}
                  </span>
                  <span className="text-lg font-semibold text-brand-dark">
                    {formatCOP(totalesModal.totalPagado)}
                  </span>
                </div>
                <div className="flex gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setShowModal(false);
                      setError('');
                    }}
                    className="btn-modal-dismiss"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={loading}
                    className="px-4 py-2 bg-brand-yellow text-brand-dark text-sm font-semibold rounded-lg hover:bg-yellow-400 disabled:opacity-50"
                  >
                    {loading ? 'Guardando…' : 'Registrar compra'}
                  </button>
                </div>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal ver detalle */}
      {detalleCompra && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-brand-dark/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-5xl rounded-xl bg-white shadow-xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 sticky top-0 bg-white">
              <h2 className="text-base font-semibold text-slate-900">
                Compra #{detalleCompra.id_compra}
              </h2>
              <button
                type="button"
                onClick={() => setDetalleCompra(null)}
                className="btn-modal-close-x"
                aria-label="Cerrar"
              >
                ×
              </button>
            </div>
            <div className="px-4 py-3 text-sm space-y-3">
              {loadingDetalle ? (
                <p className="text-slate-500">Cargando…</p>
              ) : (
                <>
                  <p>
                    <span className="text-slate-500">Proveedor:</span>{' '}
                    <strong>{detalleCompra.nombre_proveedor}</strong>
                  </p>
                  <p>
                    <span className="text-slate-500">Fecha:</span>{' '}
                    {detalleCompra.fecha_compra
                      ? new Date(detalleCompra.fecha_compra).toLocaleString(
                          'es-CO'
                        )
                      : '—'}
                  </p>
                  <p>
                    <span className="text-slate-500">Total pagado:</span>{' '}
                    <strong>{formatCOP(detalleCompra.total_compra)}</strong>
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-slate-500">Estado:</span>
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-xs font-medium border ${
                        detalleCompra.estado === 'anulada'
                          ? 'bg-slate-100 text-slate-700 border-slate-200'
                          : detalleCompra.estado === 'recibida'
                            ? 'bg-sky-50 text-sky-800 border-sky-200'
                            : detalleCompra.estado === 'registrada' &&
                                detalleCompra.tiene_productos_standby === false
                              ? 'bg-violet-50 text-violet-800 border-violet-200'
                              : 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      }`}
                    >
                      {detalleCompra.estado === 'anulada'
                        ? 'Anulada'
                        : detalleCompra.estado === 'recibida'
                          ? 'Recibida / autorizada'
                          : detalleCompra.estado === 'registrada' &&
                              detalleCompra.tiene_productos_standby === false
                            ? 'Autorizada (inventario activo)'
                            : 'Registrada'}
                    </span>
                  </div>
                  {detalleCompra.estado === 'anulada' &&
                    detalleCompra.motivo_anulacion && (
                      <div className="rounded-lg border border-amber-200 bg-amber-50/90 px-3 py-2 text-xs text-amber-950">
                        <span className="font-semibold">Motivo de anulación:</span>{' '}
                        <span className="whitespace-pre-wrap">
                          {detalleCompra.motivo_anulacion}
                        </span>
                      </div>
                    )}

                  {fechaLimiteAnulacionCompra(detalleCompra) != null &&
                    detalleCompra.estado === 'registrada' &&
                    detalleCompra.tiene_productos_standby !== false && (
                    <div className="rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2 text-xs text-slate-700 space-y-1">
                      <p>
                        <span className="text-slate-500">Tiempo de entrega (proveedor):</span>{' '}
                        <strong>
                          {Number(detalleCompra.proveedor_tiempo_entrega_dias) || 0} día(s)
                        </strong>
                      </p>
                      <p>
                        <span className="text-slate-500">Anulación de compra permitida hasta:</span>{' '}
                        <strong>
                          {fechaLimiteAnulacionCompra(detalleCompra).toLocaleDateString(
                            'es-CO',
                            { dateStyle: 'long' }
                          )}
                        </strong>{' '}
                        (inclusive).
                      </p>
                    </div>
                  )}

                  {detalleCompra.estado === 'recibida' && (
                    <div className="rounded-lg border border-sky-200 bg-sky-50/90 px-3 py-2 text-xs text-sky-950 leading-relaxed">
                      <span className="font-semibold">Compra recibida o autorizada.</span>{' '}
                      La anulación de la compra completa no está disponible (incluido antes del plazo
                      de entrega del proveedor).
                    </div>
                  )}

                  {detalleCompra.estado === 'registrada' &&
                    detalleCompra.tiene_productos_standby === false && (
                      <div className="rounded-lg border border-violet-200 bg-violet-50/90 px-3 py-2 text-xs text-violet-950 leading-relaxed">
                        <span className="font-semibold">Inventario activo.</span> Todos los productos de
                        esta compra ya están fuera de standby. La compra se considera autorizada; puede
                        confirmar el registro formal con «Compra autorizada» si aún no lo hizo.
                      </div>
                    )}

                  {detalleCompra.estado === 'registrada' &&
                    detalleCompra.tiene_productos_standby !== false &&
                    detalleCompra.puede_anular_por_plazo_entrega === false && (
                      <div className="rounded-lg border border-sky-200 bg-sky-50/90 px-3 py-2 text-xs text-sky-950 leading-relaxed">
                        <span className="font-semibold">No cumplió el tiempo estipulado de entrega acordado.</span>{' '}
                        Aun así, la compra puede anularse desde este registro. La anulación
                        revertirá los movimientos e inventario asociados a esta compra.
                      </div>
                    )}

                  <table className="mym-table w-full border border-slate-200 rounded-lg overflow-hidden mt-2 ring-1 ring-amber-100/40 text-xs sm:text-sm">
                    <thead className="mym-thead">
                      <tr>
                        <th className="text-left px-2 py-2">Producto</th>
                        <th className="text-right px-2 py-2">Cant.</th>
                        {mostrarColumnasRecepcion && (
                          <>
                            <th className="text-right px-2 py-2">Recibido</th>
                            <th className="text-left px-2 py-2">Observaciones</th>
                          </>
                        )}
                        <th className="text-right px-2 py-2">Precio Unit. + IVA</th>
                        <th className="text-right px-2 py-2">Desc. %</th>
                        <th className="text-right px-2 py-2">Base (DIAN)</th>
                        <th className="text-right px-2 py-2">IVA</th>
                        <th className="text-right px-2 py-2">Total compra</th>
                        <th className="text-left px-2 py-2">Inventario</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(detalleCompra.detalle || []).map((d) => {
                        const sub = Number(d.subtotal) || 0;
                        const { base: baseL, iva: ivaL, total: totL } =
                          desgloseIvaDianDesdeTotalPagado(sub);
                        const lista =
                          d.precio_lista_con_iva != null
                            ? Number(d.precio_lista_con_iva)
                            : null;
                        const pu = Number(d.precio_unitario) || 0;
                        const desc =
                          d.descuento_pct != null ? Number(d.descuento_pct) : 0;
                        return (
                          <tr key={d.id_detalle_compra_producto}>
                            <td className="px-2 py-2">{d.nombre_producto}</td>
                            <td className="px-2 py-2 text-right">{d.cantidad}</td>
                            {mostrarColumnasRecepcion && (
                              <>
                                <td className="px-2 py-2 text-right">
                                  {d.cantidad_recibida != null ? d.cantidad_recibida : '—'}
                                </td>
                                <td className="px-2 py-2 break-words max-w-[12rem] whitespace-normal">
                                  {d.observacion_recibida || '—'}
                                </td>
                              </>
                            )}
                            <td className="px-2 py-2 text-right whitespace-nowrap">
                              {lista != null
                                ? <MoneyAligned value={lista} />
                                : pu > 0
                                  ? <MoneyAligned value={pu} />
                                  : '—'}
                            </td>
                            <td className="px-2 py-2 text-right">
                              {desc > 0 ? `${desc}%` : '—'}
                            </td>
                            <td className="px-2 py-2 text-right font-medium whitespace-nowrap">
                              <MoneyAligned value={baseL} />
                            </td>
                            <td className="px-2 py-2 text-right whitespace-nowrap">
                              <MoneyAligned value={ivaL} />
                            </td>
                            <td className="px-2 py-2 text-right font-semibold whitespace-nowrap">
                              <MoneyAligned value={totL} />
                            </td>
                            <td className="px-2 py-2">
                              <span
                                className={`inline-flex rounded px-1.5 py-0.5 text-[11px] font-medium ${
                                  String(d.producto_estado || '').toLowerCase() === 'standby'
                                    ? 'bg-amber-100 text-amber-900'
                                    : 'bg-emerald-50 text-emerald-800'
                                }`}
                              >
                                {d.producto_estado || '—'}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                  <div className="text-right text-sm pt-2 border-t space-y-0.5">
                    <p>
                      Suma bases (desglose DIAN):{' '}
                      <strong>{formatCOP(resumenDetalleIva.baseDian)}</strong>
                    </p>
                    <p>
                      IVA {Math.round(IVA_COMPRA_FRACCION * 100)}%:{' '}
                      <strong>{formatCOP(resumenDetalleIva.ivaDian)}</strong>
                    </p>
                    <p>
                      Total pagado:{' '}
                      <strong>{formatCOP(resumenDetalleIva.totalPagado)}</strong>
                    </p>
                  </div>

                  <div className="flex flex-wrap justify-end gap-2 pt-4 border-t border-slate-200">
                    <button
                      type="button"
                      onClick={() => setDetalleCompra(null)}
                      className="btn-modal-dismiss-bordered py-2 text-sm"
                    >
                      Cerrar
                    </button>
                    {detalleCompra.estado === 'registrada' && (
                      <button
                        type="button"
                        onClick={() => {
                          setErrorRecepcion('');
                          setLineasRecepcion(
                            (detalleCompra.detalle || []).map((d) => ({
                              id_detalle_compra_producto:
                                d.id_detalle_compra_producto,
                              nombre_producto: d.nombre_producto,
                              cantidad: Number(d.cantidad) || 0,
                              cantidad_recibida:
                                d.cantidad_recibida != null
                                  ? Number(d.cantidad_recibida)
                                  : Number(d.cantidad) || 0,
                              observacion_recibida: d.observacion_recibida || ''
                            }))
                          );
                          setShowModalAutorizarCompra(true);
                        }}
                        className="rounded-lg border border-sky-300 bg-sky-50 px-4 py-2 text-sm font-semibold text-sky-900 hover:bg-sky-100"
                      >
                        Compra autorizada
                      </button>
                    )}
                    {puedeAnularCompraDetalle(detalleCompra) && (
                      <button
                        type="button"
                        onClick={() => {
                          setErrorAnular('');
                          setMotivoAnulacion('');
                          setShowModalAnular(true);
                        }}
                        className="rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-semibold text-red-700 hover:bg-red-50"
                      >
                        Anular compra
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {showModalAutorizarCompra && detalleCompra && (
        <div className="fixed inset-0 z-[47] flex items-center justify-center bg-brand-dark/55 backdrop-blur-sm p-4">
          <div
            className="w-full max-w-lg rounded-xl bg-white shadow-xl p-6 max-h-[90vh] overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="autorizar-compra-titulo"
          >
            <div className="mym-dialog-header flex items-start justify-between gap-3">
              <MymModalHeaderTitle
                title="Compra autorizada — pasar al inventario activo"
                titleId="autorizar-compra-titulo"
              />
              <button
                type="button"
                onClick={() => setShowModalAutorizarCompra(false)}
                className="btn-modal-close-x"
                aria-label="Cerrar"
              >
                ×
              </button>
            </div>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Compare la cantidad recibida con lo pedido antes de autorizar la compra.
              El valor de la compra se mantiene según la cantidad pedida en factura. Si ingresaron
              unidades adicionales, se sumarán al inventario como cortesía del proveedor.
            </p>
            <div className="rounded-lg border border-slate-200 bg-slate-50/90 p-4 mt-4 text-sm text-slate-700">
              <p className="font-semibold">Notas importantes</p>
              <ul className="list-disc list-inside space-y-1 mt-2 text-sm text-slate-700">
                <li>El total de la compra seguirá calculado con la cantidad pedida.</li>
                <li>La cantidad recibida se usa para ajustar el inventario.</li>
                <li>Si hay diferencia, agregue una observación en la línea correspondiente.</li>
              </ul>
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="mym-table w-full text-sm">
                <thead className="mym-thead">
                  <tr>
                    <th className="px-2 py-2 text-left">Producto</th>
                    <th className="px-2 py-2 text-right">Cant. pedida</th>
                    <th className="px-2 py-2 text-right">Cant. recibida</th>
                    <th className="px-2 py-2 text-left">Observaciones</th>
                  </tr>
                </thead>
                <tbody>
                  {lineasRecepcion.map((linea) => (
                    <tr key={linea.id_detalle_compra_producto}>
                      <td className="px-2 py-2">{linea.nombre_producto}</td>
                      <td className="px-2 py-2 text-right">{linea.cantidad}</td>
                      <td className="px-2 py-2 text-right">
                        <input
                          type="number"
                          min="0"
                          value={linea.cantidad_recibida}
                          onChange={(e) =>
                            actualizarLineaRecepcion(
                              linea.id_detalle_compra_producto,
                              'cantidad_recibida',
                              e.target.value === '' ? '' : Number(e.target.value)
                            )
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm text-right focus:outline-none focus:ring-2 focus:ring-brand-yellow/50"
                        />
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="text"
                          value={linea.observacion_recibida}
                          onChange={(e) =>
                            actualizarLineaRecepcion(
                              linea.id_detalle_compra_producto,
                              'observacion_recibida',
                              e.target.value
                            )
                          }
                          placeholder="Ej. falta 2, llegaron 4 de más..."
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/50"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {errorRecepcion && (
              <p className="text-sm text-red-600 mt-3">{errorRecepcion}</p>
            )}
            <div className="flex flex-col-reverse sm:flex-row gap-2 justify-end mt-6">
              <button
                type="button"
                onClick={() => {
                  setShowModalAutorizarCompra(false);
                  setLineasRecepcion([]);
                  setErrorRecepcion('');
                }}
                className="btn-modal-dismiss-bordered py-2.5"
              >
                Cerrar
              </button>
              <button
                type="button"
                disabled={marcandoRecibida}
                onClick={() => void enviarMarcarRecibida()}
                className="rounded-lg bg-brand-dark px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {marcandoRecibida ? 'Guardando…' : 'Confirmar compra autorizada'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showModalAnular && detalleCompra && (
        <div className="fixed inset-0 z-[45] flex items-center justify-center bg-brand-dark/55 backdrop-blur-sm p-4">
          <div
            className="w-full max-w-md rounded-xl bg-white shadow-xl p-6"
            role="dialog"
            aria-modal="true"
            aria-labelledby="anular-compra-titulo"
          >
            <div className="mym-dialog-header flex items-start justify-between gap-3">
              <MymModalHeaderTitle
                title={`Anular compra #${detalleCompra.id_compra}`}
                titleId="anular-compra-titulo"
              />
              <button
                type="button"
                onClick={() => setShowModalAnular(false)}
                className="btn-modal-close-x"
                aria-label="Cerrar"
              >
                ×
              </button>
            </div>
            <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900 leading-relaxed">
              <p className="font-semibold">No cumplió el tiempo estipulado de entrega acordado.</p>
              <p className="mt-1">
                Si anula esta compra, se revertirán las acciones registradas y el inventario
                asociado a este registro se actualizará en consecuencia.
              </p>
            </div>
            <p className="text-sm text-slate-600 mt-4 leading-relaxed">
              Indique el motivo de la anulación; quedará guardado para auditoría.
            </p>
            <label
              htmlFor="motivo-anulacion-compra"
              className="block text-xs font-medium text-slate-600 mt-4 mb-1"
            >
              Motivo u observación *
            </label>
            <textarea
              id="motivo-anulacion-compra"
              value={motivoAnulacion}
              onChange={(e) => setMotivoAnulacion(e.target.value)}
              rows={4}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-yellow/50"
              placeholder="Ej.: Factura duplicada, mercancía devuelta al proveedor, error de digitación…"
            />
            {errorAnular && (
              <p className="text-sm text-red-600 mt-2">{errorAnular}</p>
            )}
            <div className="flex flex-col-reverse sm:flex-row gap-2 justify-end mt-6">
              <button
                type="button"
                onClick={() => {
                  setShowModalAnular(false);
                  setMotivoAnulacion('');
                  setErrorAnular('');
                }}
                className="btn-modal-dismiss-bordered py-2.5"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={anulando}
                onClick={() => void enviarAnulacionCompra()}
                className="rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {anulando ? 'Anulando…' : 'Confirmar anulación'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Productos nuevos en la compra: completar ficha (imagen, precio, etc.) */}
      {showDialogCompletarFicha && colaCompletarProductos.length > 0 && (
        <div className="fixed inset-0 z-[58] flex items-center justify-center bg-brand-dark/50 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-xl bg-white shadow-xl p-6">
            <h3 className="text-lg font-semibold text-slate-900">
              Compra registrada correctamente
            </h3>
            {ultimaCompraId != null && (
              <p className="text-sm text-slate-500 mt-1">
                Compra #{ultimaCompraId}
              </p>
            )}
            <p className="text-sm text-slate-700 mt-4 leading-relaxed">
              Registró <strong>producto(s) nuevo(s)</strong> con nombre y datos
              mínimos. ¿Desea <strong>completar la ficha en inventario</strong>{' '}
              (imagen, precio de venta, stock mínimo, etc.)?
            </p>
            <ul className="mt-3 text-sm text-slate-800 list-disc list-inside space-y-1">
              {colaCompletarProductos.map((p) => (
                <li key={p.id_producto}>{p.nombre_producto}</li>
              ))}
            </ul>
            <div className="flex flex-col-reverse sm:flex-row gap-2 justify-end mt-6">
              <button
                type="button"
                onClick={() => {
                  setShowDialogCompletarFicha(false);
                  setColaCompletarProductos([]);
                }}
                className="btn-modal-dismiss-bordered py-2.5"
              >
                Enviar, Stanbay
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowDialogCompletarFicha(false);
                  setProductoIdModal(colaCompletarProductos[0].id_producto);
                  setShowNuevoProductoModal(true);
                }}
                className="px-4 py-2.5 rounded-lg bg-brand-yellow text-brand-dark text-sm font-semibold hover:bg-yellow-400 shadow-sm"
              >
                Sí, completar ficha
              </button>
            </div>
          </div>
        </div>
      )}

      <NuevaCategoriaRapidaModal
        open={altaCategoriaLinea !== null}
        onClose={() => setAltaCategoriaLinea(null)}
        onCreada={async (id) => {
          const idx = altaCategoriaLinea;
          await cargarCatalogos();
          if (idx != null) {
            actualizarLinea(idx, 'id_categoria', String(id));
          }
        }}
      />
      <NuevaMarcaRapidaModal
        open={altaMarcaLinea !== null}
        onClose={() => setAltaMarcaLinea(null)}
        onCreada={async (id) => {
          const idx = altaMarcaLinea;
          await cargarCatalogos();
          if (idx != null) {
            actualizarLinea(idx, 'id_marca', String(id));
          }
        }}
      />

      <NuevoProductoModal
        key={productoIdModal ?? 'crear-vacio'}
        open={showNuevoProductoModal}
        productoId={productoIdModal}
        title={
          productoIdModal
            ? 'Completar ficha del producto'
            : 'Nuevo producto en inventario'
        }
        onClose={() => {
          setShowNuevoProductoModal(false);
          setProductoIdModal(null);
          setIdCompraTrasFichaAutorizar(null);
        }}
        onSuccess={handleProductoModalExitoso}
      />
    </div>
  );
}
