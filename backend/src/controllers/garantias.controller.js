import pool from '../config/database.js';
import {
  obtenerContextoGarantiaVenta,
  listarCasosGarantia,
  registrarCasoGarantiaEnTransaccion
} from '../models/garantias.model.js';

export const getContextoGarantiaVenta = async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isFinite(id)) {
    return res.status(400).json({ mensaje: 'ID de venta inválido' });
  }
  try {
    const ctx = await obtenerContextoGarantiaVenta(id);
    if (!ctx) {
      return res.status(404).json({ mensaje: 'Venta no encontrada' });
    }
    res.json(ctx);
  } catch (e) {
    res.status(500).json({
      mensaje: 'Error al obtener el contexto de garantía',
      error: e.message
    });
  }
};

export const postCasoGarantia = async (req, res) => {
  const {
    id_venta,
    id_detalle_venta_producto,
    cantidad,
    tipo_informe,
    observacion,
    id_producto_reemplazo,
    cantidad_reemplazo
  } = req.body ?? {};

  const idV = parseInt(id_venta, 10);
  const idDet = parseInt(id_detalle_venta_producto, 10);
  if (!Number.isFinite(idV) || !Number.isFinite(idDet)) {
    return res.status(400).json({ mensaje: 'id_venta e id_detalle_venta_producto son obligatorios' });
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const out = await registrarCasoGarantiaEnTransaccion(connection, {
      id_venta: idV,
      id_detalle_venta_producto: idDet,
      cantidad,
      tipo_informe,
      observacion,
      id_producto_reemplazo,
      cantidad_reemplazo,
      id_usuario: req.usuario?.id_usuario ?? null
    });
    await connection.commit();
    res.status(201).json({
      mensaje:
        out.tipo === 'mal_uso'
          ? 'Caso registrado: sin cobertura por mal uso (producto devuelto al cliente según política).'
          : 'Caso registrado: cambio aplicado e inventario actualizado.',
      ...out
    });
  } catch (error) {
    await connection.rollback();
    const msg = error.message || String(error);
    if (
      msg.includes('no encontrad') ||
      msg.includes('inválid') ||
      msg.includes('Solo se gestionan') ||
      msg.includes('no tiene') ||
      msg.includes('venció') ||
      msg.includes('unidades') ||
      msg.includes('Stock insuficiente') ||
      msg.includes('debe estar activo') ||
      msg.includes('precio de lista') ||
      msg.includes('Indique el producto') ||
      msg.includes('observación')
    ) {
      return res.status(400).json({ mensaje: msg });
    }
    res.status(500).json({
      mensaje: 'Error al registrar el caso de garantía',
      error: msg
    });
  } finally {
    connection.release();
  }
};

function parseFechaYYYYMMDD(s) {
  const t = String(s ?? '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return null;
  const d = new Date(`${t}T12:00:00`);
  return Number.isNaN(d.getTime()) ? null : t;
}

export const getCasosGarantia = async (req, res) => {
  const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 50));
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const offset = (page - 1) * limit;
  const q = String(req.query.solo_mios ?? '');
  const soloMios = q === '1' || q.toLowerCase() === 'true';
  const idUsuarioFiltro =
    soloMios && req.usuario?.id_usuario != null ? req.usuario.id_usuario : null;

  const tipoRaw = String(req.query.tipo_informe ?? '').trim();
  const tipo_informe =
    tipoRaw === 'fallo_producto' || tipoRaw === 'mal_uso' ? tipoRaw : null;

  let id_venta = parseInt(req.query.id_venta, 10);
  if (!Number.isFinite(id_venta) || id_venta <= 0) id_venta = null;

  let id_proveedor = parseInt(req.query.id_proveedor, 10);
  if (!Number.isFinite(id_proveedor) || id_proveedor <= 0) id_proveedor = null;

  const fecha_desde = parseFechaYYYYMMDD(req.query.fecha_desde);
  const fecha_hasta = parseFechaYYYYMMDD(req.query.fecha_hasta);

  const repRaw = String(req.query.reemplazo ?? '').trim().toLowerCase();
  const reemplazo = repRaw === 'si' || repRaw === 'no' ? repRaw : null;

  const buscar = String(req.query.buscar ?? '').trim().slice(0, 200);

  try {
    const { casos, total } = await listarCasosGarantia(limit, offset, {
      idUsuario: idUsuarioFiltro,
      tipo_informe,
      id_venta,
      id_proveedor,
      fecha_desde,
      fecha_hasta,
      reemplazo,
      buscar: buscar.length > 0 ? buscar : null
    });
    res.json({
      data: casos,
      total,
      page,
      totalPages: Math.max(1, Math.ceil(total / limit))
    });
  } catch (e) {
    res.status(500).json({
      mensaje: 'Error al listar casos de garantía',
      error: e.message
    });
  }
};
