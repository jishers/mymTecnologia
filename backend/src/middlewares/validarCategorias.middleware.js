import { esNombreCategoriaValido } from '../utils/validacionesColombia.js';

export const validarCategoria = (req, res, next) => {
  const { nombre_categoria } = req.body;

  if (nombre_categoria !== undefined && nombre_categoria.trim() === '') {
    return res.status(400).json({
      mensaje: 'El nombre de la categoría no puede estar vacío'
    });
  }

  if (nombre_categoria !== undefined && nombre_categoria.trim() !== '') {
    if (!esNombreCategoriaValido(nombre_categoria)) {
      return res.status(400).json({
        mensaje:
          'El nombre de la categoría solo debe contener letras y espacios (sin números)'
      });
    }
  }

  next();
};
