import { listarOperacionesDatos } from '../models/operacionDatos.model.js';

/* LISTAR OPERACIONES DE DATOS (importaciones/exportaciones Excel) */
export const listarOperaciones = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 20, 100);
    const offset = (page - 1) * limit;

    const filtros = {};
    const esAdmin = String(req.usuario?.rol?.nombre_rol || '') === 'Administrador';
    if (!esAdmin) {
      filtros.id_usuario = req.usuario.id_usuario;
    } else if (req.query.id_usuario) {
      filtros.id_usuario = req.query.id_usuario;
    }
    if (req.query.tipo_operacion) filtros.tipo_operacion = req.query.tipo_operacion;
    if (req.query.tabla_afectada) filtros.tabla_afectada = req.query.tabla_afectada;
    if (req.query.desde) filtros.desde = req.query.desde;
    if (req.query.hasta) filtros.hasta = req.query.hasta;

    const { operaciones, total } = await listarOperacionesDatos(filtros, limit, offset);

    res.json({
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      data: operaciones
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al listar operaciones de datos',
      error: error.message
    });
  }
};
