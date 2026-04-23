import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MymBrandLogo, MymModalHeaderTitle } from '../components/MymBrandLogo.jsx';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
  LabelList,
  ReferenceLine
} from 'recharts';

import { formatCOP } from '../utils/currency.js';
import { MoneyAligned } from '../components/MoneyAligned.jsx';
import { clasesCeldaStock } from '../utils/stockVisual.js';
import {
  KPI_DONUT_CONTAINER_STYLE,
  KPI_DONUT_INNER_RADIUS,
  KPI_DONUT_LABEL_OFFSET_PX,
  KPI_DONUT_OUTER_RADIUS
} from '../utils/chartKpiDonut.js';

/**
 * Paleta amplia y contrastada: un tono distinto por cada posición en el gráfico.
 * (Antes se derivaba solo del id del producto y muchos acababan con el mismo color.)
 */
const CHART_PALETTE_PRO = [
  '#2563EB',
  '#EA580C',
  '#16A34A',
  '#DC2626',
  '#9333EA',
  '#0891B2',
  '#CA8A04',
  '#BE185D',
  '#0D9488',
  '#4F46E5',
  '#65A30D',
  '#E11D48',
  '#7C3AED',
  '#DB2777',
  '#059669',
  '#D97706',
  '#1D4ED8',
  '#B45309',
  '#047857',
  '#1E40AF',
  '#F97316',
  '#14B8A6',
  '#A855F7',
  '#EF4444',
  '#3B82F6',
  '#84CC16',
  '#EC4899',
  '#06B6D4',
  '#F59E0B',
  '#8B5CF6',
  '#22C55E',
  '#F43F5E',
  '#6366F1',
  '#10B981',
  '#FB923C',
  '#C026D3',
  '#0EA5E9',
  '#EAB308',
  '#B91C1C',
  '#15803D'
];

function colorPorIndiceGrafico(indexEnLista) {
  const n = CHART_PALETTE_PRO.length;
  const i = Number(indexEnLista);
  const idx = Number.isFinite(i) ? Math.floor(i) % n : 0;
  return CHART_PALETTE_PRO[idx < 0 ? idx + n : idx];
}

/** Contenedor tipo tarjeta para gráficos (fondo blanco, borde fino, sombra suave). */
const CHART_CARD_CLASS =
  'rounded-lg border border-slate-200 bg-white p-5 shadow-sm shadow-slate-200/60';

function ymd(d) {
  return d.toISOString().slice(0, 10);
}

/** Períodos rápidos + rango personalizado (cualquier duración). */
const DASHBOARD_PERIODOS = [
  { id: 'mes_actual', label: 'Mes en curso' },
  { id: 'mes_anterior', label: 'Mes anterior' },
  { id: 'personalizado', label: 'Rango de fechas (personalizado)' }
];

function hoyYmd() {
  return ymd(new Date());
}

function primerDiaMesYmd() {
  const n = new Date();
  return ymd(new Date(n.getFullYear(), n.getMonth(), 1));
}

/**
 * @param {string} preset
 * @param {string} [customDesde] yyyy-mm-dd si preset === 'personalizado'
 * @param {string} [customHasta] yyyy-mm-dd
 */
function computeRangoPeriodo(preset, customDesde, customHasta) {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();

  if (preset === 'personalizado') {
    const ok = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.trim());
    let d = ok(customDesde) ? customDesde.trim() : primerDiaMesYmd();
    let h = ok(customHasta) ? customHasta.trim() : hoyYmd();
    if (d > h) {
      const t = d;
      d = h;
      h = t;
    }
    const etiquetaRango = `${d} → ${h}`;
    return {
      desde: d,
      hasta: h,
      etiquetaMes: 'Rango personalizado',
      etiquetaRango
    };
  }

  if (preset === 'mes_anterior') {
    const primer = new Date(y, m - 1, 1);
    const ultimo = new Date(y, m, 0);
    return {
      desde: ymd(primer),
      hasta: ymd(ultimo),
      etiquetaMes: primer.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' }),
      etiquetaRango: 'Mes calendario completo anterior'
    };
  }

  /* mes_actual */
  const desde = new Date(y, m, 1);
  return {
    desde: ymd(desde),
    hasta: ymd(now),
    etiquetaMes: now.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' }),
    etiquetaRango: `Desde el 1 del mes · hasta hoy (${ymd(now)})`
  };
}

const DASHBOARD_PREFS_KEY = 'mym_dashboard_ui_v1';

function defaultDashboardPrefs() {
  return { resumen: true, rankings: true, alertas: true, garantias: true };
}

function loadDashboardPrefs() {
  try {
    const raw = localStorage.getItem(DASHBOARD_PREFS_KEY);
    if (!raw) return defaultDashboardPrefs();
    const p = JSON.parse(raw);
    return { ...defaultDashboardPrefs(), ...p };
  } catch {
    return defaultDashboardPrefs();
  }
}

async function fetchTodasVentasRango(desde, hasta) {
  const todas = [];
  let page = 1;
  let totalPages = 1;
  do {
    const res = await fetch(
      `/api/ventas?desde=${desde}&hasta=${hasta}&limit=100&page=${page}`
    );
    if (!res.ok) throw new Error('No se pudieron cargar las ventas');
    const json = await res.json();
    const rows = json.data || json.ventas || [];
    todas.push(...rows);
    totalPages = json.totalPages ?? 1;
    page += 1;
  } while (page <= totalPages);
  return todas;
}

async function fetchTodosProductosActivos() {
  const todos = [];
  let page = 1;
  let totalPages = 1;
  let totalRegistros = 0;
  do {
    const res = await fetch(`/api/productos?page=${page}&limit=100&estado=activo`);
    if (!res.ok) throw new Error('No se pudieron cargar los productos');
    const json = await res.json();
    const rows = json.data || json.productos || [];
    todos.push(...rows);
    totalRegistros = json.total ?? todos.length;
    totalPages = json.totalPages ?? 1;
    page += 1;
  } while (page <= totalPages);
  return { productos: todos, total: totalRegistros };
}

function nombreClienteVenta(v) {
  const n = [v.nombre_cliente, v.apellido_cliente].filter(Boolean).join(' ').trim();
  return n || 'Sin cliente';
}

function truncarNombreGrafico(s, max = 28) {
  const t = String(s || '');
  return t.length <= max ? t : `${t.slice(0, max)}…`;
}

function formatoEjeCOP(n) {
  const x = Number(n);
  if (!Number.isFinite(x)) return '0';
  if (Math.abs(x) >= 1_000_000) return `$${(x / 1_000_000).toFixed(1)}M`;
  if (Math.abs(x) >= 1_000) return `$${(x / 1_000).toFixed(1)}k`;
  return `$${Math.round(x)}`;
}

const TOTALES_PERIODO_VACIO = {
  ingreso_ventas: 0,
  costo_ventas_estimado: 0,
  margen_bruto: 0,
  margen_bruto_sobre_ingreso_pct: 0,
  unidades_vendidas: 0,
  referencias_con_venta: 0
};

/** Totales del backend o suma desde graficos_completos (compatibilidad). */
function extraerTotalesPeriodoKpis(kpis) {
  if (!kpis) return { ...TOTALES_PERIODO_VACIO };
  if (kpis.totales_periodo && typeof kpis.totales_periodo === 'object') {
    return { ...TOTALES_PERIODO_VACIO, ...kpis.totales_periodo };
  }
  const rows = kpis.graficos_completos?.por_unidades;
  if (!Array.isArray(rows) || rows.length === 0) return { ...TOTALES_PERIODO_VACIO };
  let ing = 0;
  let cos = 0;
  let uds = 0;
  for (const r of rows) {
    ing += Number(r.ingreso_ventas) || 0;
    cos += Number(r.costo_total_estimado) || 0;
    uds += Number(r.unidades_vendidas) || 0;
  }
  const margen = Math.round((ing - cos) * 100) / 100;
  const pct = ing > 0 ? Math.round((margen / ing) * 10000) / 100 : 0;
  return {
    ingreso_ventas: Math.round(ing * 100) / 100,
    costo_ventas_estimado: Math.round(cos * 100) / 100,
    margen_bruto: margen,
    margen_bruto_sobre_ingreso_pct: pct,
    unidades_vendidas: uds,
    referencias_con_venta: rows.length
  };
}

const KPI_GRAFICO_TITULOS = {
  mas_vendido: 'Volumen de ventas por producto',
  rot_mejor: 'Mayor rotación — índice (unidades ÷ stock)',
  rot_menor: 'Menor rotación — índice (unidades ÷ stock)',
  rent_mayor: 'Mayor rentabilidad — margen estimado (COP)',
  rent_menor: 'Menor rentabilidad — margen estimado (COP)'
};

