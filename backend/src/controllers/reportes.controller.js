import { listarOperacionesDatos, registrarReporteCSV } from '../models/operacionDatos.model.js';

const TIPOS_REPORTE = ['ventas', 'facturas', 'compras', 'inventario', 'consolidado'];

export const registrarReporteGenerado = async (req, res) => {
  try {
    const {
      tipo_reporte,
      tipo_label,
      nombre_archivo,
      filas,
      fecha_desde,
      fecha_hasta,
      formato_exportacion
    } = req.body;

    const formatosOk = ['csv', 'xlsx', 'pdf'];
    const fmt =
      formatosOk.includes(String(formato_exportacion || '').toLowerCase()) ?
        String(formato_exportacion).toLowerCase()
      : 'csv';

    if (!tipo_reporte || !TIPOS_REPORTE.includes(tipo_reporte)) {
      return res.status(400).json({
        mensaje: 'tipo_reporte debe ser: ventas, facturas, compras, inventario o consolidado'
      });
    }

    if (!nombre_archivo || String(nombre_archivo).trim() === '') {
      return res.status(400).json({
        mensaje: 'nombre_archivo es obligatorio'
      });
    }

    const id = await registrarReporteCSV({
      id_usuario: req.usuario.id_usuario,
      tipo_reporte,
      tipo_label: tipo_label != null ? String(tipo_label).slice(0, 120) : tipo_reporte,
      nombre_archivo: String(nombre_archivo).trim().slice(0, 255),
      filas: Math.min(Math.max(0, Number(filas) || 0), 1_000_000),
      fecha_desde: fecha_desde || null,
      fecha_hasta: fecha_hasta || null
    });

    res.status(201).json({
      mensaje: 'Reporte registrado en el historial',
      id_operacion_datos: id
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al registrar el reporte',
      error: error.message
    });
  }
};

export const listarHistorialReportes = async (req, res) => {
  try {
    const page = parseInt(req.query.page, 10) || 1;
    const limit = Math.min(parseInt(req.query.limit, 10) || 25, 100);
    const offset = (page - 1) * limit;

    const filtros = {
      tipo_archivo_in: ['REPORTE_CSV', 'REPORTE_XLSX', 'REPORTE_PDF']
    };
    if (req.query.desde) filtros.desde = req.query.desde;
    if (req.query.hasta) filtros.hasta = req.query.hasta;

    const { operaciones, total } = await listarOperacionesDatos(filtros, limit, offset);

    res.json({
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit) || 1,
      data: operaciones
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al listar el historial de reportes',
      error: error.message
    });
  }
};
