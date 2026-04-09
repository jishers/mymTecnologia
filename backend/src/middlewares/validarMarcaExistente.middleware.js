import pool from '../config/database.js';

export const validarMarcaExistente = async (req, res, next) => {
  const raw = req.body?.id_marca;
  const isPost = req.method === 'POST';

  if (isPost) {
    if (raw === undefined || raw === null || String(raw).trim() === '') {
      return res.status(400).json({
        mensaje: 'Debe seleccionar una marca para el producto'
      });
    }
  }

  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return next();
  }

  const id = parseInt(raw, 10);
  if (!Number.isFinite(id) || id < 1) {
    return res.status(400).json({ mensaje: 'La marca indicada no es válida' });
  }

  try {
    const [rows] = await pool.query(
      'SELECT id_marca FROM marcas WHERE id_marca = ? AND estado = "activo"',
      [id]
    );

    if (rows.length === 0) {
      return res.status(400).json({
        mensaje: 'La marca indicada no existe o está inactiva'
      });
    }

    next();
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error validando la marca',
      error: error.message
    });
  }
};