function construirDatosGraficoKpi(tipo, kpis) {
  if (!kpis) return [];
  const gc = kpis.graficos_completos;
  const mapVolumen = (r) => ({
    id_producto: r.id_producto,
    nombre: truncarNombreGrafico(r.nombre_producto, 22),
    nombreCompleto: r.nombre_producto,
    valor: Number(r.unidades_vendidas) || 0
  });
  const mapRot = (r) => ({
    id_producto: r.id_producto,
    nombre: truncarNombreGrafico(r.nombre_producto, 22),
    nombreCompleto: r.nombre_producto,
    valor: Number(r.indice_rotacion) || 0
  });
  const mapRent = (r) => ({
    id_producto: r.id_producto,
    nombre: truncarNombreGrafico(r.nombre_producto, 22),
    nombreCompleto: r.nombre_producto,
    valor: Number(r.margen_cop) || 0
  });

  switch (tipo) {
    case 'mas_vendido': {
      const rows = gc?.por_unidades?.length
        ? gc.por_unidades
        : kpis.top_vendidos || [];
      return rows.map(mapVolumen);
    }
    case 'rot_mejor': {
      const rows = gc?.por_rotacion_desc?.length
        ? gc.por_rotacion_desc
        : kpis.mejor_rotacion || [];
      return rows.map(mapRot);
    }
    case 'rot_menor': {
      const rows = gc?.por_rotacion_asc?.length
        ? gc.por_rotacion_asc
        : kpis.menor_rotacion || [];
      return rows.map(mapRot);
    }
    case 'rent_mayor': {
      const rows = gc?.por_margen_desc?.length
        ? gc.por_margen_desc
        : kpis.mayor_rentabilidad || [];
      return rows.map(mapRent);
    }
    case 'rent_menor': {
      const rows = gc?.por_margen_asc?.length
        ? gc.por_margen_asc
        : kpis.menor_rentabilidad || [];
      return rows.map(mapRent);
    }
    default:
      return [];
  }
}

function KpiTooltipGrafico({ active, payload, esMoneda, etiqueta }) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  const v =
    row.valor !== undefined && row.valor !== null
      ? row.valor
      : payload[0].value;
  return (
    <div className="rounded-md border border-slate-700/90 bg-slate-900 px-3.5 py-2.5 shadow-2xl text-sm max-w-xs ring-1 ring-white/10">
      <p className="font-semibold text-white leading-snug mb-1">
        {row.nombreCompleto || row.nombre}
      </p>
      <p className="text-xs text-slate-300">
        {etiqueta}:{' '}
        <span className="font-bold text-amber-300 tabular-nums">
          {esMoneda ? formatCOP(v) : Number(v).toLocaleString('es-CO')}
        </span>
      </p>
    </div>
  );
}

function valorParaSector(d, esMoneda) {
  const v = Number(d.valor) || 0;
  if (esMoneda && v < 0) return Math.abs(v);
  return Math.max(0, v);
}

