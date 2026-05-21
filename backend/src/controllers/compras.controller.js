import pool from '../config/database.js';

import {
  crearCompra,
  agregarDetalleCompra,
  actualizarTotalCompra,
  obtenerCompras,
  obtenerCompraPorId,
  anularCompraEnTransaccion,
  compraPuedeAnularPorPlazoEntrega,
  marcarCompraRecibida
} from '../models/compras.model.js';

import { obtenerProveedorActivoPorId } from '../models/proveedores.model.js';
import { obtenerProductoParaCompraPorId } from '../models/productos.model.js';
import { registrarOperacionDatos } from '../models/operacionDatos.model.js';

/* REGISTRAR COMPRA COMPLETA */
export const registrarCompra = async (req, res) => {
  const { id_proveedor, productos } = req.body;

  /* VALIDACIONES BÁSICAS */
  if (!id_proveedor || !Array.isArray(productos) || productos.length === 0) {
    return res.status(400).json({
      mensaje: 'Proveedor y productos son obligatorios'
    });
  }

  try {
    /* VALIDAR PROVEEDOR */
    const proveedor = await obtenerProveedorActivoPorId(id_proveedor);
    if (!proveedor) {
      return res.status(400).json({
        mensaje: 'Proveedor no existe o está inactivo'
      });
    }

    /* VALIDAR PRODUCTOS */
    for (const item of productos) {
      const { id_producto, cantidad, precio_unitario } = item;

      if (!id_producto || cantidad <= 0 || precio_unitario <= 0) {
        return res.status(400).json({
          mensaje: 'Datos inválidos en los productos'
        });
      }

      const producto = await obtenerProductoParaCompraPorId(id_producto);
      if (!producto) {
        return res.status(400).json({
          mensaje: `Producto ${id_producto} no existe, está inactivo o no está disponible para compra`
        });
      }
    }

    /* CONEXIÓN + TRANSACCIÓN */
    const connection = await pool.getConnection();

    try {
      await connection.beginTransaction();

      /* CREAR COMPRA */
      const id_compra = await crearCompra(connection, id_proveedor);

      /* DETALLE (el trigger se encarga del stock) */
      for (const item of productos) {
        const {
          id_producto,
          cantidad,
          precio_unitario,
          precio_lista_con_iva,
          descuento_pct
        } = item;

        await agregarDetalleCompra(connection, {
          id_compra,
          id_producto,
          cantidad,
          precio_unitario,
          precio_lista_con_iva,
          descuento_pct
        });
      }

      /* ACTUALIZAR TOTAL */
      await actualizarTotalCompra(connection, id_compra);

      /* AUDITORÍA */
      await registrarOperacionDatos({
        id_usuario: req.usuario?.id_usuario ?? 1,
        tipo_operacion: 'IMPORTACION',
        tipo_archivo: 'COMPRA',
        nombre_archivo: `Compra_${id_compra}`,
        ruta_archivo: '/compras',
        tabla_afectada: 'compras, detalle_compra_producto',
        registros_afectados: productos.length + 1,
        descripcion: `Registro de compra con ID ${id_compra}`
      }, connection);

      await connection.commit();

      res.status(201).json({
        mensaje: 'Compra registrada correctamente',
        id_compra
      });

    } catch (error) {
      await connection.rollback();

      res.status(500).json({
        mensaje: 'Error al registrar la compra',
        error: error.message
      });
    } finally {
      connection.release();
    }

  } catch (error) {
    res.status(500).json({
      mensaje: 'Error interno del servidor',
      error: error.message
    });
  }
};

/* LISTAR COMPRAS */
export const listarCompras = async (req, res) => {
  try {
    const page = parseInt(req.query.page) || 1;
    const limit = Math.min(parseInt(req.query.limit) || 10, 100);
    const offset = (page - 1) * limit;

    const filtros = {};
    if (req.query.estado) filtros.estado = req.query.estado;
    if (req.query.id_proveedor) filtros.id_proveedor = req.query.id_proveedor;
    if (req.query.desde) filtros.desde = req.query.desde;
    if (req.query.hasta) filtros.hasta = req.query.hasta;

    const { compras, total } = await obtenerCompras(filtros, limit, offset);

    res.json({
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      data: compras
    });
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al listar compras',
      error: error.message
    });
  }
};

