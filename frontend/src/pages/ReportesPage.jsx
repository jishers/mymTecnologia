import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { getStoredToken } from '../context/AuthContext.jsx';
import {
  buildCsvConsolidatedBlob,
  buildCsvReportBlob,
  buildPdfConsolidatedBlob,
  buildPdfReportBlob,
  buildXlsxMultiSheetBlob,
  buildXlsxReportBlob,
  downloadBlobAsFile,
  downloadCsvReport,
  downloadPdfReport,
  downloadXlsxReport
} from '../utils/exportReportFormats.js';
import { formatCOP } from '../utils/currency.js';
import { MymModalHeaderTitle } from '../components/MymBrandLogo.jsx';
import { MoneyAligned } from '../components/MoneyAligned.jsx';

const LIMIT_PAGE = 150;
const MAX_PAGES = 80;

function hoyISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function inicioMesISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}-01`;
}

const FORMATOS_SALIDA = [
  {
    id: 'xlsx',
    label: 'Excel (.xlsx)',
    descripcion: 'Hoja de cálculo con columnas y filas separadas; ideal para filtrar y ordenar.'
  },
  {
    id: 'csv',
    label: 'CSV (.csv)',
    descripcion: 'Texto separado por comas; útil para importar en otros programas.'
  },
  {
    id: 'pdf',
    label: 'PDF (.pdf)',
    descripcion: 'Documento con tabla por columnas, listo para imprimir o archivar.'
  }
];

const TIPOS_REPORTE = [
  {
    id: 'ventas',
    label: 'Ventas',
    descripcion: 'Listado de ventas en el rango de fechas (cliente, total, estado, método de pago).'
  },
  {
    id: 'facturas',
    label: 'Facturas',
    descripcion: 'Facturas emitidas en el rango (número, totales, cliente, venta asociada).'
  },
  {
    id: 'compras',
    label: 'Compras',
    descripcion: 'Compras a proveedores en el rango (proveedor, total, estado).'
  },
  {
    id: 'inventario',
    label: 'Inventario (productos)',
    descripcion: 'Productos activos con stock y precios (instantáneo, sin filtro de fechas).'
  },
  {
    id: 'consolidado',
    label: 'Todos los reportes (un solo archivo)',
    descripcion:
      'Ventas, facturas, compras e inventario en un solo archivo: Excel con una hoja por tipo, PDF por secciones o CSV por bloques. Indique fechas (tres primeros usan el rango; inventario es el listado actual).'
  }
];

const ORDEN_TIPOS_CONSOLIDADO = ['ventas', 'facturas', 'compras', 'inventario'];

function authHeaders() {
  const t = getStoredToken();
  return t ? { Authorization: `Bearer ${t}` } : {};
}

async function fetchTodasLasPaginas(path, buildSearchParams) {
  const headers = { ...authHeaders(), Accept: 'application/json' };
  const all = [];
  let page = 1;
  let totalPages = 1;

  do {
    const params = buildSearchParams(page, LIMIT_PAGE);
    const res = await fetch(`/api/${path}?${params.toString()}`, { headers });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.mensaje || `Error ${res.status} al obtener datos`);
    }
    const chunk = Array.isArray(data.data) ? data.data : [];
    all.push(...chunk);
    const tp = parseInt(data.totalPages, 10);
    totalPages = Number.isFinite(tp) && tp > 0 ? tp : 1;
    page += 1;
    if (page > MAX_PAGES) break;
  } while (page <= totalPages);

  return all;
}

function nombreClienteVenta(v) {
  return [v.nombre_cliente, v.apellido_cliente].filter(Boolean).join(' ').trim() || '—';
}

function nombreClienteFactura(f) {
  return [f.nombre_cliente, f.apellido_cliente].filter(Boolean).join(' ').trim() || '—';
}

async function obtenerDatosReportePorTipo(tipoId, desde, hasta) {
  if (tipoId === 'ventas') {
    const rowsRaw = await fetchTodasLasPaginas('ventas', (page, limit) => {
      const p = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        desde,
        hasta
      });
      return p;
    });
    const headers = [
      'ID venta',
      'Fecha',
      'Estado',
      'Total',
      'Método pago',
      'ID cliente',
      'Cliente'
    ];
    const keys = ['_id', '_fecha', '_estado', '_total', '_mp', '_idc', '_nom'];
    const rows = rowsRaw.map((v) => ({
      _id: v.id_venta,
      _fecha: v.fecha_venta,
      _estado: v.estado,
      _total: v.total,
      _mp: v.metodo_pago,
      _idc: v.id_cliente ?? '',
      _nom: nombreClienteVenta(v)
    }));
    return { tipoId, slug: 'ventas', headers, keys, rows };
  }
  if (tipoId === 'facturas') {
    const rowsRaw = await fetchTodasLasPaginas('facturas', (page, limit) => {
      const p = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        desde,
        hasta
      });
      return p;
    });
    const headers = [
      'ID factura',
      'Número',
      'Fecha emisión',
      'Estado',
      'Total',
      'ID venta',
      'Cliente',
      'Doc. cliente'
    ];
    const keys = ['_id', '_num', '_fe', '_est', '_tot', '_iv', '_cli', '_doc'];
    const rows = rowsRaw.map((f) => ({
      _id: f.id_factura,
      _num: f.numero_factura,
      _fe: f.fecha_emision,
      _est: f.estado,
      _tot: f.total,
      _iv: f.id_venta,
      _cli: nombreClienteFactura(f),
      _doc: f.numero_documento ?? ''
    }));
    return { tipoId, slug: 'facturas', headers, keys, rows };
  }
  if (tipoId === 'compras') {
    const rowsRaw = await fetchTodasLasPaginas('compras', (page, limit) => {
      const p = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        desde,
        hasta
      });
      return p;
    });
    const headers = [
      'ID compra',
      'Fecha',
      'Estado',
      'Total',
      'ID proveedor',
      'Proveedor',
      'Doc. proveedor'
    ];
    const keys = ['_ic', '_fc', '_es', '_to', '_ip', '_np', '_dp'];
    const rows = rowsRaw.map((c) => ({
      _ic: c.id_compra,
      _fc: c.fecha_compra,
      _es: c.estado,
      _to: c.total_compra,
      _ip: c.id_proveedor,
      _np: c.nombre_proveedor ?? '',
      _dp: c.prov_num_doc ?? ''
    }));
    return { tipoId, slug: 'compras', headers, keys, rows };
  }
  if (tipoId === 'inventario') {
    const rowsRaw = await fetchTodasLasPaginas('productos', (page, limit) => {
      const p = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        estado: 'activo'
      });
      return p;
    });
    const headers = [
      'ID',
      'Nombre',
      'Stock',
      'Precio venta',
      'Costo',
      'Estado',
      'Categoría',
      'Marca'
    ];
    const keys = ['_id', '_nom', '_st', '_pv', '_co', '_es', '_cat', '_mar'];
    const rows = rowsRaw.map((p) => ({
      _id: p.id_producto,
      _nom: p.nombre_producto,
      _st: p.stock_actual,
      _pv: p.precio_producto_venta,
      _co: p.costo ?? '',
      _es: p.estado,
      _cat: p.nombre_categoria ?? '',
      _mar: p.nombre_marca ?? ''
    }));
    return { tipoId, slug: 'inventario_productos', headers, keys, rows };
  }
  throw new Error('Tipo de reporte no reconocido');
}

function parseDescripcionReporte(descripcion) {
  if (descripcion == null || descripcion === '') return {};
  if (typeof descripcion === 'object') return descripcion;
  try {
    return JSON.parse(String(descripcion));
  } catch {
    return {};
  }
}

function formatoFechaHora(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('es-CO', {
      dateStyle: 'short',
      timeStyle: 'short'
    });
  } catch {
    return String(iso);
  }
}

function periodoDesdeMeta(meta, tablaAfectada) {
  if (meta.fecha_desde && meta.fecha_hasta) {
    const rango = `${meta.fecha_desde} al ${meta.fecha_hasta}`;
    if (tablaAfectada === 'consolidado' || meta.tipo_reporte === 'consolidado') {
      return `${rango} · inventario actual`;
    }
    return rango;
  }
  if (tablaAfectada === 'inventario' || meta.tipo_reporte === 'inventario') {
    return 'Instantáneo (sin rango)';
  }
  return '—';
}

function crearMetaReporte(title, period) {
  return {
    companyName: 'MYM Tecnología',
    reportTitle: title,
    period,
    generatedOn: new Date().toLocaleString('es-CO', {
      dateStyle: 'short',
      timeStyle: 'short'
    })
  };
}

export function ReportesPage() {
  const [modalOpen, setModalOpen] = useState(false);
  const [formatoSalida, setFormatoSalida] = useState('xlsx');
  const [tipo, setTipo] = useState('ventas');
  const [desde, setDesde] = useState(inicioMesISO);
  const [hasta, setHasta] = useState(hoyISO);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [ultimoResumen, setUltimoResumen] = useState(null);
  const [exitoMsg, setExitoMsg] = useState('');
  const [descargaPendiente, setDescargaPendiente] = useState(null);
  const [historial, setHistorial] = useState([]);
  const [histLoading, setHistLoading] = useState(false);
  const [histError, setHistError] = useState('');
  const [histPage, setHistPage] = useState(1);
  const [histTotalPages, setHistTotalPages] = useState(1);
  const [histTotal, setHistTotal] = useState(0);
  const histLimit = 15;

  const [evalDesde, setEvalDesde] = useState(inicioMesISO);
  const [evalHasta, setEvalHasta] = useState(hoyISO);
  const [evalLoading, setEvalLoading] = useState(false);
  const [evalError, setEvalError] = useState('');
  const [evalData, setEvalData] = useState(null);
  /** xlsx | csv | pdf */
  const [evalFormatoExport, setEvalFormatoExport] = useState('xlsx');
  /** 'todos' = todas las compras del rango; 'producto' = solo ese ítem (proveedores relacionados) */
  const [evalAlcance, setEvalAlcance] = useState('todos');
  const [evalIdProducto, setEvalIdProducto] = useState('');
  const [evalProductosLista, setEvalProductosLista] = useState([]);
  const [evalBuscarProducto, setEvalBuscarProducto] = useState('');

  const productosFiltradosEval = useMemo(() => {
    const q = evalBuscarProducto.trim().toLowerCase();
    if (!q) return evalProductosLista;
    return evalProductosLista.filter(
      (p) =>
        String(p.nombre_producto || '')
          .toLowerCase()
          .includes(q) || String(p.id_producto).includes(q)
    );
  }, [evalProductosLista, evalBuscarProducto]);

  useEffect(() => {
    let cancel = false;
    fetch('/api/productos?estado=activo&limit=500&page=1', {
      headers: { ...authHeaders(), Accept: 'application/json' }
    })
      .then((r) => (r.ok ? r.json() : {}))
      .then((d) => {
        const list = Array.isArray(d?.data)
          ? d.data
          : Array.isArray(d?.productos)
            ? d.productos
            : [];
        if (!cancel) setEvalProductosLista(list);
      })
      .catch(() => {
        if (!cancel) setEvalProductosLista([]);
      });
    return () => {
      cancel = true;
    };
  }, []);

  const usaFechas = tipo !== 'inventario';

  const metaTipo = useMemo(() => TIPOS_REPORTE.find((t) => t.id === tipo), [tipo]);
  const metaFormato = useMemo(
    () => FORMATOS_SALIDA.find((f) => f.id === formatoSalida),
    [formatoSalida]
  );

  const cargarHistorial = useCallback(
    async (pageArg) => {
      const page = pageArg != null ? pageArg : histPage;
      try {
        setHistLoading(true);
        setHistError('');
        const params = new URLSearchParams({
          page: String(page),
          limit: String(histLimit)
        });
        const res = await fetch(`/api/reportes/historial?${params}`, {
          headers: { ...authHeaders(), Accept: 'application/json' }
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(data.mensaje || 'No se pudo cargar el historial');
        }
        setHistorial(Array.isArray(data.data) ? data.data : []);
        setHistTotalPages(Math.max(1, Number(data.totalPages) || 1));
        setHistTotal(Number(data.total) || 0);
      } catch (e) {
        setHistError(e.message || 'Error al cargar historial');
        setHistorial([]);
      } finally {
        setHistLoading(false);
      }
    },
    [histPage, histLimit]
  );

  useEffect(() => {
    void cargarHistorial();
  }, [histPage, cargarHistorial]);

  const cargarEvaluacionProveedores = useCallback(async () => {
    setEvalError('');
    setEvalData(null);
    if (!evalDesde || !evalHasta) {
      setEvalError('Indique fecha desde y hasta');
      return;
    }
    if (evalDesde > evalHasta) {
      setEvalError('La fecha «desde» no puede ser posterior a «hasta»');
      return;
    }
    if (evalAlcance === 'producto') {
      const id = String(evalIdProducto || '').trim();
      if (!id) {
        setEvalError('Elija un producto para comparar proveedores relacionados.');
        return;
      }
    }
    try {
      setEvalLoading(true);
      const params = new URLSearchParams({ desde: evalDesde, hasta: evalHasta });
      if (evalAlcance === 'producto' && evalIdProducto) {
        params.set('id_producto', String(evalIdProducto));
      }
      const res = await fetch(`/api/reportes/evaluacion-proveedores?${params}`, {
        headers: { ...authHeaders(), Accept: 'application/json' }
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.mensaje || 'No se pudo cargar la evaluación');
      setEvalData(data);
    } catch (e) {
      setEvalError(e.message || 'Error al analizar');
    } finally {
      setEvalLoading(false);
    }
  }, [evalDesde, evalHasta, evalAlcance, evalIdProducto]);

  const exportarEvaluacionRanking = useCallback(() => {
    if (!evalData?.proveedores?.length) return;
    const headers = [
      'ID proveedor',
      'Proveedor',
      'Índice %',
      'Score precio',
      'Score entrega',
      'Score descuento',
      'Días entrega',
      'Desc. prom. %',
      'Total comprado',
      'Unidades',
      'Productos distintos'
    ];
    const keys = [
      '_id',
      '_nom',
      '_ix',
      '_sp',
      '_se',
      '_sd',
      '_dt',
      '_dp',
      '_tot',
      '_un',
      '_pr'
    ];
    const rows = evalData.proveedores.map((p) => ({
      _id: p.id_proveedor,
      _nom: p.nombre_proveedor,
      _ix: p.indice_proveedor,
      _sp: p.score_precio,
      _se: p.score_entrega,
      _sd: p.score_descuento,
      _dt: p.tiempo_entrega_dias ?? '',
      _dp: p.promedio_descuento_pct,
      _tot: p.total_comprado,
      _un: p.unidades_totales,
      _pr: p.productos_distintos
    }));
    const stamp = hoyISO().replace(/-/g, '');
    const sufijoProd =
      evalData?.id_producto != null ? `_producto${evalData.id_producto}` : '';
    const baseNombre = `evaluacion_proveedores_${evalDesde}_${evalHasta}${sufijoProd}_${stamp}`;
    const reportTitle = evalData?.nombre_producto_filtro
      ? `Evaluación de proveedores · ${evalData.nombre_producto_filtro}`
      : 'Evaluación de proveedores';
    const periodo = `${evalDesde} al ${evalHasta}`;
    const meta = crearMetaReporte(reportTitle, periodo);
    const tituloPdf = `MYM Tecnología — ${reportTitle} (${periodo})`;

    if (evalFormatoExport === 'xlsx') {
      downloadXlsxReport(`${baseNombre}.xlsx`, headers, keys, rows, meta);
    } else if (evalFormatoExport === 'pdf') {
      downloadPdfReport(`${baseNombre}.pdf`, tituloPdf, headers, keys, rows, meta);
    } else {
      downloadCsvReport(`${baseNombre}.csv`, headers, keys, rows, meta);
    }
  }, [evalData, evalFormatoExport, evalDesde, evalHasta]);

  const generarReporte = useCallback(async () => {
    setError('');
    setExitoMsg('');
    setUltimoResumen(null);
    setDescargaPendiente(null);
    setLoading(true);
    try {
      if (usaFechas && (!desde || !hasta)) {
        throw new Error('Indique fecha desde y hasta');
      }
      if (usaFechas && desde > hasta) {
        throw new Error('La fecha «desde» no puede ser posterior a «hasta»');
      }

      const stamp = hoyISO().replace(/-/g, '');
      const ext =
        formatoSalida === 'xlsx' ? 'xlsx' : formatoSalida === 'pdf' ? 'pdf' : 'csv';

      if (tipo === 'consolidado') {
        const payloads = [];
        for (const tid of ORDEN_TIPOS_CONSOLIDADO) {
          payloads.push(await obtenerDatosReportePorTipo(tid, desde, hasta));
        }
        const sections = payloads.map((p) => {
          const label = TIPOS_REPORTE.find((t) => t.id === p.tipoId)?.label ?? p.tipoId;
          return {
            title: label,
            sheetName: label,
            headers: p.headers,
            keys: p.keys,
            rows: p.rows
          };
        });
        const nombreArchivo = `reporte_consolidado_${stamp}.${ext}`;
        const periodText = `${desde} al ${hasta} · inventario actual`;
        const meta = crearMetaReporte('Todos los reportes', periodText);
        let blob;
        if (formatoSalida === 'xlsx') {
          blob = buildXlsxMultiSheetBlob(sections, meta);
        } else if (formatoSalida === 'pdf') {
          blob = buildPdfConsolidatedBlob(
            `MYM Tecnología — Todos los reportes (${desde} al ${hasta}; inventario actual)`,
            sections,
            meta
          );
        } else {
          blob = buildCsvConsolidatedBlob(sections, meta);
        }
        const totalFilas = payloads.reduce((sum, p) => sum + p.rows.length, 0);
        try {
          const reg = await fetch('/api/reportes/registro', {
            method: 'POST',
            headers: {
              ...authHeaders(),
              'Content-Type': 'application/json',
              Accept: 'application/json'
            },
            body: JSON.stringify({
              tipo_reporte: 'consolidado',
              tipo_label: metaTipo?.label ?? 'Todos los reportes (un solo archivo)',
              nombre_archivo: nombreArchivo,
              filas: totalFilas,
              fecha_desde: desde,
              fecha_hasta: hasta,
              formato_exportacion: formatoSalida
            })
          });
          if (!reg.ok) {
            const d = await reg.json().catch(() => ({}));
            console.warn('Historial de reportes:', d.mensaje || reg.status);
          }
        } catch (e) {
          console.warn('No se registró el reporte en servidor:', e);
        }
        setHistPage(1);
        await cargarHistorial(1);
        setUltimoResumen({ filas: totalFilas, tipo: metaTipo?.label ?? tipo });
        const etiquetaFmt = metaFormato?.label ?? formatoSalida.toUpperCase();
        setDescargaPendiente({ blob, filename: nombreArchivo });
        setExitoMsg(
          `Reporte ${etiquetaFmt} consolidado listo (${totalFilas} filas en 4 secciones). Registrado en el historial. Pulse «Descargar archivo» abajo.`
        );
        return;
      }

      const p = await obtenerDatosReportePorTipo(tipo, desde, hasta);
      const { headers, keys, rows, slug } = p;
      const baseNombre = `reporte_${slug}_${stamp}`;
      const nombreArchivo = `${baseNombre}.${ext}`;
      const periodText = usaFechas ? `${desde} al ${hasta}` : 'Instantáneo';
      const reportTitle = `${metaTipo?.label ?? tipo}`;
      const meta = crearMetaReporte(reportTitle, periodText);

      let blob;
      if (formatoSalida === 'xlsx') {
        blob = buildXlsxReportBlob(headers, keys, rows, meta);
      } else if (formatoSalida === 'pdf') {
        blob = buildPdfReportBlob(
          `MYM Tecnología — ${reportTitle}`,
          headers,
          keys,
          rows,
          meta
        );
      } else {
        blob = buildCsvReportBlob(headers, keys, rows, meta);
      }

      try {
        const reg = await fetch('/api/reportes/registro', {
          method: 'POST',
          headers: {
            ...authHeaders(),
            'Content-Type': 'application/json',
            Accept: 'application/json'
          },
          body: JSON.stringify({
            tipo_reporte: tipo,
            tipo_label: metaTipo?.label ?? tipo,
            nombre_archivo: nombreArchivo,
            filas: rows.length,
            fecha_desde: usaFechas ? desde : null,
            fecha_hasta: usaFechas ? hasta : null,
            formato_exportacion: formatoSalida
          })
        });
        if (!reg.ok) {
          const d = await reg.json().catch(() => ({}));
          console.warn('Historial de reportes:', d.mensaje || reg.status);
        }
      } catch (e) {
        console.warn('No se registró el reporte en servidor:', e);
      }

      setHistPage(1);
      await cargarHistorial(1);

      setUltimoResumen({ filas: rows.length, tipo: metaTipo?.label ?? tipo });
      const etiquetaFmt = metaFormato?.label ?? formatoSalida.toUpperCase();
      setDescargaPendiente({ blob, filename: nombreArchivo });
      setExitoMsg(
        `Reporte ${etiquetaFmt} listo (${rows.length} filas). Registrado en el historial. Pulse «Descargar archivo» abajo.`
      );
    } catch (e) {
      setError(e.message || 'No se pudo generar el reporte');
    } finally {
      setLoading(false);
    }
  }, [
    tipo,
    desde,
    hasta,
    usaFechas,
    metaTipo,
    metaFormato,
    formatoSalida,
    cargarHistorial
  ]);

  const bloqueDescargaManual =
    descargaPendiente == null ? null : (
      <div className="flex justify-center">
        <button
          type="button"
          className="inline-flex items-center justify-center rounded-lg bg-brand-dark px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all duration-200 hover:-translate-y-0.5 hover:bg-brand-yellow hover:text-brand-dark hover:shadow-md active:translate-y-0 active:bg-yellow-400 active:text-brand-dark active:shadow-sm"
          onClick={() => {
            downloadBlobAsFile(descargaPendiente.blob, descargaPendiente.filename);
            setDescargaPendiente(null);
          }}
        >
          Descargar archivo
        </button>
      </div>
    );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl md:text-4xl lg:text-5xl font-semibold leading-normal pb-3 bg-gradient-to-r from-slate-900 via-brand-yellow to-slate-900 bg-[length:30%_100%] bg-clip-text text-transparent animate-shine">Reportes</h1>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="mt-4 inline-flex items-center rounded-lg bg-brand-dark px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 transition-colors"
        >
          Abrir generador de reportes
        </button>
        {!modalOpen && bloqueDescargaManual && (
          <div className="mt-4 max-w-lg mx-auto">{bloqueDescargaManual}</div>
        )}
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm ring-1 ring-amber-100/30">
        <div className="border-b border-slate-100 bg-gradient-to-r from-amber-50/50 via-white to-slate-50/80 px-4 py-3">
          <h2 className="text-base font-semibold text-slate-900">
            Evaluación de proveedores (compras)
          </h2>
          <p className="mt-1 text-xs text-slate-600 leading-relaxed">
            Cruza las compras registradas por producto y proveedor: precio promedio pagado, descuentos
            en líneas y tiempo de entrega declarado en la ficha del proveedor.
          </p>
        </div>
        <div className="p-4 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
            <div>
              <label className="block text-[11px] font-medium text-slate-500">Desde</label>
              <input
                type="date"
                value={evalDesde}
                onChange={(e) => setEvalDesde(e.target.value)}
                className="mt-0.5 rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500">Hasta</label>
              <input
                type="date"
                value={evalHasta}
                onChange={(e) => setEvalHasta(e.target.value)}
                className="mt-0.5 rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-3 sm:p-4 space-y-3">
            <p className="text-xs font-semibold text-slate-800">Alcance de la comparación</p>
            <div className="flex flex-col gap-2">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="radio"
                  name="eval-alcance"
                  className="mt-0.5"
                  checked={evalAlcance === 'todos'}
                  onChange={() => {
                    setEvalAlcance('todos');
                    setEvalData(null);
                  }}
                />
                <span className="text-sm text-slate-800 leading-snug">
                  <strong>Todos los proveedores</strong> — usa todas las líneas de compra del período
                  para el ranking y el comparativo por producto.
                </span>
              </label>
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="radio"
                  name="eval-alcance"
                  className="mt-0.5"
                  checked={evalAlcance === 'producto'}
                  onChange={() => {
                    setEvalAlcance('producto');
                    setEvalData(null);
                  }}
                />
                <span className="text-sm text-slate-800 leading-snug">
                  <strong>Un producto</strong> — solo proveedores que compraron ese ítem en el rango;
                  el índice y las tablas se calculan solo para ese producto.
                </span>
              </label>
            </div>
            {evalAlcance === 'producto' && (
              <div className="pt-1 space-y-2 max-w-xl">
                <div>
                  <label
                    className="block text-[11px] font-medium text-slate-500 mb-1"
                    htmlFor="eval-buscar-prod"
                  >
                    Acotar la lista de productos (opcional)
                  </label>
                  <input
                    id="eval-buscar-prod"
                    type="search"
                    value={evalBuscarProducto}
                    onChange={(e) => setEvalBuscarProducto(e.target.value)}
                    placeholder="Nombre o ID…"
                    title="Solo filtra las opciones del desplegable de abajo para encontrar el producto más rápido. No ejecuta el análisis."
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                    autoComplete="off"
                  />
                  <p className="mt-1 text-[11px] text-slate-500 leading-snug">
                    Ayuda a localizar un ítem en listas largas; la evaluación la lanza el botón «Analizar
                    compras» después de elegir el producto.
                  </p>
                </div>
                <div>
                  <label
                    className="block text-[11px] font-medium text-slate-500 mb-1"
                    htmlFor="eval-select-prod"
                  >
                    Producto *
                  </label>
                  <select
                    id="eval-select-prod"
                    value={evalIdProducto}
                    onChange={(e) => setEvalIdProducto(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    <option value="">— Elija un producto —</option>
                    {productosFiltradosEval.map((p) => (
                      <option key={p.id_producto} value={String(p.id_producto)}>
                        {p.nombre_producto || `Producto #${p.id_producto}`}
                      </option>
                    ))}
                  </select>
                  {productosFiltradosEval.length === 0 && (
                    <p className="mt-1 text-[11px] text-slate-500">Ningún producto coincide con la búsqueda.</p>
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end">
            <button
              type="button"
              disabled={evalLoading}
              onClick={() => void cargarEvaluacionProveedores()}
              className="rounded-lg bg-brand-yellow px-4 py-2 text-sm font-semibold text-brand-dark hover:bg-yellow-400 disabled:opacity-50"
            >
              {evalLoading ? 'Analizando…' : 'Analizar compras'}
            </button>
            {evalData?.proveedores?.length > 0 && (
              <>
                <div>
                  <label className="block text-[11px] font-medium text-slate-500">
                    Formato de archivo
                  </label>
                  <select
                    value={evalFormatoExport}
                    onChange={(e) => setEvalFormatoExport(e.target.value)}
                    className="mt-0.5 min-w-[200px] rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
                  >
                    <option value="xlsx">Excel (.xlsx)</option>
                    <option value="csv">CSV (.csv)</option>
                    <option value="pdf">PDF (.pdf)</option>
                  </select>
                </div>
                <button
                  type="button"
                  onClick={exportarEvaluacionRanking}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 hover:bg-slate-50"
                >
                  Exportar ranking
                </button>
              </>
            )}
          </div>

          {evalError && (
            <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
              {evalError}
            </div>
          )}

          {evalData?.mensaje && !evalData?.proveedores?.length && (
            <p className="text-sm text-slate-600">{evalData.mensaje}</p>
          )}

          {evalData?.pesos?.leyenda && (
            <p className="text-xs text-slate-500 leading-relaxed border-l-2 border-brand-yellow pl-3">
              {evalData.pesos.leyenda}
            </p>
          )}

          {evalData?.lineas_analizadas != null && evalData.lineas_analizadas > 0 && (
            <p className="text-xs text-slate-500">
              Líneas de detalle analizadas: <strong>{evalData.lineas_analizadas}</strong>
            </p>
          )}

          {evalData?.id_producto != null && evalData.nombre_producto_filtro && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-950">
              <span className="font-semibold">Producto seleccionado:</span>{' '}
              {evalData.nombre_producto_filtro}
              <span className="text-amber-900/90">
                {' '}
                — el índice y las tablas usan únicamente las compras de este ítem en el rango.
              </span>
            </div>
          )}

          {evalData?.productos?.length > 0 && evalData.id_producto != null && (
            <div className="rounded-xl border-2 border-brand-yellow/40 bg-brand-light/30 p-4 space-y-3">
              <h3 className="text-sm font-bold text-brand-dark">
                Detalle por proveedor (producto seleccionado)
              </h3>
              <p className="text-xs text-slate-600">
                Proveedores con al menos una compra de este producto en el período; precio y descuento
                promedio por unidad según líneas registradas.
              </p>
              <div className="space-y-4">
                {evalData.productos.map((pr) => (
                  <div key={pr.id_producto} className="rounded-lg border border-slate-100 bg-white p-3">
                    <p className="text-sm font-medium text-slate-900">{pr.nombre_producto}</p>
                    <div className="mt-2 overflow-x-auto">
                      <table className="mym-table min-w-[480px] w-full text-xs">
                        <thead className="mym-thead">
                          <tr>
                            <th className="px-2 py-1.5 text-left">Proveedor</th>
                            <th className="px-2 py-1.5 text-right">Precio prom. / u.</th>
                            <th className="px-2 py-1.5 text-right">Desc. prom.</th>
                            <th className="px-2 py-1.5 text-right">Cant.</th>
                            <th className="px-2 py-1.5 text-right">Subtotal</th>
                            <th className="px-2 py-1.5 text-center">Mejor precio</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pr.proveedores.map((pv) => (
                            <tr key={`${pr.id_producto}-${pv.id_proveedor}`}>
                              <td className="px-2 py-1.5">{pv.nombre_proveedor ?? `#${pv.id_proveedor}`}</td>
                              <td className="px-2 py-1.5 text-right tabular-nums">
                                <MoneyAligned value={pv.precio_promedio_unitario} />
                              </td>
                              <td className="px-2 py-1.5 text-right tabular-nums">{pv.descuento_promedio_pct}%</td>
                              <td className="px-2 py-1.5 text-right tabular-nums">{pv.cantidad_comprada}</td>
                              <td className="px-2 py-1.5 text-right tabular-nums">
                                <MoneyAligned value={pv.subtotal} />
                              </td>
                              <td className="px-2 py-1.5 text-center">
                                {pv.es_mejor_precio ? (
                                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                                    Sí
                                  </span>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {evalData?.proveedores?.length > 0 && (
            <div className="overflow-x-auto rounded-lg border border-slate-100">
              <table className="mym-table min-w-[720px] w-full text-sm">
                <thead className="mym-thead text-xs uppercase tracking-wide">
                  <tr>
                    <th className="px-2 py-2 text-left">#</th>
                    <th className="px-2 py-2 text-left">Proveedor</th>
                    <th className="px-2 py-2 text-right">Índice</th>
                    <th className="px-2 py-2 text-right">Precio</th>
                    <th className="px-2 py-2 text-right">Entrega</th>
                    <th className="px-2 py-2 text-right">Desc.</th>
                    <th className="px-2 py-2 text-right">Días entrega*</th>
                    <th className="px-2 py-2 text-right">Desc. prom.</th>
                    <th className="px-2 py-2 text-right">Total comprado</th>
                    <th className="px-2 py-2 text-right">Productos</th>
                  </tr>
                </thead>
                <tbody>
                  {evalData.proveedores.map((p, idx) => (
                    <tr key={p.id_proveedor}>
                      <td className="px-2 py-2 tabular-nums text-slate-500">{idx + 1}</td>
                      <td className="px-2 py-2 font-medium text-slate-900">{p.nombre_proveedor}</td>
                      <td className="px-2 py-2 text-right font-semibold text-brand-dark tabular-nums">
                        {p.indice_proveedor}%
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums text-slate-700">{p.score_precio}</td>
                      <td className="px-2 py-2 text-right tabular-nums text-slate-700">{p.score_entrega}</td>
                      <td className="px-2 py-2 text-right tabular-nums text-slate-700">{p.score_descuento}</td>
                      <td className="px-2 py-2 text-right tabular-nums text-slate-600">
                        {p.tiempo_entrega_dias != null ? p.tiempo_entrega_dias : '—'}
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums text-slate-700">
                        {p.promedio_descuento_pct}%
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums">
                        <MoneyAligned value={p.total_comprado} />
                      </td>
                      <td className="px-2 py-2 text-right tabular-nums text-slate-700">
                        {p.productos_distintos}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {evalData?.productos?.length > 0 && evalData.id_producto == null && (
            <details className="rounded-lg border border-slate-200 bg-slate-50/50 p-3">
              <summary className="cursor-pointer text-sm font-semibold text-slate-800">
                Comparativo por producto (precio promedio por proveedor)
              </summary>
              <div className="mt-3 space-y-4">
                {evalData.productos.map((pr) => (
                  <div key={pr.id_producto} className="rounded-lg border border-slate-100 bg-white p-3">
                    <p className="text-sm font-medium text-slate-900">{pr.nombre_producto}</p>
                    <div className="mt-2 overflow-x-auto">
                      <table className="mym-table min-w-[480px] w-full text-xs">
                        <thead className="mym-thead">
                          <tr>
                            <th className="px-2 py-1.5 text-left">Proveedor</th>
                            <th className="px-2 py-1.5 text-right">Precio prom. / u.</th>
                            <th className="px-2 py-1.5 text-right">Desc. prom.</th>
                            <th className="px-2 py-1.5 text-right">Cant.</th>
                            <th className="px-2 py-1.5 text-center">Mejor precio</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pr.proveedores.map((pv) => (
                            <tr key={`${pr.id_producto}-${pv.id_proveedor}`}>
                              <td className="px-2 py-1.5">{pv.nombre_proveedor ?? `#${pv.id_proveedor}`}</td>
                              <td className="px-2 py-1.5 text-right tabular-nums">
                                <MoneyAligned value={pv.precio_promedio_unitario} />
                              </td>
                              <td className="px-2 py-1.5 text-right tabular-nums">{pv.descuento_promedio_pct}%</td>
                              <td className="px-2 py-1.5 text-right tabular-nums">{pv.cantidad_comprada}</td>
                              <td className="px-2 py-1.5 text-center">
                                {pv.es_mejor_precio ? (
                                  <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                                    Sí
                                  </span>
                                ) : (
                                  <span className="text-slate-400">—</span>
                                )}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
              </div>
            </details>
          )}

          <p className="text-[11px] text-slate-400 leading-snug">
            * Días de entrega según el campo en la ficha del proveedor. Si falta, el score de entrega
            es neutro (50). El índice prioriza quien cotiza más barato en los mismos productos, quien
            declara menos días de entrega y quien aplica mayores descuentos en las líneas de compra.
          </p>
        </div>
      </section>

      {ultimoResumen && !modalOpen && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          Último archivo generado: <strong>{ultimoResumen.tipo}</strong>,{' '}
          <strong>{ultimoResumen.filas}</strong> filas.
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm ring-1 ring-sky-100/40">
        <div className="border-b border-slate-200 bg-gradient-to-r from-sky-50/60 via-white to-amber-50/50 px-4 py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Historial de reportes generados</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Auditoría: usuario, fecha, tipo, archivo, filas exportadas y período consultado.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void cargarHistorial(histPage)}
            disabled={histLoading}
            className="shrink-0 text-sm font-medium text-brand-dark hover:underline disabled:opacity-50"
          >
            Actualizar
          </button>
        </div>
        {histError && (
          <div className="mx-4 mt-3 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
            {histError}
          </div>
        )}
        <div className="overflow-x-auto">
          <table className="mym-table min-w-full text-left">
            <thead className="mym-thead">
              <tr>
                <th className="px-3 py-2 font-medium whitespace-nowrap">ID</th>
                <th className="px-3 py-2 font-medium whitespace-nowrap">Fecha y hora</th>
                <th className="px-3 py-2 font-medium">Correo</th>
                <th className="px-3 py-2 font-medium">Tipo</th>
                <th className="px-3 py-2 font-medium">Archivo</th>
                <th className="px-3 py-2 font-medium text-right whitespace-nowrap">Filas</th>
                <th className="px-3 py-2 font-medium">Período / alcance</th>
                <th className="px-3 py-2 font-medium whitespace-nowrap">Usuario</th>
              </tr>
            </thead>
            <tbody>
              {histLoading && historial.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-10 text-center text-slate-500">
                    Cargando historial…
                  </td>
                </tr>
              ) : historial.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-3 py-10 text-center text-slate-500">
                    Aún no hay reportes registrados. Genere un archivo desde el modal para dejar
                    constancia aquí.
                  </td>
                </tr>
              ) : (
                historial.map((row) => {
                  const meta = parseDescripcionReporte(row.descripcion);
                  const tipoEtiqueta =
                    meta.tipo_label || row.tabla_afectada || meta.tipo_reporte || '—';
                  const sufijoFormato =
                    meta.formato === 'xlsx'
                      ? ' · Excel'
                      : meta.formato === 'pdf'
                        ? ' · PDF'
                        : meta.formato === 'csv'
                          ? ' · CSV'
                          : '';
                  return (
                    <tr key={row.id_operacion_datos}>
                      <td className="px-3 py-2 tabular-nums text-slate-700">
                        {row.id_operacion_datos}
                      </td>
                      <td className="px-3 py-2 text-slate-700 whitespace-nowrap">
                        {formatoFechaHora(row.fecha_operacion)}
                      </td>
                      <td className="px-3 py-2 text-slate-600 max-w-[180px] truncate" title={row.correo_usuario}>
                        {row.correo_usuario ?? '—'}
                      </td>
                      <td className="px-3 py-2 text-slate-700">
                        {tipoEtiqueta}
                        {sufijoFormato}
                      </td>
                      <td
                        className="px-3 py-2 text-slate-600 max-w-[200px] truncate font-mono text-xs"
                        title={row.nombre_archivo}
                      >
                        {row.nombre_archivo}
                      </td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-800">
                        {row.registros_afectados ?? '—'}
                      </td>
                      <td className="px-3 py-2 text-slate-600 text-xs max-w-[200px]">
                        {periodoDesdeMeta(meta, row.tabla_afectada)}
                      </td>
                      <td className="px-3 py-2 text-slate-800">
                        <div className="font-medium">{row.nombre_usuario ?? '—'}</div>
                        {row.id_usuario != null && (
                          <div className="text-xs text-slate-400 tabular-nums">ID {row.id_usuario}</div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        {histTotal > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
            <span>
              Total: <strong>{histTotal}</strong> registro{histTotal !== 1 ? 's' : ''}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={histPage <= 1 || histLoading}
                onClick={() => setHistPage((p) => Math.max(1, p - 1))}
                className="rounded-lg border border-slate-200 px-2 py-1 font-medium transition-colors duration-100 hover:bg-slate-200 hover:border-slate-500 hover:shadow-sm active:bg-slate-300 active:border-slate-600 disabled:pointer-events-none disabled:opacity-40"
              >
                Anterior
              </button>
              <span className="tabular-nums">
                Página {histPage} de {histTotalPages}
              </span>
              <button
                type="button"
                disabled={histPage >= histTotalPages || histLoading}
                onClick={() => setHistPage((p) => p + 1)}
                className="rounded-lg border border-slate-200 px-2 py-1 font-medium transition-colors duration-100 hover:bg-slate-200 hover:border-slate-500 hover:shadow-sm active:bg-slate-300 active:border-slate-600 disabled:pointer-events-none disabled:opacity-40"
              >
                Siguiente
              </button>
            </div>
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-brand-dark/40 backdrop-blur-sm"
            aria-label="Cerrar"
            onClick={() => {
              setModalOpen(false);
              setExitoMsg('');
            }}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="reportes-modal-titulo"
            className="relative w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl max-h-[min(90vh,640px)] overflow-y-auto"
          >
            <div className="mym-dialog-header flex items-start justify-between gap-3">
              <MymModalHeaderTitle
                title="Generar reporte"
                titleId="reportes-modal-titulo"
              />
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setExitoMsg('');
                }}
                className="btn-modal-close-x"
                aria-label="Cerrar"
              >
                <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth={2}
                    d="M6 18L18 6M6 6l12 12"
                  />
                </svg>
              </button>
            </div>

            {error && (
              <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">
                {error}
              </div>
            )}
            {exitoMsg && (
              <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-900">
                {exitoMsg}
              </div>
            )}
            {bloqueDescargaManual && <div className="mt-4">{bloqueDescargaManual}</div>}

            <div className="mt-4 space-y-4">
              <fieldset>
                <legend className="block text-xs font-medium text-slate-600">
                  1. Formato de archivo
                </legend>
                <div className="mt-2 space-y-2">
                  {FORMATOS_SALIDA.map((f) => (
                    <label
                      key={f.id}
                      className={`flex cursor-pointer gap-3 rounded-lg border px-3 py-2.5 text-sm transition-colors ${
                        formatoSalida === f.id
                          ? 'border-brand-dark bg-amber-50/80 ring-1 ring-brand-dark/20'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="formato-reporte"
                        value={f.id}
                        checked={formatoSalida === f.id}
                        onChange={() => {
                          setFormatoSalida(f.id);
                          setExitoMsg('');
                          setError('');
                          setDescargaPendiente(null);
                        }}
                        className="mt-0.5"
                      />
                      <span>
                        <span className="font-medium text-slate-900">{f.label}</span>
                        <span className="mt-0.5 block text-xs text-slate-500 leading-snug">
                          {f.descripcion}
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>

              <div>
                <label className="block text-xs font-medium text-slate-600">2. Tipo de reporte</label>
                <select
                  value={tipo}
                  onChange={(e) => {
                    setTipo(e.target.value);
                    setExitoMsg('');
                    setError('');
                    setDescargaPendiente(null);
                  }}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  {TIPOS_REPORTE.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
                {metaTipo && (
                  <p className="mt-2 text-xs text-slate-500 leading-relaxed">{metaTipo.descripcion}</p>
                )}
              </div>

              {usaFechas && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600">Desde</label>
                    <input
                      type="date"
                      value={desde}
                      onChange={(e) => setDesde(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600">Hasta</label>
                    <input
                      type="date"
                      value={hasta}
                      onChange={(e) => setHasta(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
              )}

              <p className="text-xs text-slate-500">
                Límite aproximado: {LIMIT_PAGE * MAX_PAGES} filas por reporte. Si necesita más, acorte
                el rango de fechas o pida un respaldo directo de la base de datos.
              </p>
            </div>

            <div className="mt-6 flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setModalOpen(false);
                  setExitoMsg('');
                }}
                className="btn-modal-dismiss-bordered"
              >
                Cerrar
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void generarReporte()}
                className="rounded-lg bg-brand-yellow px-4 py-2 text-sm font-semibold text-brand-dark hover:opacity-95 disabled:opacity-50"
              >
                {loading ? 'Generando…' : `Generar reporte (${metaFormato?.label ?? formatoSalida})`}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
