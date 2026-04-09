export function nivelVisualStock(stockActual, stockMinimo) {
  const s = Number(stockActual);
  const m = Number(stockMinimo);
  const minOk = Number.isFinite(m) && m >= 0 ? m : 0;
  if (!Number.isFinite(s)) return 'desconocido';
  if (s <= 0) return 'agotado';
  if (minOk > 0 && s < minOk) return 'bajo_minimo';
  if (minOk > 0 && s === minOk) return 'en_minimo';
  return 'ok';
}

/** Estilos pill: solo paleta MYM (brand-yellow / brand-dark) + neutros. */
export function clasesCeldaStock(stockActual, stockMinimo, estadoProducto) {
  if (estadoProducto === 'standby') {
    return 'mym-badge-stock--min';
  }
  const nivel =
    estadoProducto === 'sin_stock'
      ? 'agotado'
      : nivelVisualStock(stockActual, stockMinimo);

  switch (nivel) {
    case 'agotado':
      return 'mym-badge-stock--out';
    case 'bajo_minimo':
      return 'mym-badge-stock--low';
    case 'en_minimo':
      return 'mym-badge-stock--min';
    default:
      return 'mym-badge-stock--ok';
  }
}
