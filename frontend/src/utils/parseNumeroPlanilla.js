/**
 * Interpreta números desde Excel/CSV con formatos comunes en Colombia:
 * - 15.000 o 1.500.000 (punto como miles)
 * - 15,5 o 1.234,56 (coma decimal)
 * - 1.234,56 (miles con punto + decimal con coma)
 * - Valores numéricos nativos de Excel
 */
export function parseNumeroPlanilla(input) {
  if (input == null || input === '') return NaN;
  if (typeof input === 'number') {
    return Number.isFinite(input) ? input : NaN;
  }
  let s = String(input).trim();
  if (!s || s === '—' || s === '-') return NaN;
  s = s.replace(/\$/g, '').replace(/\s/g, '').replace(/%/g, '');

  if (/^\d+$/.test(s)) return Number(s);

  const hasComma = s.includes(',');
  const hasDot = s.includes('.');

  if (hasComma && hasDot) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) {
      s = s.replace(/\./g, '').replace(',', '.');
    } else {
      s = s.replace(/,/g, '');
    }
    const n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  }

  if (hasComma && !hasDot) {
    const lastComma = s.lastIndexOf(',');
    const after = s.slice(lastComma + 1);
    if (after.length <= 2 && /^\d+$/.test(after)) {
      const before = s.slice(0, lastComma).replace(/\./g, '');
      const n = Number(`${before}.${after}`);
      return Number.isFinite(n) ? n : NaN;
    }
    s = s.replace(/,/g, '');
    const n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  }

  if (hasDot && !hasComma) {
    const parts = s.split('.');
    if (parts.length > 2) {
      s = parts.join('');
      const n = Number(s);
      return Number.isFinite(n) ? n : NaN;
    }
    if (parts.length === 2) {
      const [entero, frac] = parts;
      if (frac.length === 3 && /^\d{1,3}$/.test(entero) && /^\d{3}$/.test(frac)) {
        return Number(entero + frac);
      }
    }
    const n = Number(s);
    return Number.isFinite(n) ? n : NaN;
  }

  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}
