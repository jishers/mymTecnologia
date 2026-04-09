export function esCorreoConDominioValido(correo) {
  if (correo == null || typeof correo !== 'string') return false;
  const s = correo.trim();
  if (s.length === 0) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
}

export function esNitColombiaFormato(numero) {
  const d = String(numero).replace(/\D/g, '');
  return /^\d{10}$/.test(d);
}

export function esCedulaCiudadaniaFormato(numero) {
  const d = String(numero).replace(/\D/g, '');
  return /^\d{6,11}$/.test(d);
}

export function esCedulaExtranjeriaFormato(numero) {
  const d = String(numero).replace(/\D/g, '');
  return /^\d{6,11}$/.test(d);
}

export function esDocumentoPorTipo(tipo, numero) {
  const t = String(tipo).toUpperCase();
  const n = String(numero ?? '').trim();
  if (!n) return false;
  if (t === 'NIT') return esNitColombiaFormato(n);
  if (t === 'CC') return esCedulaCiudadaniaFormato(n);
  if (t === 'CE') return esCedulaExtranjeriaFormato(n);
  return false;
}

export function esTelefonoColombiaValido(telefono) {
  if (telefono == null || String(telefono).trim() === '') return true;
  const d = String(telefono).replace(/\D/g, '');
  return /^\d{7,10}$/.test(d);
}

export function esSoloLetrasNombre(str) {
  if (str == null || typeof str !== 'string') return false;
  const t = str.trim();
  if (t.length === 0) return false;
  if (/\d/.test(t)) return false;
  return /^[\p{L}\s'.-]+$/u.test(t) && /[\p{L}]/u.test(t);
}

export function esNombreCategoriaValido(str) {
  return esSoloLetrasNombre(str);
}

export function esNombreProveedorValido(str) {
  if (str == null || typeof str !== 'string') return false;
  const t = str.trim();
  if (t.length < 2) return false;
  return /^[\p{L}\p{N}\s.,&'()/-]+$/u.test(t);
}

export function esNombreProductoValido(str) {
  if (str == null || typeof str !== 'string') return false;
  const t = str.trim();
  if (t.length === 0) return false;
  return /^[\p{L}\p{N}\s.,+'°()/:=-]+$/u.test(t);
}

export function esNombreMarcaValido(str) {
  return esNombreProductoValido(str);
}

export function esTextoSoloLetrasOpcional(str) {
  if (str == null || String(str).trim() === '') return true;
  const t = String(str).trim();
  if (/\d/.test(t)) return false;
  return /^[\p{L}\s'.-]+$/u.test(t) && /[\p{L}]/u.test(t);
}

export function soloDigitos(valor, maxLen) {
  const d = String(valor).replace(/\D/g, '');
  return maxLen != null ? d.slice(0, maxLen) : d;
}

export function sanitizarDecimalPositivo(valor) {
  if (valor == null) return '';
  let s = String(valor).replace(/[^\d.]/g, '');
  const parts = s.split('.');
  if (parts.length <= 1) return s;
  return parts[0] + '.' + parts.slice(1).join('');
}