function KpiPictogramaFilas({ data, esMoneda, etiqueta }) {
  const maxV = Math.max(
    ...data.map((d) => Math.max(Math.abs(Number(d.valor) || 0), 1e-12)),
    1e-12
  );
  const maxCuadros = 28;
  return (
    <div className="space-y-5">
      <p className="text-xs text-slate-600 leading-relaxed">
        Escala relativa al máximo de la lista (hasta {maxCuadros} iconos por fila).
      </p>
      {data.map((d, idx) => {
        const raw = Number(d.valor) || 0;
        const mag = Math.abs(raw);
        const n =
          mag <= 0
            ? 0
            : Math.max(
                1,
                Math.min(
                  maxCuadros,
                  Math.round((mag / maxV) * maxCuadros)
                )
              );
        const c = colorPorIndiceGrafico(idx);
        return (
          <div
            key={d.id_producto != null ? `p-${d.id_producto}` : `row-${idx}`}
            className="rounded-lg border border-slate-100 bg-white px-3 py-3 shadow-sm"
          >
            <div className="text-xs font-semibold text-slate-800 mb-2 leading-snug">
              {d.nombreCompleto || d.nombre}
            </div>
            <div
              className="flex flex-wrap gap-1"
              role="img"
              aria-label={`Pictograma ${n} de ${maxCuadros} para ${etiqueta}`}
            >
              {Array.from({ length: n }, (_, i) => (
                <span
                  key={i}
                  className="inline-block h-3.5 w-3.5 shrink-0 rounded-sm shadow-sm ring-1 ring-slate-400/80"
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
            <div className="mt-2 text-[11px] font-medium text-slate-600 tabular-nums">
              {etiqueta}: {esMoneda ? formatCOP(raw) : raw.toLocaleString('es-CO')}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function DashboardKpiGraficoModal({ tipo, kpis, etiquetaMes, onClose }) {
  const data = construirDatosGraficoKpi(tipo, kpis);
  const esMoneda = tipo === 'rent_mayor' || tipo === 'rent_menor';
  const etiqueta =
    esMoneda
      ? 'Margen estimado'
      : tipo === 'mas_vendido'
        ? 'Unidades vendidas'
        : 'Índice de rotación';
  const titulo = KPI_GRAFICO_TITULOS[tipo] || 'Gráfico';
  const nProductos = data.length;
  const tieneNegativos = data.some((d) => Number(d.valor) < 0);

  const datosSectores = data.map((d) => ({
    ...d,
    name: d.nombre,
    value: valorParaSector(d, esMoneda)
  }));
  const sumaSectores = datosSectores.reduce((s, x) => s + x.value, 0);

  const alturaBarrasHoriz = Math.min(560, Math.max(220, nProductos * 34 + 56));
  const mostrarEtiquetasSectores = nProductos <= 12;

  const textoContexto = (
    <>
      {esMoneda
        ? 'Margen: ingreso − (costo × uds.).'
        : tipo === 'mas_vendido'
          ? 'Unidades (Pagado / Entregado).'
          : 'Rotación: uds ÷ max(stock, 1).'}{' '}
      <strong className="text-slate-800">
        {nProductos} referencias · colores coherentes con informe ejecutivo.
      </strong>
      {!mostrarEtiquetasSectores && (
        <span className="block mt-1 text-slate-500">
          Donut: porcentajes externos ocultos en listas largas; use leyenda o tooltip.
        </span>
      )}
    </>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-brand-dark/50 backdrop-blur-sm transition-opacity duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="kpi-grafico-titulo"
      onClick={onClose}
    >
      <div
        className="mym-surface-modal w-full max-w-5xl max-h-[min(94vh,960px)] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mym-dialog-header sticky top-0 z-10 flex flex-wrap items-start justify-between gap-3 backdrop-blur-sm bg-white/90 supports-[backdrop-filter]:bg-white/80">
          <MymModalHeaderTitle
            title={titulo}
            subtitle={etiquetaMes}
            titleId="kpi-grafico-titulo"
          />
          <button
            type="button"
            onClick={onClose}
            className="btn-modal-dismiss-bordered shrink-0 py-2 font-semibold"
          >
            Cerrar
          </button>
        </div>
        <div className="mym-dialog-body space-y-8 sm:px-8">
          {data.length === 0 ? (
            <p className="text-center text-slate-500 py-16">No hay datos para este gráfico.</p>
          ) : (
            <>
              <div className="text-xs text-slate-600 max-w-3xl leading-relaxed">{textoContexto}</div>

              {/* 1. Donut — participación (estilo informe ejecutivo) */}
              <section className={CHART_CARD_CLASS}>
                <h3 className="text-sm font-bold tracking-tight text-slate-900 mb-1">
                  Participación por producto
                </h3>
                <p className="text-[11px] text-slate-500 mb-4 leading-relaxed">
                  Anillo con valor dentro del sector y porcentaje hacia fuera con línea guía.{' '}
                  {nProductos} referencias.
                  {esMoneda && tipo === 'rent_menor' && (
                    <span className="block mt-1 text-amber-800">
                      Márgenes negativos: el sector usa valor absoluto para el tamaño; el detalle real
                      está en barras y pictograma.
                    </span>
                  )}
                </p>
                {sumaSectores <= 0 ? (
                  <p className="text-sm text-slate-500 py-8 text-center">
                    No hay valores positivos para armar sectores.
                  </p>
                ) : (
                  <div className="w-full" style={KPI_DONUT_CONTAINER_STYLE}>
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart
                        margin={{ top: 16, bottom: 8, left: 20, right: 20 }}
                      >
                        <Pie
                          data={datosSectores}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="48%"
                          innerRadius={KPI_DONUT_INNER_RADIUS}
                          outerRadius={KPI_DONUT_OUTER_RADIUS}
                          paddingAngle={nProductos > 15 ? 0.8 : 2}
                          labelLine={
                            mostrarEtiquetasSectores
                              ? { stroke: '#94a3b8', strokeWidth: 1.5 }
                              : false
                          }
                          label={
                            mostrarEtiquetasSectores
                              ? ({ cx, cy, midAngle, outerRadius: or, percent }) => {
                                  const RADIAN = Math.PI / 180;
                                  const r = Number(or) + KPI_DONUT_LABEL_OFFSET_PX;
                                  const x = cx + r * Math.cos(-midAngle * RADIAN);
                                  const y = cy + r * Math.sin(-midAngle * RADIAN);
                                  return (
                                    <text
                                      x={x}
                                      y={y}
                                      fill="#1e293b"
                                      textAnchor="middle"
                                      dominantBaseline="central"
                                      fontSize={14}
                                      fontWeight={700}
                                    >
                                      {(percent * 100).toFixed(0)}%
                                    </text>
                                  );
                                }
                              : false
                          }
                        >
                          {datosSectores.map((seg, i) => (
                            <Cell
                              key={seg.id_producto ?? i}
                              fill={colorPorIndiceGrafico(i)}
                              stroke="#ffffff"
                              strokeWidth={2.5}
                            />
                          ))}
                          <LabelList
                            dataKey="value"
                            position="inside"
                            content={(props) => {
                              const { x, y, value } = props;
                              if (value == null || x == null || y == null) return null;
                              const t = esMoneda
                                ? formatoEjeCOP(value)
                                : Number(value).toLocaleString('es-CO');
                              return (
                                <text
                                  x={x}
                                  y={y}
                                  fill="#ffffff"
                                  fontSize={13}
                                  fontWeight={800}
                                  textAnchor="middle"
                                  dominantBaseline="central"
                                  stroke="rgba(15, 23, 42, 0.45)"
                                  strokeWidth={0.75}
                                  paintOrder="stroke fill"
                                >
                                  {t}
                                </text>
                              );
                            }}
                          />
                        </Pie>
                        <Tooltip
                          content={(props) => (
                            <KpiTooltipGrafico
                              {...props}
                              esMoneda={esMoneda}
                              etiqueta={etiqueta}
                            />
                          )}
                        />
                        <Legend
                          layout="horizontal"
                          verticalAlign="bottom"
                          align="center"
                          wrapperStyle={{
                            fontSize: 12,
                            fontWeight: 500,
                            color: '#475569',
                            paddingTop: 16,
                            maxHeight: nProductos > 8 ? 140 : 88,
                            overflowY: 'auto',
                            lineHeight: '18px'
                          }}
                          formatter={(value) => (
                            <span style={{ color: '#334155', fontWeight: 600 }}>{value}</span>
                          )}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </section>

              {/* 2. Barras horizontales — lectura tipo informe ejecutivo */}
              <section className={CHART_CARD_CLASS}>
                <h3 className="text-sm font-bold tracking-tight text-slate-900 mb-1">
                  Comparación por producto
                </h3>
                <p className="text-[11px] text-slate-500 mb-4 leading-relaxed">
                  Barras horizontales; rejilla vertical suave (sin líneas horizontales). Valor al final
                  de cada barra.
                </p>
                <div className="w-full overflow-y-auto rounded-lg border border-slate-100 bg-slate-50/40 p-2">
                  <div style={{ width: '100%', height: alturaBarrasHoriz, minHeight: 200 }}>
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        layout="vertical"
                        data={data}
                        margin={{ top: 8, right: esMoneda ? 72 : 56, left: 4, bottom: 8 }}
                        barCategoryGap="16%"
                      >
                        <CartesianGrid
                          horizontal={false}
                          vertical
                          stroke="#e5e7eb"
                          strokeOpacity={0.95}
                        />
                        {tieneNegativos ? (
                          <ReferenceLine x={0} stroke="#94a3b8" strokeWidth={1} />
                        ) : null}
                        <XAxis
                          type="number"
                          tick={{ fontSize: 10, fill: '#64748b', fontWeight: 500 }}
                          tickLine={false}
                          axisLine={{ stroke: '#e2e8f0' }}
                          tickFormatter={
                            esMoneda
                              ? (v) => formatoEjeCOP(v)
                              : (v) => Number(v).toLocaleString('es-CO')
                          }
                        />
                        <YAxis
                          type="category"
                          dataKey="nombre"
                          width={nProductos > 10 ? 132 : 120}
                          tick={{ fontSize: 10, fill: '#0f172a', fontWeight: 600 }}
                          tickLine={false}
                          axisLine={{ stroke: '#e2e8f0' }}
                          interval={0}
                        />
                        <Tooltip
                          cursor={{ fill: 'rgba(0, 112, 192, 0.07)' }}
                          content={(props) => (
                            <KpiTooltipGrafico
                              {...props}
                              esMoneda={esMoneda}
                              etiqueta={etiqueta}
                            />
                          )}
                        />
                        <Bar
                          dataKey="valor"
                          radius={[0, 4, 4, 0]}
                          maxBarSize={28}
                          name={etiqueta}
                          activeBar={{ fillOpacity: 0.88 }}
                        >
                          {data.map((row, i) => (
                            <Cell
                              key={row.id_producto ?? i}
                              fill={colorPorIndiceGrafico(i)}
                              stroke="#ffffff"
                              strokeWidth={1}
                            />
                          ))}
                          <LabelList
                            dataKey="valor"
                            position="right"
                            content={(props) => {
                              const { x, y, width, height, value } = props;
                              if (value == null || x == null || y == null || width == null) {
                                return null;
                              }
                              const v = Number(value);
                              if (Number.isNaN(v)) return null;
                              const text = esMoneda
                                ? formatCOP(v)
                                : v.toLocaleString('es-CO');
                              const left = Math.min(x, x + width);
                              const right = Math.max(x, x + width);
                              const labelX = v < 0 ? left - 6 : right + 6;
                              const labelY = y + height / 2;
                              return (
                                <text
                                  x={labelX}
                                  y={labelY}
                                  fill="#334155"
                                  fontSize={10}
                                  fontWeight={700}
                                  dominantBaseline="middle"
                                  textAnchor={v < 0 ? 'end' : 'start'}
                                >
                                  {text}
                                </text>
                              );
                            }}
                          />
                        </Bar>
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </section>

              {/* 3. Pictograma */}
              <section className={CHART_CARD_CLASS}>
                <h3 className="text-sm font-bold tracking-tight text-slate-900 mb-1">
                  Pictograma
                </h3>
                <p className="text-[11px] text-slate-500 mb-4">
                  Vista rápida sin ejes: más cuadros implican mayor magnitud relativa en este grupo. El
                  color de cada fila coincide con el de su columna y sector.
                </p>
                {nProductos > 12 && (
                  <p className="text-[11px] text-slate-500 mb-3">
                    Lista larga: desplázate para ver todos los productos.
                  </p>
                )}
                <div
                  className={
                    nProductos > 10
                      ? 'max-h-[min(65vh,520px)] overflow-y-auto overscroll-contain pr-1'
                      : ''
                  }
                >
                  <KpiPictogramaFilas
                    data={data}
                    esMoneda={esMoneda}
                    etiqueta={etiqueta}
                  />
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function DashboardResumenFinanciero({
  totalesRentabilidad,
  statsVentas,
  statsInventario,
  ventasPorEstado,
  margenPotencialInventario,
  kpisCargados,
  sinVentasPagadasEnPeriodo
}) {
  const diffFactVsKpi =
    statsVentas.totalCOP - (totalesRentabilidad.ingreso_ventas || 0);

  return (
    <section
      className="rounded-3xl border border-slate-200/90 bg-gradient-to-b from-slate-50/90 via-white to-white p-5 shadow-[0_12px_40px_-12px_rgba(15,23,42,0.1)] ring-1 ring-slate-100/90 md:p-6"
      aria-labelledby="dash-resumen-fin-heading"
    >
      <div className="mb-5 border-b border-slate-200/80 pb-4">
        <h2
          id="dash-resumen-fin-heading"
          className="text-lg font-bold tracking-tight text-slate-900 md:text-xl"
        >
          Resumen financiero y de inventario
        </h2>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm">
          <h3 className="text-xs font-bold uppercase tracking-wide text-emerald-800">
            Facturación en el período
          </h3>
          <dl className="mt-3 space-y-3 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-2">
              <dt className="text-slate-600">Total facturado</dt>
              <dd className="font-bold tabular-nums text-slate-900">
                {formatCOP(statsVentas.totalCOP)}
              </dd>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-2">
              <dt className="text-slate-600">Operaciones (ventas)</dt>
              <dd className="font-semibold tabular-nums text-slate-900">{statsVentas.cantidad}</dd>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-2">
              <dt className="text-slate-600">Importe promedio por venta</dt>
              <dd className="font-semibold tabular-nums text-slate-900">
                {formatCOP(statsVentas.promedio)}
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-[11px] font-medium text-slate-500">Desglose por estado</p>
          <div className="mt-2 max-h-36 overflow-y-auto rounded-lg border border-slate-100 bg-slate-50/80">
            <table className="mym-table w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200/80 text-slate-900 text-sm">
                  <th className="px-2 py-1.5 font-bold">Estado</th>
                  <th className="px-2 py-1.5 text-right font-bold">Ventas</th>
                  <th className="px-2 py-1.5 text-right font-bold">Total</th>
                </tr>
              </thead>
              <tbody>
                {ventasPorEstado.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-2 py-3 text-center text-slate-500">
                      Sin datos
                    </td>
                  </tr>
                ) : (
                  ventasPorEstado.map((row) => (
                    <tr key={row.estado} className="border-b border-slate-100/90 last:border-0">
                      <td className="px-2 py-1.5 font-medium text-slate-800">{row.estado}</td>
                      <td className="px-2 py-1.5 text-right tabular-nums text-slate-600">
                        {row.count}
                      </td>
                      <td className="px-2 py-1.5 text-right font-semibold tabular-nums text-slate-900">
                        <MoneyAligned value={row.totalCOP} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-2xl border border-emerald-200/90 bg-gradient-to-b from-emerald-50/50 to-white p-4 shadow-sm ring-1 ring-emerald-100/80">
          <h3 className="text-xs font-bold uppercase tracking-wide text-emerald-900">
            Rentabilidad (Pagado / Entregado)
          </h3>
          {!kpisCargados ? (
            <p className="mt-3 text-sm text-amber-800">
              No se pudieron cargar los KPIs; el margen del período no está disponible.
            </p>
          ) : sinVentasPagadasEnPeriodo ? (
            <p className="mt-3 text-sm text-slate-600">
              No hay ventas en <span className="font-semibold">Pagado</span> o{' '}
              <span className="font-semibold">Entregado</span> en este rango. Los importes de
              rentabilidad quedan en cero.
            </p>
          ) : null}
          <dl className="mt-3 space-y-3 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-emerald-100/90 pb-2">
              <dt className="text-slate-600">Ingreso por productos vendidos</dt>
              <dd className="font-bold tabular-nums text-slate-900">
                {formatCOP(totalesRentabilidad.ingreso_ventas)}
              </dd>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-emerald-100/90 pb-2">
              <dt className="text-slate-600">Costo de ventas (estimado)</dt>
              <dd className="font-semibold tabular-nums text-slate-900">
                {formatCOP(totalesRentabilidad.costo_ventas_estimado)}
              </dd>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-emerald-100/90 pb-2">
              <dt className="text-emerald-900 font-semibold">Margen bruto (ganancia estimada)</dt>
              <dd className="font-bold tabular-nums text-emerald-800">
                {formatCOP(totalesRentabilidad.margen_bruto)}
              </dd>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-emerald-100/90 pb-2">
              <dt className="text-slate-600">Margen % sobre ingreso</dt>
              <dd className="font-bold tabular-nums text-emerald-800">
                {totalesRentabilidad.margen_bruto_sobre_ingreso_pct.toLocaleString('es-CO', {
                  minimumFractionDigits: 1,
                  maximumFractionDigits: 1
                })}
                %
              </dd>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-emerald-100/90 pb-2">
              <dt className="text-slate-600">Unidades vendidas</dt>
              <dd className="font-semibold tabular-nums text-slate-900">
                {totalesRentabilidad.unidades_vendidas.toLocaleString('es-CO')}
              </dd>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <dt className="text-slate-600">Referencias con venta</dt>
              <dd className="font-semibold tabular-nums text-slate-900">
                {totalesRentabilidad.referencias_con_venta}
              </dd>
            </div>
          </dl>
          {kpisCargados &&
            !sinVentasPagadasEnPeriodo &&
            Math.abs(diffFactVsKpi) > 0.01 && (
            <p className="mt-3 rounded-lg bg-slate-100/90 px-2 py-2 text-[11px] leading-snug text-slate-600">
              Diferencia facturación − ingreso reconocido:{' '}
              <span className="font-semibold tabular-nums text-slate-800">
                {formatCOP(diffFactVsKpi)}
              </span>
              . Suele deberse a ventas en otros estados o fechas fuera del criterio de líneas pagadas.
            </p>
          )}
        </div>

        <div className="rounded-2xl border border-sky-200/90 bg-gradient-to-b from-sky-50/40 to-white p-4 shadow-sm">
          <h3 className="text-xs font-bold uppercase tracking-wide text-sky-900">
            Inventario (valor actual)
          </h3>
          <dl className="mt-3 space-y-3 text-sm">
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-2">
              <dt className="text-slate-600">Inversión en stock (costo)</dt>
              <dd className="font-bold tabular-nums text-slate-900">
                {formatCOP(statsInventario.valorCosto)}
              </dd>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-2">
              <dt className="text-slate-600">Valor a precio de venta</dt>
              <dd className="font-bold tabular-nums text-slate-900">
                {formatCOP(statsInventario.valorEstimado)}
              </dd>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-2">
              <dt className="text-slate-600">Margen potencial del inventario</dt>
              <dd className="font-semibold tabular-nums text-sky-900">
                {formatCOP(margenPotencialInventario)}
              </dd>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 pb-2">
              <dt className="text-slate-600">Unidades en almacén</dt>
              <dd className="font-semibold tabular-nums text-slate-900">
                {statsInventario.unidades.toLocaleString('es-CO')}
              </dd>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <dt className="text-slate-600">SKUs activos (catálogo)</dt>
              <dd className="font-semibold tabular-nums text-slate-900">{statsInventario.skus}</dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}

const DASHBOARD_AUTO_REFRESH_MS = 5 * 60 * 1000;

export function DashboardPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [lastSyncAt, setLastSyncAt] = useState(null);
  const [modal, setModal] = useState(null);

  const [ventasMes, setVentasMes] = useState([]);
  const [productosActivos, setProductosActivos] = useState([]);
  const [totalProductosActivosReportado, setTotalProductosActivosReportado] = useState(0);
  const [productosInactivosCount, setProductosInactivosCount] = useState(0);
  const [categorias, setCategorias] = useState([]);
  const [stockBajo, setStockBajo] = useState([]);
  const [inventarioStatsServidor, setInventarioStatsServidor] = useState(null);
  const [kpisVentasProductos, setKpisVentasProductos] = useState(null);
  const [resumenGarantias, setResumenGarantias] = useState(null);
  const [modalKpiGrafico, setModalKpiGrafico] = useState(null);
  const [periodoPreset, setPeriodoPreset] = useState('mes_actual');
  const [customDesde, setCustomDesde] = useState(() => primerDiaMesYmd());
  const [customHasta, setCustomHasta] = useState(() => hoyYmd());
  const [prefs, setPrefs] = useState(() => loadDashboardPrefs());

  const { desde, hasta, etiquetaMes, etiquetaRango } = useMemo(
    () => computeRangoPeriodo(periodoPreset, customDesde, customHasta),
    [periodoPreset, customDesde, customHasta]
  );

  useEffect(() => {
    try {
      localStorage.setItem(DASHBOARD_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      /* ignorar */
    }
  }, [prefs]);

  const cargar = useCallback(async () => {
    try {
      setLoading(true);
      setError('');

      const [
        ventasAll,
        prodPack,
        catRes,
        stockRes,
        inactivosRes,
        invStatsRes,
        kpisRes
      ] = await Promise.all([
        fetchTodasVentasRango(desde, hasta),
        fetchTodosProductosActivos(),
        fetch('/api/categorias'),
        fetch('/api/productos/stock-bajo'),
        fetch('/api/productos?page=1&limit=1&estado=inactivo'),
        fetch('/api/productos/stats-inventario'),
        fetch(
          `/api/productos/kpis-ventas?desde=${encodeURIComponent(desde)}&hasta=${encodeURIComponent(hasta)}`
        )
      ]);

      const catJson = await catRes.json();
      const stockJson = stockRes.ok ? await stockRes.json() : [];
      const inactivosJson = inactivosRes.ok ? await inactivosRes.json() : { total: 0 };

      if (invStatsRes.ok) {
        const s = await invStatsRes.json().catch(() => null);
        if (s && s.unidades_totales != null) {
          setInventarioStatsServidor({
            productos_activos: Number(s.productos_activos) || 0,
            unidades_totales: Number(s.unidades_totales) || 0,
            valor_estimado_venta: Number(s.valor_estimado_venta) || 0,
            valor_inventario_costo: Number(s.valor_inventario_costo) || 0
          });
        } else {
          setInventarioStatsServidor(null);
        }
      } else {
        setInventarioStatsServidor(null);
      }

      setVentasMes(ventasAll);
      setProductosActivos(prodPack.productos);
      setTotalProductosActivosReportado(prodPack.total);
      setCategorias(Array.isArray(catJson) ? catJson : []);
      setStockBajo(Array.isArray(stockJson) ? stockJson : []);
      setProductosInactivosCount(inactivosJson.total ?? 0);

      if (kpisRes.ok) {
        const k = await kpisRes.json().catch(() => null);
        setKpisVentasProductos(k && typeof k === 'object' ? k : null);
      } else {
        setKpisVentasProductos(null);
      }
      setLastSyncAt(new Date());
    } catch (e) {
      setError(e.message || 'Error al cargar el dashboard');
    } finally {
      setLoading(false);
    }
  }, [desde, hasta]);

  useEffect(() => {
    cargar();
  }, [cargar]);

  /** Actualización automática cada 5 min mientras la pestaña está visible. */
  useEffect(() => {
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        cargar();
      }
    }, DASHBOARD_AUTO_REFRESH_MS);
    return () => clearInterval(id);
  }, [cargar]);

  const statsVentas = useMemo(() => {
    let totalCOP = 0;
    for (const v of ventasMes) {
      totalCOP += Number(v.total) || 0;
    }
    const cantidad = ventasMes.length;
    const promedio = cantidad > 0 ? totalCOP / cantidad : 0;
    return { totalCOP, cantidad, promedio };
  }, [ventasMes]);

  const statsInventario = useMemo(() => {
    if (inventarioStatsServidor) {
      return {
        unidades: inventarioStatsServidor.unidades_totales,
        valorEstimado: inventarioStatsServidor.valor_estimado_venta,
        valorCosto: inventarioStatsServidor.valor_inventario_costo,
        skus: inventarioStatsServidor.productos_activos
      };
    }
    let unidades = 0;
    let valorEstimado = 0;
    let valorCosto = 0;
    for (const p of productosActivos) {
      const s = Number(p.stock_actual) || 0;
      const precio = Number(p.precio_producto_venta) || 0;
      const costo = Number(p.costo) || 0;
      unidades += s;
      valorEstimado += s * precio;
      valorCosto += s * costo;
    }
    const skus = productosActivos.length;
    return { unidades, valorEstimado, valorCosto, skus };
  }, [inventarioStatsServidor, productosActivos]);

  const distCategorias = useMemo(() => {
    const map = new Map();
    const catNombre = new Map(
      categorias.map((c) => [c.id_categoria, c.nombre_categoria])
    );
    for (const p of productosActivos) {
      const id = p.id_categoria;
      const nombre = catNombre.get(id) || p.nombre_categoria || `ID ${id ?? '—'}`;
      map.set(nombre, (map.get(nombre) || 0) + 1);
    }
    const total = productosActivos.length || 1;
    const rows = [...map.entries()]
      .map(([nombre, count]) => ({
        nombre,
        count,
        pct: (count / total) * 100
      }))
      .sort((a, b) => b.count - a.count);
    return { rows, total };
  }, [productosActivos, categorias]);

  const top3CategoriasTexto = useMemo(() => {
    return distCategorias.rows
      .slice(0, 3)
      .map((r) => `${r.nombre} (${r.pct.toFixed(0)}%)`)
      .join(' · ');
  }, [distCategorias.rows]);

  const totalProductosActivosAPI =
    inventarioStatsServidor?.productos_activos ??
    (totalProductosActivosReportado || productosActivos.length);

  const topStockProductos = useMemo(() => {
    return [...productosActivos]
      .sort((a, b) => (Number(b.stock_actual) || 0) - (Number(a.stock_actual) || 0))
      .slice(0, 10);
  }, [productosActivos]);

  const totalesRentabilidad = useMemo(
    () => extraerTotalesPeriodoKpis(kpisVentasProductos),
    [kpisVentasProductos]
  );

  const ventasPorEstado = useMemo(() => {
    const map = new Map();
    for (const v of ventasMes) {
      const e = String(v.estado || 'Sin estado').trim();
      const t = Number(v.total) || 0;
      if (!map.has(e)) map.set(e, { estado: e, count: 0, totalCOP: 0 });
      const x = map.get(e);
      x.count += 1;
      x.totalCOP += t;
    }
    return [...map.values()].sort((a, b) => b.totalCOP - a.totalCOP);
  }, [ventasMes]);

  const margenPotencialInventario = useMemo(() => {
    const m = statsInventario.valorEstimado - statsInventario.valorCosto;
    return Math.round(m * 100) / 100;
  }, [statsInventario.valorEstimado, statsInventario.valorCosto]);

  const kpisCargadosOk = kpisVentasProductos !== null;
  const sinVentasPagadasEnPeriodo = kpisVentasProductos?.sin_datos === true;

  const togglePref = (clave) => {
    setPrefs((p) => ({ ...p, [clave]: !p[clave] }));
  };

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      <header className="relative overflow-hidden rounded-3xl border border-slate-800/40 bg-gradient-to-br from-slate-950 via-brand-dark to-slate-900 shadow-[0_24px_64px_-12px_rgba(0,0,0,0.45)]">
        <div
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(rgba(247,197,43,0.04)_1px,transparent_1px),linear-gradient(90deg,rgba(247,197,43,0.04)_1px,transparent_1px)] bg-[size:28px_28px]"
          aria-hidden
        />
        <div
          className="pointer-events-none absolute -right-20 -top-24 h-72 w-72 rounded-full bg-brand-yellow/10 blur-3xl"
          aria-hidden
        />
        <div className="relative px-5 py-6 md:px-8 md:py-8">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-center sm:gap-5">
              <div className="flex shrink-0 items-center justify-center rounded-2xl bg-black/25 p-3 ring-1 ring-white/10 shadow-inner">
                <MymBrandLogo variant="hero" />
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.28em] text-brand-yellow/95">
                  Centro de operaciones
                </p>
                <h1 className="mt-1.5 text-2xl font-bold tracking-tight text-white md:text-3xl">
                  Panel de control
                </h1>
              </div>
            </div>
            <div className="flex flex-col items-start gap-2 sm:items-end">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1.5 text-[11px] font-semibold text-emerald-200 ring-1 ring-emerald-400/25">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
                  </span>
                  Activo
                </span>
                {lastSyncAt && (
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    Actualizado{' '}
                    {lastSyncAt.toLocaleString('es-CO', {
                      day: '2-digit',
                      month: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                      second: '2-digit'
                    })}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="relative border-t border-white/10 bg-white px-5 py-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] md:px-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="flex w-full max-w-lg flex-col gap-2 sm:max-w-md">
              <label
                htmlFor="dash-periodo"
                className="text-xs font-semibold uppercase tracking-wide text-slate-600"
              >
                Período del reporte
              </label>
              <select
                id="dash-periodo"
                value={periodoPreset}
                onChange={(e) => {
                  const v = e.target.value;
                  setPeriodoPreset(v);
                  if (v === 'personalizado') {
                    const n = new Date();
                    setCustomDesde(ymd(new Date(n.getFullYear(), n.getMonth(), 1)));
                    setCustomHasta(ymd(n));
                  }
                }}
                className="mym-select w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 shadow-sm"
              >
                {DASHBOARD_PERIODOS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {periodoPreset === 'personalizado' && (
                <div className="flex flex-col gap-2 rounded-xl border border-slate-200/90 bg-slate-50/80 p-3 shadow-sm sm:flex-row sm:flex-wrap sm:items-end">
                  <div className="min-w-0 flex-1">
                    <label
                      htmlFor="dash-desde"
                      className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-500"
                    >
                      Desde
                    </label>
                    <input
                      id="dash-desde"
                      type="date"
                      value={customDesde}
                      max={customHasta}
                      onChange={(e) => setCustomDesde(e.target.value)}
                      className="mym-input py-2 text-sm"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <label
                      htmlFor="dash-hasta"
                      className="mb-1 block text-[10px] font-semibold uppercase tracking-wide text-slate-500"
                    >
                      Hasta
                    </label>
                    <input
                      id="dash-hasta"
                      type="date"
                      value={customHasta}
                      min={customDesde}
                      max={hoyYmd()}
                      onChange={(e) => setCustomHasta(e.target.value)}
                      className="mym-input py-2 text-sm"
                    />
                  </div>
                  <p className="w-full text-[11px] leading-snug text-slate-500 sm:col-span-2">
                    Ventas y KPIs entre las dos fechas (inclusive). Puede abarcar varios meses o años.
                  </p>
                </div>
              )}
              <p className="text-[11px] leading-snug text-slate-500">{etiquetaRango}</p>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-200/80 pt-4">
            <span className="text-xs font-semibold text-slate-700">Mostrar en pantalla:</span>
            {[
              { key: 'resumen', label: 'Resumen' },
              { key: 'rankings', label: 'Rankings y gráficos' },
              { key: 'alertas', label: 'Alertas y actualizar' }
            ].map(({ key, label }) => (
              <button
                key={key}
                type="button"
                onClick={() => togglePref(key)}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  prefs[key]
                    ? 'bg-brand-dark text-brand-yellow ring-2 ring-brand-yellow/50 shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-6">
          {prefs.resumen && (
            <>
              <div className="animate-pulse rounded-3xl border border-slate-200/90 bg-gradient-to-b from-slate-100 to-slate-50 p-6 shadow-inner">
                <div className="mb-4 h-6 w-64 rounded bg-slate-200" />
                <div className="h-3 w-full max-w-2xl rounded bg-slate-100" />
                <div className="mt-4 grid gap-4 lg:grid-cols-3">
                  <div className="h-72 rounded-2xl bg-slate-100" />
                  <div className="h-72 rounded-2xl bg-emerald-100/40" />
                  <div className="h-72 rounded-2xl bg-sky-100/40" />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {[0, 1, 2, 3].map((i) => (
                  <div
                    key={i}
                    className="rounded-2xl border border-slate-200/90 bg-gradient-to-b from-slate-100 to-slate-50/90 p-4 shadow-inner"
                  >
                    <div className="flex animate-pulse justify-between gap-2">
                      <div className="h-3 w-28 rounded bg-slate-200/90" />
                      <div className="h-8 w-8 rounded-lg bg-slate-200/70" />
                    </div>
                    <div className="mt-4 h-10 w-40 animate-pulse rounded-md bg-slate-200/50" />
                    <div className="mt-4 h-3 w-full animate-pulse rounded bg-slate-100" />
                    <div className="mt-2 h-3 w-4/5 animate-pulse rounded bg-slate-100" />
                  </div>
                ))}
              </div>
            </>
          )}
          {prefs.rankings && (
            <div className="rounded-3xl border border-slate-200/90 bg-gradient-to-b from-white to-slate-50/50 p-6 shadow-md shadow-slate-200/40 ring-1 ring-slate-100/80 md:p-7">
              <div className="mb-5 animate-pulse border-b border-slate-100 pb-4">
                <div className="h-6 w-56 rounded bg-slate-200" />
                <div className="mt-2 h-3 w-72 max-w-full rounded bg-slate-100" />
              </div>
              <div className="h-40 animate-pulse rounded-xl bg-slate-100" />
            </div>
          )}
          {prefs.alertas && (
            <div className="grid gap-4 md:grid-cols-2">
              <div className="h-40 animate-pulse rounded-2xl bg-gradient-to-br from-amber-50 to-slate-100" />
              <div className="h-40 animate-pulse rounded-2xl bg-slate-100" />
            </div>
          )}
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-200/80 bg-slate-50/50 py-8">
            <div className="h-9 w-9 animate-spin rounded-full border-2 border-brand-yellow border-t-transparent" />
            <p className="text-sm font-medium text-slate-600">Sincronizando datos del período…</p>
          </div>
        </div>
      ) : (
        <>
          {prefs.resumen && (
            <>
              <DashboardResumenFinanciero
                totalesRentabilidad={totalesRentabilidad}
                statsVentas={statsVentas}
                statsInventario={statsInventario}
                ventasPorEstado={ventasPorEstado}
                margenPotencialInventario={margenPotencialInventario}
                kpisCargados={kpisCargadosOk}
                sinVentasPagadasEnPeriodo={sinVentasPagadasEnPeriodo}
              />
              <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <DashboardMetricCard
                title="Facturación total"
                value={formatCOP(statsVentas.totalCOP)}
                subtitle={`${statsVentas.cantidad} operaciones · ${etiquetaMes}`}
                hint="Listado de ventas del rango (todos los estados). Clic para detalle."
                accent="emerald"
                onOpen={() => setModal('ventas')}
              />
              <DashboardMetricCard
                title="Inventario (instantáneo)"
                value={statsInventario.unidades.toLocaleString('es-CO')}
                subtitle={`Unidades en stock · ${totalProductosActivosAPI} SKUs activos`}
                hint={`Valor venta ${formatCOP(statsInventario.valorEstimado)} · Inversión costo ${formatCOP(statsInventario.valorCosto)}`}
                accent="sky"
                onOpen={() => setModal('inventario')}
              />
              <DashboardMetricCard
                title="Distribución por categorías"
                value={`${distCategorias.rows.length} categorías`}
                subtitle={top3CategoriasTexto || 'Sin productos clasificados'}
                hint="Clic para ver porcentajes completos"
                accent="amber"
                onOpen={() => setModal('categorias')}
              />
              <DashboardMetricCard
                title="Productos en catálogo"
                value={String(totalProductosActivosAPI)}
                subtitle={`Activos · ${productosInactivosCount} inactivos`}
                hint="Clic para ver desglose"
                accent="violet"
                onOpen={() => setModal('productos')}
              />
            </section>
            </>
          )}

          {prefs.rankings && (
            <section
              className="rounded-3xl border border-slate-200/90 bg-gradient-to-b from-white to-slate-50/40 p-5 shadow-[0_12px_40px_-12px_rgba(15,23,42,0.12)] ring-1 ring-slate-100/90 md:p-6"
              aria-labelledby="dash-kpis-heading"
            >
              <div className="mb-5 border-b border-slate-200/80 pb-4">
                <h2
                  id="dash-kpis-heading"
                  className="text-lg font-bold tracking-tight text-slate-900 md:text-xl"
                >
                  Cómo van tus productos
                </h2>
                <p className="mt-1.5 text-xs font-semibold text-slate-500">
                  Resumen del período que elegiste arriba
                </p>
                <p className="mt-1 text-sm text-slate-600">{etiquetaRango}</p>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed max-w-3xl">
                  Aquí ves qué artículos vendieron más, cuáles se agotan más rápido frente al inventario
                  y dónde hubo más o menos ganancia aproximada. Solo entran ventas en estado{' '}
                  <strong>Pagado</strong> u <strong>Entregado</strong>.
                </p>
                <details className="mt-3 rounded-xl border border-slate-200/90 bg-white/90 px-3 py-2.5 text-left max-w-3xl">
                  <summary className="cursor-pointer text-sm font-semibold text-slate-800 list-none [&::-webkit-details-marker]:hidden flex items-center gap-2">
                    <span className="text-slate-400" aria-hidden>
                      ▶
                    </span>
                    Guía rápida: qué es cada bloque
                  </summary>
                  <ul className="mt-2 space-y-2 text-xs text-slate-600 leading-relaxed pl-1 border-t border-slate-100 pt-2">
                    <li>
                      <strong className="text-slate-800">Más vendido:</strong> el producto con más unidades
                      vendidas en el período, cuánto dinero aportó y cuántas unidades quedan hoy en
                      inventario.
                    </li>
                    <li>
                      <strong className="text-slate-800">Rotación:</strong> compara{' '}
                      <em>unidades vendidas</em> con <em>unidades que siguen en bodega</em>. Un número
                      alto significa que salió mucho stock respecto a lo que queda; uno bajo, que vendiste
                      pocas unidades comparado con lo que aún tienes.
                    </li>
                    <li>
                      <strong className="text-slate-800">Rentabilidad estimada:</strong> ganancia en pesos
                      aproximada (precio de venta menos costo del producto según el costo actual en el
                      sistema), y qué porcentaje del ingreso representa ese margen.
                    </li>
                  </ul>
                </details>
              </div>

              {!kpisVentasProductos ? (
                <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900">
                  No se pudieron cargar los KPIs de productos. Revisa la conexión o el servidor.
                </p>
              ) : kpisVentasProductos.sin_datos || !kpisVentasProductos.mas_vendido ? (
                <p className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-700">
                  Aún no hay ventas contabilizadas (Pagado/Entregado) en el período seleccionado para
                  armar rankings.
                </p>
              ) : (
              <div className="flex flex-col gap-5">
                <button
                  type="button"
                  onClick={() => setModalKpiGrafico('mas_vendido')}
                  className="rounded-xl border-2 border-emerald-200 bg-gradient-to-br from-emerald-50/90 to-white px-5 py-4 shadow-sm text-left w-full cursor-pointer transition hover:shadow-md hover:ring-2 hover:ring-emerald-300/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-yellow"
                  aria-label="Abrir gráfico: productos con más unidades vendidas en el período"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-[11px] font-bold text-emerald-800">
                        El que más unidades vendió en este período
                      </p>
                      <p className="text-lg font-semibold text-slate-900 mt-1 leading-snug">
                        {kpisVentasProductos.mas_vendido.nombre_producto}
                      </p>
                    </div>
                    <span
                      className="text-xs font-medium text-emerald-900 bg-emerald-100/80 px-2 py-1 rounded-md"
                      title="Código interno del producto"
                    >
                      Ref. #{kpisVentasProductos.mas_vendido.id_producto}
                    </span>
                  </div>
                  <dl className="mt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
                    <div className="rounded-lg bg-white/70 border border-emerald-100/80 px-3 py-2">
                      <dt className="text-xs text-slate-600">Unidades vendidas</dt>
                      <dd className="font-semibold text-slate-900 tabular-nums text-base mt-0.5">
                        {kpisVentasProductos.mas_vendido.unidades_vendidas.toLocaleString('es-CO')}
                      </dd>
                      <dd className="text-[10px] text-slate-500 mt-1">En el rango de fechas elegido</dd>
                    </div>
                    <div className="rounded-lg bg-white/70 border border-emerald-100/80 px-3 py-2">
                      <dt className="text-xs text-slate-600">Dinero ingresado por este producto</dt>
                      <dd className="font-semibold text-slate-900 tabular-nums text-base mt-0.5">
                        {formatCOP(kpisVentasProductos.mas_vendido.ingreso_ventas)}
                      </dd>
                      <dd className="text-[10px] text-slate-500 mt-1">Suma de esas ventas en el período</dd>
                    </div>
                    <div className="rounded-lg bg-white/70 border border-emerald-100/80 px-3 py-2">
                      <dt className="text-xs text-slate-600">Unidades que quedan en inventario hoy</dt>
                      <dd className="font-semibold text-slate-900 tabular-nums text-base mt-0.5">
                        {kpisVentasProductos.mas_vendido.stock_actual}
                      </dd>
                      <dd className="text-[10px] text-slate-500 mt-1">Stock actual en el catálogo</dd>
                    </div>
                  </dl>
                  <p className="text-[11px] font-medium text-emerald-900 mt-3 pt-2 border-t border-emerald-100">
                    Toca para ver el gráfico con los productos que más unidades movieron →
                  </p>
                </button>

                <div className="grid gap-5 lg:grid-cols-2">
                  <DashboardKpiListaCard
                    titulo="Se agotan más rápido (respecto al stock)"
                    subtitulo="Productos donde vendiste muchas unidades comparado con lo que aún tienes en bodega. Útil para ver qué referencias «vuelan» frente al inventario actual."
                    variante="positiva"
                    filas={kpisVentasProductos.mejor_rotacion}
                    onVerGrafico={() => setModalKpiGrafico('rot_mejor')}
                    renderDetalle={(r) => (
                      <div className="flex flex-col gap-1 w-full">
                        <p>
                          <span className="font-semibold text-slate-800 tabular-nums">
                            {r.unidades_vendidas}
                          </span>{' '}
                          unidades vendidas ·{' '}
                          <span className="font-semibold text-slate-800 tabular-nums">
                            {r.stock_actual}
                          </span>{' '}
                          en inventario ahora
                        </p>
                        <p className="text-slate-500 leading-snug">
                          Relación venta ÷ stock:{' '}
                          <strong className="text-slate-700 tabular-nums">{r.indice_rotacion}</strong>
                          . Cuanto más alto, más vendiste en relación a lo que queda.
                        </p>
                      </div>
                    )}
                  />
                  <DashboardKpiListaCard
                    titulo="Se mueven más despacio"
                    subtitulo="Productos con menos ventas en relación al stock que sigues teniendo. Revisa si hace falta promoción, precio o ajustar compras."
                    variante="alerta"
                    filas={kpisVentasProductos.menor_rotacion}
                    onVerGrafico={() => setModalKpiGrafico('rot_menor')}
                    renderDetalle={(r) => (
                      <div className="flex flex-col gap-1 w-full">
                        <p>
                          <span className="font-semibold text-slate-800 tabular-nums">
                            {r.unidades_vendidas}
                          </span>{' '}
                          unidades vendidas ·{' '}
                          <span className="font-semibold text-slate-800 tabular-nums">
                            {r.stock_actual}
                          </span>{' '}
                          en inventario ahora
                        </p>
                        <p className="text-slate-500 leading-snug">
                          Relación venta ÷ stock:{' '}
                          <strong className="text-slate-700 tabular-nums">{r.indice_rotacion}</strong>
                          . Cuanto más bajo, menos salida comparada con lo almacenado.
                        </p>
                      </div>
                    )}
                  />
                </div>

                <div className="grid gap-5 lg:grid-cols-2">
                  <DashboardKpiListaCard
                    titulo="Más ganancia en pesos (estimada)"
                    subtitulo="Suma del margen bruto: lo cobrado en ventas menos el costo estimado del producto (costo actual × unidades vendidas). No incluye gastos fijos del negocio."
                    variante="positiva"
                    filas={kpisVentasProductos.mayor_rentabilidad}
                    onVerGrafico={() => setModalKpiGrafico('rent_mayor')}
                    renderDetalle={(r) => (
                      <div className="flex flex-col gap-1 w-full">
                        <p className="font-semibold text-emerald-900 tabular-nums">
                          Ganancia aproximada: {formatCOP(r.margen_cop)}
                        </p>
                        <p className="text-slate-600">
                          De cada peso vendido de este artículo, alrededor del{' '}
                          <strong className="text-slate-800 tabular-nums">{r.margen_pct}%</strong> quedó
                          como margen antes de otros gastos.
                        </p>
                      </div>
                    )}
                  />
                  <DashboardKpiListaCard
                    titulo="Menos ganancia en pesos (estimada)"
                    subtitulo="Productos con menor margen acumulado en el período. Conviene revisar precio de venta, costo de compra o descuentos aplicados."
                    variante="alerta"
                    filas={kpisVentasProductos.menor_rentabilidad}
                    onVerGrafico={() => setModalKpiGrafico('rent_menor')}
                    renderDetalle={(r) => (
                      <div className="flex flex-col gap-1 w-full">
                        <p
                          className={`font-semibold tabular-nums ${r.margen_cop < 0 ? 'text-rose-700' : 'text-slate-900'}`}
                        >
                          Ganancia aproximada: {formatCOP(r.margen_cop)}
                        </p>
                        <p className="text-slate-600">
                          Margen sobre lo vendido:{' '}
                          <strong className="text-slate-800 tabular-nums">{r.margen_pct}%</strong>.
                        </p>
                      </div>
                    )}
                  />
                </div>
              </div>
            )}
            </section>
          )}

          {prefs.alertas && (
            <section className="grid gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-amber-200/80 bg-gradient-to-br from-amber-50/90 to-white px-4 py-4 shadow-sm">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-bold text-amber-950">Alertas de stock</h2>
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-900">
                    {stockBajo.length} ítems
                  </span>
                </div>
                <p className="text-xs leading-relaxed text-amber-900/90">
                  Referencias en o bajo el mínimo. Usa la tarjeta <strong>Inventario</strong> arriba para el
                  detalle completo.
                </p>
                {stockBajo.length > 0 ? (
                  <ul className="mt-3 max-h-40 space-y-1.5 overflow-y-auto text-xs">
                    {stockBajo.slice(0, 8).map((p) => (
                      <li
                        key={p.id_producto}
                        className="flex justify-between gap-2 rounded-lg border border-amber-100/80 bg-white/80 px-2 py-1.5"
                      >
                        <span className="truncate font-medium text-slate-800">{p.nombre_producto}</span>
                        <span className="shrink-0 tabular-nums text-slate-600">
                          <span className="font-semibold text-orange-800">{p.stock_actual}</span>
                          <span className="text-slate-500">/{p.stock_minimo ?? '—'} u.</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-xs font-medium text-emerald-800">Sin alertas de mínimo ahora.</p>
                )}
              </div>
              <div className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50/90 to-white px-4 py-4 shadow-sm">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Sincronizar datos</h2>
                  <p className="mt-1 text-xs text-slate-600">
                    Vuelve a cargar inventario, ventas del período y KPIs desde el servidor.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => cargar()}
                  className="mt-4 w-full rounded-xl bg-brand-dark px-4 py-2.5 text-sm font-semibold text-brand-yellow transition hover:bg-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-yellow/60 md:w-auto md:self-end"
                >
                  Refrescar panel
                </button>
              </div>
            </section>
          )}
        </>
      )}

      {modal === 'ventas' && (
        <DashboardModal
          title={`Ventas — ${etiquetaMes}`}
          onClose={() => setModal(null)}
        >
          <div className="grid sm:grid-cols-3 gap-3 mb-4 text-sm">
            <div className="rounded-lg bg-slate-50 px-3 py-2 border border-slate-100">
              <div className="text-[11px] text-slate-500 uppercase">Total facturado</div>
              <div className="font-semibold text-slate-900">{formatCOP(statsVentas.totalCOP)}</div>
            </div>
            <div className="rounded-lg bg-slate-50 px-3 py-2 border border-slate-100">
              <div className="text-[11px] text-slate-500 uppercase">Nº ventas</div>
              <div className="font-semibold text-slate-900">{statsVentas.cantidad}</div>
            </div>
            <div className="rounded-lg bg-slate-50 px-3 py-2 border border-slate-100">
              <div className="text-[11px] font-medium uppercase tracking-wide text-slate-500">
                Importe promedio por venta
              </div>
              <div className="mt-1 font-semibold text-slate-900">{formatCOP(statsVentas.promedio)}</div>
            </div>
          </div>
          <div className="overflow-x-auto max-h-[min(55vh,420px)] border border-slate-200 rounded-lg ring-1 ring-sky-100/40 bg-white">
            <table className="mym-table min-w-full text-xs text-left">
              <thead className="mym-thead uppercase tracking-wide sticky top-0 z-10 shadow-sm">
                <tr>
                  <th className="px-3 py-2">ID</th>
                  <th className="px-3 py-2">Fecha</th>
                  <th className="px-3 py-2">Cliente</th>
                  <th className="px-3 py-2 text-right">Total</th>
                  <th className="px-3 py-2">Estado</th>
                </tr>
              </thead>
              <tbody>
                {ventasMes.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-3 py-8 text-center text-slate-500">
                      No hay ventas registradas en este período.
                    </td>
                  </tr>
                ) : (
                  ventasMes.map((v) => (
                    <tr key={v.id_venta}>
                      <td className="px-3 py-2 text-slate-600">{v.id_venta}</td>
                      <td className="px-3 py-2 whitespace-nowrap">
                        {v.fecha_venta
                          ? new Date(v.fecha_venta).toLocaleString('es-CO')
                          : '—'}
                      </td>
                      <td className="px-3 py-2">{nombreClienteVenta(v)}</td>
                      <td className="px-3 py-2 text-right font-medium">
                        <MoneyAligned value={v.total} />
                      </td>
                      <td className="px-3 py-2">{v.estado || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </DashboardModal>
      )}

      {modal === 'inventario' && (
        <DashboardModal title="Resumen ampliado de inventario" onClose={() => setModal(null)}>
          <div className="grid sm:grid-cols-3 gap-3 mb-4 text-sm">
            <div className="rounded-lg bg-slate-50 px-3 py-2 border border-slate-100">
              <div className="text-[11px] text-slate-500 uppercase">Unidades totales</div>
              <div className="font-semibold text-slate-900">
                {statsInventario.unidades.toLocaleString('es-CO')}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 px-3 py-2 border border-slate-100">
              <div className="text-[11px] text-slate-500 uppercase">Valor estimado (P. venta × stock)</div>
              <div className="font-semibold text-slate-900">
                {formatCOP(statsInventario.valorEstimado)}
              </div>
            </div>
            <div className="rounded-lg bg-slate-50 px-3 py-2 border border-slate-100 sm:col-span-1">
              <div className="text-[11px] text-slate-500 uppercase">Valor a costo (stock × costo)</div>
              <div className="font-semibold text-slate-900">
                {formatCOP(statsInventario.valorCosto)}
              </div>
              <div className="text-[10px] text-slate-500 mt-1">Referencia ligada a compras (último costo)</div>
            </div>
          </div>

          <h3 className="text-sm font-semibold text-slate-800 mb-2">
            Stock en mínimo o por debajo
          </h3>
          <div className="overflow-x-auto max-h-48 border border-slate-200 rounded-lg mb-6 ring-1 ring-amber-100/50 bg-white">
            <table className="mym-table min-w-full text-xs">
              <thead className="mym-thead-warn">
                <tr>
                  <th className="px-2 py-1.5 text-left">Producto</th>
                  <th className="px-2 py-1.5 text-right">Stock</th>
                  <th className="px-2 py-1.5 text-right">Mín.</th>
                </tr>
              </thead>
              <tbody>
                {stockBajo.length === 0 ? (
                  <tr>
                    <td colSpan={3} className="px-2 py-4 text-center text-slate-500">
                      Ningún producto en alerta: ni en el mínimo ni por debajo (con unidades disponibles).
                    </td>
                  </tr>
                ) : (
                  stockBajo.map((p) => (
                    <tr key={p.id_producto}>
                      <td className="px-2 py-1.5">{p.nombre_producto}</td>
                      <td className="px-2 py-1.5 text-right align-middle">
                        <span
                          className={clasesCeldaStock(
                            p.stock_actual,
                            p.stock_minimo,
                            'activo'
                          )}
                        >
                          {p.stock_actual}
                        </span>
                      </td>
                      <td className="px-2 py-1.5 text-right tabular-nums text-slate-700">
                        {p.stock_minimo}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <h3 className="text-sm font-semibold text-slate-800 mb-2">Mayor stock (top 10)</h3>
          <div className="overflow-x-auto max-h-48 border border-slate-200 rounded-lg ring-1 ring-sky-100/40 bg-white">
            <table className="mym-table min-w-full text-xs">
              <thead className="mym-thead">
                <tr>
                  <th className="px-2 py-1.5 text-left">Producto</th>
                  <th className="px-2 py-1.5 text-right">Unidades</th>
                </tr>
              </thead>
              <tbody>
                {topStockProductos.map((p) => (
                  <tr key={p.id_producto}>
                    <td className="px-2 py-1.5">{p.nombre_producto}</td>
                    <td className="px-2 py-1.5 text-right">{p.stock_actual}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DashboardModal>
      )}

      {modal === 'categorias' && (
        <DashboardModal
          title="Distribución por categorías (productos activos)"
          onClose={() => setModal(null)}
        >
          <p className="text-sm text-slate-600 mb-4">
            Porcentaje según cantidad de referencias activas en cada categoría.
          </p>
          <div className="space-y-3 mb-4">
            {distCategorias.rows.length === 0 ? (
              <p className="text-sm text-slate-500">No hay datos.</p>
            ) : (
              distCategorias.rows.map((r) => (
                <div key={r.nombre}>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="font-medium text-slate-800 truncate pr-2">{r.nombre}</span>
                    <span className="text-slate-500 shrink-0">
                      {r.count} · {r.pct.toFixed(1)}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-brand-yellow/90"
                      style={{ width: `${Math.min(100, r.pct)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
          <div className="overflow-x-auto max-h-64 border border-slate-200 rounded-lg ring-1 ring-sky-100/40 bg-white">
            <table className="mym-table min-w-full text-xs">
              <thead className="mym-thead">
                <tr>
                  <th className="px-2 py-1.5 text-left">Categoría</th>
                  <th className="px-2 py-1.5 text-right">Productos</th>
                  <th className="px-2 py-1.5 text-right">% </th>
                </tr>
              </thead>
              <tbody>
                {distCategorias.rows.map((r) => (
                  <tr key={r.nombre}>
                    <td className="px-2 py-1.5">{r.nombre}</td>
                    <td className="px-2 py-1.5 text-right">{r.count}</td>
                    <td className="px-2 py-1.5 text-right">{r.pct.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </DashboardModal>
      )}

      {modal === 'productos' && (
        <DashboardModal title="Productos en catálogo" onClose={() => setModal(null)}>
          <div className="grid sm:grid-cols-2 gap-3 mb-4">
            <div className="rounded-lg bg-emerald-50 px-3 py-3 border border-emerald-100">
              <div className="text-[11px] text-emerald-800 uppercase font-medium">Activos</div>
              <div className="text-2xl font-bold text-emerald-900">{totalProductosActivosAPI}</div>
            </div>
            <div className="rounded-lg bg-slate-100 px-3 py-3 border border-slate-200">
              <div className="text-[11px] text-slate-600 uppercase font-medium">Inactivos</div>
              <div className="text-2xl font-bold text-slate-800">{productosInactivosCount}</div>
            </div>
          </div>
          <p className="text-sm text-slate-600">
            Los productos activos son los que se listan en inventario y pueden venderse. El conteo de
            inactivos proviene del total registrado en el sistema con estado inactivo.
          </p>
        </DashboardModal>
      )}

      {modalKpiGrafico && kpisVentasProductos && !kpisVentasProductos.sin_datos && (
        <DashboardKpiGraficoModal
          tipo={modalKpiGrafico}
          kpis={kpisVentasProductos}
          etiquetaMes={etiquetaMes}
          onClose={() => setModalKpiGrafico(null)}
        />
      )}
    </div>
  );
}

function DashboardKpiListaCard({
  titulo,
  subtitulo,
  variante,
  filas,
  renderDetalle,
  onVerGrafico
}) {
  const borde =
    variante === 'positiva'
      ? 'border-sky-200 bg-gradient-to-b from-sky-50/80 to-white'
      : 'border-amber-200 bg-gradient-to-b from-amber-50/70 to-white';
  const tituloColor =
    variante === 'positiva' ? 'text-sky-900' : 'text-amber-950';

  const interactivo = Boolean(onVerGrafico && (filas || []).length > 0);
  const claseBase = `rounded-xl border-2 px-4 py-3 shadow-sm ${borde}`;
  const claseHover = interactivo
    ? 'cursor-pointer transition hover:shadow-md hover:ring-2 hover:ring-slate-300/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-yellow/70 w-full text-left'
    : '';

  const contenido = (
    <>
      <h3 className={`text-sm font-bold ${tituloColor} leading-snug`}>{titulo}</h3>
      <p className="text-[11px] text-slate-600 mt-1.5 mb-3 leading-relaxed">{subtitulo}</p>
      <ol className="space-y-2.5">
        {(filas || []).map((r, i) => (
          <li
            key={r.id_producto}
            className="flex flex-col gap-1 rounded-lg border border-slate-100 bg-white/90 px-3 py-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-400 tabular-nums w-5 shrink-0">
                {i + 1}.
              </span>
              <span className="text-sm font-medium text-slate-900 flex-1 leading-snug">
                {r.nombre_producto}
              </span>
            </div>
            <div className="pl-7 text-xs text-slate-700">{renderDetalle(r)}</div>
          </li>
        ))}
      </ol>
      {(!filas || filas.length === 0) && (
        <p className="text-xs text-slate-500 py-2">Sin datos en este período.</p>
      )}
      {interactivo && (
        <p className="text-[11px] font-medium text-slate-600 mt-3 pt-2 border-t border-slate-200/80">
          Toca para abrir el gráfico de este ranking →
        </p>
      )}
    </>
  );

  if (interactivo) {
    return (
      <button
        type="button"
        className={`${claseBase} ${claseHover}`}
        onClick={onVerGrafico}
        aria-label={`Ver gráfico: ${titulo}`}
      >
        {contenido}
      </button>
    );
  }

  return <div className={claseBase}>{contenido}</div>;
}

function IconMetricAccent({ accent }) {
  const cls = 'h-5 w-5';
  if (accent === 'emerald') {
    return (
      <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" d="M3 12h3l3-9 4 18 3-9h5" />
      </svg>
    );
  }
  if (accent === 'sky') {
    return (
      <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
      </svg>
    );
  }
  if (accent === 'amber') {
    return (
      <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" d="M11 3.055A9.001 9.001 0 1020.945 13H11V3.055z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M20.488 9H15V3.512A9.025 9.025 0 0120.488 9z" />
      </svg>
    );
  }
  return (
    <svg className={cls} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z" />
    </svg>
  );
}

function DashboardMetricCard({
  title,
  value,
  subtitle,
  hint,
  accent,
  onOpen
}) {
  const ring =
    accent === 'emerald'
      ? 'hover:ring-emerald-300/60'
      : accent === 'sky'
        ? 'hover:ring-sky-300/60'
        : accent === 'amber'
          ? 'hover:ring-amber-300/60'
          : 'hover:ring-violet-300/60';
  const top =
    accent === 'emerald'
      ? 'border-t-emerald-500'
      : accent === 'sky'
        ? 'border-t-sky-500'
        : accent === 'amber'
          ? 'border-t-amber-500'
          : 'border-t-violet-500';
  const iconBg =
    accent === 'emerald'
      ? 'bg-emerald-50 text-emerald-700'
      : accent === 'sky'
        ? 'bg-sky-50 text-sky-700'
        : accent === 'amber'
          ? 'bg-amber-50 text-amber-800'
          : 'bg-violet-50 text-violet-800';

  return (
    <button
      type="button"
      onClick={onOpen}
      className={`group text-left w-full rounded-2xl border border-slate-200/90 bg-gradient-to-br from-white via-white to-slate-50/50 px-4 py-4 shadow-md shadow-slate-200/50 border-t-4 ${top} flex flex-col gap-2 transition hover:-translate-y-0.5 hover:shadow-xl hover:shadow-slate-300/40 hover:ring-2 ${ring} focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-yellow/60 cursor-pointer`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">{title}</span>
        <span
          className={`inline-flex shrink-0 rounded-lg p-1.5 ${iconBg} transition group-hover:scale-105`}
        >
          <IconMetricAccent accent={accent} />
        </span>
      </div>
      <span className="text-xl font-bold tabular-nums tracking-tight text-slate-900 md:text-2xl">
        {value}
      </span>
      {subtitle && <span className="text-xs leading-snug text-slate-600 line-clamp-2">{subtitle}</span>}
      {hint && <span className="text-[11px] text-slate-400">{hint}</span>}
      <span className="text-[10px] font-bold uppercase tracking-wide text-brand-dark/60 pt-1">
        Ver detalle →
      </span>
    </button>
  );
}

function DashboardModal({ title, subtitle, children, onClose }) {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-brand-dark/40 backdrop-blur-sm transition-opacity duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="dashboard-modal-title"
      onClick={onClose}
    >
      <div
        className="mym-surface-modal w-full max-w-3xl max-h-[min(90vh,720px)] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mym-dialog-header sticky top-0 z-10 flex items-start justify-between gap-4 backdrop-blur-sm bg-white/90 supports-[backdrop-filter]:bg-white/80">
          <MymModalHeaderTitle title={title} subtitle={subtitle} titleId="dashboard-modal-title" />
          <button
            type="button"
            onClick={onClose}
            className="btn-modal-dismiss-bordered shrink-0 py-2 text-sm"
          >
            Cerrar
          </button>
        </div>
        <div className="mym-dialog-body">{children}</div>
      </div>
    </div>
  );
}
