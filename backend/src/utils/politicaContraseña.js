/**
 * Política: mínimo 8 caracteres, al menos una letra, un número y un carácter especial
 * (cualquier símbolo que no sea letra, número ni espacio en blanco).
 */
export const TEXTO_REQUISITOS_CONTRASEÑA =
  'Mínimo 8 caracteres, con letras, números y al menos un carácter especial (ej. ! @ # $ %).';

export function validarPoliticaContraseña(plain) {
  const s = String(plain ?? '');
  if (s.length < 8) {
    return { valida: false, mensaje: 'La contraseña debe tener al menos 8 caracteres.' };
  }
  if (!/\p{L}/u.test(s)) {
    return { valida: false, mensaje: 'La contraseña debe incluir al menos una letra.' };
  }
  if (!/\p{N}/u.test(s)) {
    return { valida: false, mensaje: 'La contraseña debe incluir al menos un número.' };
  }
  if (!/[^\p{L}\p{N}\s]/u.test(s)) {
    return {
      valida: false,
      mensaje:
        'La contraseña debe incluir al menos un carácter especial (por ejemplo ! @ # $ % & *).'
    };
  }
  return { valida: true, mensaje: '' };
}
