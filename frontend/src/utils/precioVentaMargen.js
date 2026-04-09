export function margenPctDesdeVenta(costo, venta) {
  const c = Number(costo) || 0;
  const v = Number(String(venta).replace(',', '.'));
  if (c <= 0 || !Number.isFinite(v)) return '';
  const pct = ((v - c) / c) * 100;
  return String(Math.round(pct * 100) / 100);
}

export function ventaDesdeMargenPct(costo, pctStr) {
  const c = Number(costo) || 0;
  const pct = Number(String(pctStr).replace(',', '.'));
  if (c <= 0 || !Number.isFinite(pct) || pct < 0) return null;
  return Math.round(c * (1 + pct / 100) * 100) / 100;
}

export function ventaMenorQueCosto(costo, venta) {
  const c = Number(costo) || 0;
  const v = Number(String(venta).replace(',', '.'));
  if (c <= 0 || !Number.isFinite(v)) return false;
  return v + 1e-9 < c;
}
