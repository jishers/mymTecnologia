import { esNombreMarcaValido } from '../utils/validacionesColombia.js';

export const validarMarcaNombre = (req, res, next) => {
  const { nombre_marca, estado } = req.body;

  if (nombre_marca === undefined || String(nombre_marca).trim() === '') {
    return res.status(400).json({
      mensaje: 'El nombre de la marca es obligatorio'
    });
  }

  if (!esNombreMarcaValido(nombre_marca)) {
    return res.status(400).json({
      mensaje:
        'El nombre de la marca solo puede contener letras, números, espacios y signos básicos'
    });
  }

  if (estado !== undefined && estado !== 'activo' && estado !== 'inactivo') {
    return res.status(400).json({
      mensaje: 'El estado debe ser activo o inactivo'
    });
  }

  next();
};

export const validarMarcaActualizacion = (req, res, next) => {
  const { nombre_marca, estado } = req.body;

  if (nombre_marca !== undefined) {
    if (String(nombre_marca).trim() === '') {
      return res.status(400).json({
        mensaje: 'El nombre de la marca no puede estar vacío'
      });
    }
    if (!esNombreMarcaValido(nombre_marca)) {
      return res.status(400).json({
        mensaje:
          'El nombre de la marca solo puede contener letras, números, espacios y signos básicos'
      });
    }
  }

  if (estado !== undefined && estado !== 'activo' && estado !== 'inactivo') {
    return res.status(400).json({
      mensaje: 'El estado debe ser activo o inactivo'
    });
  }

  if (nombre_marca === undefined && estado === undefined) {
    return res.status(400).json({
      mensaje: 'No hay datos para actualizar'
    });
  }

  next();
};
