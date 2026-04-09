import crypto from 'crypto';

const LETRAS = 'abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
const NUMS = '23456789';
const ESPECIALES = '!@#$%&*-';

function mezclarCadena(s) {
  const arr = [...s];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr.join('');
}

/**
 * Genera una contraseña que cumple la política (letra, número, especial, longitud mín. 8).
 */
export function generarContraseñaTemporal(longitud = 12) {
  const L = Math.max(8, longitud);
  const bytes = crypto.randomBytes(L);
  let out = '';
  out += LETRAS[bytes[0] % LETRAS.length];
  out += NUMS[bytes[1] % NUMS.length];
  out += ESPECIALES[bytes[2] % ESPECIALES.length];
  const alfabeto = LETRAS + NUMS + ESPECIALES;
  for (let i = 3; i < L; i += 1) {
    out += alfabeto[bytes[i] % alfabeto.length];
  }
  return mezclarCadena(out);
}
