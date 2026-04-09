import pool from '../config/database.js';

export const validarCategoriaExistente = async (req, res, next) => {
  const { id_categoria } = req.body;

  // id_categoria es opcional (por si el producto no tiene categoría)
  if (!id_categoria) {
    return next();
  }

  try {
    const [rows] = await pool.query(
      'SELECT id_categoria FROM categorias WHERE id_categoria = ? AND estado = "activo"',
      [id_categoria]
    );

    if (rows.length === 0) {
      return res.status(400).json({
        mensaje: 'La categoría indicada no existe o está inactiva'
      });
    }

    next();
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error validando la categoría',
      error: error.message
    });
  }
};