/* OBTENER COMPRA POR ID */
export const obtenerCompra = async (req, res) => {
  try {
    const { id } = req.params;
    const compra = await obtenerCompraPorId(id);

    if (!compra) {
      return res.status(404).json({
        mensaje: 'Compra no encontrada'
      });
    }

    res.json(compra);
  } catch (error) {
    res.status(500).json({
      mensaje: 'Error al obtener la compra',
      error: error.message
    });
  }
};

/**
 * Anula una compra registrada: revierte el ingreso al inventario y guarda el motivo.
 * Body: { motivo_anulacion: string } (obligatorio, mín. 5 caracteres).
 */
export const anularCompra = async (req, res) => {
  const { id } = req.params;
  const idNum = parseInt(id, 10);
  if (!Number.isFinite(idNum)) {
    return res.status(400).json({ mensaje: 'ID de compra inválido' });
  }

  const motivo = req.body?.motivo_anulacion != null
    ? String(req.body.motivo_anulacion).trim()
    : '';
  if (motivo.length < 5) {
    return res.status(400).json({
      mensaje:
        'Indique el motivo u observación de la anulación (al menos 5 caracteres).'
    });
  }

  const compraPrev = await obtenerCompraPorId(idNum);
  if (!compraPrev) {
    return res.status(404).json({ mensaje: 'Compra no encontrada' });
  }
  if (compraPrev.estado !== 'registrada') {
    return res.status(400).json({
      mensaje:
        compraPrev.estado === 'recibida'
          ? 'Esta compra ya fue marcada como recibida o autorizada y no puede anularse.'
          : 'Solo se pueden anular compras en estado «registrada».'
    });
  }
  if (compraPrev.tiene_productos_standby === false) {
    return res.status(400).json({
      mensaje:
        'La compra ya está autorizada: todos los productos están en inventario activo. No puede anularse la compra completa.'
    });
  }
  if (!compraPuedeAnularPorPlazoEntrega(compraPrev)) {
    return res.status(400).json({
      mensaje:
        'El plazo para anular esta compra venció según el tiempo de entrega del proveedor. Use el flujo de garantía o devolución parcial desde ventas cuando esté disponible.'
    });
  }

  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    await anularCompraEnTransaccion(connection, idNum, motivo);
    await connection.commit();
    res.json({
      mensaje: 'Compra anulada correctamente. El inventario fue ajustado.',
      id_compra: idNum
    });
  } catch (error) {
    await connection.rollback();
    const msg = error.message || String(error);
    if (
      msg.includes('no encontrada') ||
      msg.includes('Solo se pueden anular') ||
      msg.includes('No se puede anular')
    ) {
      return res.status(400).json({ mensaje: msg });
    }
    res.status(500).json({
      mensaje: 'Error al anular la compra',
      error: msg
    });
  } finally {
    connection.release();
  }
};

/** Marca la compra como recibida/autorizada; cierra la posibilidad de anulación. */
export const marcarCompraRecibidaController = async (req, res) => {
  const { id } = req.params;
  const idNum = parseInt(id, 10);
  if (!Number.isFinite(idNum)) {
    return res.status(400).json({ mensaje: 'ID de compra inválido' });
  }
  try {
    const lineas = Array.isArray(req.body?.lineas) ? req.body.lineas : [];
    const compra = await marcarCompraRecibida(idNum, lineas);
    res.json({
      mensaje: 'Compra marcada como recibida (autorizada). Ya no puede anularse.',
      compra
    });
  } catch (error) {
    const msg = error.message || String(error);
    const errno = error.errno ?? error.parent?.errno ?? error.original?.errno;
    if (msg.includes('no encontrada') || msg.includes('Solo se pueden marcar')) {
      return res.status(400).json({ mensaje: msg });
    }
    if (
      errno === 1265 ||
      /Data truncated|Incorrect.*value.*estado/i.test(msg) ||
      (/recibida/i.test(msg) && /enum|column/i.test(msg))
    ) {
      return res.status(503).json({
        mensaje:
          'Falta el valor «recibida» en la columna compras.estado. Reinicie el servidor del backend para aplicar la migración automática, o ejecute en MySQL: ALTER TABLE compras MODIFY COLUMN estado ENUM(\'registrada\',\'recibida\',\'anulada\') NOT NULL DEFAULT \'registrada\'.',
        error: msg
      });
    }
    res.status(500).json({
      mensaje: 'Error al actualizar la compra',
      error: msg
    });
  }
};
