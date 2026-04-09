/**
 * Búsqueda tolerante a errores tipográficos (ej. «Ungree» → UGREEN) y a varias palabras.
 */

function normalizaTextoBusqueda(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function buildHaystack(p) {
  return [
    p.nombre_producto,
    p.nombre_marca,
    p.nombre_categoria,
    String(p.id_producto ?? ''),
    String((p.estado || '').replace(/_/g, ' '))
  ]
    .map((x) => normalizaTextoBusqueda(x))
    .join(' ');
}

function extraerPalabrasProducto(p) {
  const blob = buildHaystack(p);
  return blob.split(/[^a-z0-9]+/).filter((w) => w.length > 0);
}

/** Distancia de edición (nombres cortos; matriz clara). */
export function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

function maxEditsSegunLongitud(len) {
  if (len <= 3) return 0;
  if (len <= 6) return 2;
  if (len <= 10) return 3;
  return 4;
}

function tokenCumpleEnProducto(p, token) {
  const t = normalizaTextoBusqueda(token);
  if (!t) return true;

  const hay = buildHaystack(p);
  if (hay.includes(t)) return true;

  if (t.length <= 2) {
    return hay.split(/[^a-z0-9]+/).some((w) => w.includes(t)) || hay.includes(t);
  }

  const words = extraerPalabrasProducto(p);
  const maxBase = maxEditsSegunLongitud(t.length);

  for (const w of words) {
    if (!w) continue;
    if (w.includes(t) || t.includes(w)) return true;
    if (t.length >= 3 && w.length >= 3) {
      const maxD = Math.min(
        maxBase,
        Math.max(1, Math.floor((t.length + w.length) / 6))
      );
      if (levenshtein(t, w) <= maxD) return true;
    }
  }

  return false;
}

/**
 * @param {object} p — producto con nombre_producto, nombre_marca, nombre_categoria, id_producto, estado
 * @param {string} queryRaw — texto del usuario (una o varias palabras)
 */
export function productoCumpleBusquedaFuzzy(p, queryRaw) {
  const q = String(queryRaw || '').trim();
  if (!q) return true;
  const tokens = normalizaTextoBusqueda(q)
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return true;
  return tokens.every((tok) => tokenCumpleEnProducto(p, tok));
}
