import {
  esCorreoConDominioValido,
  esSoloLetrasNombre,
  esTelefonoColombiaValido
} from './validacionesColombia.js';
import { validarPoliticaContraseña } from './politicaContraseña.js';

/**
 * @typedef {'neutral' | 'valid' | 'invalid'} EstadoValidacionVisual
 */

/**
 * Borde suave rojo / verde según estado (focus ring acorde).
 * @param {EstadoValidacionVisual} estado
 */
export function clasesBordeCampo(estado) {
  if (estado === 'valid') {
    return 'border border-emerald-400 focus:ring-emerald-300/40';
  }
  if (estado === 'invalid') {
    return 'border border-rose-300 focus:ring-rose-200/50';
  }
  return 'border border-slate-200 focus:ring-brand-yellow/60';
}

/** @returns {{ estado: EstadoValidacionVisual, mensaje: string }} */
export function estadoCorreo(valor) {
  const s = String(valor ?? '').trim();
  if (s.length === 0) {
    return { estado: 'neutral', mensaje: '' };
  }
  if (esCorreoConDominioValido(s)) {
    return { estado: 'valid', mensaje: 'Correo correcto.' };
  }
  if (!s.includes('@')) {
    return {
      estado: 'invalid',
      mensaje: 'El correo debe incluir @ y un dominio (ej. usuario@gmail.com).'
    };
  }
  const parts = s.split('@');
  const dom = (parts[1] ?? '').trim();
  if (!dom) {
    return {
      estado: 'invalid',
      mensaje: 'Escriba el dominio después del @ (ej. gmail.com).'
    };
  }
  if (!dom.includes('.')) {
    return {
      estado: 'invalid',
      mensaje: 'El dominio debe incluir una extensión (ej. .com, .co).'
    };
  }
  const tld = dom.split('.').pop() || '';
  if (tld.length < 2) {
    return {
      estado: 'invalid',
      mensaje: 'La extensión del dominio debe tener al menos 2 caracteres.'
    };
  }
  return {
    estado: 'invalid',
    mensaje: 'Revise el formato del correo (usuario@dominio.com).'
  };
}

/** @returns {{ estado: EstadoValidacionVisual, mensaje: string }} */
export function estadoNombreUsuario(valor) {
  const s = String(valor ?? '');
  if (s.trim().length === 0) {
    return { estado: 'neutral', mensaje: '' };
  }
  if (esSoloLetrasNombre(s)) {
    return { estado: 'valid', mensaje: 'Nombre válido.' };
  }
  return {
    estado: 'invalid',
    mensaje: 'Use solo letras y espacios (sin números).'
  };
}

/** Solo dígitos; 7–10 = válido (opcional si vacío). */
export function estadoTelefonoUsuario(valor) {
  const d = String(valor ?? '').replace(/\D/g, '');
  if (d.length === 0) {
    return { estado: 'neutral', mensaje: '' };
  }
  if (d.length < 7) {
    return {
      estado: 'invalid',
      mensaje: `Solo números. Mínimo 7 dígitos (lleva ${d.length}).`
    };
  }
  if (d.length > 10) {
    return {
      estado: 'invalid',
      mensaje: 'Máximo 10 dígitos.'
    };
  }
  if (esTelefonoColombiaValido(d)) {
    return { estado: 'valid', mensaje: 'Teléfono válido (7 a 10 dígitos).' };
  }
  return {
    estado: 'invalid',
    mensaje: 'Indique entre 7 y 10 dígitos (solo números).'
  };
}

/** Contraseña con política (registro / recuperación). */
export function estadoContraseñaPolitica(valor) {
  const s = String(valor ?? '');
  if (s.length === 0) {
    return { estado: 'neutral', mensaje: '' };
  }
  const r = validarPoliticaContraseña(s);
  if (r.valida) {
    return { estado: 'valid', mensaje: 'Cumple los requisitos de la contraseña.' };
  }
  return { estado: 'invalid', mensaje: r.mensaje };
}

/** Confirmación respecto a la contraseña principal. */
export function estadoConfirmarContraseña(confirmacion, principal) {
  const c = String(confirmacion ?? '');
  const p = String(principal ?? '');
  if (c.length === 0) {
    return { estado: 'neutral', mensaje: '' };
  }
  if (c !== p) {
    return {
      estado: 'invalid',
      mensaje: 'Debe coincidir exactamente con la contraseña anterior.'
    };
  }
  const pol = validarPoliticaContraseña(p);
  if (!pol.valida) {
    return {
      estado: 'invalid',
      mensaje: 'Primero cumpla todos los requisitos en el campo de contraseña principal.'
    };
  }
  return { estado: 'valid', mensaje: 'Las contraseñas coinciden.' };
}

/** Código numérico de 6 dígitos. */
export function estadoCodigo6Digitos(valor) {
  const d = String(valor ?? '').replace(/\D/g, '');
  if (d.length === 0) {
    return { estado: 'neutral', mensaje: '' };
  }
  if (d.length === 6) {
    return { estado: 'valid', mensaje: 'Código completo.' };
  }
  const faltan = 6 - d.length;
  return {
    estado: 'invalid',
    mensaje: `Faltan ${faltan} dígito${faltan === 1 ? '' : 's'} (se requieren 6).`
  };
}
