import {
  esCorreoConDominioValido,
  esDocumentoPorTipo,
  esSoloLetrasNombre,
  esTelefonoColombiaValido
} from '../utils/validacionesColombia.js';
import { validarPoliticaContraseña } from '../utils/politicaContraseña.js';

export const validarCliente = (req, res, next) => {
  const {
    nombre_cliente,
    apellido_cliente,
    tipo_documento,
    numero_documento,
    contraseña,
    correo,
    telefono
  } = req.body;

  if (req.method === 'POST') {
    if (!nombre_cliente || nombre_cliente.trim() === '') {
      return res.status(400).json({
        mensaje: 'El nombre del cliente es obligatorio'
      });
    }
    if (!esSoloLetrasNombre(nombre_cliente)) {
      return res.status(400).json({
        mensaje: 'El nombre solo debe contener letras y espacios'
      });
    }
    if (!apellido_cliente || apellido_cliente.trim() === '') {
      return res.status(400).json({
        mensaje: 'El apellido del cliente es obligatorio'
      });
    }
    if (!esSoloLetrasNombre(apellido_cliente)) {
      return res.status(400).json({
        mensaje: 'El apellido solo debe contener letras y espacios'
      });
    }
    if (!tipo_documento || !['CC', 'CE', 'NIT'].includes(tipo_documento)) {
      return res.status(400).json({
        mensaje: 'El tipo de documento debe ser CC, CE o NIT'
      });
    }
    if (!numero_documento || numero_documento.trim() === '') {
      return res.status(400).json({
        mensaje: 'El número de documento es obligatorio'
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
          'El número de documento debe tener entre 6 y 11 dígitos numéricos'
      });
    }
    if (contraseña != null && String(contraseña).trim() !== '') {
      const pol = validarPoliticaContraseña(contraseña);
      if (!pol.valida) {
        return res.status(400).json({ mensaje: pol.mensaje });
      }
    }
    if (correo != null && String(correo).trim() !== '') {
      if (!esCorreoConDominioValido(correo)) {
        return res.status(400).json({
          mensaje:
            'El correo debe incluir @ y un dominio válido (ej. correo@dominio.com)'
        });
      }
    }
    if (!esTelefonoColombiaValido(telefono)) {
      return res.status(400).json({
        mensaje: 'El teléfono debe tener entre 7 y 10 dígitos'
      });
    }
  }

  if (req.method === 'PUT' && tipo_documento && !['CC', 'CE', 'NIT'].includes(tipo_documento)) {
    return res.status(400).json({
      mensaje: 'El tipo de documento debe ser CC, CE o NIT'
    });
  }

  if (req.method === 'PUT') {
    if (nombre_cliente !== undefined && nombre_cliente !== null && String(nombre_cliente).trim() !== '') {
      if (!esSoloLetrasNombre(nombre_cliente)) {
        return res.status(400).json({
          mensaje: 'El nombre solo debe contener letras y espacios'
        });
      }
    }
    if (apellido_cliente !== undefined && apellido_cliente !== null && String(apellido_cliente).trim() !== '') {
      if (!esSoloLetrasNombre(apellido_cliente)) {
        return res.status(400).json({
          mensaje: 'El apellido solo debe contener letras y espacios'
        });
      }
    }
    if (tipo_documento && numero_documento && !esDocumentoPorTipo(tipo_documento, numero_documento)) {
      if (tipo_documento === 'NIT') {
        return res.status(400).json({
          mensaje:
            'El NIT debe tener 10 dígitos (9 números + dígito de verificación)'
        });
      }
      return res.status(400).json({
        mensaje:
          'El número de documento debe tener entre 6 y 11 dígitos numéricos'
      });
    }
    if (correo !== undefined && correo !== null && String(correo).trim() !== '') {
      if (!esCorreoConDominioValido(correo)) {
        return res.status(400).json({
          mensaje:
            'El correo debe incluir @ y un dominio válido (ej. correo@dominio.com)'
        });
      }
    }
    if (telefono !== undefined && telefono !== null && !esTelefonoColombiaValido(telefono)) {
      return res.status(400).json({
        mensaje: 'El teléfono debe tener entre 7 y 10 dígitos'
      });
    }
  }

  next();
};
