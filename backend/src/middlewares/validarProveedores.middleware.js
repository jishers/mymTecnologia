import {
  esCorreoConDominioValido,
  esDocumentoPorTipo,
  esNombreProveedorValido,
  esTelefonoColombiaValido,
  esTextoSoloLetrasOpcional
} from '../utils/validacionesColombia.js';

export const validarProveedor = (req, res, next) => {
  const {
    nombre_proveedor,
    tipo_documento,
    numero_documento,
    correo,
    telefono,
    ciudad
  } = req.body;

  if (!nombre_proveedor || !tipo_documento || !numero_documento) {
    return res.status(400).json({
      mensaje: 'Nombre, tipo de documento y número de documento son obligatorios'
    });
  }

  if (!['CC', 'NIT'].includes(tipo_documento)) {
    return res.status(400).json({
      mensaje: 'tipo_documento debe ser CC o NIT'
    });
  }

  if (!esNombreProveedorValido(nombre_proveedor)) {
    return res.status(400).json({
      mensaje:
        'El nombre del proveedor solo puede contener letras, números, espacios y signos habituales (.,&/-)'
    });
  }

  if (!esDocumentoPorTipo(tipo_documento, numero_documento)) {
    if (tipo_documento === 'NIT') {
      return res.status(400).json({
        mensaje:
          'El NIT debe tener 10 dígitos (9 números + dígito de verificación)'
      });
    }
    return res.status(400).json({
      mensaje:
        'El número de cédula debe tener entre 6 y 11 dígitos numéricos'
    });
  }

  if (correo != null && String(correo).trim() !== '') {
    if (!esCorreoConDominioValido(correo)) {
      return res.status(400).json({
        mensaje:
          'El correo debe incluir @ y un dominio válido (ej. usuario@empresa.com)'
      });
    }
  }

  if (!esTelefonoColombiaValido(telefono)) {
    return res.status(400).json({
      mensaje: 'El teléfono debe tener entre 7 y 10 dígitos'
    });
  }

  if (ciudad !== undefined && ciudad !== null && !esTextoSoloLetrasOpcional(ciudad)) {
    return res.status(400).json({
      mensaje: 'La ciudad solo debe contener letras y espacios'
    });
  }

  next();
};
