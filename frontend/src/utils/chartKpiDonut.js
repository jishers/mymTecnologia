/**
 * Radios del anillo (Recharts Pie): % del radio máximo disponible.
 * Valores altos = donut grande dentro de la tarjeta; hueco interior moderado para etiquetas.
 * Reutilizar en cualquier PieChart tipo donut con paleta por índice (colorPorIndiceGrafico).
 */
export const KPI_DONUT_INNER_RADIUS = '52%';
export const KPI_DONUT_OUTER_RADIUS = '84%';

/** Distancia extra (px) desde el borde exterior del sector hasta el % exterior (línea guía). */
export const KPI_DONUT_LABEL_OFFSET_PX = 32;

/** Altura mínima del bloque que envuelve ResponsiveContainer (donut KPI). */
export const KPI_DONUT_CONTAINER_STYLE = {
  minHeight: '400px',
  height: 'clamp(440px, min(62vh, 680px), 680px)'
};
