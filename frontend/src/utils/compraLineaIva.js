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

/** Precio unitario con IVA a partir del valor del producto (sin IVA). */
export function precioConIvaDesdeSinIva(precioSinIva) {
  const base = Math.max(0, Number(precioSinIva) || 0);
  return round2(base * (1 + IVA_COMPRA_FRACCION));
}

/** Valor del producto sin IVA a partir del precio con IVA incluido. */
export function precioSinIvaDesdeConIva(precioConIva) {
  const total = Math.max(0, Number(precioConIva) || 0);
  if (total <= 0) return 0;
  return round2(total / (1 + IVA_COMPRA_FRACCION));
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
 * precioUnitSinIva = valor del producto por unidad (sin IVA).
 * Descuento % solo sobre ese valor; luego se suma IVA 19 % al valor ya descontado.
 * precio_unitario registrado = **valor pagado por unidad** (producto descontado + IVA).
 */
export function calcularDesgloseLineaCompra({
  precioUnitSinIva,
  cantidad,
  descuentoPct
}) {
  const cant = Math.max(0, Number(cantidad) || 0);
  const pBaseLista = Math.max(0, Number(precioUnitSinIva) || 0);
  const desc = Math.min(100, Math.max(0, Number(descuentoPct) || 0));
  const factor = factorDescuentoLinea(desc);

  const precioBasePago = round2(pBaseLista * factor);
  const precioUnitarioPago = precioConIvaDesdeSinIva(precioBasePago);
  const precioListaConIva = precioConIvaDesdeSinIva(pBaseLista);
  const totalPagadoLinea = round2(cant * precioUnitarioPago);

  if (cant <= 0 || totalPagadoLinea <= 0) {
    return {
      precioListaSinIva: round2(pBaseLista),
      precioListaConIva,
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
    precioListaSinIva: round2(pBaseLista),
    precioListaConIva,
    descuentoPct: desc,
    totalPagadoLinea,
    precioUnitarioPago,
    baseGravableDianLinea: linea.base,
    ivaDianLinea: linea.iva,
    baseGravableDianUnit: unitario.base,
    ivaDianUnit: unitario.iva
  };
}
