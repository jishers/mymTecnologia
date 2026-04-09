/**
 * IVA 19 % en el desglose para control fiscal (DIAN): sobre el valor **efectivamente pagado**
 * se muestra 81 % como base y 19 % como IVA. Eso **no reduce** el precio de compra ni el costo
 * en inventario: lo que se paga por unidad es el valor de factura (con IVA incluido en el precio).
 */
export const IVA_COMPRA_FRACCION = 0.19;

function round2(x) {
  return Math.round(Number(x) * 100) / 100;
}

export function factorDescuentoLinea(pct) {
  const p = Number(pct);
  if (!Number.isFinite(p) || p <= 0) return 1;
  if (p >= 100) return 0;
  return 1 - p / 100;
}

/**
 * Desglose tipo DIAN sobre un monto ya pagado (total línea o total documento).
 * base + iva = total (redondeo coherente).
 */
export function desgloseIvaDianDesdeTotalPagado(totalPagado) {
  const t = round2(totalPagado);
  if (t <= 0) {
    return { base: 0, iva: 0, total: 0 };
  }
  const iva = round2(t * IVA_COMPRA_FRACCION);
  const base = round2(t - iva);
  return { base, iva, total: t };
}

/**
 * precioUnitConIva = precio de lista por unidad con IVA (lo que indica la factura).
 * Descuento % sobre ese valor.
 * Se registra precio_unitario = **valor pagado por unidad** (igual que en factura, tras descuento).
 * El desglose base/IVA es solo informativo para control del IVA.
 */
export function calcularDesgloseLineaCompra({
  precioUnitConIva,
  cantidad,
  descuentoPct
}) {
  const cant = Math.max(0, Number(cantidad) || 0);
  const pLista = Math.max(0, Number(precioUnitConIva) || 0);
  const desc = Math.min(100, Math.max(0, Number(descuentoPct) || 0));
  const factor = factorDescuentoLinea(desc);

  const precioUnitarioPago = round2(pLista * factor);
  const totalPagadoLinea = round2(cant * precioUnitarioPago);

  if (cant <= 0 || totalPagadoLinea <= 0) {
    return {
      precioListaConIva: round2(pLista),
      descuentoPct: desc,
      totalPagadoLinea: 0,
      precioUnitarioPago: 0,
      baseGravableDianLinea: 0,
      ivaDianLinea: 0,
      baseGravableDianUnit: 0,
      ivaDianUnit: 0
    };
  }

  const linea = desgloseIvaDianDesdeTotalPagado(totalPagadoLinea);
  const unitario = desgloseIvaDianDesdeTotalPagado(precioUnitarioPago);

  return {
    precioListaConIva: round2(pLista),
    descuentoPct: desc,
    totalPagadoLinea,
    precioUnitarioPago,
    baseGravableDianLinea: linea.base,
    ivaDianLinea: linea.iva,
    baseGravableDianUnit: unitario.base,
    ivaDianUnit: unitario.iva
  };
}
